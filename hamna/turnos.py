"""
HAMNA Web — voces por turno en un evento (issue #7).

Un evento puede tener una lista de voces de Azure («Voces por turno»). Las secciones de voz del evento que
no tienen voz propia toman la siguiente de la lista según su lugar en el evento: la primera de esas
secciones la voz 1, la segunda la voz 2… y vuelta a empezar. Las secciones de audio no gastan turno, y
la voz propia de una sección sigue mandando.

La voz que le tocó a cada sección se guarda en secciones.voz_turno (aparte de su voz propia) y su audio
se vuelve a generar con ella cuando cambia: al guardar la lista, al reordenar, agregar o quitar secciones
y al poner o quitar la voz propia de una. Si una sección está en dos eventos con voces por turno, se
queda con la del último que la acomodó.
"""
import json
import logging

from . import anuncios, db, settings

log = logging.getLogger("hamna.turnos")

MAX_VOCES = 20


def voces(ev):
    """La lista de voces (nombres de Azure) de un evento."""
    try:
        v = json.loads((ev or {}).get("voces_turno") or "[]")
    except ValueError:
        return []
    return [str(x) for x in v if isinstance(x, str) and x.strip()] if isinstance(v, list) else []


def limpiar(lista):
    """Valida la lista que llega de la página. Lanza ValueError."""
    if not isinstance(lista, list):
        raise ValueError("Las voces van en una lista")
    out = []
    for n in lista:
        v = anuncios.voz_limpia({"azure_voice": str(n or "").strip()})
        if v:
            out.append(v["azure_voice"])
    if len(out) > MAX_VOCES:
        raise ValueError("Máximo {} voces por turno".format(MAX_VOCES))
    return out


def _voz(nombre, cfg):
    """La voz completa de un turno: el nombre, con el estilo general y la velocidad y el tono de Ajustes."""
    try:
        rate, pitch = int(float(cfg.get("azure_rate") or 100)), int(float(cfg.get("azure_pitch") or 0))
    except (TypeError, ValueError):
        rate, pitch = 100, 0
    return json.dumps({"azure_voice": nombre, "azure_style": "general", "azure_rate": rate, "azure_pitch": pitch},
                      sort_keys=True)


def propia(s):
    """¿La sección tiene voz propia válida?"""
    try:
        return bool(anuncios.voz_limpia(s.get("voz") or ""))
    except ValueError:
        return False


def efectiva(s):
    """La voz con la que se genera una sección: la propia; si no tiene, la de su turno; si no, Ajustes ('')."""
    return (s.get("voz") or "") if propia(s) else (s.get("voz_turno") or "")


def asignar(eid, limpiar_si_vacio=False):
    """Reparte las voces del evento entre sus secciones de voz sin voz propia.
    Devuelve los ids de las secciones cuya voz cambió y tienen texto (hay que volver a generarlas).
    Sin voces en el evento no toca nada, salvo limpiar_si_vacio (se acaba de vaciar la lista)."""
    ev = db.get_evento(eid)
    if not ev:
        return []
    lista = voces(ev)
    if not lista and not limpiar_si_vacio:
        return []
    cfg = settings.load()
    cambiadas, k = [], 0
    for s in db.get_secciones_by_evento(eid):
        if s.get("tipo") != "TTS" or propia(s):
            continue
        nueva = _voz(lista[k % len(lista)], cfg) if lista else ""
        k += 1
        if (s.get("voz_turno") or "") != nueva:
            db.update_seccion(s["id"], voz_turno=nueva)
            if (s.get("texto_tts") or "").strip():
                cambiadas.append(s["id"])
    if cambiadas:
        log.info("Evento #%s: %d secciones cambian de voz por turno", eid, len(cambiadas))
    return cambiadas


def soltar(sids):
    """Secciones que salieron de un evento con voces por turno (se quitaron, se borró el evento o se vació
    su lista): si siguen en otro evento con voces por turno, toman la que les toque ahí; si no, pierden la
    voz de turno y regresan a la de Ajustes. Devuelve (ids que hay que volver a generar, eventos donde
    cambió alguna voz y hay que preparar al terminar)."""
    cambiadas, eventos = [], set()
    for sid in sids:
        s = db.get_seccion(sid)
        if not s or s.get("tipo") != "TTS":
            continue
        otros = eventos_de(sid)
        if otros:
            for eid in otros:
                nuevas = [x for x in asignar(eid) if x not in cambiadas]
                if nuevas:
                    cambiadas += nuevas
                    eventos.add(eid)
        elif s.get("voz_turno"):
            db.update_seccion(sid, voz_turno="")
            if not propia(s) and (s.get("texto_tts") or "").strip() and sid not in cambiadas:
                cambiadas.append(sid)
    return cambiadas, eventos


def eventos_de(sid):
    """Los eventos con voces por turno en los que está una sección."""
    return [r["id"] for r in db.rows("""SELECT DISTINCT e.id, e.voces_turno FROM evento_secciones es
                                        JOIN eventos e ON e.id = es.evento_id WHERE es.seccion_id=?""", (sid,))
            if voces(r)]
