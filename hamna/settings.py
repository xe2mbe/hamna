"""Ajustes en JSON (settings.json en la carpeta de datos)."""
import json
import os
import threading

from . import paths

DEFAULTS = {
    # Nodo
    "backend": "auto",          # auto | asl | irlp | simulado
    "node": "",                 # número de nodo ASL o stationid IRLP
    "asl_mode": "localplay",    # localplay (solo el nodo) | playback (nodo + enlazados)
    "sin_rf": False,            # el nodo no tiene radio propio: todo sale por la red (playback), sea cual sea el destino
    # Cortar el audio al pulsar Detener/Siguiente: COP 24 vacía la cola de
    # telemetría de app_rpt (probado en HamVOIP). {nodo} = número de nodo.
    "asl_flush_cmd": "rpt cmd {nodo} cop 24 0",
    "irlp_env": "/home/irlp/custom/environment",
    "irlp_key_cmd": "key",
    "irlp_unkey_cmd": "unkey",
    "irlp_player": "aplay",
    "irlp_mode": "red",         # red (radio + reflector/nodo conectado) | local (solo el radio)
    "station_name": "",
    "logo_file": "",            # logo de la estación (en la carpeta de datos)

    # TTS
    "tts_engine": "azure",      # azure | google | elevenlabs | piper | espeak
    "tts_fallback": False,
    "pron_dict": [],            # diccionario de pronunciación (pronuncia.py)      # si el motor falla, usar otro configurado (tts.RESPALDO)
    "google_key": "",
    "google_voice": "es-US-Neural2-A",
    "google_rate": 100,         # % (25–400)
    "google_pitch": 0,          # semitonos (−20 a 20); las voces Chirp HD no lo usan
    "eleven_key": "",
    "eleven_voice": "",         # voice_id
    "eleven_voice_name": "",    # solo para mostrarla en Ajustes
    "eleven_model": "eleven_multilingual_v2",
    "eleven_stability": 50,     # %
    "eleven_similarity": 75,    # %
    "eleven_speed": 100,        # % (70–120)
    "azure_key": "",
    "azure_region": "eastus",
    "azure_voice": "es-MX-DaliaNeural",
    "azure_style": "general",
    "azure_rate": 100,
    "azure_pitch": 0,
    "anuncio_max_seg": 60,      # duración máxima de un anuncio (30–170 s)
    "anuncio_max_chars": 2000,  # caracteres máximos del texto (200–4000)
    "anuncio_reintentar_min": 0,  # si la dirección o la voz fallan, volver a intentar hasta tantos minutos (0 = no; tope 180)
    "url_dominios": "",         # textos desde una dirección: solo estos dominios (vacío = cualquiera público)
    "url_cafile": "",           # archivo de certificados propio para esas direcciones (equipos viejos)
    "avisos_on": False,         # fuente de avisos (avisos.py): revisar una lista de avisos en JSON
    "avisos_url": "",           # su dirección https
    "avisos_cada_min": 5,       # cada cuántos minutos (1–60)
    "avisos_enlace": "",          # conexión temporal antes de cada aviso (JSON, links.enlace_limpio); vacío = ninguna
    "avisos_destino": "red",    # si el aviso no lo dice: red (nodo y enlazados) | local (solo el radio)
    "avisos_voz": "",           # voz propia de los avisos (JSON como la de un anuncio); vacío = la de Ajustes
    "avisos_voces_tipo": "",    # JSON {tipo: voz}: la voz de un tipo de aviso; sin ella, la de avisos_voz
    "avisos_tipos": "",         # los tipos que han llegado en la lista (coma), para elegirles voz
    "avisos_tipos_nombres": "", # JSON {tipo: nombre} del catálogo «tipos» de la lista (para mostrarlos)
    "espeak_voice": "es-419",
    "espeak_speed": 150,
    "espeak_pitch": 50,

    # Tiempos y pausas (mismos nombres que HAMNA Desktop)
    "pause_enabled": False,
    "pause_tx_time": 160,
    "pause_duration": 10,
    "pause_alert_before": 10,
    "pause_alert_file": "",
    "pause_announcement_file": "",
    "pause_resume_file": "",
    "ptt_on_delay": 0.5,
    "ptt_off_delay": 0.5,         # s de silencio al final de cada audio, antes de soltar el PTT
    "retroceso_enabled": False,
    "retroceso_secs": 5,
    "section_gap": 3,

    # Normalización
    "section_normalize": True,
    "normalize_target": -18.0,
    "pause_volume": 95,
    "keep_previous": True,        # al reemplazar un audio se guarda el anterior para poder regresarlo
    "keep_originals": True,       # False: al subir se guarda solo la versión para el aire

    # Avisos por Telegram
    "tg_enabled": False,
    "tg_token": "",
    "tg_chat": "",
    "tg_on_error": True,
    "tg_on_preflight": True,
    "tg_on_sync": True,
    "tg_on_start": False,
    "tg_on_end": False,
    "tg_on_upcoming": False,
    "tg_upcoming_mins": "15",     # uno o varios, separados por coma: «60, 15»
    "tg_on_section": False,
    "tg_on_backup": True,
    "tg_on_anuncio": False,       # un anuncio se saltó o falló (anuncios._anotar)
    # Avisos de conexión (conexaviso.py): todo apagado de fábrica
    "cxa_on": False, "cxa_voz": True, "cxa_tg": False,
    "cxa_entrante": True, "cxa_saliente": False, "cxa_desconexion": False,
    "cxa_frase_entrante": "", "cxa_frase_saliente": "", "cxa_frase_desconexion": "",   # vacío = la de fábrica
    "ct_silencio_antes": "",      # linkunkeyct que había antes de «Silenciar todos» (para regresarlo)
    "cxa_telem_antes": "",        # lo que tenía telemdefault antes de que HAMNA lo apagara
    "dias_sin_tx": "",            # días sin transmisión del nodo (AAAA-MM-DD, coma); solo eventos (engine.dias_nodo)
    "tg_on_health": True,
    "tg_on_collab": True,
    "tg_bot_on": True,
    "tg_collab_dm": True,
    "ab_tg_on": False,
    "ab_sin_claves_nodo": False,   # respaldo automático sin claves: a otro nodo (tuyo) con claves de fábrica
    "ab_sin_claves_nube": True,    # a la nube y por Telegram, sin claves de fábrica
    "ab_sin_claves_tg": True,
    "hub_on": False,              # mandar el estado de este nodo a un hub cada minuto (hub.py)
    "hub_url": "",                # vacíos: se usan la dirección y el código del respaldo a otro nodo
    "hub_token": "",
    "hub_pin": "",
    "hub_alerta_min": 10,         # en el hub: avisar si un nodo deja de reportar (0 = no avisar)
    "tg_on_nodes": True,
    "tg_on_rec": True,
    "rec_auto": "fin",            # grabar solo: "fin" (al terminar cada evento), "inicio" o "no"
    "rec_silencio_min": 5,        # la grabación termina tras N min sin actividad
    "rec_max_min": 180,           # tope de duración
    "rec_dias": 30,               # borrar grabaciones de más de N días (0 = no borrar)
    "rec_tg": False,              # mandar cada grabación al grupo de avisos de Telegram
    "rec_titulo": "{evento} {numero} · Toma de reportes",   # título de la grabación automática            # respaldo diario (sin audios) a los administradores por Telegram         # mensajes privados al colaborador (recordatorio y «salió al aire»)
    "tg_recordar_dias": 2,        # días antes de la emisión para recordarle (0 = no recordar)            # el bot responde comandos y botones (solo un nodo por bot)

    # Respaldo automático (ver autobackup.py)
    "ab_enabled": False,
    "ab_hora": "03:30",
    "ab_keep": 7,                 # respaldos sin audios que se guardan en la nube
    "ab_node_on": False,
    "ab_node_url": "",
    "ab_node_token": "",
    "ab_node_pin": "",            # huella del certificado del nodo destino
    "ab_cloud_on": False,
    "ab_cloud_folder": "HAMNA",
    "ab_recv_keep": 7,            # al recibir: respaldos sin audios por nodo

    # Seguridad
    "password_hash": "",
    "secret_key": "",
}

