"""
HAMNA Web — anuncios cortos programados (Programación → Anuncios).

Cada anuncio es un audio corto (texto → voz, o un audio subido/grabado en el
navegador, siempre WAV 8 kHz mono) que el nodo transmite solo:

  · a ciertas horas, cada N minutos dentro de un horario, o una sola vez;
  · los días de la semana elegidos y, si se pide, solo entre dos fechas;
  · por el radio de este nodo (rpt localplay) o también a los nodos enlazados
    (rpt playback).

Nunca interrumpe: espera a que el canal quede en silencio (nadie recibiendo,
transmitiendo ni hablando por un enlace) unos segundos seguidos. Si en
ESPERA_MAX no se libera, ese turno se salta y queda en la bitácora.

Si el texto lleva variables ({hora}, {dia}…) la voz se genera otra vez al
momento de salir; si eso falla, sale el audio guardado.

En HAMNA además: nunca sale mientras HAMNA transmite un evento, y un evento
que empieza espera a que termine el anuncio en curso (engine.py). Sale por
el mismo backend que los eventos (ASL o IRLP).
"""
import datetime as dt
import json
import logging
import os
import re
import shutil
import threading
import time
import uuid
from pathlib import Path

from . import audio, backends, db, links, paths, sessions, settings, textourl, tts

log = logging.getLogger("hamna.anuncios")

MAX_SEG = 60                 # duración máxima de un anuncio (de fábrica; Ajustes → Voz la cambia)
MAX_SEG_RANGO = (30, 170)    # lo que se puede elegir: 170 s cabe en un TOT de 3 min
MAX_CHARS = 2000             # caracteres del texto (de fábrica)
MAX_CHARS_RANGO = (200, 4000)
VOZ_KEYS = ("azure_voice", "azure_style", "azure_rate", "azure_pitch")   # voz propia de un anuncio
ESPERA_MAX = 300             # s que se espera a que el canal se libere
SILENCIO = 3                 # s seguidos sin actividad para considerar el canal libre
BITACORA_MAX = 300
HORA_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
FECHA_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
VARS = ("{hora}", "{dia}", "{fecha}", "{fecha_larga}", "{saludo}", "{despedida}", "{nodo}")


def _tiene_variables(t):
    from . import horas
    return any(v in (t or "") for v in VARS) or horas.tiene(t)


def _nivel(cfg):
    return float(cfg.get("normalize_target", -18)) if cfg.get("section_normalize") else None


def _a_aire(src, dest, cfg):
    """Cualquier audio → WAV 8 kHz mono del aire, con el nivel de Ajustes → Nivel de audio. Devuelve la duración."""
    shutil.copyfile(str(audio.prepare(src, _nivel(cfg))), str(dest))
    return audio.wav_duration(dest)


def _sintetizar(texto, cfg, dest, respaldo=True):
    src = tts.synthesize(texto, cfg, paths.tmp_dir() / ("an_voz_" + uuid.uuid4().hex[:8]), respaldo=respaldo)
    try:
        return _a_aire(src, dest, cfg)
    finally:
        paths.rm(src)


def max_seg(cfg=None):
    """Lo que puede durar la voz de un anuncio: la duración máxima (el TOT de un anuncio) menos el retardo del
    PTT (ptt_on_delay) y el silencio del final (ptt_off_delay), que también salen al aire."""
    cfg = cfg if cfg is not None else settings.load()
    try:
        v = int(cfg.get("anuncio_max_seg") or MAX_SEG)
    except (TypeError, ValueError):
        v = MAX_SEG
    v = max(MAX_SEG_RANGO[0], min(MAX_SEG_RANGO[1], v))
    return max(10, int(v - _lead(cfg) - _tail(cfg)))


def max_chars(cfg=None):
    cfg = cfg if cfg is not None else settings.load()
    try:
        v = int(cfg.get("anuncio_max_chars") or MAX_CHARS)
    except (TypeError, ValueError):
        v = MAX_CHARS
    return max(MAX_CHARS_RANGO[0], min(MAX_CHARS_RANGO[1], v))


def tot_nodo(cfg=None):
    """TOT del nodo en segundos (totime de rpt.conf en ms, también en su plantilla; app_rpt usa
    180 s si no está). None si no es ASL o no se puede leer."""
    cfg = cfg if cfg is not None else settings.load()
    kind = cfg.get("backend") or "auto"
    if kind == "auto":
        kind = backends.detect()
    if kind != "asl":
        return None
    try:
        with open("/etc/asterisk/rpt.conf", encoding="utf-8", errors="replace") as f:
            txt = f.read()
    except OSError:
        return None
    secs, cur = {}, None
    for ln in txt.splitlines():
        ln = ln.split(";", 1)[0].strip()
        m = re.match(r"^\[([^\]]+)\]\s*(?:\(([^)]*)\))?", ln)
        if m:
            cur = m.group(1).strip()
            plant = [x.strip() for x in (m.group(2) or "").split(",") if x.strip() and x.strip() != "!"]
            secs[cur] = {"plant": plant, "claves": {}}
            continue
        if cur and "=" in ln:
            k, _, v = ln.partition("=")
            secs[cur]["claves"][k.strip().rstrip(">").strip()] = v.strip()
    nodo = str(cfg.get("node") or backends.detect_asl_node() or "")

    def valor(s, visto):
        if s in visto or s not in secs:
            return None
        visto.add(s)
        if "totime" in secs[s]["claves"]:
            return secs[s]["claves"]["totime"]
        for t in secs[s]["plant"]:
            v = valor(t, visto)
            if v is not None:
                return v
        return None
    if nodo not in secs:
        return None
    v = valor(nodo, set())
    try:
        return (int(v) if v not in (None, "") else 180000) // 1000
    except ValueError:
        return None


def voz_limpia(d):
    """La voz propia de un anuncio (solo Azure por ahora). {} = la de Ajustes."""
    if isinstance(d, str):
        try:
            d = json.loads(d or "{}")
        except ValueError:
            d = {}
    if not isinstance(d, dict) or not str(d.get("azure_voice") or "").strip():
        return {}
    v = {"azure_voice": str(d["azure_voice"]).strip()[:80]}
    if not re.match(r"^[A-Za-z]{2,3}-[A-Za-z0-9]{2,8}-[A-Za-z0-9:]+$", v["azure_voice"]):
        raise ValueError("Nombre de voz de Azure inválido")
    estilo = str(d.get("azure_style") or "general").strip()[:40]
    if not re.match(r"^[A-Za-z_-]+$", estilo):
        raise ValueError("Estilo de voz inválido")
    v["azure_style"] = estilo
    try:
        v["azure_rate"] = int(float(d.get("azure_rate") or 100))
        v["azure_pitch"] = int(float(d.get("azure_pitch") or 0))
    except (TypeError, ValueError):
        raise ValueError("Velocidad o tono inválidos")
    if not 50 <= v["azure_rate"] <= 200:
        raise ValueError("Velocidad de la voz: de 50 a 200 %")
    if not -50 <= v["azure_pitch"] <= 50:
        raise ValueError("Tono de la voz: de -50 a 50 Hz")
    return v


def cfg_con_voz(cfg, voz):
    try:
        voz = voz_limpia(voz)
    except ValueError:
        voz = {}
    if not voz or (cfg.get("tts_engine") or "azure") != "azure":
        return cfg
    return dict(cfg, **voz)


def sintetizar_voz(texto, cfg, voz, dest):
    """Con la voz propia del anuncio. Si esa voz falla (ya no existe…), sale con la de Ajustes
    (y su cadena de respaldo). Devuelve (duración, aviso)."""
    c2 = cfg_con_voz(cfg, voz)
    if c2 is cfg:
        return _sintetizar(texto, cfg, dest), ""
    try:
        return _sintetizar(texto, c2, dest, respaldo=False), ""
    except Exception as e:
        log.warning("La voz %s falló (%s); sale con la de Ajustes", c2.get("azure_voice"), e)
        return _sintetizar(texto, cfg, dest), "La voz {} falló; salió con la de Ajustes".format(c2.get("azure_voice"))


def carpeta():
    d = paths.data_dir() / "anuncios"
    if not d.is_dir():
        os.makedirs(str(d), exist_ok=True)
    return d


