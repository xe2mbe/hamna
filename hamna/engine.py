"""
HAMNA Web — motor de transmisión y programador.

Ciclo de un evento (igual que HAMNA Desktop):

  Sección 1 → [intervalo, PTT suelto] → Sección 2 → … → fin

Con pausa automática, cada sección se corta en tramos de pause_tx_time
segundos. Cada tramo es un solo archivo, así el transmisor no se suelta:

  [silencio PTT] + [anuncio "continuamos"] + audio + [anuncio de pausa]
                                       alerta ↑ mezclada N s antes del corte

Entre tramos el PTT se suelta durante pause_duration segundos y el
siguiente tramo arranca retroceso_secs antes del corte.
"""
import datetime as dt
import logging
import shutil
import threading
import time
import uuid
from collections import deque
from pathlib import Path

from . import audio, backends, db, links, notify, numeracion, paths, settings, tts, tz

log = logging.getLogger("hamna.engine")

TAIL_MIN = 5.0     # no hacer una pausa si después quedan menos de 5 s
LINK_SETTLE = 5.0  # segundos para que un enlace recién pedido se establezca
PREV_RESTART_SECS = 5.0  # ⏮ con más de esto en la sección: vuelve a su inicio; si no, a la anterior


class Stopped(Exception):
    pass



_nodo_cache = [None, frozenset()]


def dias_nodo():
    """Los días sin transmisión del nodo (Ajustes dias_sin_tx), como set de date. Se recalcula solo si cambian."""
    txt = settings.get("dias_sin_tx") or ""
    if txt != _nodo_cache[0]:
        _nodo_cache[0], _nodo_cache[1] = txt, frozenset(_fechas(txt))
    return set(_nodo_cache[1])


def _fechas(valor):
    """«2026-12-24, 2026-12-25» → {date, date}. Lo que no se entiende se ignora."""
    out = set()
    for p in str(valor or "").replace(";", ",").split(","):
        try:
            out.add(dt.datetime.strptime(p.strip(), "%Y-%m-%d").date())
        except ValueError:
            pass
    return out

