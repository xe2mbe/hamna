"""
HAMNA Web — fuente de avisos (Ajustes → Voz → Fuente de avisos, y Programación → Avisos).

Un servidor publica una lista de avisos cortos, ya escritos para la voz, en JSON (contrato propuesto por XE1E,
versión 1):

  {"version": 1,
   "tipos": [{"id": "espacial", "nombre": "Clima espacial"}],   opcional: los tipos que puede mandar este servidor,
                                                        con su nombre para mostrar (hasta 20). Con él, HAMNA los
                                                        conoce desde la primera revisión, aunque no haya llegado
                                                        un aviso de cada uno
   "avisos": [{"id": "R3-2026-11-27T1405Z",            único; un aviso nuevo es un id que no se ha dicho
               "texto": "Aviso de clima espacial…",     lo que se dice (pasa por el diccionario de pronunciación)
               "vence": "2026-11-27T15:05:00Z",         UTC; pasado vence ya no sale
               "destino": "red",                        red (nodo y enlazados) | local (solo el radio); opcional.
                                                        Manda el ajuste de aquí: si está en local, todo sale local
               "tipo": "satelites",                     opcional: a-z, 0-9, _ y - (hasta 30). Cada tipo que llega se
                                                        anota y en Programación → Avisos se le puede dar su voz
               "repetir": {"veces": 2, "cada_min": 60}  opcional: cuántas veces y cada cuánto (de fábrica, una vez)
             }]}

Una lista vacía (o un 204) es lo normal: no hay nada que decir. Campos de más se ignoran.

HAMNA consulta la dirección cada `avisos_cada_min` minutos (en un hilo aparte: una dirección lenta nunca retrasa
los eventos ni los anuncios). Cada aviso que toca se manda a la cola de los anuncios (anuncios.emisor), así que
espera a que el canal quede libre y nunca interrumpe un evento. Un aviso largo se dice en tramos que caben en el
TOT (anuncios.tramos, como el texto desde una dirección). Un aviso cuenta como dicho cuando de veras salió al aire
(no al entrar a la cola): si se saltó por canal ocupado o HAMNA se reinició con él en cola, sale en la siguiente
vuelta. Lo ya dicho se guarda en avisos_estado.json, en la carpeta de datos: sobrevive un reinicio y se olvida cuando
el aviso vence.

Seguridad: la misma que el texto desde una dirección (textourl.bajar_json): solo https, sin direcciones de la red
local, los dominios permitidos de Ajustes → Voz, 10 s y 64 KB. Solo un administrador prende la fuente y pone la
dirección (Ajustes → Voz); la voz de los avisos y hasta dónde llegan los cambia un operador en Programación → Avisos
(avisos_voz, avisos_destino).
"""
import datetime as dt
import json
import logging
import os
import re
import threading
import time
import urllib.parse

from . import paths, settings, textourl

log = logging.getLogger("hamna.avisos")

CADA_MIN_RANGO = (1, 60)
VECES_MAX = 10
TEXTO_MAX = 2000
ID_MAX = 120
TIPOS_MAX = 20                      # tipos distintos que se recuerdan (los de la lista; más ya sería un error del servidor)
_TIPO_RX = re.compile(r"^[a-z0-9_-]{1,30}$")


def url_visible(url, rol):
    """La dirección de la fuente para la página: completa solo para un administrador. A los demás, solo el
    servidor: la ruta o los parámetros pueden llevar una clave (?key=…)."""
    url = str(url or "")
    if not url or rol == "admin":
        return url
    try:
        p = urllib.parse.urlsplit(url)
        return "https://" + p.hostname + (":{}".format(p.port) if p.port else "")
    except (ValueError, TypeError):         # mal escrita: no se muestra nada de ella
        return "https://…"


def tipo_limpio(v):
    """El tipo de un aviso, o "" si no trae o no es válido."""
    t = str(v or "").strip().lower()
    return t if _TIPO_RX.match(t) else ""


