"""
HAMNA Web — conexiones y desconexiones automáticas de un evento.

Cada evento puede llevar una lista de acciones que corren antes de empezar
(N minutos antes si está programado) o al terminar (N minutos después):

  ASL   asterisk -rx "rpt cmd <nodo> ilink <n> [destino]"
          conectar      ilink 3 (transceptor), 2 (solo monitor), 8 (monitor local), 13 (permanente)
          desconectar   ilink 1 <destino>; si sigue (enlace permanente) ilink 11 <destino>
          todo          ilink 6 y luego ilink 11 a los que sigan conectados
  IRLP  $SCRIPT/decode <nodo|reflector>  y  $SCRIPT/end
        siempre como el usuario repeater, con el ayudante bin/hamna-irlp

Un nodo puede tener los dos sistemas; se detectan por separado.
"""
import json
import logging
import os
import re
import subprocess
import threading
import time
from pathlib import Path

from . import backends, paths

log = logging.getLogger("hamna.links")

APP_DIR = Path(__file__).resolve().parent.parent
IRLP_HELPER = APP_DIR / "bin" / "hamna-irlp"

ASL_MODES = {"transceptor": 3, "monitor": 2, "monitor_local": 8, "permanente": 13}
ASL_MODO_NOMBRE = {"transceptor": "transceptor", "monitor": "monitor", "monitor_local": "monitor local",
                   "permanente": "permanente"}
ACCIONES = ("conectar", "desconectar", "desconectar_todo")
MOMENTOS = ("antes", "despues")


def detect_systems():
    """Qué sistemas hay en este equipo (pueden ser los dos)."""
    asl = os.path.isfile("/etc/asterisk/rpt.conf") and os.path.exists(backends.asterisk_bin())
    irlp = os.path.isdir("/home/irlp/scripts")
    return {"asl": asl, "irlp": irlp,
            "asl_nodo": backends.detect_asl_node() if asl else "",
            "irlp_helper": IRLP_HELPER.is_file()}


def validate(a):
    """Normaliza y valida una acción. Lanza ValueError si algo no cuadra."""
    sistema = (a.get("sistema") or "").lower()
    accion = (a.get("accion") or "").lower()
    momento = (a.get("momento") or "antes").lower()
    destino = str(a.get("destino") or "").strip()
    modo = (a.get("modo") or "transceptor").lower()
    try:
        minutos = float(a.get("minutos") or 0)
    except (TypeError, ValueError):
        raise ValueError("Minutos inválidos")
    if sistema not in ("asl", "irlp"):
        raise ValueError("Sistema inválido: usa ASL o IRLP")
    if accion not in ACCIONES:
        raise ValueError("Acción inválida")
    if momento not in MOMENTOS:
        raise ValueError("Momento inválido")
    if not 0 <= minutos <= 120:
        raise ValueError("Los minutos van de 0 a 120")
    if sistema == "asl":
        if modo not in ASL_MODES:
            raise ValueError("Modo de conexión inválido")
        if accion != "desconectar_todo" and not re.match(r"^\d{3,7}$", destino):
            raise ValueError("El nodo ASL debe ser un número de 3 a 7 dígitos")
    else:
        modo = ""
        if accion == "conectar" and not re.match(r"^\d{4,6}$", destino):
            raise ValueError("El nodo o reflector IRLP debe ser un número de 4 a 6 dígitos")
        if accion != "conectar":
            accion, destino = "desconectar_todo", ""   # IRLP solo tiene un enlace: 'end'
    if accion == "desconectar_todo":
        destino = ""
    return {"sistema": sistema, "accion": accion, "destino": destino, "modo": modo,
            "momento": momento, "minutos": minutos}


def describe(a):
    if a["accion"] == "desconectar_todo":
        txt = "desconectar todo" if a["sistema"] == "asl" else "desconectar (end)"
    elif a["accion"] == "desconectar":
        txt = "desconectar {}".format(a["destino"])
    else:
        txt = "conectar {}".format(a["destino"])
        if a["sistema"] == "asl" and a.get("modo") and a["modo"] != "transceptor":
            txt += " ({})".format(ASL_MODO_NOMBRE.get(a["modo"], a["modo"]))
    return "{} {}".format(a["sistema"].upper(), txt)