class Engine:
    def __init__(self):
        self._lock = threading.RLock()
        self._thread = None
        self._cmd = None
        self._wake = threading.Event()
        self._fired = set()
        self._prewarmed = set()
        self._upcoming = set()          # avisos «sale en N min» ya enviados
        self._pre_done = {}      # evento_id → ids de acciones "antes" ya hechas por el programador
        self._post_timers = {}   # evento_id → timers de acciones "al terminar"
        self.events = deque(maxlen=80)
        self._reset_status()

    # ── Estado para la interfaz ──────────────────────────────────────────────
    def _reset_status(self):
        self.st = {
            "on_air": False, "state": "idle", "evento_id": None, "evento": "",
            "origen": "", "secciones": [], "cur_sec": -1, "sec_pos": 0.0,
            "countdown": None, "ptt": False, "segment": None, "error": "",
            "started_at": None,
        }
        self._seg_clock = None   # (t0_monotonic, body_offset, body_start, body_len)

    def note(self, msg, level="info"):
        ts = dt.datetime.now().strftime("%H:%M:%S")
        self.events.appendleft({"t": ts, "msg": msg, "level": level})
        getattr(log, "warning" if level == "warn" else level, log.info)(msg)

    def status(self):
        with self._lock:
            s = dict(self.st)
            s["secciones"] = [dict(x) for x in self.st["secciones"]]
            if self._seg_clock and s["state"] == "tx":
                t0, off, start, blen = self._seg_clock
                into = time.monotonic() - t0 - off
                s["sec_pos"] = start + min(max(into, 0.0), blen)
            if s["countdown"] is not None:
                s["countdown"] = max(0, round(s["countdown"] - time.monotonic()))
            total = sum(x["duracion"] for x in s["secciones"])
            done = sum(x["duracion"] for x in s["secciones"][:max(s["cur_sec"], 0)])
            s["elapsed"] = done + (s["sec_pos"] if s["cur_sec"] >= 0 else 0)
            s["total"] = total
            s["log"] = list(self.events)[:40]
            return s

    def _set(self, **kw):
        with self._lock:
            self.st.update(kw)

    # ── Comandos ─────────────────────────────────────────────────────────────
    def busy(self):
        return bool(self._thread and self._thread.is_alive())

    def start_event(self, evento_id, origen = "manual", programacion = None):
        """programacion: la fila que lo lanzó (programado); con ella se usan sus conexiones propias si las tiene."""
        ev = db.get_evento(evento_id)
        if not ev:
            raise ValueError("El evento no existe")
        if not db.get_secciones_by_evento(evento_id):
            raise ValueError("El evento no tiene secciones")
        self.stop(wait=True)
        self._start(lambda: self._run_event(ev, origen, programacion))

    def play_single(self, path, label):
        """Transmite un solo audio (prueba)."""
        self.stop(wait=True)
        self._start(lambda: self._run_single(path, label))

    def _start(self, target):
        self._cmd = None
        with self._lock:
            # Marcar "preparando" ya, para que la página no vea un instante "fuera del aire"
            self.st.update(error="", on_air=True, state="preparing")
        self._wake.clear()
        self._thread = threading.Thread(target=self._guard(target), daemon=True)
        self._thread.start()

    def _guard(self, fn):
        def run():
            try:
                fn()
            except Stopped:
                self.note("Transmisión detenida por el operador", "warn")
            except Exception as e:
                log.exception("Fallo en la transmisión")
                self.note("Error: {}".format(e), "error")
                self._set(error=str(e))
            finally:
                err = self.st.get("error", "")
                with self._lock:
                    self._reset_status()
                    self.st["error"] = err
        return run

    def command(self, cmd):
        if cmd not in ("stop", "next", "prev", "skip_pause", "pause", "resume"):
            raise ValueError(cmd)
        if not self.busy():
            return
        if cmd == "prev" and self.st.get("origen") == "prueba":
            return
        self._cmd = cmd
        self._wake.set()

    def stop(self, wait=False):
        if self.busy():
            self.command("stop")
            if wait and self._thread:
                self._thread.join(timeout=8)

    # ── Esperas interrumpibles ───────────────────────────────────────────────
    def _take(self, *accept):
        """Consume el comando pendiente. 'stop' siempre interrumpe; los que
        no aplican en este momento se descartan."""
        c = self._cmd
        if c == "stop":
            raise Stopped()
        if not c:
            return None
        self._cmd = None
        return c if (not accept or c in accept) else None

    def _wait(self, seconds, *accept):
        end = time.monotonic() + max(0.0, seconds)
        with self._lock:
            self.st["countdown"] = end
        try:
            while True:
                c = self._take(*accept)
                if c:
                    return c
                left = end - time.monotonic()
                if left <= 0:
                    return None
                self._wake.wait(min(left, 0.5))
                self._wake.clear()
        finally:
            with self._lock:
                self.st["countdown"] = None

    # ── Preparación de audio ─────────────────────────────────────────────────
    def _target(self, cfg):
        return float(cfg.get("normalize_target", -18)) if cfg.get("section_normalize") else None

    def _pause_target(self, cfg):
        t = self._target(cfg)
        if t is None:
            return None
        return t + (int(cfg.get("pause_volume", 95)) - 100) * 0.4

    def _pause_files(self, cfg):
        out = {}
        for key in ("pause_alert_file", "pause_announcement_file", "pause_resume_file"):
            name = cfg.get(key) or ""
            p = paths.sonidos_dir() / name if name else None
            if p and p.is_file():
                out[key] = audio.prepare(p, self._pause_target(cfg))
        return out

    @staticmethod
    def _toca_regen(sec):
        """Se vuelve a hacer la voz justo antes de salir: «regenerar antes» o texto desde una dirección."""
        return bool(sec.get("url")) or bool(sec.get("regenerar_antes") and sec.get("texto_tts"))

    def _regen(self, sec, ev, secs, cfg):
        ctx = tts.event_context(ev, secs)
        ctx.update(titulo=sec.get("titulo") or sec.get("nombre"),
                   descripcion=sec.get("descripcion") or "")
        texto = sec.get("texto_tts") or ""
        if sec.get("url"):
            # Texto desde una dirección: se baja ahora, ya con el evento al aire (anuncios.texto_url)
            from . import anuncios
            texto, nota, estado = anuncios.texto_url(sec["url"], sec.get("url_falla"), sec.get("texto_tts"), cfg, sec["nombre"])
            if estado != "ok":
                sec["_prep"] = None
                self.note("«{}»: {} — se omite".format(sec["nombre"], nota), "info" if estado == "vacio" else "warn")
                return
            if nota != "texto de la dirección":
                self.note("«{}»: {}".format(sec["nombre"], nota), "warn")
        out = paths.tmp_dir() / "regen_{}_{}".format(sec['id'], uuid.uuid4().hex[:6])
        from . import anuncios
        from . import turnos
        c2 = anuncios.cfg_con_voz(cfg, turnos.efectiva(sec))
        try:
            try:
                src = tts.synthesize(texto, c2, out, ctx, respaldo=c2 is cfg)
            except Exception as e:
                if c2 is cfg:
                    raise
                self.note("«{}»: la voz {} falló ({}); uso la de Ajustes".format(sec["nombre"], c2.get("azure_voice"), e), "warn")
                src = tts.synthesize(texto, cfg, out, ctx)
            sec["_prep"] = audio.prepare(src, self._target(cfg))
            sec["duracion"] = audio.duration(sec["_prep"])
            self.note("TTS regenerado: {}".format(sec['nombre']))
        except Exception as e:
            self.note("No se pudo regenerar '{}': {} — uso la versión guardada".format(sec['nombre'], e), "warn")

    def prepare_event(self, evento_id):
        """Deja en caché los audios de un evento (se llama 20 min antes)."""
        cfg = settings.load()
        n = 0
        for s in db.get_secciones_by_evento(evento_id):
            p = self._file_of(s)
            if p:
                audio.prepare(p, self._target(cfg))
                n += 1
        self._pause_files(cfg)
        return n

    @staticmethod
    def _file_of(sec):
        name = sec.get("ruta_archivo") or ""
        if not name:
            return None
        p = Path(name)
        if not p.is_absolute():
            p = paths.audios_dir() / name
        return p if p.is_file() else None

    # ── Transmisión ──────────────────────────────────────────────────────────
    def _run_single(self, path, label):
        cfg = settings.load()
        be = backends.make(cfg)
        prep = audio.prepare(path, self._target(cfg))
        out = paths.tmp_dir() / "seg_{}.wav".format(uuid.uuid4().hex[:8])
        info = audio.build_segment(prep, 0, audio.duration(prep), out,
                                   lead=float(cfg.get("ptt_on_delay", 0)),
                                   tail=max(0.0, min(5.0, float(cfg.get("ptt_off_delay", 0) or 0))))
        self._set(on_air=True, state="tx", evento=label, origen="prueba",
                  secciones=[{"nombre": label, "duracion": info["body_len"], "tipo": "Prueba"}],
                  cur_sec=0, started_at=dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
        self.note("Prueba al aire: {}".format(label))
        self._play(be, out, info, 0.0)
        paths.rm(out)

    # ── Conexiones automáticas ───────────────────────────────────────────────
    def _link(self, a, cfg, cuando):
        try:
            cmd = links.run(a, cfg)
            self.note("Conexión {}: {} ✓ ({})".format(cuando, links.describe(links.validate(a)), cmd))
            return True
        except Exception as e:
            self.note("Conexión {}: {} falló: {}".format(cuando, a.get("accion"), e), "warn")
            return False

    def _links_before(self, ev, cfg, conex):
        """Acciones 'antes' que el programador no hizo ya. Devuelve True si conectó algo."""
        t0, done = self._pre_done.pop(ev["id"], (0.0, set()))
        if time.monotonic() - t0 > 125 * 60:
            done = set()          # quedó de un evento programado que no llegó a arrancar
        connected = False
        for a in conex:
            if a["momento"] == "antes" and a["id"] not in done:
                if self._link(a, cfg, "al iniciar") and a["accion"] == "conectar":
                    connected = True
        return connected

    def _links_after(self, ev, cfg, conex):
        for t in self._post_timers.pop(ev["id"], []):
            t.cancel()
        timers = []
        for a in conex:
            if a["momento"] != "despues":
                continue
            delay = float(a["minutos"] or 0) * 60
            if delay <= 0:
                self._link(a, cfg, "al terminar")
            else:
                self.note("Conexión: «{}» en {:g} min".format(
                    links.describe(links.validate(a)), float(a["minutos"])))
                t = threading.Timer(delay, self._link, (a, cfg, "al terminar"))
                t.daemon = True
                t.start()
                timers.append(t)
        if timers:
            self._post_timers[ev["id"]] = timers

    def _run_event(self, ev, origen, programacion=None):
        from . import anuncios
        anuncios.emisor.esperar_fin()        # un anuncio corto en curso termina antes del evento
        cfg = settings.load()
        conex = db.conexiones_de(ev["id"], programacion)   # las de la programación que lo lanzó, o las del evento
        be = backends.make(cfg)
        secs = [dict(s) for s in db.get_secciones_by_evento(ev["id"])]
        ev = numeracion.aplicar(ev)
        etq = numeracion.etiqueta(ev) if ev.get("num") else ""
        hid = db.historial_inicio(ev["id"], ev["nombre"] + (" " + etq if etq else ""), origen)
        result = "incompleto"
        self._set(on_air=True, state="preparing", evento_id=ev["id"], evento=ev["nombre"],
                  origen=origen, error="", cur_sec=-1,
                  started_at=dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                  secciones=[{"id": s["id"], "nombre": s["nombre"], "tipo": s["tipo"],
                              "duracion": float(s["duracion"] or 0)} for s in secs])
        self.note("Iniciando «{}» ({}) por {}".format(ev['nombre'], origen, be.name))
        inicio = dt.datetime.now()
        estados = [None] * len(secs)    # para el resumen final: ok / parcial / sin_audio
        plays = 0
        for t in self._post_timers.pop(ev["id"], []):
            t.cancel()      # desconexiones pendientes de una corrida anterior
        try:
            try:
                from . import grabar
                grabar.al_evento("inicio", ev, be.name)
            except Exception:
                log.exception("No pude empezar la grabación")
            linked_at = time.monotonic() if self._links_before(ev, cfg, conex) else None
            # Todo se prepara antes de activar el PTT, para no dejar silencio al aire
            for s in secs:
                p = self._file_of(s)
                if p:
                    s["_prep"] = audio.prepare(p, self._target(cfg))
                    s["duracion"] = audio.duration(s["_prep"])
                self._take()
            pf = self._pause_files(cfg)
            self._sync_secs(secs)
            for s in secs:
                s["tiene_audio"] = bool(s.get("_prep"))
            from . import bot
            notify.send("inicio", notify.msg_start(
                ev, secs, origen, inicio, cfg.get("section_gap", 3),
                "nodo {} · {}".format(cfg.get("node"), be.name) if cfg.get("node") else be.name,
                conex), dedupe="inicio:{}".format(hid), botones=bot.botones_inicio(ev["id"]))
            if linked_at is not None:
                self._wait(LINK_SETTLE - (time.monotonic() - linked_at))

            def anterior(i):
                """Índice de la sección con audio antes de i (o i si no hay)."""
                for j in range(i - 1, -1, -1):
                    if secs[j].get("_prep"):
                        return j
                return i

            i, back = 0, False
            while i < len(secs):
                sec = secs[i]
                if i > 0 and not back:
                    self._set(state="gap", cur_sec=i, sec_pos=0.0, ptt=False)
                    t0 = time.monotonic()
                    if self._toca_regen(sec):
                        self._regen(sec, ev, secs, cfg)
                        self._sync_secs(secs)
                    gap = float(cfg.get("section_gap", 3))
                    c = self._wait(gap - (time.monotonic() - t0), "skip_pause", "prev")
                    if c == "prev":         # en el intervalo: repetir la que acaba de terminar
                        i, back = anterior(i), True
                        continue
                elif i == 0 and not back and self._toca_regen(sec):
                    self._regen(sec, ev, secs, cfg)
                    self._sync_secs(secs)
                back = False
                self._take("next", "skip_pause")
                if not sec.get("_prep"):
                    self.note("«{}» no tiene audio; se omite".format(sec['nombre']), "warn")
                    estados[i] = "sin_audio"
                    i += 1
                    continue
                self._set(cur_sec=i, sec_pos=0.0)
                self.note("Sección {}/{}: {}".format(i + 1, len(secs), sec['nombre']))
                plays += 1
                sec["tiene_audio"] = True
                notify.send("seccion", notify.msg_section(ev, secs, i, inicio),
                            dedupe="seccion:{}:{}".format(hid, plays))
                if estados[i] != "ok":
                    estados[i] = "parcial"
                if self._play_section(be, sec, cfg, pf) == "prev":
                    j = anterior(i)
                    self.note("Regresando a la sección anterior" if j != i else "Repitiendo la sección")
                    i, back = j, True
                    continue
                estados[i] = "ok"
                i += 1
            result = "completo"
            self.note("«{}» terminó".format(ev['nombre']))
        except Stopped:
            result = "detenido"
            raise
        except Exception as e:
            result = "error: {}".format(e)
            raise
        finally:
            db.historial_fin(hid, result)
            try:
                resumen = notify.msg_end(ev, secs, estados, inicio, dt.datetime.now(), result)
            except Exception:
                log.exception("No pude armar el resumen final")
                resumen = "<b>{}</b>: {}".format(notify.esc(ev["nombre"]), notify.esc(result))
            # Con error el resumen va como aviso de error (así llega aunque el
            # resumen final esté apagado)
            notify.send("error" if result.startswith("error") or result == "incompleto" else "fin",
                        resumen, dedupe="fin:{}".format(hid))
            try:
                from . import bot
                bot.al_aire(ev, secs, estados)
            except Exception:
                log.exception("No pude avisar a los colaboradores")
            if not result.startswith("error"):      # también si lo detuvieron: puede seguir la toma de reportes
                try:
                    from . import grabar
                    grabar.al_evento("fin", ev, be.name)
                except Exception:
                    log.exception("No pude empezar la grabación")
            try:
                self._links_after(ev, cfg, conex)
            except Exception as e:
                self.note("Conexiones al terminar: {}".format(e), "warn")
            for s in secs:
                p = s.get("_prep")
                if p and Path(p).parent == paths.tmp_dir():
                    paths.rm(p)

    def _sync_secs(self, secs):
        with self._lock:
            for i, s in enumerate(secs):
                if i < len(self.st["secciones"]):
                    self.st["secciones"][i]["duracion"] = float(s.get("duracion") or 0)

    def _play_section(self, be, sec, cfg, pf):
        body = Path(sec["_prep"])
        dur = audio.duration(body)
        lead = float(cfg.get("ptt_on_delay", 0) or 0)
        tail = max(0.0, min(5.0, float(cfg.get("ptt_off_delay", 0) or 0)))
        pause_on = bool(cfg.get("pause_enabled")) and float(cfg.get("pause_tx_time", 0)) > 10
        tx_time = float(cfg.get("pause_tx_time", 160))
        alert_before = float(cfg.get("pause_alert_before", 0) or 0)
        rewind = float(cfg.get("retroceso_secs", 5)) if cfg.get("retroceso_enabled") else 0.0
        pos, resumed = 0.0, False

        def atras(cur):
            """⏮: con más de 5 s de sección vuelve a su inicio; si no, a la anterior."""
            if cur > PREV_RESTART_SECS:
                self.note("Desde el inicio de la sección")
                self._set(sec_pos=0.0)
                return 0.0
            return None

        while pos < dur - 0.05:
            end = dur
            if pause_on and dur - pos > tx_time + TAIL_MIN:
                end = pos + tx_time
            last = end >= dur - 0.05
            out = paths.tmp_dir() / "seg_{}.wav".format(uuid.uuid4().hex[:8])
            info = audio.build_segment(
                body, pos, end, out, lead=lead,
                pre=[pf["pause_resume_file"]] if resumed and "pause_resume_file" in pf else [],
                post=[pf["pause_announcement_file"]] if not last and "pause_announcement_file" in pf else [],
                alert=pf.get("pause_alert_file") if not last else None,
                alert_before=alert_before, tail=tail)
            try:
                res = self._play(be, out, info, pos)
            finally:
                paths.rm(out)

            if res == "next":
                return
            if res == "prev":
                p0 = atras(self.status()["sec_pos"])
                if p0 is None:
                    return "prev"
                pos, resumed = p0, False
                continue
            if res == "pause":
                # Pausa manual: recordar dónde íbamos y esperar a que reanuden
                cur = self.status()["sec_pos"]
                self._set(state="manual_pause", ptt=False)
                self.note("Pausa manual")
                c = None
                while c is None:
                    c = self._wait(3600, "resume", "next", "prev")
                if c == "next":
                    return
                if c == "prev":
                    p0 = atras(cur)
                    if p0 is None:
                        return "prev"
                    pos, resumed = p0, False
                    continue
                pos = max(0.0, cur - rewind)
                resumed = False
                self.note("Reanudando")
                continue
            if last:
                return
            # Pausa automática
            self._set(state="paused", ptt=False, sec_pos=end)
            self.note("Pausa automática de {} s".format(int(float(cfg.get('pause_duration', 10)))))
            c = self._wait(float(cfg.get("pause_duration", 10)), "skip_pause", "next", "prev")
            if c == "next":
                return
            if c == "prev":
                p0 = atras(end)
                if p0 is None:
                    return "prev"
                pos, resumed = p0, False
                continue
            pos = max(0.0, end - rewind)
            resumed = True

    def _play(self, be, wav, info, body_start):
        """Transmite un tramo. Devuelve 'done', 'next' o 'pause'."""
        with self._lock:
            self.st.update(state="tx", ptt=True, sec_pos=body_start)
            self._seg_clock = (time.monotonic(), info["body_offset"], body_start, info["body_len"])
        got = {}

        def abort():
            c = self._cmd
            if c in ("stop", "next", "prev", "pause"):
                got["c"] = c
                return True
            return False

        try:
            ok = be.play(wav, info["total"], abort)
        finally:
            with self._lock:
                # Guardar en qué segundo de la sección íbamos ANTES de borrar el
                # reloj del tramo: la pausa manual reanuda desde aquí (antes
                # reanudaba desde el inicio del tramo).
                if self._seg_clock:
                    t0, off, start, blen = self._seg_clock
                    into = time.monotonic() - t0 - off
                    self.st["sec_pos"] = start + min(max(into, 0.0), blen)
                self._seg_clock = None
                self.st["ptt"] = False
        if ok:
            return "done"
        return self._take("next", "prev", "pause") or "done"

    # ── Programador ──────────────────────────────────────────────────────────
    @staticmethod
    def sin_dias(row):
        """Los días en que esa programación no sale (set de date): los suyos y los del nodo (Programación →
        Días sin transmisión del nodo), que valen para todos los eventos, también los de «una sola vez».
        Los anuncios no los usan: salen aunque sea un día sin transmisión."""
        return _fechas(row.get("sin_dias")) | dias_nodo()

    @staticmethod
    def fin(row):
        """Último día de la serie (date) o None si no tiene fin."""
        f = _fechas(row.get("hasta"))
        return min(f) if f else None

    @classmethod
    def applies_today(cls, row, day):
        """¿Sale ese día? La repetición, sin los «días sin transmisión» y sin pasar de la fecha de fin."""
        if not cls.toca_por_repeticion(row, day):
            return False
        fin = cls.fin(row)
        if fin and day > fin:
            return False
        return day not in cls.sin_dias(row)

    @classmethod
    def saltos(cls, row, desde, n=6):
        """Los próximos días (desde *desde*) en que tocaría pero no sale por la lista de días sin transmisión."""
        fin = cls.fin(row)
        return sorted(d for d in cls.sin_dias(row)
                      if d >= desde and (not fin or d <= fin) and cls.toca_por_repeticion(row, d))[:n]

    @staticmethod
    def toca_por_repeticion(row, day):
        rec = (row.get("recurrencia") or "ninguna").lower()
        fecha = row.get("fecha") or ""
        try:
            orig = dt.datetime.strptime(fecha, "%Y-%m-%d").date()
        except ValueError:
            orig = None
        if rec == "ninguna":
            return orig == day
        if orig and day < orig:
            return False
        if rec == "diaria":
            return True
        if rec == "semanal":
            return orig is not None and day.weekday() == orig.weekday()
        if rec == "lun-vie":
            return day.weekday() < 5
        return False

    @classmethod
    def occurrences(cls, row, start, end):
        """Fechas-hora (en hora del nodo) en que toca una programación entre
        start y end. La hora y los días se interpretan en la zona del evento
        y se convierten para cada fecha: el cambio de horario se aplica solo."""
        try:
            h, m = map(int, (row.get("hora") or "")[:5].split(":"))
        except ValueError:
            return []
        zona = row.get("zona") or ""
        d = tz.node_to_zone(start, zona).date() - dt.timedelta(days=1)
        last = tz.node_to_zone(end, zona).date() + dt.timedelta(days=1)
        out = []
        while d <= last:
            if cls.applies_today(row, d):
                t = tz.to_node(dt.datetime.combine(d, dt.time(h, m)), zona)
                if start <= t <= end:
                    out.append(t)
            d += dt.timedelta(days=1)
        return out

    @classmethod
    def next_run(cls, row, now = None):
        now = (now or dt.datetime.now()).replace(second=0, microsecond=0)
        days = 8 if row.get("recurrencia") != "ninguna" else 400
        if days < 400:
            # cada día sin transmisión por delante puede recorrer la próxima una semana (semanal)
            hoy = now.date()
            days = min(400, days + 7 * sum(1 for d in cls.sin_dias(row) if d >= hoy))
        occ = cls.occurrences(row, now, now + dt.timedelta(days=days))
        return min(occ) if occ else None

    def scheduler_loop(self):
        log.info("Programador iniciado")
        last_cleanup = 0.0
        while True:
            try:
                from . import anuncios       # aparte: un problema con los eventos no detiene los anuncios
                anuncios.tick()
            except Exception:
                log.exception("Error al revisar los anuncios")
            try:
                from . import pausas         # pausas con tonos: silenciarlos / regresarlos
                pausas.tick()
            except Exception:
                log.exception("Error al revisar las pausas")
            try:
                from . import avisos         # fuente de avisos: revisa en su propio hilo, nunca detiene esto
                avisos.tick()
            except Exception:
                log.exception("Error al revisar la fuente de avisos")
            try:
                self._tick()
                if time.time() - last_cleanup > 3600:
                    audio.cleanup()
                    try:
                        from . import grabar
                        grabar.limpiar()
                    except Exception:
                        log.exception("No pude limpiar las grabaciones")
                    last_cleanup = time.time()
            except Exception:
                log.exception("Error en el programador")
            time.sleep(5)

    def _tick(self):
        now = dt.datetime.now()
        today = now.date()
        hhmm = now.strftime("%H:%M")
        day0 = dt.datetime.combine(today, dt.time(0, 0))
        todays = []
        for row in db.get_programacion(solo_activos=True):
            try:
                occs = self.occurrences(row, day0, day0 + dt.timedelta(hours=23, minutes=59))
            except Exception as e:
                # Una programación con un problema (p. ej. zona ilegible) no detiene a las demás
                key = (row["id"], today, "err")
                if key not in self._fired:
                    self._fired.add(key)
                    self.note("Programación «{}»: no se pudo calcular ({}). Revísala.".format(
                        row.get("evento_nombre"), e), "error")
                continue
            for occ in occs:
                todays.append((row, occ))
        for row, occ in todays:
            h, m = occ.hour, occ.minute
            mins_left = (h * 60 + m) - (now.hour * 60 + now.minute)
            self._tick_links(row, now, today, h, m)
            if 0 < mins_left <= 30:
                key = (row["id"], today, "previa")
                if key not in self._prewarmed:
                    self._prewarmed.add(key)
                    threading.Thread(target=self._preflight, args=(row, occ), daemon=True).start()
            if 0 < mins_left <= 20:
                key = (row["id"], today)
                if key not in self._prewarmed:
                    self._prewarmed.add(key)
                    threading.Thread(target=self._prewarm, args=(row,), daemon=True).start()
            if "{:02d}:{:02d}".format(h, m) != hhmm:
                continue
            key = (row["id"], today, hhmm)
            if key in self._fired:
                continue
            self._fired.add(key)
            if self.busy() and self.st.get("evento_id") == row["evento_id"]:
                continue
            self.note("Programador: inicia «{}» a las {}".format(row['evento_nombre'], hhmm))
            try:
                self.start_event(row["evento_id"], origen="programado", programacion=row)
            except Exception as e:
                self.note("Programador: no se pudo iniciar «{}»: {}".format(row['evento_nombre'], e), "error")
                notify.send("error", "❌ No se pudo iniciar <b>{}</b> ({})\n{}".format(
                    notify.esc(row["evento_nombre"]), hhmm, notify.esc(e)))
        try:
            self._tick_upcoming(now)
        except Exception:
            log.exception("Error al revisar los avisos previos")
        try:
            from . import sync
            sync.tick(now)
        except Exception:
            log.exception("Error al revisar las sincronizaciones")
        try:
            from . import bot
            bot.tick(now)
        except Exception:
            log.exception("Error al revisar los recordatorios")
        try:
            from . import autobackup
            autobackup.tick(now, self.busy())
        except Exception:
            log.exception("Error al revisar el respaldo automático")
        # olvidar disparos de días pasados (un salto puede ser de mañana: 00:10 avisado a las 23:55)
        self._fired = {k for k in self._fired if k[1] >= today}
        self._prewarmed = {k for k in self._prewarmed if k[1] >= today}

    def skip(self, pid, occ):
        """No transmitir esa fecha de una programación: ni el inicio, ni las
        conexiones «N min antes», ni la revisión previa, ni más avisos «sale en»."""
        d, hhmm = occ.date(), occ.strftime("%H:%M")
        self._fired.add((pid, d, hhmm))
        self._prewarmed.add((pid, d, "previa"))
        row = db.row("SELECT evento_id FROM programacion WHERE id=?", (pid,))
        if row:
            for a in db.conexiones_de(row["evento_id"], pid):
                self._fired.add((pid, d, "link", a["id"]))
        for m in range(0, 24 * 60 + 1):
            self._upcoming.add((pid, occ, m))

    def _tick_upcoming(self, now):
        """Aviso por Telegram N minutos antes de cada evento programado. Mira
        hacia adelante (no solo el día de hoy) para que un evento a las 00:10
        también se avise a las 23:55."""
        cfg = settings.load()
        if not (cfg.get("tg_enabled") and cfg.get("tg_on_upcoming")):
            return
        mins = notify.upcoming_minutes(cfg)
        if not mins:
            return
        base = now.replace(second=0, microsecond=0)
        self._upcoming = {k for k in self._upcoming if k[1] > now - dt.timedelta(minutes=5)}
        for row in db.get_programacion(solo_activos=True):
            try:
                occs = self.occurrences(row, base + dt.timedelta(minutes=1),
                                        base + dt.timedelta(minutes=max(mins)))
            except Exception:
                continue
            for occ in occs:
                left = int(round((occ - base).total_seconds() / 60.0))
                key = (row["id"], occ, left)
                if left not in mins or key in self._upcoming:
                    continue
                self._upcoming.add(key)
                ev = db.get_evento(row["evento_id"])
                if not ev:
                    continue
                ev = numeracion.aplicar(ev)
                secs = [dict(s) for s in db.get_secciones_by_evento(row["evento_id"])]
                for s in secs:
                    s["tiene_audio"] = bool(self._file_of(s))
                from . import bot
                notify.send("proximo", notify.msg_upcoming(
                    ev, secs, occ, left, db.conexiones_de(row["evento_id"], row), cfg.get("section_gap", 3)),
                    dedupe="proximo:{}:{}:{}".format(row["id"], occ, left), botones=bot.botones_proximo(row["id"], occ))

    def _tick_links(self, row, now, today, h, m):
        """Acciones 'N minutos antes' de un evento programado."""
        start = dt.datetime.combine(today, dt.time(h, m))
        if now >= start:
            return
        acts = [a for a in db.conexiones_de(row["evento_id"], row)
                if a["momento"] == "antes" and float(a["minutos"] or 0) > 0]
        for a in acts:
            if start - dt.timedelta(minutes=float(a["minutos"])) > now:
                continue
            key = (row["id"], today, "link", a["id"])
            if key in self._fired:
                continue
            self._fired.add(key)
            t0, done = self._pre_done.get(row["evento_id"], (0.0, set()))
            if time.monotonic() - t0 > 125 * 60:
                done = set()
            done.add(a["id"])
            self._pre_done[row["evento_id"]] = (time.monotonic(), done)
            threading.Thread(target=self._link, args=(a, settings.load(), "previa"),
                             daemon=True).start()

    def _preflight(self, row, when):
        """Revisión antes de un evento programado: si algo falla, avisa por Telegram."""
        problemas = []
        try:
            cfg = settings.load()
            secs = db.get_secciones_by_evento(row["evento_id"])
            if not secs:
                problemas.append("El evento no tiene secciones")
            sin_audio = [s["nombre"] for s in secs if not self._file_of(s) and not (s.get("texto_tts") or "").strip()
                         and not s.get("url")]
            if sin_audio:
                problemas.append("Secciones sin audio: " + ", ".join(sin_audio))
            regen = [s for s in secs if self._toca_regen(s)]
            for s in secs:
                if not s.get("url"):
                    continue
                from . import textourl
                try:
                    textourl.bajar(s["url"], cfg)
                except textourl.SinContenido:
                    pass                    # hoy no hay nada: no es un problema
                except Exception as e:
                    problemas.append("«{}»: la dirección del texto falló ({}){}".format(
                        s["nombre"], e, "; saldría el texto de respaldo" if s.get("url_falla") != "saltar"
                        and (s.get("texto_tts") or "").strip() else "; la sección se omitiría"))
            if regen and cfg.get("tts_engine") == "azure" and not cfg.get("azure_key"):
                problemas.append("Hay secciones de voz para regenerar y falta la clave de Azure")
            try:
                good, msg = backends.make(cfg).test()
                if not good:
                    problemas.append("El nodo no responde: " + str(msg))
            except Exception as e:
                problemas.append("No pude revisar el nodo: {}".format(e))
            ult = db.row("SELECT MAX(inicio) AS i FROM historial WHERE evento_id=? AND inicio < ?",
                         (row["evento_id"], dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
            if ult and ult.get("i"):
                ult_ts = time.mktime(dt.datetime.strptime(ult["i"], "%Y-%m-%d %H:%M:%S").timetuple())
                viejas = [s["nombre"] for s in secs if s.get("renovar") and (s.get("audio_ts") or 0) <= ult_ts]
                if viejas:
                    problemas.append("Siguen con el audio de la emisión anterior: " + ", ".join(viejas))
            libre = shutil.disk_usage(str(paths.data_dir())).free
            if libre < 200 * 2**20:
                problemas.append("Queda poco disco: {} MB".format(libre // 2**20))
            try:
                from . import sync
                c = sync.get_config(row["evento_id"])
                if c and c["ultimo"] and not c["ok"]:
                    problemas.append("La última sincronización falló: " + (c["resultado"] or ""))
            except Exception:
                pass
        except Exception as e:
            problemas.append("La revisión falló: {}".format(e))
        if problemas:
            self.note("Revisión previa de «{}»: {}".format(row["evento_nombre"], "; ".join(problemas)), "warn")
            notify.send("previa", "⚠ Revisión previa: <b>{}</b> sale a las {}\n• {}".format(
                notify.esc(row["evento_nombre"]), when.strftime("%H:%M"),
                "\n• ".join(notify.esc(p) for p in problemas)), dedupe="previa:{}:{}".format(row["id"], when))

    def _prewarm(self, row):
        try:
            n = self.prepare_event(row["evento_id"])
            self.note("Audios de «{}» preparados ({})".format(row['evento_nombre'], n))
        except Exception as e:
            self.note("Preparación anticipada falló: {}".format(e), "warn")


engine = Engine()