def init():
    with db.conn() as c:
        c.execute("""CREATE TABLE IF NOT EXISTS anuncios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            tipo TEXT NOT NULL DEFAULT 'tts',       -- tts | audio | url
            texto TEXT NOT NULL DEFAULT '',
            archivo TEXT NOT NULL DEFAULT '',       -- en anuncios/, WAV 8 kHz
            archivo_nombre TEXT NOT NULL DEFAULT '',
            duracion REAL NOT NULL DEFAULT 0,
            dias TEXT NOT NULL DEFAULT '0123456',   -- 0 = lunes
            modo TEXT NOT NULL DEFAULT 'horas',     -- horas | cada | una
            horas TEXT NOT NULL DEFAULT '[]',
            cada_min INTEGER NOT NULL DEFAULT 60,
            desde_h TEXT NOT NULL DEFAULT '08:00',
            hasta_h TEXT NOT NULL DEFAULT '22:00',
            una_vez TEXT NOT NULL DEFAULT '',       -- AAAA-MM-DD HH:MM
            vig_desde TEXT NOT NULL DEFAULT '',
            vig_hasta TEXT NOT NULL DEFAULT '',
            destino TEXT NOT NULL DEFAULT 'local',  -- local | red
            activo INTEGER NOT NULL DEFAULT 1,
            creado_por TEXT NOT NULL DEFAULT '',
            creado TEXT NOT NULL DEFAULT '',
            modificado TEXT NOT NULL DEFAULT '',
            ultima_clave TEXT NOT NULL DEFAULT '',  -- minuto del último turno tomado
            ultimo TEXT NOT NULL DEFAULT '',
            ultimo_estado TEXT NOT NULL DEFAULT '')""")
        c.execute("""CREATE TABLE IF NOT EXISTS anuncios_bitacora (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            anuncio_id INTEGER, nombre TEXT, cuando TEXT, estado TEXT, detalle TEXT)""")
        cols = {r[1] for r in c.execute("PRAGMA table_info(anuncios)").fetchall()}
        if "evento_id" not in cols:                 # «antes de un evento» (HAMNA)
            c.execute("ALTER TABLE anuncios ADD COLUMN evento_id INTEGER NOT NULL DEFAULT 0")
        if "antes" not in cols:
            c.execute("ALTER TABLE anuncios ADD COLUMN antes TEXT NOT NULL DEFAULT '[]'")
        if "voz" not in cols:                       # voz propia (JSON con azure_voice…); vacío = la de Ajustes
            c.execute("ALTER TABLE anuncios ADD COLUMN voz TEXT NOT NULL DEFAULT ''")
        if "url" not in cols:                       # tipo url: de dónde se baja el texto (textourl.py)
            c.execute("ALTER TABLE anuncios ADD COLUMN url TEXT NOT NULL DEFAULT ''")
        if "url_falla" not in cols:                 # si la dirección falla: respaldo | saltar
            c.execute("ALTER TABLE anuncios ADD COLUMN url_falla TEXT NOT NULL DEFAULT 'respaldo'")
        if "enlace" not in cols:                    # conexión temporal (JSON, links.enlace_limpio); vacío = ninguna
            c.execute("ALTER TABLE anuncios ADD COLUMN enlace TEXT NOT NULL DEFAULT ''")
        if "reintento" not in cols:                 # falló y se vuelve a intentar (JSON, _reprogramar); vacío = nada pendiente
            c.execute("ALTER TABLE anuncios ADD COLUMN reintento TEXT NOT NULL DEFAULT ''")


def _ahora():
    return dt.datetime.now().replace(second=0, microsecond=0)


def _fmt(t):
    return t.strftime("%Y-%m-%d %H:%M")


def _min(hhmm):
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


# ── Antes de un evento ───────────────────────────────────────────────────────
EVENTOS = True


def _turnos_evento(a, dia):
    """Minutos antes de cada fecha en que sale el evento (las mismas que calcula el
    programador: zona horaria, recurrencia y pausas incluidas)."""
    from .engine import Engine
    antes = [m for m in (a.get("antes") or []) if 0 < m <= 720]
    if not antes or not a.get("evento_id"):
        return []
    ini = dt.datetime.combine(dia, dt.time(0, 0))
    fin = ini + dt.timedelta(days=1, minutes=max(antes))
    out = set()
    for r in db.get_programacion(solo_activos=True):
        if r["evento_id"] != a["evento_id"]:
            continue
        for occ in Engine.occurrences(r, ini, fin):
            for m in antes:
                t = occ - dt.timedelta(minutes=m)
                if t.date() == dia:
                    out.add(t.hour * 60 + t.minute)
    red = a["destino"] == "red"
    return [(m, red) for m in sorted(out)]


def _evento_valido(d):
    try:
        eid = int(d.get("evento_id") or 0)
    except (TypeError, ValueError):
        eid = 0
    if not eid or not db.get_evento(eid):
        raise ValueError("Elige el evento")
    antes = set()
    for x in d.get("antes") or []:
        try:
            x = int(x)
        except (TypeError, ValueError):
            continue
        if 1 <= x <= 720:
            antes.add(x)
    if not antes:
        raise ValueError("Agrega cuántos minutos antes del evento (de 1 a 720)")
    return eid, sorted(antes, reverse=True)


def _eventos_resumen():
    prog = {r["evento_id"] for r in db.get_programacion(solo_activos=True)}
    return [{"id": e["id"], "nombre": e["nombre"], "programado": e["id"] in prog} for e in db.get_eventos()]
# ── fin eventos ──


MODOS = ("horas", "cada", "una") + (("evento",) if EVENTOS else ())


# ── Cuándo toca ──────────────────────────────────────────────────────────────
def _vigente(a, fecha):
    f = fecha.strftime("%Y-%m-%d")
    return (not a["vig_desde"] or f >= a["vig_desde"]) and (not a["vig_hasta"] or f <= a["vig_hasta"])


def _turnos_del_dia(a, dia):
    """[(minuto desde medianoche, red)] en que toca el anuncio ese día, en orden.
    red = también sale a los nodos enlazados (RF + Net). En «A estas horas» cada
    hora tiene su propio destino; en los demás modos vale el del anuncio."""
    red = a["destino"] == "red"
    if a["modo"] == "evento":
        return _turnos_evento(a, dia)
    if not _vigente(a, dia):
        return []
    if a["modo"] == "una":
        try:
            t = dt.datetime.strptime(a["una_vez"], "%Y-%m-%d %H:%M")
        except ValueError:
            return []
        return [(t.hour * 60 + t.minute, red)] if t.date() == dia else []
    if str(dia.weekday()) not in a["dias"]:
        return []
    if a["modo"] == "horas":
        d = {}
        for x in a["horas"]:
            if HORA_RE.match(x["h"]):
                d[_min(x["h"])] = d.get(_min(x["h"]), False) or x["red"]
        return sorted(d.items())
    ini, fin, paso = _min(a["desde_h"]), _min(a["hasta_h"]), max(5, int(a["cada_min"] or 60))
    return [(m, red) for m in range(ini, fin + 1, paso)] if fin >= ini else []


def _minutos_del_dia(a, dia):
    return [m for m, _r in _turnos_del_dia(a, dia)]


def turno(a, t):
    """None si a esa hora no toca; si toca, el destino de ese turno: "red" o "local"."""
    if not a["activo"]:
        return None
    m = t.hour * 60 + t.minute
    for x, red in _turnos_del_dia(a, t.date()):
        if x == m:
            return "red" if red else "local"
    return None


def toca(a, t):
    return turno(a, t) is not None