def _asl(a, node, origen="Programación"):
    if not node:
        raise RuntimeError("Falta el número de nodo ASL (Ajustes → Nodo)")
    # Probado en ASL3 (app_rpt 3.9.3) con el 299081 → 58788:
    #   enlace normal       ilink 1 lo desconecta (ilink 11 lo suelta, pero puede reconectarse solo)
    #   enlace permanente   ilink 1 se IGNORA; ilink 11 lo desconecta y se queda así
    #                       (los del startup_macro quedan permanentes)
    # Por eso: ilink 1 y, si el nodo sigue enlazado a los pocos segundos, ilink 11.
    from . import historial
    if a["accion"] == "conectar":
        with _temp_lock:         # si el anuncio en curso está desconectando ese nodo, espera y conecta después
            _pedido("asl", node, a["destino"])
            historial.intento(node, a["destino"], origen)
            return _asl_rx(node, "rpt cmd {} ilink {} {}".format(node, ASL_MODES[a["modo"] or "transceptor"],
                                                                 a["destino"]))
    _pedido("asl", node, a["destino"] if a["accion"] == "desconectar" else None)
    historial.cierre(node, a["destino"] if a["accion"] == "desconectar" else None, origen)
    if a["accion"] == "desconectar":
        cmd = _asl_rx(node, "rpt cmd {} ilink 1 {}".format(node, a["destino"]))
        if _sigue(node, {a["destino"]}):
            cmd = _asl_rx(node, "rpt cmd {} ilink 11 {}".format(node, a["destino"])) + " (era permanente)"
        return cmd
    cmd = _asl_rx(node, "rpt cmd {} ilink 6".format(node))
    quedan = _sigue(node, None)
    for n in quedan:
        _asl_rx(node, "rpt cmd {} ilink 11 {}".format(node, n))
    return cmd + (" (+ ilink 11 a los permanentes: {})".format(", ".join(sorted(quedan))) if quedan else "")


def _sigue(node, nodos, espera=4):
    """Nodos (de `nodos`, o cualquiera si es None) que siguen enlazados tras `espera` segundos."""
    import time
    fin = time.time() + espera
    while True:
        time.sleep(1)
        ahora = set(_asl_enlaces(node))
        quedan = ahora if nodos is None else (ahora & nodos)
        if not quedan or time.time() >= fin:
            return quedan


def _asl_enlaces(node):
    """Nodos enlazados directamente ahora (rpt lstats)."""
    try:
        out = _asl_rx(node, "rpt lstats {}".format(node), salida=True)
    except RuntimeError:
        return []
    return re.findall(r"^\s*(\d{3,7})\s+\S+\s+\d+\s+(?:IN|OUT)\b", out, re.M)


def _asl_rx(node, cmd, salida=False):
    ast = [backends.asterisk_bin(), "-rx", cmd]
    r = subprocess.run(ast, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=20)
    out = r.stdout.decode(errors="ignore").strip()
    if "unable to connect" in out.lower() and os.geteuid() != 0:
        # Nodo con IRLP y ASL: el servicio es repeater y habla con Asterisk por sudo
        owner = _ctl_owner()
        if owner:
            r = subprocess.run(["sudo", "-n", "-u", owner] + ast, stdout=subprocess.PIPE,
                               stderr=subprocess.STDOUT, timeout=20)
            out = r.stdout.decode(errors="ignore").strip()
    if r.returncode != 0 or re.search(r"(?i)no such|not found|unable|usage|invalid|unknown", out):
        raise RuntimeError("Asterisk rechazó «{}»: {}".format(cmd, out[:150] or r.returncode))
    return out if salida else cmd


def _ctl_owner():
    for p in ("/var/run/asterisk/asterisk.ctl", "/run/asterisk/asterisk.ctl"):
        try:
            import pwd
            return pwd.getpwuid(os.stat(p).st_uid).pw_name
        except (ImportError, OSError, KeyError):
            continue
    return ""