def tipos_conocidos(cfg):
    return [t for t in (cfg.get("avisos_tipos") or "").split(",") if tipo_limpio(t)]


def catalogo(datos):
    """El catálogo opcional «tipos» de la lista: {tipo: nombre}. Lo que no se entienda se ignora."""
    out = {}
    for x in (datos.get("tipos") if isinstance(datos, dict) and isinstance(datos.get("tipos"), list) else [])[:TIPOS_MAX]:
        if not isinstance(x, dict):
            continue
        t = tipo_limpio(x.get("id"))
        nombre = " ".join(str(x.get("nombre") or "").split())[:60]     # la página lo escapa al mostrarlo
        if t:
            out[t] = nombre or t
    return out


def nombres_tipo(cfg):
    try:
        d = json.loads(cfg.get("avisos_tipos_nombres") or "{}")
    except ValueError:
        return {}
    return {t: str(n) for t, n in d.items() if tipo_limpio(t) == t} if isinstance(d, dict) else {}


def voces_tipo(cfg):
    """{tipo: voz} de Ajustes (avisos_voces_tipo); lo que no se entienda se ignora."""
    try:
        d = json.loads(cfg.get("avisos_voces_tipo") or "{}")
    except ValueError:
        return {}
    return {t: v for t, v in d.items() if tipo_limpio(t) == t and isinstance(v, dict) and v.get("azure_voice")} \
        if isinstance(d, dict) else {}


def voz_de(a, cfg):
    """La voz con que sale un aviso: la de su tipo, si no la de los avisos, si no None (la de Ajustes)."""
    v = voces_tipo(cfg).get(a.get("tipo") or "")
    if v:
        return json.dumps(v, sort_keys=True)
    return cfg.get("avisos_voz") or None


def _anotar_tipos(buenos, cfg, cat=None):
    """Se recuerdan los tipos que llegan (los del catálogo y los de los avisos) y sus nombres, para que en
    Programación → Avisos se les pueda dar voz."""
    cat = cat or {}
    conocidos = tipos_conocidos(cfg)
    nuevos = [t for t in dict.fromkeys(list(cat) + [a["tipo"] for a in buenos if a["tipo"]]) if t not in conocidos]
    upd = {}
    if nuevos and len(conocidos) < TIPOS_MAX:
        conocidos = (conocidos + nuevos)[:TIPOS_MAX]
        upd["avisos_tipos"] = ",".join(conocidos)
        log.info("Fuente de avisos: tipos nuevos %s", ", ".join(nuevos))
    antes = nombres_tipo(cfg)
    nombres = dict(antes, **cat)
    nombres = {t: nombres[t] for t in conocidos if t in nombres}      # solo los de los tipos guardados (mismo tope)
    if nombres != antes:
        upd["avisos_tipos_nombres"] = json.dumps(nombres, ensure_ascii=False, sort_keys=True)
    if upd:
        settings.save(upd)

_lock = threading.Lock()
_lock_estado = threading.Lock()     # avisos_estado.json: lo tocan el hilo de los avisos y el de los anuncios
_info = {"ultimo": "", "resultado": "", "avisos": 0, "vigentes": 0}
_hilo = {"t": None, "ultima": 0.0}


def _ruta_estado():
    return paths.data_dir() / "avisos_estado.json"