def proximo_turno(a, desde=None, dias=8):
    """(fecha-hora, red) del siguiente turno, o (None, None)."""
    if not a["activo"]:
        return None, None
    desde = desde or _ahora()
    for d in range(dias):
        dia = desde.date() + dt.timedelta(days=d)
        for m, red in _turnos_del_dia(a, dia):
            t = dt.datetime.combine(dia, dt.time(m // 60, m % 60))
            if t > desde:
                return t, red
    return None, None


def proximo(a, desde=None, dias=8):
    return proximo_turno(a, desde, dias)[0]


# ── Datos ────────────────────────────────────────────────────────────────────
def _fila(r):
    a = dict(r)
    # horas: [{"h": "HH:MM", "red": bool}]; las de antes eran solo "HH:MM" con el destino del anuncio
    red = a.get("destino") == "red"
    try:
        crudo = json.loads(a["horas"] or "[]")
    except ValueError:
        crudo = []
    a["horas"] = []
    for x in crudo:
        if isinstance(x, str):
            a["horas"].append({"h": x, "red": red})
        elif isinstance(x, dict) and isinstance(x.get("h"), str):
            a["horas"].append({"h": x["h"], "red": bool(x.get("red"))})
    try:
        a["antes"] = [int(x) for x in json.loads(a.get("antes") or "[]")]
    except (TypeError, ValueError):
        a["antes"] = []
    a["activo"] = bool(a["activo"])
    try:
        a["enlace"] = links.enlace_limpio(a.get("enlace") or "")
    except ValueError:
        a["enlace"] = {}
    try:
        a["reintento"] = json.loads(a.get("reintento") or "{}")
    except ValueError:
        a["reintento"] = {}
    return a


def lista():
    return [_fila(r) for r in db.rows("SELECT * FROM anuncios ORDER BY nombre COLLATE NOCASE")]


def uno(aid):
    r = db.row("SELECT * FROM anuncios WHERE id=?", (aid,))
    if not r:
        raise ValueError("Ese anuncio ya no existe")
    return _fila(r)


def ruta(a):
    return carpeta() / a["archivo"] if a.get("archivo") else None


def _limpio(d, actual=None):
    """Valida lo que manda la página. Devuelve el dict listo para guardar."""
    actual = actual or {}
    a = {}
    a["nombre"] = str(d.get("nombre") or "").strip()[:80]
    if not a["nombre"]:
        raise ValueError("Ponle un nombre al anuncio")
    a["tipo"] = d.get("tipo") if d.get("tipo") in ("audio", "url") else "tts"
    a["texto"] = str(d.get("texto") or "").strip()
    tope = max_chars()
    if len(a["texto"]) > tope:
        raise ValueError("El texto tiene {} caracteres; el máximo es {} (Ajustes → Voz)".format(len(a["texto"]), tope))
    if a["tipo"] == "tts" and not a["texto"]:
        raise ValueError("Escribe lo que dirá el anuncio")
    a["url"], a["url_falla"] = "", "respaldo"
    if a["tipo"] == "url":
        # En un anuncio «desde una dirección», texto = el de respaldo (opcional)
        a["url"] = textourl.validar(d.get("url"))
        a["url_falla"] = "saltar" if d.get("url_falla") == "saltar" else "respaldo"
        if a["url_falla"] == "respaldo" and not a["texto"]:
            raise ValueError("Escribe el texto de respaldo, o elige «no transmitir» si la dirección falla")
    voz = voz_limpia(d.get("voz") or {}) if a["tipo"] in ("tts", "url") else {}
    a["voz"] = json.dumps(voz, sort_keys=True) if voz else ""
    a["modo"] = d.get("modo") if d.get("modo") in MODOS else "horas"
    dias = "".join(sorted({c for c in str(d.get("dias") or "") if c in "0123456"}))
    a["dias"] = dias
    if a["modo"] in ("horas", "cada") and not dias:
        raise ValueError("Elige al menos un día")
    red_def = d.get("destino") == "red"
    hs = {}
    for x in d.get("horas") or []:
        h, r = (x, red_def) if isinstance(x, str) else ((x or {}).get("h"), bool((x or {}).get("red")))
        if isinstance(h, str) and HORA_RE.match(h):
            hs[h] = hs.get(h, False) or r
    horas = [{"h": h, "red": hs[h]} for h in sorted(hs)]
    a["horas"] = json.dumps(horas)
    if a["modo"] == "horas" and not horas:
        raise ValueError("Agrega al menos una hora")
    try:
        a["cada_min"] = int(d.get("cada_min") or 60)
    except (TypeError, ValueError):
        raise ValueError("Cada cuántos minutos: escribe un número")
    if a["modo"] == "cada" and not 5 <= a["cada_min"] <= 1440:
        raise ValueError("Cada cuántos minutos: de 5 a 1440")
    a["desde_h"] = str(d.get("desde_h") or "08:00")
    a["hasta_h"] = str(d.get("hasta_h") or "22:00")
    if a["modo"] == "cada":
        if not (HORA_RE.match(a["desde_h"]) and HORA_RE.match(a["hasta_h"])):
            raise ValueError("Horario inválido (HH:MM)")
        if _min(a["hasta_h"]) < _min(a["desde_h"]):
            raise ValueError("La hora final debe ser después de la inicial")
    a["una_vez"] = str(d.get("una_vez") or "").replace("T", " ")[:16]
    if a["modo"] == "una":
        try:
            dt.datetime.strptime(a["una_vez"], "%Y-%m-%d %H:%M")
        except ValueError:
            raise ValueError("Elige la fecha y la hora")
    a["evento_id"], a["antes"] = 0, "[]"
    if a["modo"] == "evento":
        a["evento_id"], antes = _evento_valido(d)
        a["antes"] = json.dumps(antes)
    for k in ("vig_desde", "vig_hasta"):
        v = str(d.get(k) or "")
        if v and not FECHA_RE.match(v):
            raise ValueError("Fecha de vigencia inválida")
        a[k] = v
    if a["vig_desde"] and a["vig_hasta"] and a["vig_hasta"] < a["vig_desde"]:
        raise ValueError("La vigencia termina antes de empezar")
    a["destino"] = "red" if d.get("destino") == "red" else "local"
    en = links.enlace_limpio(d.get("enlace") or {})
    a["enlace"] = json.dumps(en, sort_keys=True) if en else ""
    a["activo"] = 1 if d.get("activo", actual.get("activo", True)) not in (False, 0, "0", "false") else 0
    return a


def _guardar_audio(src, nombre_original=""):
    """WAV que manda el navegador (ya en 8 kHz mono) → anuncios/. Devuelve (archivo, duración)."""
    nombre = "an_{}.wav".format(uuid.uuid4().hex[:10])
    dest = carpeta() / nombre
    tmp = paths.tmp_dir() / "an_up_{}.wav".format(uuid.uuid4().hex[:8])   # sox necesita la extensión
    try:
        shutil.copyfile(str(src), str(tmp))
        dur = _a_aire(tmp, dest, settings.load())
    except Exception as e:
        paths.rm(dest)
        raise ValueError("No pude leer el audio ({}). Súbelo otra vez desde la página.".format(e))
    finally:
        paths.rm(tmp)
    tope = max_seg()
    if dur > tope + 0.5:
        paths.rm(dest)
        raise ValueError("El audio dura {:.0f} s; el máximo es {} s".format(dur, tope))
    if dur < 0.3:
        paths.rm(dest)
        raise ValueError("El audio está vacío")
    return nombre, dur


def _voz(texto, cfg, voz=""):
    nombre = "an_{}.wav".format(uuid.uuid4().hex[:10])
    dest = carpeta() / nombre
    c2 = cfg_con_voz(cfg, voz)
    try:
        # Al guardar, si la voz elegida falla se avisa (no se cambia sola por otra)
        dur = _sintetizar(texto, c2, dest, respaldo=c2 is cfg)
    except Exception:
        paths.rm(dest)
        raise
    tope = max_seg(cfg)
    if dur > tope + 0.5:
        paths.rm(dest)
        raise ValueError("Con esa voz el anuncio dura {:.0f} s; el máximo es {} s. Acórtalo.".format(dur, tope))
    return nombre, dur


def _de_seccion_como_bib(sid):
    """Una sección vista como un audio de la biblioteca (para «Programar como anuncio»)."""
    s = db.get_seccion(sid)
    if not s or not s.get("ruta_archivo") or not (paths.audios_dir() / s["ruta_archivo"]).is_file():
        raise ValueError("Esa sección no tiene audio")
    return {"tipo": "tts" if s["tipo"] == "TTS" else "audio", "texto": s.get("texto_tts") or "",
            "voz": s.get("voz") or "", "duracion": float(s.get("duracion") or 0), "nombre": s["nombre"],
            "archivo_nombre": s["ruta_archivo"], "_ruta": paths.audios_dir() / s["ruta_archivo"]}


def _de_biblioteca(bib):
    """Copia el audio de la biblioteca a anuncios/ (no se comparte: cada uno queda con el suyo)."""
    from . import biblioteca
    tope = max_seg()
    if bib["duracion"] > tope + 0.5:
        raise ValueError("Ese audio dura {:.0f} s; el máximo de un anuncio es {} s (Ajustes → Voz)".format(bib["duracion"], tope))
    if bib.get("_ruta"):                # de una sección: cualquier formato → WAV del aire
        nombre = "an_{}.wav".format(uuid.uuid4().hex[:10])
        dur = _a_aire(bib["_ruta"], carpeta() / nombre, settings.load())
        if dur > tope + 0.5:
            paths.rm(carpeta() / nombre)
            raise ValueError("Esa sección dura {:.0f} s; el máximo de un anuncio es {} s (Ajustes → Voz)".format(dur, tope))
        return nombre, dur
    return biblioteca.copiar_a(bib, carpeta()), bib["duracion"]


def guardar(datos, archivo_subido=None, nombre_subido="", usuario="", aid=None):
    actual = uno(aid) if aid else {}
    a = _limpio(datos, actual)
    bib = None
    if datos.get("biblioteca_id") and not aid:
        from . import biblioteca
        bib = biblioteca.uno(int(datos["biblioteca_id"]))
    elif datos.get("seccion_id") and not aid:
        bib = _de_seccion_como_bib(int(datos["seccion_id"]))
    viejo = actual.get("archivo") or ""
    nuevo = None
    if a["tipo"] == "audio":
        if archivo_subido:
            nuevo, a["duracion"] = _guardar_audio(archivo_subido)
            a["archivo_nombre"] = (nombre_subido or "audio.wav")[:80]
        elif actual.get("tipo") == "audio" and viejo:
            a["duracion"], a["archivo_nombre"] = actual["duracion"], actual["archivo_nombre"]
        elif bib and bib["tipo"] == "audio":
            nuevo, a["duracion"] = _de_biblioteca(bib)
            a["archivo_nombre"] = (bib["archivo_nombre"] or bib["nombre"] + ".wav")[:80]
        else:
            raise ValueError("Sube o graba el audio del anuncio")
    elif a["tipo"] == "url":
        # El texto se baja y se convierte en voz al momento de salir: no se guarda audio
        a["archivo"], a["archivo_nombre"], a["duracion"] = "", "", 0
    else:
        a["archivo_nombre"] = ""
        if actual.get("tipo") == "tts" and actual.get("texto") == a["texto"] and viejo and \
                (actual.get("voz") or "") == a["voz"] and \
                (carpeta() / viejo).is_file() and not datos.get("rehacer_voz"):
            a["duracion"] = actual["duracion"]
        elif bib and bib["tipo"] == "tts" and bib["texto"] == a["texto"] and (bib["voz"] or "") == a["voz"]:
            nuevo, a["duracion"] = _de_biblioteca(bib)
        else:
            nuevo, a["duracion"] = _voz(a["texto"], settings.load(), a["voz"])
    if nuevo:
        a["archivo"] = nuevo
    ahora = _fmt(dt.datetime.now())
    if "duracion" in a:
        a["duracion"] = round(float(a["duracion"] or 0), 2)
    a["modificado"] = ahora
    try:
        if aid:
            cols = ", ".join("{}=?".format(k) for k in a)
            db.execute("UPDATE anuncios SET {} WHERE id=?".format(cols), list(a.values()) + [aid])
        else:
            a["creado"], a["creado_por"] = ahora, usuario
            aid = db.execute("INSERT INTO anuncios ({}) VALUES ({})".format(
                ", ".join(a), ", ".join("?" * len(a))), list(a.values()))
    except Exception:
        if nuevo:
            paths.rm(carpeta() / nuevo)
        raise
    if viejo and (nuevo or a.get("archivo") == ""):
        paths.rm(carpeta() / viejo)
    log.info("%s %s el anuncio «%s»", usuario or "?", "editó" if actual else "creó", a["nombre"])
    return uno(aid)


def activar(aid, on, usuario=""):
    a = uno(aid)
    db.execute("UPDATE anuncios SET activo=? WHERE id=?", (1 if on else 0, aid))
    log.info("%s %s el anuncio «%s»", usuario, "activó" if on else "pausó", a["nombre"])
    return uno(aid)


def borrar(aid, usuario=""):
    a = uno(aid)
    db.execute("DELETE FROM anuncios WHERE id=?", (aid,))
    if a["archivo"]:
        paths.rm(carpeta() / a["archivo"])
    log.info("%s borró el anuncio «%s»", usuario, a["nombre"])


def vista_previa(texto, cfg, voz=None):
    """Voz de prueba para el editor: (url, texto dicho, duración)."""
    texto = (texto or "").strip()
    if not texto:
        raise ValueError("Escribe el texto del anuncio")
    out = paths.tmp_dir() / "voz_{}.wav".format(uuid.uuid4().hex[:8])
    c2 = cfg_con_voz(cfg, voz or {})
    dur = _sintetizar(texto, c2, out, respaldo=c2 is cfg)
    from . import pronuncia
    return out.name, pronuncia.para_voz(tts.resolve_variables(texto, cfg), cfg), dur


def _unir(wavs, out):
    """Pega los WAV del aire (mismo formato) con medio segundo de silencio entre ellos."""
    import wave
    with wave.open(str(wavs[0]), "rb") as r0:
        ch, sw, fr = r0.getnchannels(), r0.getsampwidth(), r0.getframerate()
    with wave.open(str(out), "wb") as w:
        w.setnchannels(ch)
        w.setsampwidth(sw)
        w.setframerate(fr)
        for i, f in enumerate(wavs):
            if i:
                w.writeframes(b"\x00" * (sw * ch * fr // 2))
            with wave.open(str(f), "rb") as r:
                w.writeframes(r.readframes(r.getnframes()))
    return audio.wav_duration(out)


def _lead(cfg):
    """Segundos de silencio antes del audio: el mismo «retardo del PTT» (ptt_on_delay) que ya usan los eventos."""
    try:
        return max(0.0, float(cfg.get("ptt_on_delay", 0) or 0))
    except (TypeError, ValueError):
        return 0.0


def _tail(cfg):
    """Segundos de silencio después del audio, antes de soltar el PTT (ptt_off_delay): para que no se corte el final."""
    try:
        return max(0.0, min(5.0, float(cfg.get("ptt_off_delay", 0) or 0)))
    except (TypeError, ValueError):
        return 0.0


def con_silencio(wav, cfg):
    """El WAV con `ptt_on_delay` s de silencio al principio y `ptt_off_delay` al final, como los tramos de un evento
    (engine.py, build_segment). En un sistema enlazado cada nodo tarda en abrir; sin ese colchón, después de 2 o 3
    brincos se pierde el principio del anuncio, y al soltar el PTT se corta lo último que iba en camino.
    Devuelve (wav, duración, temporal); `temporal` es el archivo nuevo que hay que borrar, o None."""
    lead, tail = _lead(cfg), _tail(cfg)
    if lead <= 0 and tail <= 0:
        return wav, audio.wav_duration(wav), None
    import wave
    out = paths.tmp_dir() / "an_lead_{}.wav".format(uuid.uuid4().hex[:8])
    with wave.open(str(wav), "rb") as r:
        ch, sw, fr = r.getnchannels(), r.getsampwidth(), r.getframerate()
        datos = r.readframes(r.getnframes())
    with wave.open(str(out), "wb") as w:
        w.setnchannels(ch)
        w.setsampwidth(sw)
        w.setframerate(fr)
        w.writeframes(b"\x00" * (sw * ch * int(fr * lead)))
        w.writeframes(datos)
        w.writeframes(b"\x00" * (sw * ch * int(fr * tail)))
    return out, audio.wav_duration(out), out


def tramos(texto, cfg, voz, tope=None):
    """Voz del texto en tramos de hasta *tope* s, cortados solo entre párrafos.
    Devuelve ([(wav, duración)], aviso). Lanza ValueError si un párrafo solo ya no cabe."""
    tope = tope or max_seg(cfg)
    parr = textourl.parrafos(texto) or [texto]
    hechos, aviso, sueltos = [], "", []
    try:
        for i, t in enumerate(parr):
            f = paths.tmp_dir() / "an_p{}_{}.wav".format(i, uuid.uuid4().hex[:6])
            sueltos.append(f)
            dur, av = sintetizar_voz(t, cfg, voz, f)
            aviso = aviso or av
            if dur > tope + 0.5:
                raise ValueError("Un párrafo dura {:.0f} s y el tope es {} s: divídelo en párrafos más cortos "
                                 "(separados por un renglón en blanco)".format(dur, tope))
            hechos.append((f, dur))
        grupos, actual, suma = [], [], 0.0
        for f, dur in hechos:
            if actual and suma + 0.5 + dur > tope:
                grupos.append(actual)
                actual, suma = [], 0.0
            actual.append(f)
            suma += dur + (0.5 if len(actual) > 1 else 0)
        if actual:
            grupos.append(actual)
        out = []
        for g in grupos:
            f = paths.tmp_dir() / "an_tramo_{}.wav".format(uuid.uuid4().hex[:8])
            out.append((f, _unir(g, f)))
        return out, aviso
    finally:
        for f in sueltos:
            paths.rm(f)


def texto_url(url, falla, respaldo, cfg, nombre="", tope=None):
    """(texto, nota, estado) del texto de una dirección. estado: ok | vacio | error.
    También lo usan las secciones de un evento (engine.py)."""
    try:
        texto, _info = textourl.bajar(url, cfg)
    except textourl.SinContenido as e:
        return "", str(e), "vacio"
    except Exception as e:
        log.warning("«%s»: la dirección falló (%s)", nombre, e)
        if falla != "saltar" and (respaldo or "").strip():
            return respaldo, "La dirección falló ({}); salió el texto de respaldo".format(e), "ok"
        return "", "La dirección falló: {}".format(e), "error"
    nota = "texto de la dirección"
    if tope and len(texto) > tope:
        corto = ""
        for p in textourl.parrafos(texto):
            if len(corto) + len(p) + 2 > tope:
                break
            corto = (corto + "\n\n" + p).strip()
        texto = corto or texto[:tope]
        nota += " (se cortó a {} caracteres)".format(tope)
    return texto, nota, "ok"


def _texto_url(a, cfg):
    # Texto de una dirección: hasta 4,000 caracteres (contrato); los tramos cuidan la duración
    return texto_url(a["url"], a.get("url_falla"), a.get("texto"), cfg, a["nombre"], MAX_CHARS_RANGO[1])


def probar_url(url, cfg, voz=None, con_voz=False, respaldo="", tramos_de=True):
    """Para el botón «Probar» del editor: baja el texto y, si se pide, hace la voz (en tramos si tramos_de)."""
    from . import pronuncia
    a = {"nombre": "prueba", "url": textourl.validar(url), "url_falla": "respaldo" if respaldo else "saltar",
         "texto": respaldo or ""}
    texto, nota, estado = texto_url(a["url"], a["url_falla"], a["texto"], cfg, "prueba",
                                    MAX_CHARS_RANGO[1] if tramos_de else None)
    r = {"estado": estado, "nota": nota, "texto": texto, "max_seg": max_seg(cfg), "max_chars": max_chars(cfg)}
    if not texto:
        return r
    r["dicho"] = pronuncia.para_voz(tts.resolve_variables(texto, cfg), cfg)
    r["parrafos"] = len(textourl.parrafos(texto))
    if con_voz:
        if tramos_de:
            partes, aviso = tramos(texto, cfg, voz)
        else:                                   # sección de un evento: sin tope, un solo audio
            f = paths.tmp_dir() / "an_tramo_{}.wav".format(uuid.uuid4().hex[:8])
            dur, aviso = sintetizar_voz(texto, cfg, voz, f)
            partes = [(f, dur)]
        try:
            r["tramos"] = [round(d, 1) for _f, d in partes]
            out = paths.tmp_dir() / "voz_{}.wav".format(uuid.uuid4().hex[:8])
            r["duracion"] = round(_unir([f for f, _d in partes], out), 1)
            r["url_audio"] = out.name
            r["aviso"] = aviso
        finally:
            for f, _d in partes:
                paths.rm(f)
    return r


def bitacora(limite=50):
    return db.rows("SELECT * FROM anuncios_bitacora ORDER BY id DESC LIMIT ?", (limite,))


def _anotar(a, estado, detalle=""):
    cuando = _fmt(dt.datetime.now())
    detalle += getattr(_hilo, "nota", "")      # lo que hizo la conexión temporal (solo en el hilo del emisor)
    with db.conn() as c:
        c.execute("INSERT INTO anuncios_bitacora (anuncio_id, nombre, cuando, estado, detalle) VALUES (?,?,?,?,?)",
                  (a["id"], a["nombre"], cuando, estado, detalle[:300]))
        c.execute("UPDATE anuncios SET ultimo=?, ultimo_estado=? WHERE id=?", (cuando, estado, a["id"]))
        c.execute("DELETE FROM anuncios_bitacora WHERE id <= (SELECT MAX(id) FROM anuncios_bitacora) - ?",
                  (BITACORA_MAX,))
    if estado in ("saltado", "error"):
        _avisar_falla(a, estado, detalle)


# ── Reintentos ───────────────────────────────────────────────────────────────
REINTENTAR_MAX = 180         # min, tope del ajuste anuncio_reintentar_min (0 = no se reintenta)
REINTENTO_CADA = (2, 5, 10, 15)   # min entre intentos; el último se repite


def _reprogramar(a, destino, motivo, cfg):
    """El anuncio falló sin salir al aire: anota cuándo se intenta otra vez y devuelve esa hora, o None si ya no.
    Queda en la base: si el equipo se reinicia (a menudo la misma causa de la falla), el intento sigue pendiente."""
    try:
        tope = max(0, min(REINTENTAR_MAX, int(cfg.get("anuncio_reintentar_min") or 0)))
    except (TypeError, ValueError):
        tope = 0
    if not tope or motivo not in ("programado", "reintento"):
        return None
    ahora = _ahora()
    r = a.get("reintento") if motivo == "reintento" else None
    n = int(r["n"]) if r else 0
    hasta = r["hasta"] if r else _fmt(ahora + dt.timedelta(minutes=tope))
    cuando = ahora + dt.timedelta(minutes=REINTENTO_CADA[min(n, len(REINTENTO_CADA) - 1)])
    sig = proximo(a, ahora)
    if _fmt(cuando) > hasta or (sig and sig <= cuando):
        return None                     # se acabó el tiempo, o ya toca su siguiente turno
    db.execute("UPDATE anuncios SET reintento=? WHERE id=?",
               (json.dumps({"n": n + 1, "cuando": _fmt(cuando), "hasta": hasta, "destino": destino}), a["id"]))
    return cuando


def _fallo(a, detalle, destino, motivo, cfg):
    """Anota una falla antes de salir al aire; si se va a intentar otra vez, no cuenta como error ni avisa."""
    t = _reprogramar(a, destino, motivo, cfg)
    if t:
        _anotar(a, "reintento", "{} · se intenta otra vez a las {}".format(detalle[:220], t.strftime("%H:%M")))
    else:
        n = int(a["reintento"]["n"]) if motivo == "reintento" and a.get("reintento") else 0
        _anotar(a, "error", detalle[:250] + (" · después de {} reintento{}".format(n, "" if n == 1 else "s") if n else ""))


def _reintentar(a, t):
    """Lo llama tick con cada anuncio que no tiene turno en este minuto: ¿ya toca un intento pendiente?"""
    r = a["reintento"]
    if not r:
        return
    clave = _fmt(t)
    if not a["activo"] or clave > r["hasta"]:       # se pausó, o el equipo estuvo apagado y ya se pasó la hora
        db.execute("UPDATE anuncios SET reintento='' WHERE id=?", (a["id"],))
        if a["activo"]:
            _anotar(a, "error", "Se pasó el tiempo para volver a intentarlo ({})".format(r["hasta"][11:]))
        return
    if clave < r["cuando"]:
        return
    from . import pausas
    if pausas.activa("anuncios", t):
        return                          # espera a que termine la pausa, mientras le quede tiempo
    emisor.start()
    if emisor.encolar(a["id"], "reintento", r.get("destino")):
        log.info("Reintento %s del anuncio «%s»", r["n"], a["nombre"])


def _antes_de(a, motivo):
    """Cómo empieza el detalle de la bitácora según por qué salió."""
    if motivo == "reintento":
        return "reintento {} · ".format((a.get("reintento") or {}).get("n", ""))
    return "" if motivo == "programado" else "manual · "


def _avisar_falla(a, estado, detalle):
    """Aviso por Telegram (Ajustes → Avisos, apagado de fábrica) de un anuncio que se saltó o falló.
    El mismo anuncio con el mismo estado no se repite en 15 min (notify.send, dedupe)."""
    try:
        from . import notify
        icono, que = ("⏭", "se saltó") if estado == "saltado" else ("❌", "falló")
        txt = "{} El anuncio <b>{}</b> {}".format(icono, notify.esc(a.get("nombre") or "?"), que)
        if detalle:
            txt += "\n" + notify.esc(detalle[:300])
        clave = a.get("id") or a.get("nombre") or ""
        notify.send("anuncio", txt, dedupe="anuncio:{}:{}".format(clave, estado))
    except Exception:
        log.exception("No pude mandar el aviso del anuncio")


# ── Al aire ──────────────────────────────────────────────────────────────────
_hilo = threading.local()
LINK_SETTLE = 5.0            # s para que el enlace recién pedido se establezca (como engine.LINK_SETTLE)
LINK_MAX = 10.0              # s más que se espera si todavía no se establece
CEDE = "Empezó un evento: le cedió el turno"
ENLACE_ESPERA = 120          # s que se espera canal libre después de conectar (el otro nodo puede estar ocupado)


class Emisor:
    """Una sola cola: los anuncios salen uno tras otro, cuando el canal está libre."""

    def __init__(self):
        self.cola = []                 # [(id, motivo, destino)]; destino None = el del anuncio
                                       # id puede ser un dict: un audio de la biblioteca (encolar_audio)
        self.lock = threading.Lock()
        self.evento = threading.Event()
        self.actual = None             # {"id", "nombre", "estado": esperando|al_aire, "desde"}
        self.hilo = None

    def start(self):
        if not self.hilo:
            self.hilo = threading.Thread(target=self._loop, daemon=True, name="hamna-anuncios")
            self.hilo.start()

    def encolar(self, aid, motivo="programado", destino=None):
        with self.lock:
            if any(x[0] == aid for x in self.cola) or (self.actual and self.actual["id"] == aid):
                return False
            self.cola.append((aid, motivo, destino))
        self.evento.set()
        return True

    def encolar_audio(self, item, motivo, destino):
        """Un audio que no es anuncio (biblioteca): {clave, nombre, wav | texto, voz}. Va al final de la cola."""
        with self.lock:
            if any(isinstance(x[0], dict) and x[0]["clave"] == item["clave"] for x in self.cola) or \
                    (self.actual and self.actual.get("clave") == item["clave"]):
                return False
            self.cola.append((item, motivo, destino))
        self.evento.set()
        return True

    def estado(self):
        with self.lock:
            return {"actual": dict(self.actual) if self.actual else None,
                    "en_cola": [x[0] for x in self.cola if not isinstance(x[0], dict)],
                    "otros_en_cola": [x[0]["nombre"] for x in self.cola if isinstance(x[0], dict)]}

    def al_aire(self):
        with self.lock:
            return bool(self.actual and self.actual.get("estado") == "al_aire")

    def ocupado(self):
        """Al aire, conectando a otro nodo o con una conexión temporal por deshacer."""
        with self.lock:
            return bool(self.actual and (self.actual.get("estado") in ("al_aire", "conectando") or links.hay_temporal()))

    def esperar_fin(self, maximo=MAX_SEG_RANGO[1] + 15):
        """Para quien va a transmitir otra cosa: espera a que termine el anuncio en curso y a que deshaga su conexión
        temporal. Si el anuncio todavía no habla (o está entre dos tramos), es él quien cede el turno (_enlazar)."""
        fin = time.time() + maximo
        while self.ocupado() and time.time() < fin:
            time.sleep(0.5)

    def _recuperar(self):
        """Al arrancar: la conexión temporal que quedó si HAMNA se reinició a medio anuncio."""
        a = {"id": 0, "nombre": "🔗 Conexión temporal"}
        try:
            hizo = links.recuperar_temporal(settings.load(), "Anuncio")
            if hizo:
                _anotar(a, "ok", "HAMNA se reinició a medio anuncio: " + hizo)
        except Exception as ex:
            log.warning("Conexión temporal de antes de reiniciar: %s", ex)
            try:
                _anotar(a, "error", "HAMNA se reinició a medio anuncio. Revisa si quedó conectado {}".format(ex))
            except Exception:
                log.exception("Al anotar la conexión temporal")

    def _loop(self):
        self._recuperar()
        while True:
            self.evento.wait(5)
            self.evento.clear()
            while True:
                with self.lock:
                    if not self.cola:
                        break
                    aid, motivo, destino = self.cola.pop(0)
                    otro = aid if isinstance(aid, dict) else None
                    # Ya cuenta como «en curso»: que no se pueda encolar otra vez mientras arranca
                    self.actual = {"id": 0 if otro else aid, "nombre": otro["nombre"] if otro else "", "estado": "esperando",
                                   "desde": time.time(), "motivo": motivo, "clave": otro["clave"] if otro else None}
                _hilo.nota = ""
                try:
                    if otro:
                        self._audio(otro, motivo, destino)
                    else:
                        self._uno(aid, motivo, destino)
                except Exception as e:
                    log.exception("Anuncio %s", aid)
                    try:
                        _anotar({"id": 0, "nombre": otro["nombre"]} if otro else uno(aid), "error", str(e))
                    except Exception:
                        pass
                finally:
                    self._soltar()
                    _hilo.nota = ""
                    with self.lock:
                        self.actual = None

    def _enlazar(self, e, destino, be, cfg, nombre):
        """Ya con el canal libre: la conexión temporal del anuncio o del aviso, si tiene y si sale por la red
        (por «solo RF» no tiene caso conectar). Devuelve "" si puede salir, o por qué no: después de conectar el
        canal no se liberó, o empezó un evento (que está esperando a que esto termine: esperar_fin)."""
        if not e or destino != "red":
            return ""
        from .engine import engine
        with self.lock:
            self.actual.update(estado="conectando")     # primero: desde aquí un evento que empieza espera
        if engine.busy():
            return CEDE
        try:
            hecho, nota = links.conectar_temporal(e, cfg, "Anuncio")
        except Exception as ex:
            log.warning("«%s»: no pude conectar a %s: %s", nombre, links.enlace_texto(e), ex)
            _hilo.nota = " · ⚠ no pude conectar a {}: {}".format(links.enlace_texto(e), str(ex)[:80])
            hecho = False        # sale igual, por donde ya esté enlazado
        else:
            _hilo.nota = " · 🔗 " + nota
        if not hecho:
            with self.lock:
                self.actual.update(estado="esperando")
            return ""
        desde, est = time.time(), None
        while True:
            if engine.busy():
                return CEDE
            pasado = time.time() - desde
            if pasado >= LINK_SETTLE:
                est = links.establecido(e, cfg)
                if est is not False or pasado >= LINK_SETTLE + LINK_MAX:
                    break
            time.sleep(min(1.0, max(0.1, LINK_SETTLE - pasado)))
        if est is False:
            _hilo.nota = " · ⚠ pedí conectar a {}, pero el enlace no se estableció".format(links.enlace_texto(e))
        elif est is None:
            _hilo.nota = " · ⚠ pedí conectar a {}, pero no pude comprobar el enlace".format(links.enlace_texto(e))
        log.info("«%s»: pidió conectar a %s (establecido: %s)", nombre, links.enlace_texto(e), est)
        if self._esperar_libre(be, cfg, ENLACE_ESPERA, ceder=True):
            return ""
        return CEDE if engine.busy() else "Después de conectar, el canal siguió ocupado {} min".format(ENLACE_ESPERA // 60)

    def _soltar(self):
        """Al terminar: deshace la conexión temporal. Si no se puede, queda en la bitácora (y avisa por Telegram)."""
        if not links.hay_temporal():
            return
        with self.lock:
            nombre = (self.actual or {}).get("nombre") or ""
        _hilo.nota = ""
        try:
            hizo = links.soltar_temporal(settings.load(), "Anuncio")
            if hizo:
                log.info("«%s»: al terminar, %s", nombre, hizo)
        except Exception as ex:
            log.warning("«%s»: no pude desconectar al terminar: %s", nombre, ex)
            try:
                _anotar({"id": 0, "nombre": "🔗 " + nombre}, "error",
                        "No pude desconectar al terminar. Revisa si quedó conectado {}".format(ex))
            except Exception:
                log.exception("Al anotar que no se pudo desconectar")

    def _uno(self, aid, motivo, destino=None):
        try:
            a = uno(aid)
        except ValueError:
            return
        if a["reintento"]:              # este intento ya lo atiende; si vuelve a fallar se anota otro
            db.execute("UPDATE anuncios SET reintento='' WHERE id=?", (aid,))
        destino = destino if destino in ("local", "red") else a["destino"]
        cfg = settings.load()
        if cfg.get("sin_rf"):
            destino = "red"                 # sin radio propio, «solo RF» no se oiría en ningún lado
        be = _backend(cfg, destino)
        if be.name == "asl" and not be.node:
            _anotar(a, "error", "Falta el número de nodo (Ajustes → Nodo)")
            return
        with self.lock:
            self.actual = {"id": aid, "nombre": a["nombre"], "estado": "esperando", "desde": time.time(), "motivo": motivo,
                           "destino": destino}
        if not self._esperar_libre(be, cfg):
            log.info("Anuncio «%s» saltado: el canal no se liberó en %d min", a["nombre"], ESPERA_MAX // 60)
            _anotar(a, "saltado", "El canal estuvo ocupado {} min".format(ESPERA_MAX // 60))
            return
        if motivo in ("programado", "reintento"):
            from . import pausas
            pz = pausas.activa("anuncios")
            if pz:
                log.info("Anuncio «%s» saltado: empezó la pausa «%s»", a["nombre"], pz["nombre"])
                _anotar(a, "saltado", "En pausa: «{}»".format(pz["nombre"]))
                return
        mal = self._enlazar(a.get("enlace"), destino, be, cfg, a["nombre"])
        if mal:
            _anotar(a, "saltado", mal)
            return
        if a["tipo"] == "url":
            return self._url(a, cfg, be, destino, motivo)
        wav, temporal, aviso = ruta(a), None, ""
        if a["tipo"] == "tts" and _tiene_variables(a["texto"]):
            temporal = paths.tmp_dir() / "an_aire_{}.wav".format(uuid.uuid4().hex[:8])
            try:
                _dur, aviso = sintetizar_voz(a["texto"], cfg, a.get("voz"), temporal)
                wav = temporal
            except Exception as e:
                log.warning("No pude generar la voz al momento (%s); sale el audio guardado", e)
                paths.rm(temporal)
                temporal = None
        if not wav or not wav.is_file():
            _anotar(a, "error", "Falta el audio del anuncio; edítalo y guárdalo otra vez")
            return
        lead = None
        try:
            # dentro del try: si el WAV viniera dañado, el temporal se borra igual
            wav, dur, lead = con_silencio(wav, cfg)
            with self.lock:
                self.actual.update(estado="al_aire", desde=time.time(), dur=dur)
            log.info("Anuncio «%s» al aire (%s, %.1f s, %s)", a["nombre"], be.name, dur, motivo)
            be.play(str(wav), dur, lambda: False)
            _anotar(a, "ok", _antes_de(a, motivo) +
                    ("nodo y enlaces" if destino == "red" else "solo este nodo") + (" · " + aviso if aviso else ""))
        finally:
            for f in (temporal, lead):
                if f:
                    # Asterisk ya lo leyó; se borra un poco después por si va retrasado
                    threading.Timer(30, paths.rm, (f,)).start()

    def _url(self, a, cfg, be, destino, motivo):
        """Ya con el canal libre: baja el texto, lo hace voz y lo transmite en uno o varios tramos.
        Entre tramos espera a que el nodo suelte el PTT y el canal quede libre (así el TOT vuelve a empezar)."""
        texto, nota, estado = _texto_url(a, cfg)
        if estado == "vacio":
            log.info("Anuncio «%s»: %s", a["nombre"], nota)
            _anotar(a, "vacio", nota)
            return
        if estado == "error":
            _fallo(a, nota, destino, motivo, cfg)
            return
        try:
            # el silencio del principio cuenta para el TOT: cada tramo cabe con todo y él
            partes, aviso = tramos(texto, cfg, a.get("voz"), max_seg(cfg))
        except Exception as e:
            _fallo(a, "No pude generar la voz: {}".format(e), destino, motivo, cfg)
            return
        leads = []
        try:
            for i, (wav, dur) in enumerate(partes):
                wav, dur, lead = con_silencio(wav, cfg)
                if lead:
                    leads.append(lead)
                if i and not self._esperar_libre(be, cfg, ceder=links.hay_temporal()):
                    _anotar(a, "saltado", "Salieron {} de {} tramos: el canal se ocupó".format(i, len(partes)))
                    return
                with self.lock:
                    self.actual.update(estado="al_aire", desde=time.time(), dur=dur,
                                       tramo="{}/{}".format(i + 1, len(partes)) if len(partes) > 1 else "")
                log.info("Anuncio «%s» al aire (%s, tramo %d/%d, %.1f s, %s)", a["nombre"], be.name, i + 1, len(partes), dur, motivo)
                be.play(str(wav), dur, lambda: False)
                if i + 1 < len(partes):
                    with self.lock:
                        self.actual.update(estado="esperando")
            _anotar(a, "ok", _antes_de(a, motivo) +
                    ("nodo y enlaces" if destino == "red" else "solo este nodo") + " · " + nota +
                    (" · {} tramos".format(len(partes)) if len(partes) > 1 else "") + (" · " + aviso if aviso else ""))
        except Exception as e:
            _anotar(a, "error", str(e)[:250])
        finally:
            for wav in [w for w, _d in partes] + leads:
                threading.Timer(30, paths.rm, (wav,)).start()

    def _audio(self, it, motivo, destino):
        """Un audio de la biblioteca: ya hecho (wav) o un texto con variables que se dice al momento.
        Con it["tramos"], un texto largo sale en tramos que caben en el TOT (la fuente de avisos).
        it["al_aire"], si viene, se llama cuando el audio salió completo."""
        a = {"id": 0, "nombre": it["nombre"]}
        cfg = settings.load()
        if cfg.get("sin_rf"):
            destino = "red"
        be = _backend(cfg, destino)
        if be.name == "asl" and not be.node:
            _anotar(a, "error", "Falta el número de nodo (Ajustes → Nodo)")
            return
        with self.lock:
            self.actual.update(nombre=it["nombre"], destino=destino)
        if not self._esperar_libre(be, cfg):
            _anotar(a, "saltado", "El canal estuvo ocupado {} min".format(ESPERA_MAX // 60))
            return
        mal = self._enlazar(it.get("enlace"), destino, be, cfg, it["nombre"])
        if mal:
            _anotar(a, "saltado", mal)
            return
        if it.get("tramos") and it.get("texto"):
            return self._audio_tramos(it, a, cfg, be, destino, motivo)
        wav, aviso = paths.tmp_dir() / "bib_aire_{}.wav".format(uuid.uuid4().hex[:8]), ""
        try:
            if it.get("wav"):
                shutil.copyfile(it["wav"], str(wav))
            else:
                _dur, aviso = sintetizar_voz(it["texto"], cfg, it.get("voz"), wav)
        except Exception as e:
            paths.rm(wav)
            _anotar(a, "error", "No pude preparar el audio: {}".format(e))
            return
        lead = None
        try:
            aire, dur, lead = con_silencio(wav, cfg)
            with self.lock:
                self.actual.update(estado="al_aire", desde=time.time(), dur=dur)
            log.info("«%s» al aire (%s, %.1f s, %s)", it["nombre"], be.name, dur, motivo)
            be.play(str(aire), dur, lambda: False)
            _anotar(a, "ok", motivo + " · " + ("nodo y enlaces" if destino == "red" else "solo este nodo") +
                    (" · " + aviso if aviso else ""))
            _ya_salio(it)
        finally:
            for f in (wav, lead):
                if f:
                    threading.Timer(30, paths.rm, (f,)).start()

    def _audio_tramos(self, it, a, cfg, be, destino, motivo):
        """Ya con el canal libre: el texto en tramos de hasta anuncio_max_seg, como _url.
        Entre tramos espera a que el nodo suelte el PTT y el canal quede libre (así el TOT vuelve a empezar)."""
        try:
            # el silencio del principio (retardo del PTT) cuenta para el TOT: cada tramo cabe con todo y él
            partes, aviso = tramos(it["texto"], cfg, it.get("voz"), max_seg(cfg))
        except Exception as e:
            _anotar(a, "error", "No pude generar la voz: {}".format(e))
            return
        leads = []
        try:
            for i, (wav, dur) in enumerate(partes):
                wav, dur, lead = con_silencio(wav, cfg)
                if lead:
                    leads.append(lead)
                if i and not self._esperar_libre(be, cfg, ceder=links.hay_temporal()):
                    _anotar(a, "saltado", "Salieron {} de {} tramos: el canal se ocupó".format(i, len(partes)))
                    return
                with self.lock:
                    self.actual.update(estado="al_aire", desde=time.time(), dur=dur,
                                       tramo="{}/{}".format(i + 1, len(partes)) if len(partes) > 1 else "")
                log.info("«%s» al aire (%s, tramo %d/%d, %.1f s, %s)", it["nombre"], be.name, i + 1, len(partes), dur, motivo)
                be.play(str(wav), dur, lambda: False)
                if i + 1 < len(partes):
                    with self.lock:
                        self.actual.update(estado="esperando")
            _anotar(a, "ok", motivo + " · " + ("nodo y enlaces" if destino == "red" else "solo este nodo") +
                    (" · {} tramos".format(len(partes)) if len(partes) > 1 else "") + (" · " + aviso if aviso else ""))
            _ya_salio(it)
        finally:
            for wav in [w for w, _d in partes] + leads:
                threading.Timer(30, paths.rm, (wav,)).start()

    def _esperar_libre(self, be, cfg, maximo=ESPERA_MAX, ceder=False):
        """ceder: hay una conexión temporal. Si empieza un evento no tiene caso esperar (él espera a que se deshaga)."""
        from .engine import engine
        fin = time.time() + maximo
        quieto = 0
        while time.time() < fin:
            if ceder and engine.busy():
                return False
            if canal_libre(be, cfg):
                quieto += 1
                if quieto >= SILENCIO:
                    return True
            else:
                quieto = 0
            time.sleep(1)
        return False


def _ya_salio(it):
    """Avisa a quien encoló el audio (la fuente de avisos) que ya salió al aire."""
    f = it.get("al_aire")
    if f:
        try:
            f()
        except Exception:
            log.exception("Al avisar que «%s» salió al aire", it.get("nombre"))


def _backend(cfg, destino):
    """El backend de los eventos, con el destino del anuncio: solo el radio local o también la red."""
    red = destino == "red"
    return backends.make(dict(cfg, asl_mode="playback" if red else "localplay", irlp_mode="red" if red else "local"))


def canal_libre(be, cfg):
    from .engine import engine
    if engine.busy():                       # HAMNA transmitiendo un evento
        return False
    if be.name == "irlp":
        try:
            st = sessions.irlp_status(cfg)
        except Exception:
            return False
        return not st.get("cos") and not st.get("ptt")
    if be.name != "asl":
        return True                         # simulado
    try:
        out = sessions._rx("rpt xnode {}".format(be.node), timeout=6)
    except Exception:
        return False
    if "RPT_" not in out:
        return False
    _e, _r, v = sessions.parse_xnode(out)
    if v.get("RPT_RXKEYED") == "1" or v.get("RPT_TXKEYED") == "1":
        return False
    # Alguien hablando por un enlace: RPT_ALINKS=2,59624TK,…  (K = transmitiendo)
    return not any(re.match(r"^\w+[TRCM]K$", x.strip()) for x in (v.get("RPT_ALINKS") or "").split(",")[1:])


emisor = Emisor()


# ── Programador (lo llama scheduler.loop cada pocos segundos) ────────────────
def tick(now=None):
    t = (now or dt.datetime.now()).replace(second=0, microsecond=0)
    clave = _fmt(t)
    for a in lista():
        if a["ultima_clave"] == clave:
            continue
        destino = turno(a, t)
        if not destino:
            _reintentar(a, t)
            continue
        db.execute("UPDATE anuncios SET ultima_clave=? WHERE id=?", (clave, a["id"]))
        from . import pausas
        pz = pausas.activa("anuncios", t)
        if pz:
            log.info("Anuncio «%s» saltado: en pausa «%s»", a["nombre"], pz["nombre"])
            _anotar(a, "saltado", "En pausa: «{}»".format(pz["nombre"]))
            continue
        emisor.start()
        emisor.encolar(a["id"], "programado", destino)
        log.info("Toca el anuncio «%s» (%s)", a["nombre"], clave)


def resumen():
    """Lo que necesita la página: anuncios con su próximo turno, el siguiente, la cola y la bitácora."""
    ahora = _ahora()
    out = []
    eventos = _eventos_resumen()
    nombres = {e["id"]: e["nombre"] for e in eventos or []}
    for a in lista():
        p, red = proximo_turno(a, ahora)
        a["proximo"] = _fmt(p) if p else ""
        a["proximo_red"] = bool(red)
        if a["modo"] == "evento":
            a["evento_nombre"] = nombres.get(a["evento_id"], "")
        out.append(a)
    sig = min((a for a in out if a["proximo"]), key=lambda a: a["proximo"], default=None)
    cfg = settings.load()
    eng = cfg.get("tts_engine") or "azure"
    return {"anuncios": out, "siguiente": {"id": sig["id"], "nombre": sig["nombre"], "cuando": sig["proximo"], "red": sig["proximo_red"]} if sig else None,
            "eventos": eventos,
            "emisor": emisor.estado(), "bitacora": bitacora(30), "max_seg": max_seg(cfg), "max_chars": max_chars(cfg),
            "max_seg_rango": MAX_SEG_RANGO, "max_chars_rango": MAX_CHARS_RANGO, "tot_s": tot_nodo(cfg),
            "espera_min": ESPERA_MAX // 60,
            "voz": {"motor": eng, "nombre": tts.NOMBRES.get(eng, eng), "lista": tts.configurado(eng, cfg),
                    "ajustes": {k: cfg.get(k) for k in VOZ_KEYS},
                    "variables": [v for v in tts.VARIABLES if v[0] in VARS]},
            "pronuncia": cfg.get("pron_dict") or [],
            "asl": True, "ahora": _fmt(ahora)}


def rehacer_voces(terminos, cfg=None):
    """El diccionario cambió: vuelve a generar la voz guardada de los anuncios que usan esos términos."""
    from . import pronuncia
    cfg = cfg or settings.load()
    n = 0
    for a in lista():
        if a["tipo"] != "tts" or not pronuncia.toca(a["texto"], terminos):
            continue
        try:
            nombre, dur = _voz(a["texto"], cfg, a.get("voz"))
        except Exception as e:
            log.warning("No pude rehacer la voz del anuncio «%s»: %s", a["nombre"], e)
            continue
        db.execute("UPDATE anuncios SET archivo=?, duracion=? WHERE id=?", (nombre, dur, a["id"]))
        if a["archivo"]:
            paths.rm(carpeta() / a["archivo"])
        n += 1
    return n


def usan(terminos):
    from . import pronuncia
    return [a["nombre"] for a in lista() if a["tipo"] == "tts" and pronuncia.toca(a["texto"], terminos)]