def irlp_helper(*args):
    """Corre bin/hamna-irlp como repeater (él valida los argumentos). Devuelve lo que imprimió."""
    if not IRLP_HELPER.is_file():
        raise RuntimeError("Falta el ayudante de IRLP; vuelve a ejecutar install.sh")
    args = [str(x) for x in args]
    try:
        import pwd                       # no existe en Windows
        me = pwd.getpwuid(os.geteuid()).pw_name
    except (ImportError, KeyError):
        me = ""
    if me == "repeater":
        cmd = [str(IRLP_HELPER)] + args
    elif os.geteuid() == 0:
        cmd = ["runuser", "-u", "repeater", "--", str(IRLP_HELPER)] + args
    else:
        cmd = ["sudo", "-n", "-u", "repeater", str(IRLP_HELPER)] + args
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=60)
    out = r.stdout.decode(errors="ignore").strip()
    if r.returncode != 0:
        raise RuntimeError("IRLP no aceptó «{}»: {}".format(" ".join(args), out[-200:] or r.returncode))
    return out


def _irlp(a):
    arg = a["destino"] if a["accion"] == "conectar" else "end"
    with _temp_lock:
        _pedido("irlp", "")
        irlp_helper(arg)
    return "decode {}".format(arg) if arg != "end" else "end"


def run(a, cfg, origen="Programación"):
    """Ejecuta una acción ya validada. Devuelve el comando usado."""
    a = validate(a)
    if a["sistema"] == "asl":
        node = cfg.get("node") or backends.detect_asl_node()
        return _asl(a, node, origen)
    return _irlp(a)


# ── Conexión temporal de un anuncio o de los avisos (issue #14) ──────────────
# Conectar justo antes de decirlo (ya con el canal libre) y desconectar al terminar.
# Dos cuidados: solo se deshace lo que se hizo (si ya estaba enlazado a ese nodo, no se toca)
# y no hay «desconectar todo» (cortaría un QSO cada vez que sale un anuncio).
def enlace_limpio(e):
    """{sistema, destino, modo, desconectar} validado; {} = sin conexión. Acepta el JSON guardado."""
    if isinstance(e, str):
        try:
            e = json.loads(e or "{}")
        except ValueError:
            e = {}
    if not isinstance(e, dict) or not str(e.get("destino") or "").strip():
        return {}
    a = validate({"sistema": e.get("sistema") or "asl", "accion": "conectar", "destino": e.get("destino"),
                  "modo": e.get("modo") or "transceptor"})
    return {"sistema": a["sistema"], "destino": a["destino"], "modo": a["modo"],
            "desconectar": e.get("desconectar", True) not in (False, 0, "0", "false")}


def enlace_texto(e):
    if not e:
        return ""
    t = "{} {}".format(e["sistema"].upper(), e["destino"])
    if e["sistema"] == "asl" and e.get("modo") and e["modo"] != "transceptor":
        t += " ({})".format(ASL_MODO_NOMBRE.get(e["modo"], e["modo"]))
    return t


# El enlace temporal que hay que deshacer (uno a la vez: solo lo usa el hilo del emisor). También se guarda en
# enlace_temporal.json, por si HAMNA se reinicia a medio anuncio. Si un evento o alguien (página, bot, hub) pide
# conectar o desconectar ese mismo destino, deja de ser del anuncio y ya no se toca. El candado ordena las dos
# cosas: una conexión que llega mientras se desconecta espera y se hace después. Lo que se pide por DTMF no pasa
# por HAMNA: si el enlace ya estaba hecho, Asterisk no cambia nada y aquí no se puede saber.
_temp_lock = threading.RLock()
_temp = {"dato": None, "leido": False, "propio": False}
SOLTAR_INTENTOS = 3
SOLTAR_PAUSA = 3.0            # s entre intentos de desconectar
SOLTAR_ESPERA = 6.0           # s que se espera a que se vea suelto (IRLP borra «active» al terminar su script)
RECUPERAR_MAX = 15 * 60       # s: después de un reinicio, uno más viejo ya no se desconecta solo


def _temp_archivo():
    return paths.data_dir() / "enlace_temporal.json"


def _arranque():
    """Identifica el arranque del equipo: si cambió, los enlaces de antes ya no son los mismos."""
    try:
        with open("/proc/sys/kernel/random/boot_id") as f:
            return f.read().strip()
    except OSError:
        return ""


def _temp_ver():
    with _temp_lock:
        if not _temp["leido"]:
            _temp["leido"] = True
            try:
                with open(str(_temp_archivo()), encoding="utf-8") as f:
                    d = json.load(f)
                if isinstance(d, dict) and d.get("sistema") in ("asl", "irlp") and d.get("destino"):
                    _temp["dato"] = dict(d, previo=True, t=float(d.get("t") or 0))
            except (OSError, ValueError, TypeError):
                pass
        return _temp["dato"]