def _cargar_estado():
    try:
        with open(str(_ruta_estado()), encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def _guardar_estado(estado):
    tmp = str(_ruta_estado()) + ".tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(estado, f, ensure_ascii=False)
        os.replace(tmp, str(_ruta_estado()))
    except OSError as e:
        log.warning("No pude guardar el estado de los avisos: %s", e)


def _entero(v, defecto, a, b):
    try:
        n = int(float(v))
    except (TypeError, ValueError):
        return defecto
    return max(a, min(b, n))


def revisar_lista(datos, cfg, ahora=None):
    """Del JSON de la fuente a la lista de avisos válidos: [{id, texto, vence (datetime UTC), destino, veces, cada_min}]
    más los que se descartaron con su motivo. No dice nada; sirve también para «Probar la fuente»."""
    ahora = ahora or dt.datetime.utcnow()
    if not isinstance(datos, dict) or not isinstance(datos.get("avisos"), list):
        raise RuntimeError("No es una fuente de avisos: falta la lista «avisos»")
    # El ajuste de aquí es el tope: el servidor puede pedir «local», pero no subir a «red» si aquí está en «local»
    solo_local = cfg.get("avisos_destino") == "local"
    buenos, malos = [], []
    for i, a in enumerate(datos["avisos"][:50], 1):
        if not isinstance(a, dict):
            malos.append({"n": i, "motivo": "no es un aviso"})
            continue
        aid = str(a.get("id") or "").strip()
        texto = textourl.limpiar(str(a.get("texto") or ""))
        vence = textourl._vence(str(a.get("vence") or ""))
        motivo = ("falta el id" if not aid else "id muy largo" if len(aid) > ID_MAX else
                  "falta el texto" if not texto else "texto muy largo" if len(texto) > TEXTO_MAX else
                  "falta «vence» o no se entiende" if vence is None else
                  "ya venció" if vence <= ahora else "")
        if motivo:
            malos.append({"n": i, "id": aid[:ID_MAX], "motivo": motivo})
            continue
        rep = a.get("repetir") if isinstance(a.get("repetir"), dict) else {}
        buenos.append({"id": aid, "texto": texto, "vence": vence, "tipo": tipo_limpio(a.get("tipo")),
                       "destino": "local" if solo_local or a.get("destino") == "local" else "red",
                       "veces": _entero(rep.get("veces"), 1, 1, VECES_MAX),
                       "cada_min": _entero(rep.get("cada_min"), 30, 1, 1440)})
    return buenos, malos


def _marcar(aid, vence):
    """El aviso ya salió al aire: una vez más."""
    with _lock_estado:
        estado = _cargar_estado()
        e = estado.get(aid) or {"veces": 0}
        estado[aid] = {"veces": e.get("veces", 0) + 1, "ultimo": time.time(), "vence": vence}
        _guardar_estado(estado)
    log.info("Fuente de avisos: «%s» al aire (%d)", aid, estado[aid]["veces"])


def _decir(a, cfg, listo):
    """Manda el aviso a la cola de los anuncios, en tramos si es largo; `listo` se llama cuando salió al aire.
    True si entró a la cola (False si ya estaba en ella)."""
    from . import anuncios
    destino = "red" if cfg.get("sin_rf") else a["destino"]
    anuncios.emisor.start()
    from . import links
    try:
        enlace = links.enlace_limpio(cfg.get("avisos_enlace") or "")
    except ValueError:
        enlace = {}
    return anuncios.emisor.encolar_audio({"clave": "aviso:" + a["id"], "nombre": "Aviso · " + a["id"][:60],
                                          "texto": a["texto"], "voz": voz_de(a, cfg), "tramos": True,
                                          "al_aire": listo, "enlace": enlace},
                                         "aviso", destino)


def revisar(cfg=None, ahora=None, decir=_decir):
    """Una vuelta: baja la lista y manda a la cola lo que toca. Devuelve cuántos avisos entraron a la cola."""
    cfg = cfg or settings.load()
    ahora = ahora or dt.datetime.utcnow()
    url = (cfg.get("avisos_url") or "").strip()
    hora = time.strftime("%Y-%m-%d %H:%M")
    try:
        datos = textourl.bajar_json(url, cfg)
    except textourl.SinContenido:
        datos = {"avisos": []}
    except Exception as e:
        log.warning("Fuente de avisos: %s", e)
        with _lock:
            _info.update(ultimo=hora, resultado="error: {}".format(e)[:200])
        return 0
    buenos, malos = revisar_lista(datos, cfg, ahora)
    _anotar_tipos(buenos, cfg, catalogo(datos))
    for m in malos:
        log.info("Fuente de avisos: descarto el aviso %s (%s)", m.get("id") or m["n"], m["motivo"])
    with _lock_estado:
        estado = _cargar_estado()
        # Se olvida lo que ya venció (con una hora de margen)
        limite = (ahora - dt.timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
        estado = {k: v for k, v in estado.items() if (v.get("vence") or "") > limite}
        _guardar_estado(estado)
    ts = time.time()
    salieron = 0
    for a in buenos:
        e = estado.get(a["id"]) or {"veces": 0, "ultimo": 0}
        if e["veces"] >= a["veces"] or (e["veces"] and ts - e["ultimo"] < a["cada_min"] * 60):
            continue
        vence = a["vence"].strftime("%Y-%m-%dT%H:%M:%SZ")
        if decir(a, cfg, lambda aid=a["id"], vence=vence: _marcar(aid, vence)):
            salieron += 1
            log.info("Fuente de avisos: «%s» a la cola (ya dicho %d de %d)", a["id"], e["veces"], a["veces"])
    with _lock:
        _info.update(ultimo=hora, avisos=salieron, vigentes=len(buenos),
                     resultado="ok · {} vigente{}{}".format(len(buenos), "" if len(buenos) == 1 else "s",
                                                           " · {} descartado{}".format(len(malos), "" if len(malos) == 1 else "s")
                                                           if malos else ""))
    return salieron


def tick(now=None):
    """Lo llama el programador cada pocos segundos: si toca, revisa la fuente en un hilo aparte."""
    cfg = settings.load()
    if not cfg.get("avisos_on") or not (cfg.get("avisos_url") or "").strip():
        return
    from . import pausas
    if pausas.activa("alertas"):         # en pausa: los avisos esperan (salen en la vuelta después de la pausa)
        return
    cada = _entero(cfg.get("avisos_cada_min"), 5, *CADA_MIN_RANGO) * 60
    t = time.time()
    if t - _hilo["ultima"] < cada or (_hilo["t"] and _hilo["t"].is_alive()):
        return
    _hilo["ultima"] = t
    _hilo["t"] = threading.Thread(target=_vuelta, args=(cfg,), daemon=True, name="hamna-avisos")
    _hilo["t"].start()


def _vuelta(cfg):
    try:
        revisar(cfg)
    except Exception:
        log.exception("Error al revisar la fuente de avisos")


def probar(url, cfg):
    """Para «Probar la fuente»: baja la lista y dice qué haría, sin decir nada al aire."""
    cfg = dict(cfg, avisos_url=url)
    try:
        datos = textourl.bajar_json(url, cfg)
    except textourl.SinContenido as e:
        return {"estado": "vacio", "nota": str(e), "avisos": [], "descartados": []}
    buenos, malos = revisar_lista(datos, cfg)
    estado = _cargar_estado()
    return {"estado": "ok", "tipos": [{"id": t, "nombre": n} for t, n in catalogo(datos).items()], "nota": "{} aviso{} vigente{}".format(len(buenos), "" if len(buenos) == 1 else "s",
                                                                  "" if len(buenos) == 1 else "s"),
            "avisos": [{"id": a["id"], "tipo": a["tipo"], "texto": a["texto"], "vence": a["vence"].strftime("%Y-%m-%d %H:%M") + " UTC",
                        "destino": a["destino"], "veces": a["veces"], "cada_min": a["cada_min"],
                        "dichos": (estado.get(a["id"]) or {}).get("veces", 0)} for a in buenos],
            "descartados": malos}


def info():
    with _lock:
        return dict(_info)


def recientes(limite=20):
    """Los últimos avisos de la fuente en la bitácora de los anuncios (salió, se saltó o falló)."""
    from . import db
    return db.rows("SELECT nombre, cuando, estado, detalle FROM anuncios_bitacora WHERE anuncio_id=0 AND nombre LIKE ? "
                   "ORDER BY id DESC LIMIT ?", ("Aviso · %", limite))