# Claves que nunca se mandan al navegador
DEFAULTS["moviles_host"] = ""     # dirección y puerto que se ponen en QSO One, DVSwitch… (moviles.py)
DEFAULTS["moviles_puerto"] = 0    # 0 = el bindport de iax.conf
DEFAULTS_RC = {"rc_on": False}      # permitir que el hub controle este nodo desde su bot (remoto.py)
DEFAULTS.update(DEFAULTS_RC)
SECRET_KEYS = {"password_hash", "secret_key", "azure_key", "google_key", "eleven_key", "tg_token", "ab_node_token", "hub_token"}

_lock = threading.Lock()
_cache = None
_mtime = None


def _file_mtime():
    try:
        return paths.settings_file().stat().st_mtime
    except OSError:
        return None


def load():
    """Ajustes en memoria; se releen si otro proceso cambió el archivo
    (por ejemplo hamna-web-passwd)."""
    global _cache, _mtime
    with _lock:
        mt = _file_mtime()
        if _cache is None or mt != _mtime:
            _mtime = mt
            data = {}
            f = paths.settings_file()
            if f.is_file():
                try:
                    data = json.loads(f.read_text(encoding="utf-8"))
                except Exception:
                    data = {}
            _cache = {**DEFAULTS, **data}
        return dict(_cache)


def get(key, default=None):
    return load().get(key, DEFAULTS.get(key, default))


def save(updates):
    global _cache, _mtime
    cfg = load()
    cfg.update(updates)
    with _lock:
        f = paths.settings_file()
        tmp = f.with_suffix(".tmp")
        tmp.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
        os.replace(str(tmp), str(f))
        try:
            os.chmod(str(f), 0o600)
        except OSError:
            pass
        _cache = cfg
        _mtime = _file_mtime()
    return dict(cfg)


def public():
    cfg = load()
    out = {k: v for k, v in cfg.items() if k not in SECRET_KEYS}
    out["azure_key_set"] = bool(cfg.get("azure_key"))
    out["google_key_set"] = bool(cfg.get("google_key"))
    out["eleven_key_set"] = bool(cfg.get("eleven_key"))
    out["tg_token_set"] = bool(cfg.get("tg_token"))
    out["ab_node_token_set"] = bool(cfg.get("ab_node_token"))
    out["hub_token_set"] = bool(cfg.get("hub_token"))
    return out