def _temp_poner(d):
    with _temp_lock:
        _temp.update(dato=d, leido=True)
        try:
            if d is None:
                paths.rm(_temp_archivo())
            else:
                tmp = str(_temp_archivo()) + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump({k: d[k] for k in ("sistema", "node", "destino", "t", "arranque")}, f)
                os.replace(tmp, str(_temp_archivo()))
        except OSError as ex:
            log.warning("No pude guardar el enlace temporal: %s", ex)


def hay_temporal():
    """¿Hay un enlace temporal por deshacer? Sin candado: lo pregunta el evento que espera."""
    return bool(_temp["dato"])


def _pedido(sistema, node, destino=None):
    """Alguien pidió conectar o desconectar (destino None = todo): si es el enlace temporal, deja de ser del anuncio."""
    with _temp_lock:
        d = _temp_ver()
        if not d or _temp["propio"] or d["sistema"] != sistema:
            return
        if sistema == "asl" and (d["node"] != str(node) or (destino and d["destino"] != str(destino))):
            return
        log.info("El enlace temporal con %s %s ya no es del anuncio: lo pidió alguien más", sistema.upper(), d["destino"])
        _temp_poner(None)


def _asl_filas(node):
    """{nodo: {dir, seg, estado}} de los enlaces directos. Lanza RuntimeError si no se pudo leer: «rpt lstats» de un
    nodo que no existe sale vacío y sin error, así que sin su encabezado no se sabe nada (no es «sin enlaces»)."""
    out = _asl_rx(node, "rpt lstats {}".format(node), salida=True)
    if not re.search(r"^\s*NODE\s+PEER\b", out, re.M):
        raise RuntimeError("No pude leer los enlaces del nodo {}".format(node))
    from . import sessions
    filas = {}
    for m in re.finditer(r"^\s*(\d{3,7})\s+\S+\s+\d+\s+(IN|OUT)\s+(\S+)(?:\s+(\S+))?", out, re.M):
        filas[m.group(1)] = {"dir": m.group(2), "seg": sessions._secs(m.group(3)), "estado": (m.group(4) or "").upper()}
    return filas


def _irlp_activo(cfg):
    """El nodo o reflector al que está conectado IRLP ("" = ninguno). Lanza RuntimeError si no se puede saber."""
    from . import sessions
    local = sessions._irlp_local(cfg.get("irlp_env") or "/home/irlp/custom/environment")
    if not os.path.isdir(local):
        raise RuntimeError("No pude leer el estado de IRLP")
    try:
        with open(os.path.join(local, "active"), encoding="utf-8", errors="ignore") as f:
            return f.read().strip()
    except FileNotFoundError:               # sin el archivo: no está conectado
        return ""
    except OSError as ex:
        raise RuntimeError("No pude leer el estado de IRLP: {}".format(ex))


def _ya(e, cfg):
    """(ya está enlazado a ese destino, nota). En IRLP, enlazado a otro también cuenta: no se puede conectar.
    Lanza RuntimeError si no se puede saber: entonces no se conecta, para no cortar después un enlace ajeno."""
    if e["sistema"] == "asl":
        return e["destino"] in _asl_filas(_nodo(cfg)), ""
    activo = _irlp_activo(cfg)
    if activo and activo != e["destino"]:
        return True, "IRLP ya estaba conectado a {}: no conecté a {}".format(activo, e["destino"])
    return bool(activo), ""


def _nodo(cfg):
    return str(cfg.get("node") or backends.detect_asl_node() or "")


def establecido(e, cfg):
    """¿Quedó hecho el enlace? None si no se puede saber."""
    try:
        if e["sistema"] == "asl":
            f = _asl_filas(_nodo(cfg)).get(e["destino"])
            return bool(f) and f["estado"] in ("", "ESTABLISHED")
        return _irlp_activo(cfg) == e["destino"]
    except Exception as ex:
        log.debug("No pude comprobar el enlace: %s", ex)
        return None


