"""
HAMNA Web — rpt.conf: cambiar una clave de la sección del nodo con copia, saber si
Asterisk ya cargó los cambios y aplicarlos reiniciándolo.

Lo trae de ASLSCAN (rptconf.py), solo lo que HAMNA usa: por ahora, apagar o
regresar el anuncio de conexión de ASL (telemdefault, conexaviso.py).

Asterisk lee rpt.conf al arrancar: los cambios se aplican al reiniciarlo (en
ASL3 con `systemctl restart asterisk`, en HamVOIP con astres.sh; nunca
`rpt restart`, que corrompe app_rpt). Antes de cada cambio se guarda una copia
(rpt.conf.hamna-FECHA, las últimas 10). Si después de reiniciar el nodo no
aparece, se regresa la configuración con la que corría y se vuelve a reiniciar.
Nunca reinicia con algo al aire: espera a que terminen el evento y el anuncio.
"""
import datetime as dt
import logging
import os
import re
import shutil
import subprocess
import threading
import time

from . import backends

log = logging.getLogger("hamna.rptconf")

RPT_CONF = "/etc/asterisk/rpt.conf"
GUARDAR = 10
HDR_RX = re.compile(r"^\s*\[([^\]]+)\]\s*(?:\(([^)]*)\))?")
KEY_RX = re.compile(r"^\s*([A-Za-z0-9_]+)\s*=>?\s*(.*?)\s*$")
SEGURO = RPT_CONF + ".hamna-seguro"      # la configuración con la que corría Asterisk antes de los cambios
_aplicar = {"estado": "", "mensaje": "", "t": 0.0}
_lock = threading.Lock()


def es_asl(cfg):
    k = cfg.get("backend") or "auto"
    return (backends.detect() if k == "auto" else k) == "asl"


def _nodo(cfg):
    return str(cfg.get("node") or backends.detect_asl_node() or "")


def _euid():
    return os.geteuid()


def _sin_comentario(linea):
    # en rpt.conf el «;» empieza un comentario (los tonos no lo usan)
    i = linea.find(";")
    return linea if i < 0 else linea[:i]


def parse(texto):
    """{sección: {"plantillas": [...], "es_plantilla": bool, "claves": {k: v}}} (primera aparición manda)."""
    secs, cur = {}, None
    for ln in texto.splitlines():
        s = _sin_comentario(ln).strip()
        if not s or s.startswith("#"):
            continue
        m = HDR_RX.match(s)
        if m:
            name = m.group(1).strip()
            opts = [x.strip() for x in (m.group(2) or "").split(",") if x.strip()]
            cur = secs.setdefault(name, {"plantillas": [x for x in opts if x not in ("!", "+")],
                                         "es_plantilla": "!" in opts, "claves": {}})
            continue
        m = KEY_RX.match(s)
        if m and cur is not None:
            cur["claves"].setdefault(m.group(1).lower(), m.group(2))
    return secs


def _valor(secs, seccion, clave, _visto=None):
    """Valor efectivo de una clave: la sección y luego sus plantillas. (valor, sección donde está)."""
    _visto = _visto or set()
    if seccion in _visto or seccion not in secs:
        return None, None
    _visto.add(seccion)
    s = secs[seccion]
    if clave in s["claves"]:
        return s["claves"][clave], seccion
    for t in s["plantillas"]:
        v, donde = _valor(secs, t, clave, _visto)
        if v is not None:
            return v, donde
    return None, None


def _rango(lineas, seccion):
    """(inicio, fin) de la PRIMERA aparición de [seccion]: inicio = renglón del encabezado."""
    ini = None
    for i, ln in enumerate(lineas):
        m = HDR_RX.match(_sin_comentario(ln).strip())
        if m:
            if ini is not None:
                return ini, i
            if m.group(1).strip() == seccion:
                ini = i
    if ini is None:
        raise ValueError("No encontré la sección [{}]".format(seccion))
    return ini, len(lineas)


def poner(lineas, seccion, clave, valor):
    """Cambia (o agrega) «clave = valor» dentro de la sección; valor None la quita."""
    ini, fin = _rango(lineas, seccion)
    for i in range(ini + 1, fin):
        m = KEY_RX.match(_sin_comentario(lineas[i]))
        if m and m.group(1).lower() == clave:
            if valor is None:
                del lineas[i]
                return
            com = lineas[i][len(_sin_comentario(lineas[i])):]
            lineas[i] = "{} = {}{}".format(clave, valor, ("    " + com.strip()) if com.strip() else "")
            return
    if valor is None:
        return
    pos = ini + 1           # después del último renglón con clave de la sección
    for i in range(ini + 1, fin):
        if KEY_RX.match(_sin_comentario(lineas[i])):
            pos = i + 1
    lineas.insert(pos, "{} = {}".format(clave, valor))


