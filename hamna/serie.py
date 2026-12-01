"""
HAMNA Web — importar y exportar una serie completa (issue #5).

Una serie es un evento con sus secciones en un solo archivo:

  serie.zip
    serie.json       el evento y sus secciones, en orden
    audios/…         el audio de cada sección (opcional en las de voz)

  {"hamna_serie": 1,
   "evento": {"nombre": "Aprende · Módulo 1", "tipo": "Curso", "voces": ["es-MX-JorgeNeural"]},
   "secciones": [
     {"nombre": "1.1 ¿Qué es la radioafición?", "tipo": "TTS", "texto": "…",
      "voz": {"azure_voice": "es-MX-DaliaNeural"}, "archivo": "audios/01.mp3"},
     {"nombre": "Cortinilla", "tipo": "Sonido", "archivo": "audios/02.wav", "contabilizable": false}]}

También vale un .json suelto (sin audios): las secciones de voz se generan aquí y las de audio
solo pueden reutilizar una sección que ya exista con ese nombre.

Importar es en dos pasos: «revisar» guarda el archivo y dice qué va a crear (y qué ya existe con
ese nombre), sin tocar nada; «importar» lo hace en segundo plano y la página consulta el avance.
Exportar arma el mismo formato desde un evento, para pasar una serie de un nodo a otro.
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
import zipfile
import zlib
from pathlib import Path

from . import VERSION, anuncios, audio, db, paths, turnos
from .web import UploadedFile

log = logging.getLogger("hamna.serie")

FORMATO = 1
MAX_SECCIONES = 300
MAX_TEXTO = 20000                  # caracteres por sección de voz
MAX_AUDIO = 300 * 2**20            # por archivo dentro del ZIP
MAX_TOTAL = 2 * 2**30              # todo lo que se saca del ZIP
TIPOS = ("TTS", "Audio", "Sonido")
JOB_TTL = 6 * 3600
FECHA_MIN = 315532800 + 86400      # 2 de enero de 1980: en cualquier zona horaria ya es 1980

_jobs = {}
_lock = threading.Lock()


# ── Leer y validar ────────────────────────────────────────────────────────────
def _limpio(x, n):
    return re.sub(r"\s+", " ", str(x or "")).strip()[:n]


def _archivo(token):
    if not re.match(r"^[0-9a-f]{16}$", str(token or "")):
        raise ValueError("Ese archivo ya no está; vuelve a elegirlo")
    for ext in (".zip", ".json"):
        p = paths.tmp_dir() / "serie_{}{}".format(token, ext)
        if p.is_file():
            return p
    raise ValueError("Ese archivo ya no está; vuelve a elegirlo")


def leer(p):
    """(datos validados, nombres de los audios que trae el ZIP). Lanza ValueError con algo que se entienda."""
    p = Path(p)
    audios = set()
    try:
        if zipfile.is_zipfile(str(p)):
            with zipfile.ZipFile(str(p)) as z:
                nombres = {i.filename: i for i in z.infolist() if not i.filename.endswith("/")}   # is_dir() es de Python 3.6
                cual = "serie.json" if "serie.json" in nombres else next(
                    (n for n in nombres if n.endswith(".json") and "/" not in n), None)
                if not cual:
                    raise ValueError("El ZIP no trae serie.json")
                if nombres[cual].file_size > 20 * 2**20:
                    raise ValueError("serie.json es demasiado grande")
                if nombres[cual].flag_bits & 1:
                    raise ValueError("El ZIP tiene contraseña; guárdalo sin ella")
                crudo = z.read(cual)
                audios = {n for n, i in nombres.items() if n != cual and i.file_size <= MAX_AUDIO}
        else:
            if p.stat().st_size > 20 * 2**20:
                raise ValueError("El archivo es demasiado grande para ser un .json")
            crudo = p.read_bytes()
        d = json.loads(crudo.decode("utf-8-sig"))
    except (zipfile.BadZipFile, UnicodeDecodeError, json.JSONDecodeError, zlib.error, EOFError,
            NotImplementedError, RecursionError):
        raise ValueError("No es una serie de HAMNA (un .zip con serie.json, o un .json)")
    return validar(d), audios


def validar(d):
    if not isinstance(d, dict) or not isinstance(d.get("secciones"), list):
        raise ValueError("No es una serie de HAMNA: falta la lista «secciones»")
    try:
        version = int(d.get("hamna_serie") or FORMATO)
    except (TypeError, ValueError, OverflowError):
        raise ValueError("No es una serie de HAMNA: «hamna_serie» debe ser un número")
    if version > FORMATO:
        raise ValueError("Esta serie es de una versión de HAMNA más nueva; actualiza este nodo")
    if not d["secciones"]:
        raise ValueError("La serie no tiene secciones")
    if len(d["secciones"]) > MAX_SECCIONES:
        raise ValueError("Máximo {} secciones por serie".format(MAX_SECCIONES))
    ev = d.get("evento") if isinstance(d.get("evento"), dict) else {}
    out = {"evento": {"nombre": _limpio(ev.get("nombre"), 120), "tipo": _limpio(ev.get("tipo"), 60),
                      "voces": []}, "secciones": []}
    try:
        out["evento"]["voces"] = turnos.limpiar(ev.get("voces") or [])
    except ValueError as e:
        out["evento"]["aviso"] = "Voces por turno: {}".format(e)
    for i, s in enumerate(d["secciones"], 1):
        s = s if isinstance(s, dict) else {}
        x = {"n": i, "nombre": _limpio(s.get("nombre"), 120), "tipo": str(s.get("tipo") or "").strip(),
             "texto": str(s.get("texto") or s.get("texto_tts") or "").strip()[:MAX_TEXTO],
             "titulo": _limpio(s.get("titulo"), 200), "descripcion": _limpio(s.get("descripcion"), 500),
             "archivo": str(s.get("archivo") or "").strip(), "url": str(s.get("url") or "").strip(),
             "url_falla": "saltar" if s.get("url_falla") == "saltar" else "respaldo",
             "regenerar_antes": bool(s.get("regenerar_antes")), "renovar": bool(s.get("renovar")),
             "contabilizable": s.get("contabilizable", True) is not False, "voz": {}, "error": ""}
        if not x["tipo"]:
            x["tipo"] = "TTS" if x["texto"] and not x["archivo"] else "Audio"
        tipo = {t.lower(): t for t in TIPOS}.get(x["tipo"].lower())
        if not x["nombre"]:
            x["error"] = "Le falta el nombre"
        elif not tipo:
            x["error"] = "Tipo «{}» desconocido (TTS, Audio o Sonido)".format(x["tipo"][:20])
        else:
            x["tipo"] = tipo
            try:
                x["voz"] = anuncios.voz_limpia(s.get("voz") or {}) if tipo == "TTS" else {}
            except ValueError as e:
                x["error"] = str(e)
            except OverflowError:              # Infinity en el JSON
                x["error"] = "Velocidad o tono inválidos"
        out["secciones"].append(x)
    return out


def _tiene_audio(x, audios):
    return bool(x["archivo"]) and x["archivo"] in audios


def plan(datos, audios, es_admin):
    """Lo que haría importar, sin tocar nada. Para cada sección: «nueva», «existe» (hay una con ese
    nombre: se puede usar la de aquí o crear otra) o «error»."""
    existentes = {}
    for s in db.get_secciones():
        existentes.setdefault(s["nombre"].strip().lower(), s)
    evs = {e["nombre"].strip().lower(): e for e in db.get_eventos()}
    formatos = audio.formats()
    filas = []
    for x in datos["secciones"]:
        f = {"n": x["n"], "nombre": x["nombre"], "tipo": x["tipo"], "error": x["error"], "nota": ""}
        ya = existentes.get(x["nombre"].lower()) if x["nombre"] else None
        f["existe"] = {"id": ya["id"], "tipo": ya["tipo"]} if ya else None
        trae = _tiene_audio(x, audios)
        if not f["error"]:
            if x["archivo"] and not trae:
                f["nota"] = "El archivo no trae «{}»".format(x["archivo"][:60])
            if trae and Path(x["archivo"]).suffix.lower() not in formatos:
                f["error"] = "Formato {} no soportado en este nodo".format(Path(x["archivo"]).suffix or "sin extensión")
            elif x["tipo"] == "TTS":
                url = x["url"] and es_admin
                if not x["texto"] and not url and not trae:
                    f["error"] = "Le falta el texto"
                f["como"] = "archivo" if trae else "generar"
                if x["url"] and not es_admin:
                    f["nota"] = "Trae una dirección para el texto: solo un administrador la puede importar; se usa el texto"
            elif not trae:
                f["error"] = "" if ya else "Le falta el audio"
                f["como"] = "existente"
            else:
                f["como"] = "archivo"
        if f["error"]:
            f["como"] = ""
        filas.append(f)
    ev = datos["evento"]
    return {"evento": {"nombre": ev["nombre"], "tipo": ev["tipo"], "voces": ev["voces"], "aviso": ev.get("aviso", ""),
                       "existe": (evs.get(ev["nombre"].lower()) or {}).get("id") if ev["nombre"] else None},
            "secciones": filas, "total": len(filas), "con_error": sum(1 for f in filas if f["error"]),
            "existen": sum(1 for f in filas if f["existe"] and not f["error"]),
            "audios": sum(1 for x in datos["secciones"] if _tiene_audio(x, audios))}


def revisar(up, es_admin):
    """Guarda el archivo subido en tmp/ y devuelve {token, plan}."""
    ext = Path(up.filename or "").suffix.lower()
    if ext not in (".zip", ".json"):
        raise ValueError("Elige un .zip (serie con audios) o un .json")
    token = uuid.uuid4().hex[:16]
    dest = paths.tmp_dir() / "serie_{}{}".format(token, ext)
    shutil.move(up.path, str(dest))
    up.path = None
    try:
        datos, audios = leer(dest)
    except Exception:
        paths.rm(dest)
        raise
    return {"token": token, "archivo": up.filename, "plan": plan(datos, audios, es_admin)}


# ── Importar (en segundo plano) ───────────────────────────────────────────────
def _limpiar_jobs():
    ahora = time.time()
    for k in [k for k, j in _jobs.items() if ahora - j["t"] > JOB_TTL]:
        _jobs.pop(k, None)


def estado(jid):
    with _lock:
        j = _jobs.get(jid)
        if not j:
            raise ValueError("Esa importación ya no está")
        return {k: v for k, v in j.items() if k != "t"}


def importar(token, opciones, usuario, es_admin, hooks):
    """opciones: {evento: {crear: bool, nombre}, existentes: "usar" | "nuevas"}.
    hooks: funciones de app.py (audio, voz, preparar), para no importar app aquí."""
    p = _archivo(token)
    datos, audios = leer(p)
    pl = plan(datos, audios, es_admin)
    ev_op = opciones.get("evento") if isinstance(opciones.get("evento"), dict) else {}
    crear = bool(ev_op.get("crear"))
    nombre_ev = _limpio(ev_op.get("nombre") or datos["evento"]["nombre"], 120)
    if crear and not nombre_ev:
        raise ValueError("Ponle nombre al evento")
    usar = opciones.get("existentes") != "nuevas"
    jid = "s" + uuid.uuid4().hex[:12]         # con letra: el router convierte en número lo que solo trae dígitos
    with _lock:
        _limpiar_jobs()
        _jobs[jid] = {"estado": "trabajando", "paso": 0, "total": len(datos["secciones"]), "mensaje": "Empezando…",
                      "creadas": 0, "usadas": 0, "errores": [], "evento_id": None, "t": time.time()}

    def avance(**kw):
        with _lock:
            _jobs[jid].update(kw)

    def trabajo():
        try:
            _importar(p, datos, audios, pl, crear, nombre_ev, usar, usuario, es_admin, hooks, avance)
        except Exception as e:
            log.exception("Importar serie")
            avance(estado="error", mensaje=str(e)[:300])
        finally:
            paths.rm(p)
    threading.Thread(target=trabajo, daemon=True, name="serie-" + jid).start()
    return jid


def _sacar(z, nombre, total):
    """Saca un audio del ZIP a tmp/ sin confiar en la ruta que trae. Devuelve (UploadedFile, bytes)."""
    info = z.getinfo(nombre)
    if info.file_size > MAX_AUDIO or total + info.file_size > MAX_TOTAL:
        raise ValueError("El audio es demasiado grande")
    ext = Path(nombre).suffix.lower()
    dest = paths.tmp_dir() / "serie_a_{}{}".format(uuid.uuid4().hex[:8], ext)
    with z.open(info) as src, open(str(dest), "wb") as out:
        shutil.copyfileobj(src, out, 1 << 20)
    return UploadedFile(Path(nombre).name, str(dest)), info.file_size


def _importar(p, datos, audios, pl, crear, nombre_ev, usar, usuario, es_admin, hooks, avance):
    eid = None
    if crear:
        tipo_id = None
        if datos["evento"]["tipo"]:
            tipo_id = next((t["id"] for t in db.get_eventos_types()
                            if t["nombre"].strip().lower() == datos["evento"]["tipo"].lower()), None)
        eid = db.insert_evento(nombre_ev, tipo_id, None)
        if datos["evento"]["voces"]:
            db.set_voces_turno(eid, json.dumps(datos["evento"]["voces"]))
        avance(evento_id=eid)
    z = zipfile.ZipFile(str(p)) if zipfile.is_zipfile(str(p)) else None
    nuevas_tts, reusadas, total, errores, creadas, usadas = [], [], 0, [], 0, 0
    try:
        for x, f in zip(datos["secciones"], pl["secciones"]):
            avance(paso=x["n"] - 1, mensaje="{} de {}: {}".format(x["n"], len(datos["secciones"]), x["nombre"]))
            if f["error"]:
                errores.append("{}. {}: {}".format(x["n"], x["nombre"] or "(sin nombre)", f["error"]))
                continue
            trae = z is not None and _tiene_audio(x, audios)
            if f["existe"] and (usar or (x["tipo"] != "TTS" and not trae)):
                sid = f["existe"]["id"]           # la que ya existe aquí, tal cual
                usadas += 1
                reusadas.append(sid)
            else:
                sid = None
                try:
                    sid = db.insert_seccion(x["nombre"], x["tipo"], x["texto"] or None, x["regenerar_antes"],
                                            x["titulo"] or None, x["descripcion"] or None)
                    campos = {"renovar": 1 if x["renovar"] else 0}
                    if x["voz"]:
                        campos["voz"] = json.dumps(x["voz"], sort_keys=True)
                    if x["tipo"] == "TTS" and x["url"] and es_admin:
                        from . import textourl
                        campos.update(url=textourl.validar(x["url"]), url_falla=x["url_falla"])
                    db.update_seccion(sid, **campos)
                    if trae:
                        up, n = _sacar(z, x["archivo"], total)
                        total += n
                        try:
                            db.update_seccion(sid, **hooks["audio"](sid, up))
                        finally:
                            if up.path:
                                paths.rm(up.path)
                        hooks["compactar"](sid)
                    elif x["tipo"] == "TTS":
                        nuevas_tts.append(sid)
                    creadas += 1
                except Exception as e:
                    if sid:
                        db.delete_seccion(sid)
                    errores.append("{}. {}: {}".format(x["n"], x["nombre"], str(e)[:200]))
                    continue
            if eid:
                db.add_seccion_to_evento(eid, sid)
                if not x["contabilizable"]:
                    db.set_contabilizable(eid, sid, False)
            avance(creadas=creadas, usadas=usadas, errores=list(errores))
    finally:
        if z is not None:
            z.close()
    if not creadas and not usadas:
        if eid:
            db.delete_evento(eid)              # no dejar un evento vacío
        avance(estado="error", evento_id=None, mensaje="No se pudo importar ninguna sección", errores=errores)
        log.warning("%s: no se pudo importar ninguna sección de la serie (%d con error)", usuario, len(errores))
        return
    if eid and datos["evento"]["voces"]:
        # Las nuevas con audio del archivo ya vienen con su voz; las que ya existían aquí sí se rehacen
        hooks["rehacer"]([s for s in turnos.asignar(eid) if s in reusadas], eid)
    # Las de voz sin audio en el archivo se generan aquí, al final (ya con su voz por turno)
    for i, sid in enumerate(nuevas_tts, 1):
        s = db.get_seccion(sid)
        avance(mensaje="Generando la voz {} de {}: {}".format(i, len(nuevas_tts), s["nombre"] if s else sid))
        try:
            hooks["voz"](sid)
        except Exception as e:
            errores.append("{}: quedó sin audio, no pude generar la voz ({}). Ábrela en Secciones para generarla.".format(
                s["nombre"] if s else sid, str(e)[:200]))
    if eid:
        hooks["preparar"](eid)
    msg = "Listo: {} secciones nuevas".format(creadas) + (", {} ya existían".format(usadas) if usadas else "") + \
        (" · evento «{}»".format(nombre_ev) if eid else "")
    avance(estado="ok", paso=len(datos["secciones"]), mensaje=msg, creadas=creadas, usadas=usadas, errores=errores)
    log.info("%s importó una serie: %d nuevas, %d usadas, %d con error%s", usuario, creadas, usadas, len(errores),
             " · evento #{}".format(eid) if eid else "")


# ── Exportar ──────────────────────────────────────────────────────────────────
def _nombre_archivo(i, nombre, ext):
    base = re.sub(r"[^A-Za-z0-9_-]+", "_", nombre).strip("_")[:40] or "seccion"
    return "audios/{:03d}_{}{}".format(i, base, ext)


def _al_zip(z, src, nombre):
    """Agrega un audio sin comprimir (ya viene comprimido o es corto). Un ZIP no admite fechas de antes de 1980, y
    una Pi sin reloj puede tener audios de 1970: de esos va una copia con otra fecha (el original no se toca)."""
    copia = None
    try:
        if src.stat().st_mtime < FECHA_MIN:
            copia = paths.tmp_dir() / "serie_f_{}{}".format(uuid.uuid4().hex[:8], src.suffix)
            shutil.copyfile(str(src), str(copia))
            os.utime(str(copia), (FECHA_MIN, FECHA_MIN))
        z.write(str(copia or src), nombre, compress_type=zipfile.ZIP_STORED)
    finally:
        if copia:
            paths.rm(copia)


def exportar(eid, con_voz=True, es_admin=False):
    """Arma serie.zip del evento en tmp/. Devuelve (ruta, nombre para descargar).
    con_voz: también el audio de las secciones de voz (el otro nodo no necesita Azure para tenerlas)."""
    ev = db.get_evento(eid)
    if not ev:
        raise ValueError("El evento no existe")
    secs = db.get_secciones_by_evento(eid)
    if not secs:
        raise ValueError("El evento no tiene secciones")
    d = {"hamna_serie": FORMATO, "hamna": VERSION, "exportado": dt.datetime.now().strftime("%Y-%m-%d %H:%M"),
         "evento": {"nombre": ev["nombre"], "tipo": ev.get("tipo") or ""}, "secciones": []}
    if turnos.voces(ev):
        d["evento"]["voces"] = turnos.voces(ev)
    archivos = []
    for i, s in enumerate(secs, 1):
        x = {"nombre": s["nombre"], "tipo": s.get("tipo") or "Audio"}
        if x["tipo"] == "TTS":
            x["texto"] = s.get("texto_tts") or ""
            v = anuncios.voz_limpia(s.get("voz") or "") if turnos.propia(s) else {}
            if v:
                x["voz"] = v
            if s.get("url") and es_admin:
                x.update(url=s["url"], url_falla=s.get("url_falla") or "respaldo")
        for k in ("titulo", "descripcion"):
            if s.get(k):
                x[k] = s[k]
        if s.get("regenerar_antes"):
            x["regenerar_antes"] = True
        if s.get("renovar"):
            x["renovar"] = True
        if not s.get("contabilizable", 1):
            x["contabilizable"] = False
        src = paths.audios_dir() / s["ruta_archivo"] if s.get("ruta_archivo") else None
        if src and src.is_file() and (x["tipo"] != "TTS" or con_voz):
            x["archivo"] = _nombre_archivo(i, s["nombre"], src.suffix.lower())
            archivos.append((src, x["archivo"]))
        d["secciones"].append(x)
    dest = paths.tmp_dir() / "serie_exp_{}.zip".format(uuid.uuid4().hex[:8])
    with zipfile.ZipFile(str(dest), "w") as z:
        z.writestr("serie.json", json.dumps(d, ensure_ascii=False, indent=1), compress_type=zipfile.ZIP_DEFLATED)
        for src, nombre in archivos:
            _al_zip(z, src, nombre)
    nombre = (re.sub(r'[\\/:*?"<>|\r\n\t]+', " ", ev["nombre"]).strip(" .") or "serie")[:80] + ".zip"
    return dest, nombre