def conectar_temporal(e, cfg, origen):
    """Conecta si hace falta. Devuelve (conectó, nota). Lanza una excepción si no se pudo.
    Si hay que deshacerlo, queda anotado desde antes de conectar (soltar_temporal)."""
    with _temp_lock:
        ya, nota = _ya(e, cfg)
        if ya:
            return False, nota or "ya estaba conectado a {}".format(enlace_texto(e))
        if e.get("desconectar", True):
            _temp_poner({"sistema": e["sistema"], "node": _nodo(cfg) if e["sistema"] == "asl" else "",
                         "destino": e["destino"], "t": time.time(), "mono": time.monotonic(), "arranque": _arranque()})
        _temp["propio"] = True
        try:
            run({"sistema": e["sistema"], "accion": "conectar", "destino": e["destino"], "modo": e["modo"]}, cfg, origen)
        except RuntimeError:
            if e["sistema"] == "asl":        # Asterisk lo rechazó: no hay nada que deshacer
                _temp_poner(None)
            raise                            # si solo tardó en contestar, pudo conectar: se revisa al soltar
        finally:
            _temp["propio"] = False
    return True, "conectó a {}".format(enlace_texto(e))


def _nuestro(d, cfg):
    """(sigue puesto, es el que hizo el anuncio). Lanza RuntimeError si no se puede saber."""
    if d["sistema"] == "irlp":
        activo = _irlp_activo(cfg)
        return bool(activo), activo == d["destino"]
    f = _asl_filas(d["node"]).get(d["destino"])
    if not f:
        return False, False
    if f["dir"] != "OUT":                    # el otro nodo se conectó a este
        return True, False
    if "mono" in d:                          # más viejo que el anuncio: ya estaba
        return True, f["seg"] <= time.monotonic() - d["mono"] + 10
    return True, abs(time.time() - f["seg"] - d["t"]) <= 60      # después de reiniciar HAMNA: debe ser de ese momento


def soltar_temporal(cfg, origen):
    """Deshace lo que hizo conectar_temporal, solo si sigue siendo ese enlace. Devuelve qué hizo ("" = nada).
    Lanza RuntimeError si después de varios intentos no se pudo o no se pudo saber."""
    error = None
    for i in range(SOLTAR_INTENTOS):
        if i:
            time.sleep(SOLTAR_PAUSA)         # sin el candado: otra conexión puede entrar
        with _temp_lock:
            d = _temp_ver()
            if not d:
                return ""
            que = "{} {}".format(d["sistema"].upper(), d["destino"])
            try:
                puesto, nuestro = _nuestro(d, cfg)
                if not nuestro:
                    _temp_poner(None)
                    return "no desconecté {}: ese enlace no lo hizo el anuncio".format(que) if puesto else ""
                a = validate({"sistema": d["sistema"], "destino": d["destino"],
                              "accion": "desconectar" if d["sistema"] == "asl" else "desconectar_todo"})
                _temp["propio"] = True
                try:
                    if d["sistema"] == "asl":
                        _asl(a, d["node"], origen)
                    else:
                        _irlp(a)             # IRLP solo tiene un enlace, y ya se vio que es este
                finally:
                    _temp["propio"] = False
                fin = time.time() + SOLTAR_ESPERA
                while _nuestro(d, cfg)[1]:          # no mandar otra vez enseguida: puede tardar en verse suelto
                    if time.time() >= fin:
                        raise RuntimeError("sigue conectado")
                    time.sleep(0.5)
                _temp_poner(None)
                return "desconectó {}".format(que)
            except Exception as ex:
                error = ex
                log.warning("Desconectar %s, intento %d: %s", que, i + 1, ex)
    with _temp_lock:
        d = _temp_ver()
        if not d:                            # en el último intento alguien lo pidió
            return ""
        _temp_poner(None)
    raise RuntimeError("{} {}: {}".format(d["sistema"].upper(), d["destino"], error))


def recuperar_temporal(cfg, origen):
    """Al arrancar: si HAMNA se reinició a medio anuncio, deshace el enlace que quedó. Solo si fue hace poco, el equipo
    no se reinició y es el mismo enlace. Devuelve qué hizo; lanza RuntimeError si quedó puesto o no se pudo saber."""
    d = _temp_ver()
    if not d or not d.get("previo"):
        return ""
    if d.get("arranque") != _arranque():
        _temp_poner(None)
        return ""
    if not 0 <= time.time() - d["t"] <= RECUPERAR_MAX:
        _temp_poner(None)
        raise RuntimeError("{} {}: pasó mucho tiempo, no lo toqué".format(d["sistema"].upper(), d["destino"]))
    return soltar_temporal(cfg, origen)