def _respaldar():
    d = os.path.dirname(RPT_CONF)
    dest = "{}.hamna-{}".format(RPT_CONF, dt.datetime.now().strftime("%Y%m%d_%H%M%S"))
    shutil.copy2(RPT_CONF, dest)
    viejos = sorted(f for f in os.listdir(d) if f.startswith(os.path.basename(RPT_CONF) + ".hamna-"))
    for f in viejos[:-GUARDAR]:
        try:
            os.remove(os.path.join(d, f))
        except OSError:
            pass
    return dest


def _escribir(texto):
    """Escribe rpt.conf (con _lock tomado): guarda la configuración cargada en Asterisk, una copia
    con fecha y cambia el archivo de un jalón. Devuelve la ruta de la copia."""
    if not pendiente() or not _seguro_vale(_asterisk_arranque()):
        # lo que Asterisk tiene cargado: a esto se regresa si algo falla (su fecha es la de la copia)
        shutil.copyfile(RPT_CONF, SEGURO)
        shutil.copymode(RPT_CONF, SEGURO)
    copia = _respaldar()
    tmp = RPT_CONF + ".hamna-tmp"
    with open(tmp, "w", encoding="utf-8", errors="surrogateescape", newline="") as f:
        f.write(texto)              # surrogateescape: lo que no es UTF-8 (comentarios en Latin-1) queda igual
    shutil.copymode(RPT_CONF, tmp)
    os.replace(tmp, RPT_CONF)
    return copia


def _seguro_vale(arranque):
    """¿SEGURO se guardó después de que arrancó Asterisk? Si alguien lo reinició por fuera de HAMNA, la copia
    quedó vieja y no es la configuración con la que corre."""
    try:
        return arranque is None or os.path.getmtime(SEGURO) > arranque
    except OSError:
        return False


def _asterisk_arranque():
    """Hora (epoch) en que arrancó Asterisk, o None."""
    try:
        r = subprocess.run([backends.asterisk_bin(), "-rx", "core show uptime seconds"],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=8)
        m = re.search(r"System uptime:\s*(\d+)", r.stdout.decode(errors="ignore"))
        return time.time() - int(m.group(1)) if m else None
    except Exception:
        return None


_pend = {"t": 0.0, "v": False, "mtime": None}
PEND_CACHE = 15           # s: la franja de la página pregunta seguido; no llamar a Asterisk cada vez


def pendiente(fresco=True):
    """¿rpt.conf cambió después de que arrancó Asterisk? (lo editó HAMNA, ASLSCAN o alguien a mano)
    Lo guardado vale solo mientras rpt.conf no cambie: justo después de guardar un código se vuelve a revisar."""
    try:
        mtime = os.path.getmtime(RPT_CONF)
    except OSError:
        return False
    if not fresco and mtime == _pend["mtime"] and time.time() - _pend["t"] < PEND_CACHE:
        return _pend["v"]
    t = _asterisk_arranque()
    v = t is not None and mtime > t + 2
    _pend.update(t=time.time(), v=v, mtime=mtime)
    return v


def resumen(cfg):
    """Para la franja de todas las pestañas y la salud: ¿hay cambios sin aplicar, se pueden aplicar desde aquí
    y cómo va la última vez que se aplicaron?"""
    if not es_asl(cfg) or not os.path.exists(RPT_CONF):
        return {"disponible": False}
    ap = dict(_aplicar)
    if ap.get("estado") in ("ok", "error") and time.time() - (ap.get("t") or 0) > 600:
        ap = {}                  # el resultado de la última vez se deja de mostrar a los 10 min
    return {"disponible": True, "pendiente": pendiente(fresco=False), "puede": bool(_comando_reinicio()),
            "aplicando": ap}


def _astres():
    """astres.sh de HamVOIP, donde esté."""
    for p in (shutil.which("astres.sh"), "/usr/local/sbin/astres.sh", "/usr/sbin/astres.sh",
              "/usr/local/bin/astres.sh", "/usr/bin/astres.sh"):
        if p and os.path.isfile(p) and os.access(p, os.X_OK):
            return p
    return None


def _comando_reinicio():
    servicio = any(os.path.exists(p) for p in ("/etc/systemd/system/asterisk.service",
                                                 "/lib/systemd/system/asterisk.service",
                                                 "/usr/lib/systemd/system/asterisk.service"))
    # HamVOIP: Asterisk no es servicio de systemd y se reinicia con astres.sh (el programa corre como root).
    # Un ASL3 migrado puede conservar un astres.sh viejo: ahí manda el servicio.
    astres = None if servicio else _astres()
    if astres:
        return [astres] if _euid() == 0 else None
    if not servicio and not shutil.which("systemctl"):
        return None
    sc = shutil.which("systemctl") or "/usr/bin/systemctl"
    if _euid() == 0:
        return [sc, "restart", "asterisk"]
    return ["sudo", "-n", sc, "restart", "asterisk"]


def _nodo_arriba(nodo, espera=45):
    fin = time.time() + espera
    while time.time() < fin:
        time.sleep(3)
        try:
            r = subprocess.run([backends.asterisk_bin(), "-rx", "rpt localnodes"],
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=8)
            if re.search(r"^\s*{}\s*$".format(re.escape(nodo)), r.stdout.decode(errors="ignore"), re.M):
                return True
        except Exception:
            pass
    return False


def _reiniciar():
    cmd = _comando_reinicio()
    if not cmd:
        raise RuntimeError("Este nodo no permite reiniciar Asterisk desde la página")
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=90)
    if r.returncode != 0:
        raise RuntimeError("No se pudo reiniciar Asterisk: {}".format(r.stdout.decode(errors="ignore").strip()[-200:]
                                                                     or r.returncode))


def aplicar(cfg, usuario):
    """Reinicia Asterisk en segundo plano; si el nodo no vuelve, regresa la copia anterior."""
    if _aplicar["estado"] == "aplicando":
        raise ValueError("Ya se está aplicando")
    if not _comando_reinicio():
        raise ValueError("Este nodo no permite reiniciar Asterisk desde la página")
    nodo = _nodo(cfg)
    _aplicar.update(estado="aplicando", mensaje="Reiniciando Asterisk…", t=time.time())

    def work():
        try:
            # Nunca a media transmisión: si hay un anuncio al aire, espera a que termine (hasta 10 min)
            from . import anuncios
            from .engine import engine
            fin = time.time() + 3 * 3600
            while (engine.busy() or anuncios.emisor.ocupado()) and time.time() < fin:
                _aplicar.update(mensaje="Esperando a que termine lo que está al aire…")
                time.sleep(2)
            if engine.busy() or anuncios.emisor.ocupado():
                raise RuntimeError("Lleva más de 3 h algo al aire: no reinicié Asterisk")
            _aplicar.update(mensaje="Reiniciando Asterisk…")
            seguro = os.path.exists(SEGURO) and _seguro_vale(_asterisk_arranque())     # antes de reiniciarlo
            log.warning("%s reinicia Asterisk para aplicar los cambios de rpt.conf", usuario)
            _reiniciar()
            if _nodo_arriba(nodo):
                _aplicar.update(estado="ok", mensaje="Listo: Asterisk reinició con los cambios", t=time.time())
                _pend.update(t=0.0)
                try:
                    os.remove(SEGURO)
                except OSError:
                    pass
                return
            if not seguro:
                raise RuntimeError("El nodo {} no volvió después de reiniciar y no hay copia para regresar".format(nodo))
            _respaldar()                # lo que se quita puede traer cambios hechos a mano
            shutil.copyfile(SEGURO, RPT_CONF)
            log.error("El nodo %s no volvió: se regresó la configuración anterior", nodo)
            _reiniciar()
            ok = _nodo_arriba(nodo)
            _aplicar.update(estado="error", t=time.time(), mensaje=(
                "El nodo no volvió con los cambios: se regresó la configuración anterior{}".format(
                    "" if ok else ", pero el nodo sigue sin aparecer; revisa Asterisk")))
        except Exception as e:
            log.exception("Aplicar cambios de rpt.conf")
            _aplicar.update(estado="error", mensaje=str(e), t=time.time())
    threading.Thread(target=work, daemon=True, name="hamna-aplicar").start()
    _pend.update(t=0.0)
    return dict(_aplicar)
