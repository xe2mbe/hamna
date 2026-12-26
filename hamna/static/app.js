/* HAMNA Web — interfaz */
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const REC = { ninguna: "Una sola vez", diaria: "Todos los días", semanal: "Cada semana", "lun-vie": "Lunes a viernes" };
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const S = { tab: "prog", eventos: [], tipos: [], secciones: [], prog: [], evSel: null,
  status: null, cfg: null, info: null, setSec: "nodo" };
try { S.setSec = new URLSearchParams(location.search).get("set") || localStorage.getItem("hamna.set") || "nodo"; } catch {}

/* ── API ─────────────────────────────────────────────────────────────────── */
async function api(path, { method = "GET", json, form } = {}) {
  const opt = { method, headers: { "X-HAMNA": "1" }, credentials: "same-origin" };
  if (json !== undefined) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(json); }
  if (form) opt.body = form;
  const r = await fetch(path, opt);
  if (r.status === 401 && path !== "api/login") { showLogin(); throw new Error("Inicia sesión"); }
  let data = null;
  try { data = await r.json(); } catch { data = null; }
  if (!r.ok || (data && data.ok === false)) throw new Error((data && data.error) || `Error ${r.status}`);
  return data;
}

function toast(msg, isErr = false) {
  const t = $("#toast");
  t.textContent = msg; t.className = "toast" + (isErr ? " error" : "");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add("hidden"), isErr ? 6000 : 2800);
}
async function run(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { toast(e.message, true); throw e; }
}
function busy(btn, on, label) {
  if (!btn) return;
  if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = label || "Procesando…"; }
  else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
}

const fmt = (s) => {
  s = Math.max(0, Math.round(+s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0");
};
const fmtLeft = (s) => {
  if (s == null) return "";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min`;
  return `${s} s`;
};

/* ── Modal ───────────────────────────────────────────────────────────────── */
function openModal(title, html) {
  $("#modalTitle").textContent = title;
  $("#modalBody").innerHTML = html;
  $("#modal").classList.remove("hidden");
  const f = $("#modalBody input:not([type=hidden]):not([type=checkbox]), #modalBody textarea");
  if (f) setTimeout(() => f.focus(), 30);
}
function closeModal() {
  $$("#modalBody audio").forEach((a) => a.pause());
  $("#modal").classList.add("hidden");
  $("#modalBody").innerHTML = "";
}
$("#modalClose").onclick = closeModal;
$("#modal").addEventListener("mousedown", (e) => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
function confirmBox(msg, okLabel = "Sí, continuar", danger = true) {
  return new Promise((res) => {
    openModal("Confirmar", `<p>${esc(msg)}</p><div class="modal-actions">
      <button class="btn" id="cNo">Cancelar</button>
      <button class="btn ${danger ? "danger" : "primary"}" id="cYes">${esc(okLabel)}</button></div>`);
    $("#cNo").onclick = () => { closeModal(); res(false); };
    $("#cYes").onclick = () => { closeModal(); res(true); };
  });
}

/* ── Sesión ──────────────────────────────────────────────────────────────── */
function showLogin() {
  $("#app").classList.add("hidden"); $("#collab").classList.add("hidden"); $("#login").classList.remove("hidden");
  // el panel «Mi perfil» y las ventanas están fuera de la página: también se cierran
  $("#perfil").classList.add("hidden"); $("#pwOld").value = $("#pwNew").value = "";
  if (!$("#modal").classList.contains("hidden")) closeModal();
  S.polling = false; clearTimeout(S.pollTimer);
  clearInterval(S.clockTimer); S.clockTimer = null;
  let last = ""; try { last = localStorage.getItem("hamna.user") || ""; } catch {}
  if (last && !$("#loginUser").value) $("#loginUser").value = last;
  setTimeout(() => ($("#loginUser").value ? $("#loginPw") : $("#loginUser")).focus(), 50);
}
$$(".lang-pick button").forEach((b) => {
  b.classList.toggle("on", b.dataset.lang === window.HAMNA_LANG);
  b.onclick = () => window.hamnaSetLang(b.dataset.lang);
});
$("#loginForm").onsubmit = async (e) => {
  e.preventDefault();
  $("#loginErr").textContent = "";
  const b = $("#loginForm button"); busy(b, true, "Entrando…");
  const usuario = $("#loginUser").value.trim();
  try {
    const r = await api("api/login", { method: "POST", json: { usuario, password: $("#loginPw").value } });
    $("#loginPw").value = ""; S.me = r.usuario;
    try { localStorage.setItem("hamna.user", usuario); } catch {}
    start();
  }
  catch (err) { $("#loginErr").textContent = err.message; }
  finally { busy(b, false); }
};

async function start() {
  $("#login").classList.add("hidden");
  let me = null;
  try { me = await api("api/me"); S.me = me.usuario; } catch {}
  if (S.me && S.me.rol === "colaborador") return startCollab(me);
  $("#app").classList.remove("hidden");
  try { S.cfg = await api("api/ajustes"); } catch { return; }
  try { S.me = (await api("api/me")).usuario; } catch {}
  if (S.me) {
    if (S.me.idioma && S.me.idioma !== window.HAMNA_LANG) { window.hamnaSetLang(S.me.idioma); return; }
    if (!S.me.idioma) api("api/mi-idioma", { method: "PUT", json: { idioma: window.HAMNA_LANG } }).catch(() => {});
  }
  applyRole();
  updateNodeLabel();
  if (isAdmin()) api("api/actualizaciones").then(markUpdate).catch(() => {});
  S.polling = true;
  await poll();
  if (!S.clockTimer) S.clockTimer = setInterval(tickClock, 1000);
  const q = new URLSearchParams(location.search).get("tab");
  let saved = ""; try { saved = localStorage.getItem("hamna.tab") || ""; } catch {}
  const pedida = location.hash.slice(1) || q || saved || "conexiones";   // la primera vez: el Dashboard
  showTab(pedida);
}

/* ── Monitor del equipo ──────────────────────────────────────────────────────
   Los datos vienen en /api/status (sin consultas extra). */
const fmtB = (b) => b == null ? "—" : b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : b >= 1e6 ? Math.round(b / 1e6) + " MB" : Math.round(b / 1e3) + " kB";
const fmtRate = (b) => b == null ? "—" : b >= 125000 ? (b * 8 / 1e6).toFixed(1) + " Mb/s" : Math.round(b * 8 / 1e3) + " kb/s";
function setBar(id, pct) {
  const el = $(id); if (!el) return;
  el.style.width = (pct == null ? 0 : Math.min(100, pct)) + "%";
  el.className = pct >= 90 ? "bad" : pct >= 75 ? "warn" : "";
}
function renderSys(d, ver) {
  if (ver && $("#appVer").textContent !== "v" + ver) $("#appVer").textContent = "v" + ver;
  if (!d) { $("#sideMon").classList.add("hidden"); return; }
  $("#sideMon").classList.remove("hidden");
  const L = (es, en) => (window.HAMNA_LANG === "es" ? es : en);
  $$("#sideMon [data-l]").forEach((el) => {
    const k = el.dataset.l, en = { "Equipo": "System", "Disco": "Disk", "Temp.": "Temp.", "Carga": "Load" }[k];
    el.textContent = window.HAMNA_LANG === "es" ? k : (en || k);
  });
  // Esta zona es translate="no" (números): sus títulos se ponen aquí
  $$("#sideMon [data-t]").forEach((el) => { el.title = el.dataset.t === "rx" ? L("Bajada", "Download") : L("Subida", "Upload"); });
  setBar("#mbCpu", d.cpu); $("#mvCpu").textContent = d.cpu == null ? "—" : Math.round(d.cpu) + " %";
  const mp = d.mem && d.mem.total ? (d.mem.usada / d.mem.total) * 100 : null;
  setBar("#mbMem", mp); $("#mvMem").textContent = d.mem ? `${fmtB(d.mem.usada)} / ${fmtB(d.mem.total)}` : "—";
  const dp = d.disco && d.disco.total ? (d.disco.usada / d.disco.total) * 100 : null;
  setBar("#mbDisk", dp); $("#mvDisk").textContent = d.disco ? `${fmtB(d.disco.usada)} / ${fmtB(d.disco.total)}` : "—";
  $("#tmCpu").textContent = d.cpu == null ? "—" : Math.round(d.cpu) + " %";
  $("#tmCpu").className = d.cpu >= 90 ? "bad" : d.cpu >= 75 ? "warn" : "";
  $("#tmTemp").textContent = d.temp == null ? "—" : Math.round(d.temp) + " °C";
  $("#tmTemp").className = d.temp >= 80 ? "bad" : d.temp >= 70 ? "warn" : "";
  $(".tm-temp").classList.toggle("hidden", d.temp == null);
  const t = $("#mvTemp");
  t.textContent = d.temp == null ? "—" : d.temp.toFixed(1) + " °C";
  t.className = d.temp >= 80 ? "bad" : d.temp >= 70 ? "warn" : "";
  const ld = $("#mvLoad");
  ld.textContent = d.carga == null ? "—" : d.carga.toFixed(2);
  ld.className = d.carga >= d.nucleos ? "bad" : d.carga >= d.nucleos * 0.75 ? "warn" : "";
  $("#mvRx").textContent = fmtRate(d.rx_bps); $("#mvTx").textContent = fmtRate(d.tx_bps);
  if (d.encendido_s != null) {
    const s = d.encendido_s, dd = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), mm = Math.floor((s % 3600) / 60);
    $("#monUp").textContent = L("encendido ", "up ") + (dd ? `${dd} d ${hh} h` : hh ? `${hh} h ${mm} min` : `${mm} min`);
  }
  $("#sideMon").title = L("Datos del equipo del nodo · se actualizan con el estado", "Node system data · updated with the status");
}

/* ── Logo ────────────────────────────────────────────────────────────────── */
function applyLogo(url) {
  S.logo = url || "";
  for (const id of ["#brandLogo", "#loginLogo", "#topLogo"]) {
    const img = $(id);
    if (url) { if (img.getAttribute("src") !== url) img.src = url; img.classList.remove("hidden"); }
    else { img.removeAttribute("src"); img.classList.add("hidden"); }
  }
  const pv = $("#logoPreview");
  if (pv) pv.innerHTML = url ? `<img src="${esc(url)}" alt="Logo">` : '<span class="muted">Sin logo</span>';
  const del = $("#btnLogoDel");
  if (del) del.classList.toggle("hidden", !url);
}
/* Reduce la imagen en el navegador (máx. 400 px) para que el nodo no procese nada */
function shrinkImage(file, max = 400) {
  return new Promise((res, rej) => {
    if (file.type === "image/gif") return res(file);           // conservar animación
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, max / Math.max(img.width, img.height));
      if (k === 1 && file.size < 300 * 1024) return res(file);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      // WEBP conserva la transparencia; si el navegador no lo sabe hacer, devuelve PNG
      c.toBlob((b) => b ? res(b) : rej(new Error("No pude leer la imagen")), "image/webp", 0.9);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("No pude leer la imagen")); };
    img.src = url;
  });
}
$("#logoFile").onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  try {
    const blob = await shrinkImage(file);
    const ext = { "image/webp": ".webp", "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif" }[blob.type] || ".png";
    const fd = new FormData(); fd.append("archivo", blob, "logo" + ext);
    const r = await upload("api/ajustes/logo", fd);
    applyLogo(r.logo); toast("Logo guardado");
  } catch (err) { toast(err.message, true); }
};
$("#btnLogoDel").onclick = async () => {
  if (!(await confirmBox("¿Quitar el logo?", "Quitar"))) return;
  const r = await run(() => api("api/ajustes/logo", { method: "DELETE" }), "Logo quitado");
  applyLogo(r.logo);
};

/* ── Pestañas ────────────────────────────────────────────────────────────── */
$$("#tabs button").forEach((b) => (b.onclick = () => { showTab(b.dataset.tab); closeDrawer(); }));

/* ── Menú de hamburguesa ──────────────────────────────────────────────────────
   Computadora: la barra lateral se esconde y se recuerda. Celular: cajón. */
const isMobile = () => matchMedia("(max-width: 960px)").matches;
function syncMenuBtn() {
  const open = isMobile() ? document.body.classList.contains("nav-open") : !document.body.classList.contains("nav-collapsed");
  $("#btnMenu").setAttribute("aria-expanded", String(open));
}
function closeDrawer() { document.body.classList.remove("nav-open"); syncMenuBtn(); }
$("#btnMenu").onclick = () => {
  if (isMobile()) document.body.classList.toggle("nav-open");
  else {
    document.body.classList.remove("nav-collapsed");
    try { localStorage.setItem("hamna.nav", "open"); } catch {}
  }
  syncMenuBtn();
};
$("#btnHideMenu").onclick = () => {
  if (isMobile()) return closeDrawer();
  document.body.classList.add("nav-collapsed");
  try { localStorage.setItem("hamna.nav", "collapsed"); } catch {}
  syncMenuBtn();
};
$("#scrim").onclick = closeDrawer;
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });
try { if (localStorage.getItem("hamna.nav") === "collapsed") document.body.classList.add("nav-collapsed"); } catch {}
const TABS = ["conexiones", "prog", "eventos", "secciones", "grab", "nodos", "cron", "ajustes"];
const TAB_ALIAS = { dashboard: "conexiones", sesiones: "conexiones" };   // nombres anteriores o nuevos de la misma vista
window.addEventListener("hashchange", () => { const t = TAB_ALIAS[location.hash.slice(1)] || location.hash.slice(1); if (TABS.includes(t) && t !== S.tab) showTab(t); });
function showTab(t) {
  t = TAB_ALIAS[t] || t;
  if (!TABS.includes(t)) t = "prog";
  if (t === "ajustes" && S.me && S.me.rol !== "admin") t = "prog";
  if (t === "cron" && S.me && S.me.rol === "lectura") t = "prog";
  if (S.tab === "conexiones" && t !== "conexiones") stopSesiones();
  if (t !== "nodos") clearTimeout(S.nodosT);
  S.tab = t;
  try { localStorage.setItem("hamna.tab", t); } catch {}
  if (location.hash.slice(1) !== t) history.replaceState(null, "", "#" + t);
  $$("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
  $$(".view").forEach((v) => v.classList.toggle("hidden", v.id !== "view-" + t));
  ({ prog: loadProgTab, eventos: loadEventos, secciones: loadSecciones, conexiones: loadSesiones, grab: loadGrab, nodos: loadNodos, cron: loadCron, ajustes: loadAjustes })[t]();
  window.scrollTo(0, 0);
}

const sysChips = (list) => (list || []).map(([k, t]) => `<span class="sys-chip ${esc(k)}" translate="no" title="${window.HAMNA_LANG === "es" ? "Tipo de nodo detectado" : "Detected node type"}">${esc(t)}</span>`).join("");
function updateNodeLabel() {
  const c = S.cfg || {};
  $("#topStation").textContent = c.station_name || (c.node ? "Nodo " + c.node : "HAMNA Web");
  $("#nodeLabel").innerHTML = (c.station_name ? `<b>${esc(c.station_name)}</b>` : "") +
    `<span class="node-line">${c.node ? `<span class="sys-chip num" translate="no" title="${LG("Número de nodo", "Node number")}">#${esc(c.node)}</span>` : ""}<span id="sysChips" class="node-line"></span></span>`;
  // Etiqueta de color con el tipo de nodo detectado (ASL3 / ASL / HamVOIP / IRLP; puede haber dos)
  getInfo().then((i) => {
    const s = i.sistemas || {}, out = [];
    if (s.asl) out.push(i.sabor === "hamvoip" ? ["hamvoip", "HamVOIP"] : ["asl", i.sabor === "asl3" ? "ASL3" : "ASL"]);
    if (s.irlp) out.push(["irlp", "IRLP"]);
    if (!out.length && c.backend && c.backend !== "auto") out.push(["", c.backend.toUpperCase()]);
    const box = $("#sysChips");
    if (box) box.innerHTML = sysChips(out);
  }).catch(() => {});
}

/* ── Estado al aire ──────────────────────────────────────────────────────────
   Para no cargar la Raspberry: cada segundo solo mientras hay algo al aire,
   cada 5 s el resto del tiempo y nada con la pestaña oculta. El reloj avanza
   solo en el navegador con la hora que mandó el nodo. */
const POLL_LIVE = 1000, POLL_IDLE = 5000;
function schedulePoll() {
  clearTimeout(S.pollTimer);
  if (!S.polling || document.hidden) return;
  S.pollTimer = setTimeout(poll, S.status && S.status.on_air ? POLL_LIVE : POLL_IDLE);
}
document.addEventListener("visibilitychange", () => {
  if (!S.polling) return;
  if (document.hidden) { clearTimeout(S.pollTimer); stopSesiones(); }
  else { poll(); if (S.tab === "conexiones") loadSesiones(); }
});
const pad2 = (n) => String(n).padStart(2, "0");
function tickClock() {
  if (S.tzOff == null || document.hidden) return;
  const now = Date.now() + S.skew;
  const loc = new Date(now + S.tzOff), utc = new Date(now);
  $("#clockLocal").textContent = `${pad2(loc.getUTCHours())}:${pad2(loc.getUTCMinutes())}:${pad2(loc.getUTCSeconds())}`;
  $("#clockUtc").textContent = `UTC ${pad2(utc.getUTCHours())}:${pad2(utc.getUTCMinutes())}`;
  $("#clockTop").textContent = $("#clockLocal").textContent;
  if (!(S.status && S.status.on_air)) tickProg();
  renderRec();
}
// ── Escuchar en vivo ─────────────────────────────────────────────────────────
// El nodo manda µ-law 8 kHz; aquí se decodifica y se reproduce con Web Audio.
const LIVE = { on: false, ctx: null, ctrl: null, next: 0 };
const MULAW = (() => {
  const t = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const u = ~i & 0xff, exp = (u >> 4) & 7, s = (((u & 0x0f) << 3) + 0x84) << exp;
    t[i] = ((u & 0x80) ? -(s - 0x84) : (s - 0x84)) / 32768;
  }
  return t;
})();
function irlpBtn(lv) {
  if (!S.me || S.me.rol !== "admin") return "";
  return lv.irlp_activado
    ? `<div class="actions" style="margin-top:8px"><button type="button" class="btn sm ghost" data-irlplive="0">Apagar escuchar en vivo</button></div>`
    : `<div class="actions"><button type="button" class="btn sm primary" data-irlplive="1">🔊 Encender escuchar en vivo</button></div>`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-irlplive]");
  if (!b) return;
  const on = b.dataset.irlplive === "1";
  if (!on && !(await confirmBox("Ya no se podrá escuchar ni grabar este nodo desde la página. ¿Apagar?", "Apagar"))) return;
  busy(b, true, on ? "Probando…" : "Apagando…");
  try {
    await api("api/en-vivo/irlp", { method: "POST", json: { on } });
    toast(on ? "Listo: escuchar en vivo encendido" : "Escuchar en vivo apagado");
  } catch (err) { toast(err.message); }
  busy(b, false);
  try { renderLive((await api("api/status")).envivo); } catch {}
});
function renderLive(lv) {
  if (!lv) return;
  $$(".live-btn").forEach((b) => b.classList.toggle("hidden", !lv.configurado && !LIVE.on));
  const box = $("#liveBox");
  if (!box || box.closest(".hidden")) return;
  const n = lv.oyentes.length;
  const html = lv.configurado
    ? `<div class="live-box"><h4>🔊 Audio en vivo</h4>
        <div class="muted" style="font-size:.84rem">${lv.recibiendo ? LG("Recibiendo audio del nodo", "Receiving audio from the node") : LG("Sin audio del nodo en los últimos segundos", "No audio from the node in the last few seconds")} · ${n} ${LG(n === 1 ? "persona escuchando" : "personas escuchando", n === 1 ? "person listening" : "people listening")}</div>
        ${n ? `<ul class="upd-list">${lv.oyentes.map((o) => `<li><span class="d">${esc(o.usuario)}</span><span>${esc(o.ip)} · ${fmt(o.desde)}</span></li>`).join("")}</ul>` : ""}${lv.tipo === "irlp" ? irlpBtn(lv) : ""}</div>`
    : lv.tipo === "irlp" ? `<div class="live-box"><h4>🔊 Audio en vivo</h4>
        <p class="muted" style="margin:0 0 8px">Escuchar este nodo IRLP desde la página (reflector, estaciones locales y HAMNA al aire) y grabar los reportes. Está apagado. Al encenderlo, HAMNA agrega un bloque en <code>/home/irlp/.asoundrc</code> y lo prueba; si algo falla, lo deja como estaba.</p>
        ${irlpBtn(lv)}${lv.error ? `<p class="muted">${esc(lv.error)}</p>` : ""}</div>`
    : `<div class="live-box"><h4>🔊 Audio en vivo</h4>
        <p class="muted" style="margin:0 0 6px">Para escuchar el nodo desde esta página, agrega esta línea en la sección de tu nodo en <code>/etc/asterisk/rpt.conf</code> y reinicia Asterisk cuando no haya emisión:</p>
        <pre translate="no">outstreamcmd = /opt/hamna-web/bin/hamna-live</pre>${lv.error ? `<p class="muted">${esc(lv.error)}</p>` : ""}</div>`;
  if (box.innerHTML !== html) box.innerHTML = html;
}
async function liveStart() {
  LIVE.on = true;
  $$(".live-btn").forEach((b) => { b.classList.add("on", "wait"); b.title = "Detener"; });
  const Ctx = window.AudioContext || window.webkitAudioContext;
  LIVE.ctx = new Ctx();
  LIVE.next = 0;
  LIVE.ctrl = new AbortController();
  try {
    const r = await fetch("api/en-vivo", { credentials: "same-origin", signal: LIVE.ctrl.signal });
    if (!r.ok) {
      let msg = "No se pudo conectar";
      try { msg = (await r.json()).error || msg; } catch {}
      throw new Error(msg);
    }
    const rd = r.body.getReader();
    for (;;) {
      const { value, done } = await rd.read();
      if (done || !LIVE.on) break;
      if (value && value.length) livePlay(value);
    }
    if (LIVE.on) toast("Se cortó el audio en vivo", true);
  } catch (e) {
    if (LIVE.on && e.name !== "AbortError") toast(e.message, true);
  }
  liveStop();
}
function livePlay(bytes) {
  const ctx = LIVE.ctx, buf = ctx.createBuffer(1, bytes.length, 8000), d = buf.getChannelData(0);
  for (let i = 0; i < bytes.length; i++) d[i] = MULAW[bytes[i]];
  const now = ctx.currentTime;
  if (LIVE.next < now + 0.05) LIVE.next = now + 0.4;   // se vació el colchón: 0.4 s de margen
  if (LIVE.next > now + 3) return;                     // demasiado atrasado: tirar este pedazo
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start(LIVE.next);
  LIVE.next += buf.duration;
  if (LIVE.wait !== false) { $$(".live-btn").forEach((b) => b.classList.remove("wait")); LIVE.wait = false; }
}
function liveStop() {
  LIVE.on = false;
  try { LIVE.ctrl && LIVE.ctrl.abort(); } catch {}
  try { LIVE.ctx && LIVE.ctx.close(); } catch {}
  LIVE.ctx = LIVE.ctrl = null;
  LIVE.wait = true;
  $$(".live-btn").forEach((b) => { b.classList.remove("on", "wait"); b.title = "Escuchar el nodo en vivo"; });
}

async function poll() {
  clearTimeout(S.pollTimer);
  let s;
  try { s = await api("api/status"); } catch { schedulePoll(); return; }
  S.status = s;
  renderSys(s.sys, s.version);
  renderLive(s.envivo);
  renderHealthBadge(s.salud);
  renderAsterisk(s.asterisk);
  S.rec = s.grabacion || {}; S.recAt = Date.now();
  renderRec();
  if (S.tab === "grab" && !!S.rec.grabando !== !!S.recLista) loadGrab();
  if (s.ts) {
    // Hora del nodo: s.now (hora local) y s.ts (época UTC) → desfase y zona horaria
    const [d, t] = s.now.split(" "), [Y, M, D] = d.split("-").map(Number), [h, m, x] = t.split(":").map(Number);
    S.skew = s.ts * 1000 - Date.now();
    S.tzOff = Math.round((Date.UTC(Y, M - 1, D, h, m, x) - s.ts * 1000) / 60000) * 60000;
    tickClock();
  } else {
    $("#clockLocal").textContent = s.now.slice(11);
    $("#clockUtc").textContent = "UTC " + s.utc;
  }
  schedulePoll();
  const live = s.on_air;
  $("#onair").classList.toggle("live", live && s.state === "tx");
  $("#brandDot").classList.toggle("live", live && s.state === "tx");
  $("#topDot").classList.toggle("live", live && s.state === "tx");
  const pill = $("#airPill");
  const map = { tx: ["AL AIRE", "tx"], gap: ["INTERVALO", "wait"], paused: ["PAUSA", "wait"],
    manual_pause: ["EN PAUSA", "wait"], preparing: ["PREPARANDO", "prep"], idle: ["FUERA DEL AIRE", ""] };
  const [txt, cls] = map[live ? s.state : "idle"] || map.idle;
  pill.textContent = txt; pill.className = "pill " + cls;
  $("#airCountdown").textContent = s.countdown != null && s.state !== "manual_pause" ? s.countdown + " s" : "";
  const sec = s.secciones[s.cur_sec];
  $("#airEvento").textContent = live ? s.evento : (s.error ? "Error: " + s.error : "—");
  $("#airSeccion").textContent = live && sec ? `Sección ${s.cur_sec + 1}/${s.secciones.length} · ${sec.nombre}` : "";
  const sp = sec && sec.duracion ? (s.sec_pos / sec.duracion) * 100 : 0;
  $("#barSec").style.width = (live ? Math.min(100, sp) : 0) + "%";
  $("#barTotal").style.width = (live && s.total ? Math.min(100, (s.elapsed / s.total) * 100) : 0) + "%";
  // Tiempo restante / duración (sección y evento completo)
  const left = (a, b) => fmt(Math.max(0, (b || 0) - (a || 0)));
  $("#airSecTime").textContent = live && sec ? `Sección: faltan ${left(s.sec_pos, sec.duracion)} / ${fmt(sec.duracion)}` : "";
  $("#airTotalTime").textContent = live ? `Evento: faltan ${left(s.elapsed, s.total)} / ${fmt(s.total)}` : "";
  $("#ctlPause").classList.toggle("hidden", s.state === "manual_pause");
  $("#ctlResume").classList.toggle("hidden", s.state !== "manual_pause");
  $("#ctlPause").disabled = !(live && s.state === "tx");
  $("#ctlSkip").disabled = !(live && (s.state === "paused" || s.state === "gap"));
  $("#ctlNext").disabled = !live || s.origen === "prueba";
  $("#ctlPrev").disabled = !live || s.origen === "prueba" || s.state === "preparing";
  $("#ctlStop").disabled = !live;
  const logKey = s.log.length ? s.log.length + s.log[s.log.length - 1].t + s.log[s.log.length - 1].msg : "";
  if (logKey !== S.logKey) {   // reconstruir la bitácora solo si cambió
    S.logKey = logKey;
    $("#airLog").innerHTML = s.log.map((l) => `<div class="${l.level}">${esc(l.t)}  ${esc(l.msg)}</div>`).join("");
  }
  // Resaltar la sección al aire en el detalle del evento
  $$("#eventoDetail .sec-row").forEach((r) =>
    r.classList.toggle("on", live && s.evento_id === S.evSel && +r.dataset.idx === s.cur_sec));
  if (S.wasLive !== live) { S.wasLive = live; if (S.tab === "prog") loadProg(); }
  tickProg();
}
const txCmd = (c) => run(() => api("api/tx/" + c, { method: "POST" })).then(() => setTimeout(poll, 300), () => {});
$("#ctlPause").onclick = () => txCmd("pause");
$("#ctlResume").onclick = () => txCmd("resume");
$("#ctlSkip").onclick = () => txCmd("skip_pause");
$("#ctlNext").onclick = () => txCmd("next");
$("#ctlPrev").onclick = () => txCmd("prev");
$("#ctlStop").onclick = async () => { if (await confirmBox("¿Detener la transmisión?", "Detener")) txCmd("stop"); };
$("#ctlLog").onclick = () => $("#airLog").classList.toggle("hidden");

async function txStart(eid, nombre) {
  const s = S.status;
  const msg = s && s.on_air ? `Hay una transmisión al aire («${s.evento}»). Se detendrá para iniciar «${nombre}». ¿Continuar?`
    : `¿Transmitir «${nombre}» ahora?`;
  if (!(await confirmBox(msg, "📡 Transmitir"))) return;
  await run(() => api("api/tx/start", { method: "POST", json: { evento_id: eid } }), "Iniciando transmisión");
  setTimeout(poll, 300);
}

/* ── Programación ────────────────────────────────────────────────────────── */
async function loadProg() {
  const [prog, ev] = await Promise.all([api("api/programacion"), api("api/eventos")]);
  S.prog = prog; S.eventos = ev.eventos; S.tipos = ev.tipos;
  $("#evCnt").textContent = prog.length || "";
  S.progLoaded = Date.now();
  renderProg();
  renderDiasNodo();
  loadCronEntries().then((ch) => { if (ch && S.tab === "prog") renderProg(); });
}
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
function cambioText(c) {
  const [y, m, d] = c.fecha.split("-").map(Number);
  const h = { verano: " (Horario de Verano)", invierno: " (Horario de Invierno)" }[c.horario] || " (cambio de horario)";
  return `A partir del ${d} ${MESES[m - 1]} ${y} será a las ${c.hora_local}${h}`;
}

/* "2026-12-24" → "24 Dic" (o "24 Dic 2027" si no es de este año) */
function diaCorto(s, conAnio) {
  const [y, m, d] = String(s).split("-").map(Number);
  if (!y || !m || !d) return s;
  const mes = LG(MESES[m - 1], ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]);
  return `${d} ${mes}` + (conAnio || y !== new Date().getFullYear() ? " " + y : "");
}
function progFinTxt(p) {
  if (!p.hasta || p.recurrencia === "ninguna") return "";
  return `<div class="meta">${p.terminada ? LG("La serie terminó el ", "The series ended on ") : LG("Hasta el ", "Until ")}${esc(diaCorto(p.hasta, true))}</div>`;
}
function recText(p) {
  if (p.recurrencia === "semanal") return "Cada " + DIAS[new Date(p.fecha + "T12:00").getDay()];
  if (p.recurrencia === "ninguna") return "Una vez · " + p.fecha;
  return REC[p.recurrencia] || p.recurrencia;
}
function renderProg() {
  const live = S.status && S.status.on_air ? S.status.evento_id : null;
  const today = (S.status ? S.status.now : "").slice(0, 10);
  const el = $("#progList");
  if (!S.prog.length) {
    el.innerHTML = `<p class="empty">No hay nada programado.<br>Crea primero un evento con sus secciones y luego prográmalo aquí.</p>`;
    $("#nextCard").classList.add("hidden");
    return;
  }
  // Primero lo que está al aire; luego por la próxima hora (lo que sigue arriba);
  // al final lo desactivado o sin fechas.
  const rank = (p) => (live && p.evento_id === live ? -1 : p.activo && p.faltan_s != null ? p.faltan_s : Infinity);
  S.prog = S.prog.slice().sort((a, b) => rank(a) - rank(b));
  // La franja del próximo evento va pegada encima de su tarjeta
  const nxt = S.prog.find((p) => p.activo && p.faltan_s != null && p.evento_id !== live);
  el.innerHTML = S.prog.map((p) => progCard(p, { live, today, next: p === nxt, interruptor: true, acciones: `
        <button class="btn sm primary" data-act="tx" data-id="${p.evento_id}" data-n="${esc(p.evento_nombre)}">📡 Transmitir ahora</button>
        <button class="btn sm ok-soft" data-act="edit" data-id="${p.id}">✏️ ${LG("Editar", "Edit")}</button>
        <button class="btn sm ghost" data-act="links" data-id="${p.id}" title="${LG("Conexiones automáticas de esta programación", "Automatic connections of this schedule")}">🔗</button>
        <button class="btn sm ghost" data-act="del" data-id="${p.id}" title="${LG("Borrar", "Delete")}">🗑</button>` })).join("");
  $("#nextCard").classList.add("hidden");
  tickProg();
}
/* Días sin transmisión del nodo: ningún evento sale esos días (también los de «una sola vez»); los anuncios sí */
async function renderDiasNodo() {
  const box = $("#diasNodo"); if (!box) return;
  let d; try { d = await api("api/dias-sin-tx"); } catch { box.innerHTML = ""; return; }
  const prox = d.proximos || [];
  box.innerHTML = `<span class="muted">🚫 ${LG("Días sin transmisión del nodo", "Node days off")}:</span>
    ${prox.length ? prox.slice(0, 8).map((x) => `<span class="chip warn">${esc(diaCorto(x))}</span>`).join("") + (prox.length > 8 ? ` <span class="muted">+${prox.length - 8}</span>` : "")
      : `<span class="muted">${LG("ninguno", "none")}</span>`}
    ${S.me && S.me.rol === "lectura" ? "" : `<button type="button" class="btn sm" id="diasNodoEdit">${LG("Editar", "Edit")}</button>`}`;
  const b = $("#diasNodoEdit"); if (b) b.onclick = () => diasNodoForm(d.dias || []);
}
function diasNodoForm(inicial) {
  let dias = inicial.slice();
  openModal(LG("Días sin transmisión del nodo", "Node days off"), `<form id="dnForm">
    <p class="muted" style="margin:0 0 10px">${LG("Ningún evento sale esos días, tampoco los programados «una sola vez», y no cuentan para la numeración. Los anuncios y la fuente de avisos sí salen. Agrégalos antes de que pasen: un día que ya pasó cambia la numeración de lo que salió ese día.",
      "No event goes out on those days, not even the ones scheduled «once», and they don't count for the numbering. Announcements and the alerts source still go out. Add them before they come: a past day changes the numbering of what went out that day.")}</p>
    <div class="row gap"><input type="date" id="dnDia"><button type="button" class="btn sm" id="dnAdd">＋ ${LG("Agregar", "Add")}</button></div>
    <div class="row gap wrap" id="dnList" style="margin-top:10px"></div>
    <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">${LG("Cancelar", "Cancel")}</button><button class="btn primary">${LG("Guardar", "Save")}</button></div></form>`);
  const hoy = new Date().toISOString().slice(0, 10);
  const pinta = () => {
    $("#dnList").innerHTML = dias.length ? dias.map((x) => `<span class="chip warn ${x < hoy ? "off" : ""}">${esc(diaCorto(x, true))}
      <button type="button" class="btn-x" data-quita="${esc(x)}" aria-label="${LG("Quitar", "Remove")}">✕</button></span>`).join("")
      : `<span class="muted">${LG("Sin días: todos los eventos salen como están programados.", "No days: every event goes out as scheduled.")}</span>`;
  };
  $("#dnAdd").onclick = () => {
    const v = $("#dnDia").value;
    if (!v) return toast(LG("Elige un día", "Pick a day"), true);
    if (!dias.includes(v)) { dias.push(v); dias.sort(); }
    $("#dnDia").value = ""; pinta();
  };
  $("#dnList").onclick = (e) => {
    const x = e.target.closest("[data-quita]"); if (!x) return;
    dias = dias.filter((d) => d !== x.dataset.quita); pinta();
  };
  $("#dnForm").onsubmit = async (e) => {
    e.preventDefault();
    await run(() => api("api/dias-sin-tx", { method: "PUT", json: { dias } }), LG("Días guardados", "Days saved"));
    closeModal(); loadProg();
  };
  pinta();
}
/* Tarjeta de una programación (Programación y «Mis secciones» del colaborador) */
function progCard(p, { live = null, today = "", next = false, acciones = "", interruptor = false } = {}) {
    const isToday = p.proxima && p.proxima.startsWith(today);
    const strip = next ? `<div class="next-strip"><div><span class="lbl">Próximo evento</span>
        <small>${esc(p.proxima)}</small></div><div class="cd" id="nextLeft" data-left="${p.faltan_s}"></div></div>` : "";
    return `<div class="prog-slot ${next ? "is-next" : ""}">${strip}<div class="card ${!p.activo ? "off" : ""} ${live === p.evento_id ? "live" : isToday ? "today" : ""}">
      <div class="row" style="justify-content:space-between"><span class="when">${esc(p.hora_local || p.hora)}${p.nodo_zona_corta ? `<small class="zone">${esc(p.nodo_zona_corta)}</small>` : ""}</span>
        <span class="row gap">${live === p.evento_id ? '<span class="chip live">AL AIRE</span>' : isToday ? '<span class="chip ok">HOY</span>' : ""}
        ${interruptor ? `<label class="switch" title="${p.activo ? LG("Activa: clic para pausarla", "Active: click to pause it") : LG("Pausada: clic para activarla", "Paused: click to activate it")}"><input type="checkbox" data-progon="${p.id}" ${p.activo ? "checked" : ""}><span></span></label>` : ""}</span></div>
      <h3>${esc(p.evento_nombre)} ${numChip(p)}</h3>
      <div class="meta">${esc(recText(p))}${p.evento_tipo ? " · " + esc(p.evento_tipo) : ""}</div>
      ${p.zona && p.zona !== p.nodo_zona ? `<div class="meta here">Se emite desde: <b>${esc(p.hora)} ${esc(p.zona_corta || zoneShort(p))}</b></div>` : ""}
      ${p.cambio ? `<div class="meta tz-warn">${esc(cambioText(p.cambio))}</div>` : ""}
      ${progFinTxt(p)}${(p.saltos || []).length ? `<div class="meta prog-saltos">${LG("No sale", "Not on air")}: ${p.saltos.map((d) => `<s>${esc(diaCorto(d))}</s>`).join(" · ")}</div>` : ""}
      <div class="meta" data-left="${p.faltan_s ?? ""}">${p.activo ? (p.proxima ? "Próxima: " + esc(p.proxima) + " · en <b class='left'>" + fmtLeft(p.faltan_s) + "</b>" : "Sin próximas fechas") : "Desactivada"}</div>
      ${p.conex_propias ? `<div class="meta">🔗 ${LG("Conexiones propias", "Own connections")}: ${(p.conexiones || []).length ? (p.conexiones || []).map((a) => linkText(a)).join(" · ") : LG("ninguna", "none")}</div>` : ""}
      ${progTimeline(p)}
      <div class="actions">${acciones}</div></div></div>`;
}
/* Conexiones de una programación: las del evento (como siempre) o propias (issue #14). Cada cambio se guarda
   al momento, como en el evento; a mano el evento usa las suyas. */
async function progLinks(p) {
  const [d, info] = await Promise.all([run(() => api(`api/programacion/${p.id}/conexiones`)), getInfo()]);
  const sis = info.sistemas || {};
  const guarda = async (propias, items, msg) => {
    try {
      Object.assign(d, await run(() => api(`api/programacion/${p.id}/conexiones`, { method: "PUT", json: { propias, items } }), msg));
      loadProg();
    } catch { /* el aviso ya salió; se vuelve a mostrar como estaba */ }
    pinta();
  };
  const fila = (a, i, editable) => `<div class="link-row" data-i="${i}">
      <span class="when">${linkWhen(a)}</span>
      <span><span class="chip ${a.sistema}">${a.sistema.toUpperCase()}</span> ${linkText(a)}</span>
      ${editable ? `<span class="mini"><button type="button" class="btn" data-pl="edit" title="${LG("Editar", "Edit")}">✎</button><button type="button" class="btn" data-pl="rm" title="${LG("Quitar", "Remove")}">✕</button></span>` : "<span></span>"}</div>`;
  const pinta = () => {
    const lista = d.propias ? d.items : d.evento;
    openModal(LG("Conexiones de esta programación", "Connections of this schedule"), `
      <p class="muted" style="margin:0 0 10px"><b>${esc(p.evento_nombre)}</b> · ${esc(recText(p))} · ${esc(p.hora_local || p.hora)}</p>
      <div class="seg" id="plSeg"><button type="button" data-propias="0" class="${d.propias ? "" : "active"}">${LG("Las del evento", "The event's")} (${d.evento.length})</button>
        <button type="button" data-propias="1" class="${d.propias ? "active" : ""}">${LG("Propias de esta programación", "Own for this schedule")}</button></div>
      <p class="muted" style="margin:0 0 8px">${d.propias
        ? LG("Cuando esta programación lanza el evento, se usan estas en lugar de las del evento. Si lanzas el evento a mano, se usan las del evento.", "When this schedule starts the event, these are used instead of the event's. If you start the event by hand, the event's are used.")
        : LG("Se usan las del evento (se editan en Eventos → el evento). Elige «Propias» para que este horario conecte a otro lado.", "The event's are used (edit them in Events → the event). Pick «Own» so this time slot connects somewhere else.")}</p>
      <div id="plList">${lista.length ? lista.map((a, i) => fila(a, i, d.propias)).join("") : `<p class="muted">${LG("No conecta ni desconecta nada.", "It doesn't connect or disconnect anything.")}</p>`}</div>
      ${d.propias ? `<div class="row gap wrap" style="margin-top:8px"><button type="button" class="btn" id="plAdd">+ ${LG("Agregar conexión o desconexión", "Add a connection or disconnection")}</button>
        ${!d.items.length && d.evento.length ? `<button type="button" class="btn ghost" id="plCopia">${LG("Copiar las del evento", "Copy the event's")}</button>` : ""}</div>` : ""}
      <div class="modal-actions"><button type="button" class="btn primary" onclick="closeModal()">${LG("Listo", "Done")}</button></div>`);
    $("#plSeg").onclick = (e) => {
      const b = e.target.closest("[data-propias]"); if (!b) return;
      const propias = b.dataset.propias === "1";
      if (propias !== d.propias) guarda(propias, d.items, propias ? LG("Usa sus propias conexiones", "Uses its own connections") : LG("Usa las del evento", "Uses the event's"));
    };
    const add = $("#plAdd");
    if (add) add.onclick = () => linkForm(null, sis, (a) => guarda(true, [...d.items, a], LG("Conexión agregada", "Connection added")));
    const copia = $("#plCopia");
    if (copia) copia.onclick = () => guarda(true, d.evento.map(({ id, ...a }) => a), LG("Copiadas", "Copied"));
    $("#plList").onclick = async (e) => {
      const b = e.target.closest("[data-pl]"); if (!b) return;
      const i = +b.closest(".link-row").dataset.i;
      if (b.dataset.pl === "rm") guarda(true, d.items.filter((_, j) => j !== i), LG("Quitada", "Removed"));
      else linkForm(d.items[i], sis, (n) => guarda(true, d.items.map((x, j) => (j === i ? n : x)), LG("Guardada", "Saved")));
    };
  };
  pinta();
}
function tickProg() {
  if (S.tab !== "prog" || !S.progLoaded) return;
  const passed = Math.floor((Date.now() - S.progLoaded) / 1000);
  const nl = $("#nextLeft");
  if (nl) {
    const left = +nl.dataset.left - passed;
    if (left < -5) { S.progLoaded = 0; loadProg(); return; }
    nl.textContent = left > 86400 ? fmtLeft(left) : fmt(Math.max(0, left));
  }
  $$("#progList [data-left]").forEach((m) => {
    const b = $(".left", m);
    if (b && m.dataset.left !== "") b.textContent = fmtLeft(Math.max(0, +m.dataset.left - passed));
  });
}
$("#progList").onclick = async (e) => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const id = +b.dataset.id, p = S.prog.find((x) => x.id === id);
  if (b.dataset.act === "tx") return txStart(id, b.dataset.n);
  if (b.dataset.act === "edit") return progForm(p);
  if (b.dataset.act === "links") return progLinks(p);
  if (b.dataset.act === "del" && (await confirmBox(`¿Borrar la programación de «${p.evento_nombre}» a las ${p.hora}?`, "Borrar"))) {
    await run(() => api("api/programacion/" + id, { method: "DELETE" }), "Borrada"); loadProg();
  }
};
$("#progList").addEventListener("change", async (e) => {
  const t = e.target.closest("[data-progon]"); if (!t) return;
  const p = S.prog.find((x) => x.id === +t.dataset.progon); if (!p) return;
  try { await run(() => api("api/programacion/" + p.id, { method: "PUT", json: { ...p, activo: t.checked } }), t.checked ? LG("Programación activada", "Schedule activated") : LG("Programación pausada", "Schedule paused")); }
  catch { t.checked = !t.checked; }
  loadProg();
});
$("#btnNewProg").onclick = async () => {
  if (!S.eventos.length) await loadProg();
  if (!S.eventos.length) return toast("Primero crea un evento en la pestaña Eventos", true);
  progForm(null);
};
/* "2026-11-08", "20:00", "America/Chicago" → "02:00" (hora UTC); +1/-1 si cambia de día */
function zonedToUtc(fecha, hora, zone) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha || ""), h = /^(\d{2}):(\d{2})/.exec(hora || "");
  if (!m || !h) return "";
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +h[1], +h[2]);
  let utc = guess;
  try {
    if (zone) {
      const fmt = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23",
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
      const off = (t) => {   // minutos que la zona va adelantada a UTC en el instante t
        const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
        return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - t) / 60000;
      };
      utc = guess - off(guess) * 60000;
      utc = guess - off(utc) * 60000;         // segunda vuelta por si cruza el cambio de horario
    }
  } catch { return ""; }
  const d = new Date(utc), dd = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) -
    Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}` +
    (dd ? (window.HAMNA_LANG === "es" ? (dd > 0 ? " del día siguiente" : " del día anterior")
      : (dd > 0 ? " next day" : " previous day")) : "");
}
/* Diferencia con UTC de una zona: "(UTC−6)" o "(UTC−6, verano UTC−5)" */
function utcOffsetMin(zone, t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - Math.floor(t / 60000) * 60000) / 60000);
}
function fmtOff(min) {
  const s = min < 0 ? "−" : "+", a = Math.abs(min);
  return "UTC" + (a ? s + Math.floor(a / 60) + (a % 60 ? ":" + String(a % 60).padStart(2, "0") : "") : "");
}
function utcLabel(zone) {
  if (!zone) return "";
  try {
    const y = new Date().getUTCFullYear();
    const a = utcOffsetMin(zone, Date.UTC(y, 0, 15, 12)), b = utcOffsetMin(zone, Date.UTC(y, 6, 15, 12));
    if (a === b) return `(${fmtOff(a)})`;
    const std = Math.min(a, b), dst = Math.max(a, b);
    return `(${fmtOff(std)}, ${window.HAMNA_LANG === "es" ? "verano" : "summer"} ${fmtOff(dst)})`;
  } catch { return ""; }
}
function zoneShort(p) {
  const n = p.zona_nombre || p.zona;
  return n.split(" · ")[0].split(" (")[0];
}
async function progForm(p) {
  const today = (S.status ? S.status.now : new Date().toISOString()).slice(0, 10);
  p = p || { evento_id: S.evSel || S.eventos[0].id, fecha: today, hora: "20:00", recurrencia: "semanal", activo: 1, zona: "" };
  if (!S.zonas) { try { S.zonas = await api("api/zonas"); } catch { S.zonas = { nodo: "", zonas: [] }; } }
  const zs = S.zonas.zonas.slice();
  if (p.zona && !zs.some((z) => z.id === p.zona)) zs.push({ id: p.zona, nombre: p.zona });
  openModal(p.id ? "Editar programación" : "Programar evento", `
    <form id="pf" class="an-form" autocomplete="off">
      <label>Evento<select name="evento_id">${S.eventos.map((e) =>
        `<option value="${e.id}" ${e.id === p.evento_id ? "selected" : ""}>${esc(e.nombre)}</option>`).join("")}</select></label>
      <div class="an-sec"><b>${LG("Cuándo", "When")}</b>
      <div class="seg" id="pfRec">${Object.entries(REC).map(([k, v]) => `<button type="button" data-rec="${k}">${v}</button>`).join("")}</div>
      <input type="hidden" name="recurrencia" value="${esc(p.recurrencia)}">
      <div class="grid2">
        <label>Fecha (o primera fecha)<input type="date" name="fecha" value="${esc(p.fecha)}" required></label>
        <label>Hora <span class="utc-hint" id="utcHint" translate="no"></span><input type="time" name="hora" value="${esc(p.hora)}" required></label>
      </div>
      <label>Zona horaria del programa<select name="zona">${zs.map((z) =>
        `<option value="${esc(z.id)}" ${z.id === (p.zona || "") ? "selected" : ""}>${esc(z.nombre)} ${esc(utcLabel(z.id || S.zonas.nodo))}</option>`).join("")}</select>
        <small>La hora y el día se toman en esa zona y HAMNA los convierte a la hora del nodo para cada fecha: si esa zona cambia de horario, el evento se recorre solo. Zona del nodo: ${esc(S.zonas.nodo || "—")}.</small></label>
      <small class="muted an-hint" id="recHint"></small>
      </div>
      <div id="pfSerie" class="an-sec"><b>${LG("Excepciones (opcional)", "Exceptions (optional)")}</b>
        <label>Hasta (opcional)<input type="date" name="hasta" value="${esc(p.hasta || "")}">
          <small>Último día de la serie. Vacío = sigue sin fin.</small></label>
        <label>No sale estos días
          <div class="row gap"><input type="date" id="pfSinDia"><button type="button" class="btn sm" id="pfSinAdd">＋ Agregar</button></div>
          <small>Días en que no se transmite aunque la repetición diga que toca (Navidad, Año Nuevo, un concurso…). Tampoco cuentan para la numeración.</small></label>
        <div class="row gap wrap" id="pfSinList"></div>
      </div>
      <div class="an-sec pf-activa"><label class="switch"><input type="checkbox" name="activo" ${p.activo ? "checked" : ""}><span></span></label>
        <span><b>${LG("Activa", "Active")}</b> <small class="muted">${LG("Si la pausas, no sale al aire hasta que la vuelvas a prender.", "If you pause it, it doesn't go on air until you turn it back on.")}</small></span></div>
      <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Cancelar</button>
      <button class="btn primary">Guardar</button></div>
    </form>`);
  const f = $("#pf");
  const hint = () => { const d = new Date(f.fecha.value + "T12:00");
    $("#recHint").textContent = f.recurrencia.value === "semanal" && !isNaN(d) ? "Cada " + DIAS[d.getDay()] + " a las " + f.hora.value : ""; };
  // Hora en UTC entre paréntesis (respeta el horario de verano de esa fecha y zona)
  const utc = () => {
    const z = f.zona.value || S.zonas.nodo || "", u = zonedToUtc(f.fecha.value, f.hora.value, z);
    $("#utcHint").textContent = u ? "(" + u.replace(/^(\d\d:\d\d)/, "$1 UTC") + ")" : "";
  };
  // Días sin transmisión: chips con ✕; solo para lo que se repite
  let sinDias = String(p.sin_dias || "").split(",").map((x) => x.trim()).filter(Boolean);
  const pintaSin = () => {
    $("#pfSinList").innerHTML = sinDias.map((d) => `<span class="chip warn">${esc(diaCorto(d, true))}
      <button type="button" class="btn-x" data-quita="${esc(d)}" aria-label="${LG("Quitar", "Remove")}">✕</button></span>`).join("");
  };
  const serie = () => $("#pfSerie").classList.toggle("hidden", f.recurrencia.value === "ninguna");
  const setRec = (r) => {
    f.recurrencia.value = r;
    $$("#pfRec button").forEach((b) => b.classList.toggle("active", b.dataset.rec === r));
    hint(); serie();
  };
  $("#pfRec").onclick = (e) => { const b = e.target.closest("[data-rec]"); if (b) setRec(b.dataset.rec); };
  $("#pfSinAdd").onclick = () => {
    const v = $("#pfSinDia").value;
    if (!v) return toast(LG("Elige un día", "Pick a day"), true);
    if (!sinDias.includes(v)) { sinDias.push(v); sinDias.sort(); }
    $("#pfSinDia").value = ""; pintaSin();
  };
  $("#pfSinList").onclick = (e) => {
    const b = e.target.closest("[data-quita]"); if (!b) return;
    sinDias = sinDias.filter((d) => d !== b.dataset.quita); pintaSin();
  };
  pintaSin(); setRec(f.recurrencia.value || "semanal");
  f.oninput = () => { hint(); utc(); serie(); }; f.onchange = utc; hint(); utc();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const data = { evento_id: +f.evento_id.value, fecha: f.fecha.value, hora: f.hora.value,
      recurrencia: f.recurrencia.value, activo: f.activo.checked, zona: f.zona.value,
      hasta: f.recurrencia.value === "ninguna" ? "" : f.hasta.value, sin_dias: f.recurrencia.value === "ninguna" ? [] : sinDias };
    await run(() => api("api/programacion" + (p.id ? "/" + p.id : ""), { method: p.id ? "PUT" : "POST", json: data }), "Guardado");
    closeModal(); loadProg();
  };
}

/* ── Eventos ─────────────────────────────────────────────────────────────── */
async function loadEventos() {
  const ev = await api("api/eventos");
  S.eventos = ev.eventos; S.tipos = ev.tipos;
  const el = $("#eventosList");
  el.innerHTML = S.eventos.length ? S.eventos.map((e) => `
    <button class="list-item ${e.id === S.evSel ? "active" : ""}" data-id="${e.id}">
      <b>${esc(e.nombre)}</b> ${numChip(e)}
      <small>${evSummary(e)}</small>
    </button>`).join("") : `<p class="empty">Aún no hay eventos.</p>`;
  if (S.evSel && S.eventos.some((e) => e.id === S.evSel)) loadEvento(S.evSel);
  else { S.evSel = null; $("#eventoDetail").innerHTML = `<p class="empty">Elige un evento para ver y ordenar sus secciones.</p>`; }
}
$("#eventosList").onclick = (e) => {
  const b = e.target.closest(".list-item"); if (!b) return;
  S.evSel = +b.dataset.id;
  $$("#eventosList .list-item").forEach((x) => x.classList.toggle("active", x === b));
  loadEvento(S.evSel);
};
async function loadEvento(id) {
  const ev = await api("api/eventos/" + id);
  S.evDet = ev;
  const secs = ev.secciones;
  const tot = secs.reduce((a, s) => a + (s.duracion || 0), 0);
  const cont = secs.filter((s) => s.contabilizable);
  $("#eventoDetail").innerHTML = `
    <div class="detail-head">
      <div><h2>${esc(ev.nombre)} ${numChip(ev)}</h2>
      <div class="muted">${esc(ev.tipo || "")}</div></div>
      <div class="row gap wrap">
        <button class="btn primary" id="evTx">📡 Transmitir ahora</button>
        <button class="btn ro" id="evExport" ${secs.length ? "" : "disabled"}>⬇ Exportar</button>
        <button class="btn" id="evSerie" ${secs.length ? "" : "disabled"} title="${LG("El evento con sus secciones, para importarlo en otro nodo", "The event with its sections, to import it on another node")}">📦 ${LG("Serie", "Series")}</button>
        <button class="btn ok-soft" id="evEdit">Editar</button>
        <button class="btn danger-soft" id="evDel">Borrar</button>
      </div>
    </div>
    <div class="totals"><span>Duración total <b>${fmt(tot)}</b></span>
      <span>Contabilizables <b>${cont.length}</b> · ${fmt(cont.reduce((a, s) => a + (s.duracion || 0), 0))}</span>
      ${ev.num_auto ? `<span>🔢 ${ev.num ? esc(numTexto(ev.num)) : "Numeración automática: falta programar el evento"}</span>` : ""}</div>
    <div id="evSecs">${secs.length ? secs.map((s, i) => `
      <div class="sec-row" data-idx="${i}" data-id="${s.id}">
        <span class="n">${i + 1}</span>
        <span class="name"><span class="chip ${s.tipo}">${s.tipo}</span> ${esc(s.nombre)}${s.regenerar_antes ? " 🔄" : ""}${s.url ? ' <span title="' + LG("Texto desde una dirección", "Text from an address") + '">🌐</span>' : ""}
          <small>${fmt(s.duracion)}${s.tiene_audio ? "" : " · ⚠ sin audio"}${secVozTxt(s, ev)}</small></span>
        <label class="check" title="Cuenta para {num_secciones}" style="margin:0"><input type="checkbox" data-cont ${s.contabilizable ? "checked" : ""}></label>
        <span class="mini">
          <button class="btn" data-mv="-1" ${i === 0 ? "disabled" : ""} title="Mover arriba">↑</button>
          <button class="btn" data-mv="1" ${i === secs.length - 1 ? "disabled" : ""} title="Mover abajo">↓</button>
          <button class="btn" data-rm title="Quitar del evento">✕</button>
        </span>
      </div>`).join("") : `<p class="empty">Este evento no tiene secciones.</p>`}</div>
    <div class="row gap" style="margin-top:12px"><button class="btn" id="evAdd">+ Agregar secciones</button></div>
    <div class="links" id="evVoces"></div>
    <div class="links" id="evLinks"></div>
    <div class="links" id="evSync"></div>
    <div class="links" id="evShare"></div>`;
  renderLinks(ev);
  renderVoces(ev);
  renderSync(ev);
  renderShare(ev);
  $("#evTx").onclick = () => txStart(ev.id, ev.nombre);
  $("#evExport").onclick = () => exportForm(ev);
  $("#evSerie").onclick = () => serieExportar(ev);
  $("#evEdit").onclick = () => eventoForm(ev);
  $("#evDel").onclick = async () => {
    if (!(await confirmBox(`¿Borrar el evento «${ev.nombre}» y su programación? Las secciones se conservan en la biblioteca.`, "Borrar"))) return;
    await run(() => api("api/eventos/" + ev.id, { method: "DELETE" }), "Evento borrado");
    S.evSel = null; loadEventos();
  };
  $("#evAdd").onclick = () => addSecciones(ev);
  $("#evSecs").onclick = async (e) => {
    const row = e.target.closest(".sec-row"); if (!row) return;
    const sid = +row.dataset.id;
    const b = e.target.closest("button");
    if (b && b.dataset.mv) {
      const ids = secs.map((s) => s.id), i = ids.indexOf(sid), j = i + +b.dataset.mv;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      vocesAviso(await run(() => api(`api/eventos/${ev.id}/orden`, { method: "PUT", json: { ids } })));
      loadEvento(ev.id);
    } else if (b && "rm" in b.dataset) {
      vocesAviso(await run(() => api(`api/eventos/${ev.id}/secciones/${sid}`, { method: "DELETE" })));
      loadEventos();
    }
  };
  $("#evSecs").onchange = async (e) => {
    if (!("cont" in e.target.dataset)) return;
    const sid = +e.target.closest(".sec-row").dataset.id;
    await run(() => api(`api/eventos/${ev.id}/secciones/${sid}/contabilizable`, { method: "PUT", json: { value: e.target.checked } }));
    loadEvento(ev.id);
  };
}
/* ── Voces por turno (issue #7) ───────────────────────────────────────────── */
const vozCorta = (n) => String(n || "").replace(/^[a-z]{2,3}-[A-Z0-9]{2,8}-/, "").replace(/Neural$/, "");
/* En el renglón de una sección de voz: con qué voz sale y si se está generando otra vez */
function secVozTxt(s, ev) {
  if (s.tipo !== "TTS") return "";
  let v = "";
  if (s.voz_propia) v = vozCorta((anVozDe(s) || {}).azure_voice);
  else if ((ev.voces || []).length && s.voz_turno) v = vozCorta((anVozDe({ voz: s.voz_turno }) || {}).azure_voice) + " · " + LG("turno", "rotation");
  return (v ? ` · 🎙 <span translate="no">${esc(v)}</span>` : "") + (s.generando ? " · ⏳ " + LG("generando la voz", "generating the voice") : "");
}
function vocesAviso(r) {
  const n = r && r.voces_cambian;
  if (n) toast(LG(`${n} sección${n === 1 ? "" : "es"} cambia${n === 1 ? "" : "n"} de voz por turno: se generan otra vez en segundo plano`,
    `${n} section${n === 1 ? "" : "s"} change voice by rotation: regenerating in the background`));
}
async function renderVoces(ev) {
  const box = $("#evVoces"); if (!box) return;
  const tts = ev.secciones.filter((s) => s.tipo === "TTS");
  if (!tts.length && !(ev.voces || []).length) { box.innerHTML = ""; return; }
  const azure = ((S.cfg && S.cfg.tts_engine) || "azure") === "azure";
  const lista = (ev.voces || []).slice();
  const libres = tts.filter((s) => !s.voz_propia).length;
  const pinta = () => {
    box.innerHTML = `<h3>🎙 Voces por turno</h3>
      <p class="muted" style="margin:0 0 8px">${LG(`Las secciones de voz sin voz propia (${libres} en este evento) toman una voz de la lista por turno, en el orden del evento: la primera la voz 1, la segunda la voz 2… y vuelta a empezar. Las de audio no gastan turno y la voz propia de una sección sigue mandando.`,
        `Voice sections without their own voice (${libres} in this event) take a voice from the list in turn, in the event's order: the first one voice 1, the second voice 2… and around again. Audio sections don't use a turn and a section's own voice still wins.`)}</p>
      ${azure ? "" : `<p class="warn-txt">⚠ ${LG("Las voces por turno son de Azure: con otro motor de voz (Ajustes → Voz) no se usan.", "Rotation voices are Azure voices: with another voice engine (Settings → Voice) they aren't used.")}</p>`}
      ${lista.map((n, i) => `<div class="link-row"><span class="when">${LG("Voz", "Voice")} ${i + 1}</span><span translate="no">${esc(vozCorta(n))} <small class="muted">${esc(n)}</small></span>
        <span class="mini"><button class="btn" data-vmv="-1" data-i="${i}" ${i ? "" : "disabled"}>↑</button><button class="btn" data-vmv="1" data-i="${i}" ${i < lista.length - 1 ? "" : "disabled"}>↓</button><button class="btn" data-vrm="${i}">✕</button></span></div>`).join("")
        || `<p class="muted" style="margin:0 0 8px">${LG("Sin voces por turno: cada sección sale con la suya o con la de Ajustes.", "No rotation voices: each section uses its own or the one in Settings.")}</p>`}
      <div class="row gap wrap" style="margin-top:8px"><select id="evVozSel" style="max-width:320px"><option value="">${LG("Cargando voces…", "Loading voices…")}</option></select>
        <button type="button" class="btn" id="evVozAdd">＋ ${LG("Agregar", "Add")}</button>
        <button type="button" class="btn primary" id="evVozSave">${LG("Guardar voces", "Save voices")}</button></div>`;
    const sel = $("#evVozSel");
    const llena = () => {
      sel.innerHTML = (S.anVoces || []).map((v) => `<option value="${esc(v.name)}">${esc(v.display)} · ${esc(v.locale)}</option>`).join("");
    };
    if (S.anVoces) llena();
    else if (azure) api("api/anuncios/voces").then((r) => { S.anVoces = r.voces; llena(); })
      .catch((e) => { sel.innerHTML = `<option value="">${esc(e.message)}</option>`; });
    else sel.innerHTML = "";
    $("#evVozAdd").onclick = () => { if (!sel.value) return; lista.push(sel.value); pinta(); };
    $("#evVozSave").onclick = async () => {
      const r = await run(() => api(`api/eventos/${ev.id}/voces`, { method: "PUT", json: { voces: lista } }), LG("Voces guardadas", "Voices saved"));
      vocesAviso(r); loadEvento(ev.id);
    };
  };
  box.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.vrm !== undefined) { lista.splice(+b.dataset.vrm, 1); pinta(); }
    else if (b.dataset.vmv) { const i = +b.dataset.i, j = i + +b.dataset.vmv; [lista[i], lista[j]] = [lista[j], lista[i]]; pinta(); }
  };
  pinta();
}
/* ── Exportar secciones a un solo archivo ────────────────────────────────── */
async function exportForm(ev) {
  let info;
  try { info = await api("api/exportar/formatos"); } catch (e) { return toast(e.message, true); }
  let pref = {};
  try { pref = JSON.parse(localStorage.getItem("hamna.export") || "{}"); } catch {}
  const items = ev.secciones.map((s) => ({ ...s, on: !!s.tiene_audio }));
  const fmtOk = info.formatos.includes(pref.formato) ? pref.formato : info.formatos[0];
  openModal("Exportar: " + ev.nombre, `
    <p class="muted" style="margin-top:0">Elige y ordena las secciones. Se unen en un solo archivo para descargar. El orden aquí no cambia el del evento.</p>
    <div class="row gap wrap" style="margin-bottom:8px">
      <button type="button" class="btn sm" id="exAll">✓ Todas</button>
      <button type="button" class="btn sm" id="exNone">✗ Ninguna</button>
      <span class="muted" id="exSum"></span>
    </div>
    <div id="exList" class="ex-list"></div>
    <div class="grid2" style="margin-top:12px">
      <label>Silencio entre secciones (s)<input type="number" id="exGap" min="0" max="60" step="0.5" value="${pref.silencio ?? 5}"></label>
      <label>Formato<select id="exFmt">${info.formatos.map((f) =>
        `<option value="${f}" ${f === fmtOk ? "selected" : ""}>${f.toUpperCase()}</option>`).join("")}</select>
        ${info.formatos.includes("mp3") ? "" : "<small>Este nodo no puede crear MP3 (no tiene ffmpeg ni lame).</small>"}</label>
    </div>
    <label class="check"><input type="checkbox" id="exNorm" ${pref.normalizar ? "checked" : ""}> Nivelar el volumen de cada sección</label>
    <label id="exTgtWrap" class="${pref.normalizar ? "" : "hidden"}">Nivel objetivo (LUFS)<input type="number" id="exTgt" min="-40" max="-6" step="0.5" value="${pref.objetivo ?? info.objetivo}">
      <small>-16 es común para escuchar en el teléfono; -23 es el estándar de radiodifusión.</small></label>
    <div id="exProg" class="hidden" style="margin-top:12px">
      <progress id="exBar" max="1" value="0" style="width:100%"></progress>
      <small id="exMsg" class="muted"></small>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn" onclick="closeModal()">Cerrar</button>
      <button type="button" class="btn primary" id="exGo">⬇ Exportar</button>
    </div>`);
  const draw = () => {
    $("#exList").innerHTML = items.map((s, i) => `
      <div class="sec-row" data-i="${i}">
        <label class="check" style="margin:0"><input type="checkbox" data-on ${s.on ? "checked" : ""}></label>
        <span class="name">${esc(s.nombre)}<small>${fmt(s.duracion)}${s.tiene_audio ? "" : " · ⚠ sin audio, se omite"}</small></span>
        <span class="mini">
          <button type="button" class="btn" data-mv="-1" ${i === 0 ? "disabled" : ""} title="Mover arriba">↑</button>
          <button type="button" class="btn" data-mv="1" ${i === items.length - 1 ? "disabled" : ""} title="Mover abajo">↓</button>
        </span>
      </div>`).join("");
    const sel = items.filter((s) => s.on && s.tiene_audio);
    const gap = Math.max(0, +$("#exGap").value || 0);
    $("#exSum").textContent = `${sel.length} de ${items.length} · ${fmt(sel.reduce((a, s) => a + (s.duracion || 0), 0) + gap * Math.max(0, sel.length - 1))}`;
  };
  draw();
  $("#exAll").onclick = () => { items.forEach((s) => (s.on = true)); draw(); };
  $("#exNone").onclick = () => { items.forEach((s) => (s.on = false)); draw(); };
  $("#exGap").oninput = draw;
  $("#exNorm").onchange = () => $("#exTgtWrap").classList.toggle("hidden", !$("#exNorm").checked);
  $("#exList").onchange = (e) => {
    if (!("on" in e.target.dataset)) return;
    items[+e.target.closest(".sec-row").dataset.i].on = e.target.checked; draw();
  };
  $("#exList").onclick = (e) => {
    const b = e.target.closest("button[data-mv]"); if (!b) return;
    const i = +b.closest(".sec-row").dataset.i, j = i + +b.dataset.mv;
    [items[i], items[j]] = [items[j], items[i]]; draw();
  };
  $("#exGo").onclick = async () => {
    const sel = items.filter((s) => s.on);
    if (!sel.length) return toast("Selecciona al menos una sección", true);
    if (!sel.some((s) => s.tiene_audio)) return toast("Ninguna de las secciones elegidas tiene audio", true);
    const body = { secciones: sel.map((s) => s.id), silencio: +$("#exGap").value || 0,
      formato: $("#exFmt").value, normalizar: $("#exNorm").checked, objetivo: +$("#exTgt").value || info.objetivo };
    try { localStorage.setItem("hamna.export", JSON.stringify(body.normalizar ? { ...body, secciones: undefined } : { ...body, secciones: undefined, objetivo: undefined })); } catch {}
    const go = $("#exGo"); busy(go, true, "Exportando…");
    $("#exProg").classList.remove("hidden"); $("#exMsg").textContent = "Iniciando…";
    let jid;
    try { jid = (await api(`api/eventos/${ev.id}/exportar`, { method: "POST", json: body })).id; }
    catch (e) { busy(go, false); $("#exMsg").textContent = "❌ " + e.message; return; }
    const poll = async () => {
      if (!$("#exBar")) return;          // se cerró la ventana: el archivo se sigue preparando
      let j;
      try { j = await api("api/exportar/" + jid); } catch (e) { $("#exMsg").textContent = "❌ " + e.message; busy(go, false); return; }
      $("#exBar").max = j.total; $("#exBar").value = j.paso;
      $("#exMsg").textContent = j.mensaje;
      if (j.estado === "trabajando") return setTimeout(poll, 1000);
      busy(go, false);
      if (j.estado === "error") { $("#exMsg").textContent = "❌ " + j.error; return; }
      const url = `api/exportar/${jid}/archivo`;
      const omit = j.omitidas.length ? ` · se omitieron sin audio: ${j.omitidas.join(", ")}` : "";
      $("#exMsg").innerHTML = `✅ Listo: ${fmt(j.duracion)} · ${(j.tamano / 1048576).toFixed(1)} MB${esc(omit)} · <a href="${url}" download="${esc(j.nombre)}" translate="no">${esc(j.nombre)}</a>`;
      const a = document.createElement("a"); a.href = url; a.download = j.nombre;
      document.body.appendChild(a); a.click(); a.remove();
    };
    poll();
  };
}

/* ── Series: exportar un evento completo e importarlo en otro nodo (issue #5) ── */
function serieExportar(ev) {
  const tts = ev.secciones.filter((s) => s.tipo === "TTS").length;
  openModal(LG("Exportar la serie: ", "Export the series: ") + ev.nombre, `
    <p class="muted" style="margin-top:0">${LG("Un .zip con el evento, sus secciones en orden (texto, voz, título, cuáles cuentan) y sus audios. En otro nodo se importa en Secciones → 📦 Importar serie.",
      "A .zip with the event, its sections in order (text, voice, title, which ones count) and their audio. On another node, import it in Sections → 📦 Import series.")}</p>
    ${tts ? `<label class="check"><input type="checkbox" id="seVoz" checked> ${LG(`Incluir el audio de las ${tts} secciones de voz`, `Include the audio of the ${tts} voice sections`)}</label>
      <small class="muted" style="display:block;margin:-4px 0 8px 26px">${LG("Así el otro nodo las tiene igual sin generarlas (no necesita Azure). Sin el audio, el archivo pesa menos y allá se generan con su voz.",
        "That way the other node has them as they are without generating them (no Azure needed). Without the audio, the file is smaller and they're generated there.")}</small>` : ""}
    <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">${LG("Cerrar", "Close")}</button>
      <a class="btn primary" id="seGo" href="api/eventos/${ev.id}/serie">📦 ${LG("Descargar", "Download")}</a></div>`);
  const voz = $("#seVoz");
  if (voz) voz.onchange = () => ($("#seGo").href = `api/eventos/${ev.id}/serie?voz=${voz.checked ? 1 : 0}`);
  $("#seGo").onclick = () => setTimeout(closeModal, 300);
}
$("#secSerie").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  const fd = new FormData(); fd.append("archivo", f);
  let r;
  try { r = await run(() => api("api/serie/revisar", { method: "POST", form: fd })); } catch { return; }
  if (!S.eventos) { try { S.eventos = (await api("api/eventos")).eventos; } catch {} }
  serieImportar(r);
};
function serieImportar(r) {
  const pl = r.plan, ev = pl.evento;
  const COMO = { archivo: LG("audio del archivo", "audio from the file"), generar: LG("la voz se genera aquí", "the voice is generated here"),
    existente: LG("se usa la de aquí", "the one here is used") };
  const fila = (s) => `<div class="sec-row ${s.error ? "se-mal" : ""}">
      <span class="n">${s.n}</span>
      <span class="name"><span class="chip ${esc(s.tipo)}">${esc(s.tipo || "?")}</span> ${esc(s.nombre || LG("(sin nombre)", "(no name)"))}
        <small>${s.error ? "❌ " + esc(s.error) : (s.existe ? "♻ " + LG("Ya hay una con ese nombre", "One with that name already exists") : "✚ " + LG("Nueva", "New")) + (s.como ? " · " + (COMO[s.como] || esc(s.como)) : "")}${s.nota ? " · ⚠ " + esc(s.nota) : ""}</small></span></div>`;
  openModal(LG("Importar serie", "Import series"), `
    <form id="siF" class="an-form" autocomplete="off">
      <p class="muted" style="margin-top:0"><b translate="no">${esc(r.archivo)}</b> · ${pl.total} ${LG("secciones", "sections")}${pl.audios ? ` · ${pl.audios} ${LG("con audio", "with audio")}` : ""}${pl.con_error ? ` · <span class="warn-t">${pl.con_error} ${LG("con error (se saltan)", "with errors (skipped)")}</span>` : ""}</p>
      <div class="an-sec"><b>${LG("Evento", "Event")}</b>
        <label class="check"><input type="checkbox" id="siCrear" ${ev.nombre ? "checked" : ""}> ${LG("Crear un evento con estas secciones, en este orden", "Create an event with these sections, in this order")}</label>
        <label id="siNomWrap">${LG("Nombre del evento", "Event name")}<input id="siNom" maxlength="120" value="${esc(ev.nombre)}">
          <small class="muted" id="siNomHint"></small></label>
        ${ev.voces.length ? `<small class="muted">🎙 ${LG("Voces por turno", "Rotation voices")}: <span translate="no">${ev.voces.map(esc).join(", ")}</span></small>` : ""}
        ${ev.aviso ? `<small class="warn-t">⚠ ${esc(ev.aviso)}</small>` : ""}</div>
      ${pl.existen ? `<div class="an-sec"><b>${LG(`${pl.existen} ya existen aquí con el mismo nombre`, `${pl.existen} already exist here with the same name`)}</b>
        <div class="seg" id="siExi"><button type="button" data-v="usar" class="active">♻ ${LG("Usar las de aquí", "Use the ones here")}</button><button type="button" data-v="nuevas">✚ ${LG("Crear otras", "Create new ones")}</button></div>
        <small class="muted">${LG("«Usar» no las cambia: sólo las pone en el evento. Una de audio que no trae su archivo siempre usa la de aquí.", "«Use» doesn't change them: it only adds them to the event. An audio one without its file always uses the one here.")}${ev.voces.length
          ? " " + LG("Si creas el evento, sus voces por turno sí cambian las de voz que no tengan voz propia: se vuelven a generar, también en otros eventos donde estén.",
            "If you create the event, its rotation voices do change the voice ones without a voice of their own: they're generated again, also in other events that use them.") : ""}</small></div>` : ""}
      <details class="an-logwrap" ${pl.con_error || pl.total <= 12 ? "open" : ""}><summary>${LG("Qué va a crear", "What it will create")} <span class="muted">(${pl.total})</span></summary>
        <div class="ex-list">${pl.secciones.map(fila).join("")}</div></details>
      <div id="siProg" class="hidden" style="margin-top:12px"><progress id="siBar" max="1" value="0" style="width:100%"></progress><small id="siMsg" class="muted"></small></div>
      <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">${LG("Cerrar", "Close")}</button>
        <button class="btn primary" id="siGo" ${pl.con_error === pl.total ? "disabled" : ""}>📦 ${LG("Importar", "Import")}</button></div>
    </form>`);
  let existentes = "usar";
  const hint = () => {
    const crear = $("#siCrear").checked;
    $("#siNomWrap").classList.toggle("hidden", !crear);
    const n = $("#siNom").value.trim().toLowerCase();
    const ya = crear && (S.eventos || []).some((e) => e.nombre.trim().toLowerCase() === n);
    $("#siNomHint").textContent = ya ? LG("⚠ Ya hay un evento con ese nombre: se crea otro aparte. Cámbiale el nombre si quieres distinguirlos.",
      "⚠ An event with that name already exists: a separate one is created. Rename it to tell them apart.") : "";
  };
  $("#siCrear").onchange = hint; $("#siNom").oninput = hint; hint();
  const seg = $("#siExi");
  if (seg) seg.onclick = (e) => {
    const b = e.target.closest("[data-v]"); if (!b) return;
    existentes = b.dataset.v; $$("#siExi button").forEach((x) => x.classList.toggle("active", x === b));
  };
  $("#siF").onsubmit = async (e) => {
    e.preventDefault();
    const crear = $("#siCrear").checked, nombre = $("#siNom").value.trim();
    if (crear && !nombre) return toast(LG("Ponle nombre al evento", "Give the event a name"), true);
    const go = $("#siGo"); busy(go, true, LG("Importando…", "Importing…"));
    $("#siProg").classList.remove("hidden"); $("#siMsg").textContent = LG("Empezando…", "Starting…");
    let jid;
    try { jid = (await api("api/serie/importar", { method: "POST", json: { token: r.token, evento: { crear, nombre }, existentes } })).id; }
    catch (err) { busy(go, false); $("#siMsg").textContent = "❌ " + err.message; return; }
    const poll = async () => {
      let j;
      try { j = await api("api/serie/importar/" + jid); } catch (err) { if ($("#siMsg")) $("#siMsg").textContent = "❌ " + err.message; return; }
      if ($("#siBar")) { $("#siBar").max = j.total; $("#siBar").value = j.paso; $("#siMsg").textContent = j.mensaje; }
      if (j.estado === "trabajando") return setTimeout(poll, 1000);
      go.classList.add("hidden");
      if (j.estado === "error") { toast(j.mensaje, true); if ($("#siMsg")) $("#siMsg").innerHTML = "❌ " + esc(j.mensaje) + (j.errores.length ? `<br><span class="warn-t">⚠ ${j.errores.map(esc).join("<br>")}</span>` : ""); return; }
      toast(j.mensaje, !!j.errores.length);
      if ($("#siMsg")) $("#siMsg").innerHTML = "✅ " + esc(j.mensaje) + (j.errores.length ? `<br><span class="warn-t">⚠ ${j.errores.map(esc).join("<br>")}</span>` : "");
      try { S.eventos = (await api("api/eventos")).eventos; } catch {}
      loadSecciones();
    };
    poll();
  };
}

/* ── Conexiones automáticas de un evento ─────────────────────────────────── */
const ACC = { conectar: "Conectar", desconectar: "Desconectar", desconectar_todo: "Desconectar todo" };
const MODO = { transceptor: "transceptor", monitor: "solo monitor", monitor_local: "monitor local", permanente: "permanente" };
const evSummary = (e) => `${e.num_secciones} secciones · ${fmt(e.duracion_total)}${e.tipo ? " · " + esc(e.tipo) : ""}${e.num_conexiones ? " · 🔗 " + e.num_conexiones : ""}`;
function linkText(a) {
  if (a.sistema === "irlp") return a.accion === "conectar" ? `Conectar a ${esc(a.destino)}` : "Desconectar (end)";
  if (a.accion === "desconectar_todo") return "Desconectar todos los enlaces";
  if (a.accion === "desconectar") return `Desconectar ${esc(a.destino)}`;
  return `Conectar a ${esc(a.destino)}${a.modo && a.modo !== "transceptor" ? ` <span class="muted">(${MODO[a.modo]})</span>` : ""}`;
}
function linkWhen(a) {
  const m = +a.minutos || 0;
  if (a.momento === "antes") return m ? `${m} min antes` : "Al iniciar";
  return m ? `${m} min después` : "Al terminar";
}
async function renderLinks(ev) {
  const info = await getInfo();
  const sis = info.sistemas || {};
  const list = ev.conexiones || [];
  const none = !sis.asl && !sis.irlp;
  const det = [sis.asl && "ASL" + (sis.asl_nodo ? " " + sis.asl_nodo : ""), sis.irlp && "IRLP"].filter(Boolean).join(" y ");
  $("#evLinks").innerHTML = `
    <h3>Conexiones automáticas</h3>
    <p class="muted" style="margin:0 0 8px">Se ejecutan al lanzar el evento (a mano o programado) y al terminar, aunque lo detengas.
      «N min antes» solo se adelanta cuando el evento está programado; a mano se hace al iniciar.
      <br>${none ? LG("⚠ No detecté ASL ni IRLP en este equipo: las acciones no podrán ejecutarse.", "⚠ Neither ASL nor IRLP was detected on this device: actions won't be able to run.") : LG("Detectado en este nodo: ", "Detected on this node: ") + esc(det) + "."}</p>
    <div id="lkList">${list.length ? list.map((a, i) => `
      <div class="link-row" data-i="${i}">
        <span class="when">${linkWhen(a)}</span>
        <span><span class="chip ${a.sistema}">${a.sistema.toUpperCase()}</span> ${linkText(a)}</span>
        <span class="mini">
          <button class="btn" data-act="test" title="Ejecutar ahora">▶</button>
          <button class="btn" data-act="edit" title="Editar">✎</button>
          <button class="btn" data-act="rm" title="Quitar">✕</button>
        </span>
      </div>`).join("") : `<p class="muted">Este evento no conecta ni desconecta nada.</p>`}</div>
    <div class="row gap" style="margin-top:8px"><button class="btn" id="lkAdd">+ Agregar conexión o desconexión</button></div>`;
  const save = async (items) => {
    const r = await run(() => api(`api/eventos/${ev.id}/conexiones`, { method: "PUT", json: { items } }), "Conexiones guardadas");
    ev.conexiones = r.conexiones; renderLinks(ev); refreshEventosList();
  };
  $("#lkAdd").onclick = () => linkForm(null, sis, (a) => save([...list, a]));
  $("#lkList").onclick = async (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const i = +b.closest(".link-row").dataset.i, a = list[i];
    if (b.dataset.act === "rm") {
      if (await confirmBox("¿Quitar esta acción del evento?", "Quitar")) save(list.filter((_, j) => j !== i));
    } else if (b.dataset.act === "edit") {
      linkForm(a, sis, (n) => save(list.map((x, j) => (j === i ? n : x))));
    } else if (b.dataset.act === "test") {
      const what = a.sistema.toUpperCase() + ": " + linkText(a).replace(/<[^>]+>/g, "");
      if (!(await confirmBox(`¿Ejecutar ahora «${what}»? Esto cambia los enlaces reales del nodo.`, "Ejecutar"))) return;
      busy(b, true, "…");
      try { const r = await api("api/conexiones/probar", { method: "POST", json: a }); toast("Hecho: " + r.comando); }
      catch (err) { toast(err.message, true); }
      finally { busy(b, false); }
    }
  };
}
async function refreshEventosList() {
  const ev = await api("api/eventos");
  S.eventos = ev.eventos;
  $$("#eventosList .list-item").forEach((b) => {
    const e = S.eventos.find((x) => x.id === +b.dataset.id);
    if (e) b.querySelector("small").innerHTML = evSummary(e);
  });
}
function linkForm(a, sis, onSave) {
  const avail = ["asl", "irlp"].filter((x) => sis[x]);
  const opts = avail.length ? avail : ["asl", "irlp"];
  a = a || { sistema: opts[0], accion: "conectar", destino: "", modo: "transceptor", momento: "antes", minutos: 0 };
  if (!opts.includes(a.sistema)) opts.push(a.sistema);
  openModal("Conexión o desconexión", `
    <form id="lf">
      <div class="grid2">
        <label>Sistema<select name="sistema">${opts.map((x) => `<option value="${x}" ${x === a.sistema ? "selected" : ""}>${x.toUpperCase()}</option>`).join("")}</select></label>
        <label>Acción<select name="accion"></select></label>
      </div>
      <div class="grid2">
        <label id="lfDest">Nodo<input name="destino" inputmode="numeric" value="${esc(a.destino)}" placeholder="2000"><small id="lfHint"></small></label>
        <label id="lfModo">Modo<select name="modo">${Object.entries(MODO).map(([k, v]) => `<option value="${k}" ${k === (a.modo || "transceptor") ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      </div>
      <div class="grid2">
        <label>Cuándo<select name="momento"><option value="antes" ${a.momento === "antes" ? "selected" : ""}>Antes de iniciar</option><option value="despues" ${a.momento === "despues" ? "selected" : ""}>Al terminar</option></select></label>
        <label>Minutos<input name="minutos" type="number" min="0" max="120" step="1" value="${+a.minutos || 0}"><small id="lfMin"></small></label>
      </div>
      <p class="err" id="lfErr"></p>
      <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary">Guardar</button></div>
    </form>`);
  const f = $("#lf");
  let acc = a.accion;
  const sync = () => {
    const irlp = f.sistema.value === "irlp";
    const accs = irlp ? { conectar: "Conectar", desconectar_todo: "Desconectar (end)" } : ACC;
    if (f.accion.value) acc = f.accion.value;
    if (!accs[acc]) acc = irlp && acc === "desconectar" ? "desconectar_todo" : "conectar";
    f.accion.innerHTML = Object.entries(accs).map(([k, v]) => `<option value="${k}" ${k === acc ? "selected" : ""}>${v}</option>`).join("");
    $("#lfDest").classList.toggle("hidden", acc === "desconectar_todo");
    $("#lfModo").classList.toggle("hidden", irlp || acc !== "conectar");
    $("#lfHint").textContent = irlp ? "Nodo (4 dígitos) o reflector, p. ej. 9050" : "Nodo AllStar, o EchoLink (3xxxxxx)";
    const m = +f.minutos.value || 0;
    $("#lfMin").textContent = f.momento.value === "antes" ? (m ? `${m} min antes de la hora programada` : "Justo al iniciar")
      : (m ? `${m} min después de terminar` : "En cuanto termina");
  };
  f.onchange = sync; f.minutos.oninput = sync; sync();
  f.onsubmit = (e) => {
    e.preventDefault();
    const n = { sistema: f.sistema.value, accion: f.accion.value, destino: f.destino.value.trim(),
      modo: f.modo.value, momento: f.momento.value, minutos: +f.minutos.value || 0 };
    const re = n.sistema === "irlp" ? /^\d{4,6}$/ : /^\d{3,7}$/;
    if (n.accion !== "desconectar_todo" && !re.test(n.destino)) { $("#lfErr").textContent = "Escribe un número de nodo válido"; return; }
    closeModal(); onSave(n);
  };
}

async function addSecciones(ev) {
  const all = await api("api/secciones");
  const have = new Set(ev.secciones.map((s) => s.id));
  const avail = all.filter((s) => !have.has(s.id));
  if (!avail.length) return toast("Todas las secciones de la biblioteca ya están en este evento. Crea más en la pestaña Secciones.", true);
  openModal("Agregar secciones", `
    <input type="search" id="pkSearch" placeholder="Buscar…" style="margin-bottom:10px">
    <div class="pick" id="pk">${avail.map((s) => `<label data-n="${esc(s.nombre.toLowerCase())}"><input type="checkbox" value="${s.id}">
      <span class="chip ${s.tipo}">${s.tipo}</span> ${esc(s.nombre)} <span class="muted" style="margin-left:auto">${fmt(s.duracion)}</span></label>`).join("")}</div>
    <div class="modal-actions"><button class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary" id="pkOk">Agregar</button></div>`);
  $("#pkSearch").oninput = (e) => $$("#pk label").forEach((l) => l.classList.toggle("hidden", !l.dataset.n.includes(e.target.value.toLowerCase())));
  $("#pkOk").onclick = async () => {
    const ids = $$("#pk input:checked").map((c) => +c.value);
    if (!ids.length) return closeModal();
    await run(() => api(`api/eventos/${ev.id}/secciones`, { method: "POST", json: { ids } }), "Agregadas");
    closeModal(); loadEventos();
  };
}
$("#btnNewEvento").onclick = () => eventoForm(null);
function numChip(e) {
  if (e.num_auto && e.num) return `<span class="chip" title="Emisión global · emisión del año">${e.num.emision != null ? "#" + e.num.emision + " · " : ""}${e.num.anio} #${e.num.emision_anio}</span>`;
  return e.numero ? `<span class="chip">#${e.numero}</span>` : "";
}
function numTexto(n) {
  const d = new Date(n.fecha + "T12:00");
  const f = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  return `Próxima emisión: ${DIAS[d.getDay()]} ${f} · global #${n.emision} · ${n.anio} #${n.emision_anio}`;
}
function eventoForm(ev) {
  ev = ev || { nombre: "", tipo_evento_id: "", numero: "" };
  const sug = ev.num_calc || null;
  const refF = ev.num_ref_fecha || (sug ? sug.fecha : "");
  const refG = ev.num_ref_global ?? (sug ? sug.emision_anio : "");
  openModal(ev.id ? "Editar evento" : "Nuevo evento", `
    <form id="ef">
      <label>Nombre<input name="nombre" value="${esc(ev.nombre)}" required placeholder="Boletín dominical"></label>
      <div class="grid2">
        <label>Tipo<select name="tipo_evento_id"><option value="">—</option>${S.tipos.map((t) =>
          `<option value="${t.id}" ${t.id === ev.tipo_evento_id ? "selected" : ""}>${esc(t.nombre)}</option>`).join("")}</select></label>
        <label>Número de edición<input name="numero" type="number" min="0" value="${esc(ev.numero ?? "")}"><small id="efNumHint">Opcional. Se lee con {numero}.</small></label>
      </div>
      ${ev.id ? `<label class="check"><input type="checkbox" name="num_auto" ${ev.num_auto ? "checked" : ""}> 🔢 Numerar las emisiones automáticamente</label>
      <div id="efNum" class="bk-card">
        <p class="muted bk-note">Cuenta las fechas de la programación de este evento. La emisión del año vuelve a #1 cada 1 de enero (el domingo 46 del año es la #46); la global sigue sumando de un año a otro.</p>
        ${sug ? `<div class="grid2">
          <label>Emisión global #<input name="num_ref_global" type="number" value="${esc(refG)}"></label>
          <label>…es la del día<input name="num_ref_fecha" type="date" value="${esc(refF)}"></label>
        </div>
        <p class="muted" id="efNumPrev"></p>
        <p class="muted bk-note">Se lee con {emision} (global), {emision_anio} y {anio}. Las secciones que los usen deben tener 🔄 «Regenerar justo antes de transmitir».</p>`
        : `<p style="color:var(--warn);margin:0">⚠ Este evento todavía no tiene programación: sin fechas no hay qué contar. Prográmalo primero en Programación.</p>`}
      </div>` : `<p class="muted bk-note">🔢 Después de guardarlo y programarlo podrás numerar sus emisiones automáticamente.</p>`}
      <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary">Guardar</button></div>
    </form>`);
  $("#ef").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, data = { nombre: f.nombre.value, tipo_evento_id: f.tipo_evento_id.value, numero: f.numero.value };
    if (f.num_auto) {
      data.num_auto = f.num_auto.checked && !!f.num_ref_fecha;
      if (f.num_ref_fecha) { data.num_ref_fecha = f.num_ref_fecha.value; data.num_ref_global = f.num_ref_global.value; }
    }
    const r = await run(() => api("api/eventos" + (ev.id ? "/" + ev.id : ""), { method: ev.id ? "PUT" : "POST", json: data }), "Guardado");
    if (!ev.id) S.evSel = r.id;
    closeModal(); loadEventos();
  };
  const ef = $("#ef");
  if (!ef.num_auto) return;
  let tmr = null;
  const prev = async () => {
    const p = $("#efNumPrev");
    if (!p || !ef.num_auto.checked) return;
    try {
      const r = await api(`api/eventos/${ev.id}/numeracion`, { method: "POST", json: { num_ref_fecha: ef.num_ref_fecha.value, num_ref_global: ef.num_ref_global.value } });
      p.textContent = r.num ? numTexto(r.num) : "";
    } catch (err) { p.textContent = "⚠ " + err.message; }
  };
  const apply = () => {
    const on = ef.num_auto.checked;
    $("#efNum").classList.toggle("hidden", !on);
    ef.numero.disabled = on;
    $("#efNumHint").textContent = on ? "Lo pone la numeración automática." : "Opcional. Se lee con {numero}.";
    if (on) prev();
  };
  ef.num_auto.onchange = apply;
  $$("#efNum input").forEach((i) => { i.oninput = () => { clearTimeout(tmr); tmr = setTimeout(prev, 300); }; });
  apply();
}

/* ── Secciones ───────────────────────────────────────────────────────────── */
async function loadSecciones() {
  const [secs, g] = await Promise.all([api("api/secciones"), api("api/secciones/grupos").catch(() => null)]);
  S.secciones = secs; S.secGrupos = g;
  renderSecciones();
}
try { const v = localStorage.getItem("hamna.secvista"); if (v) $("#secVista").value = v; } catch {}
const fechaDM = (s) => { if (!s) return ""; const [d, h] = s.split(" "), p = d.split("-"); return `${p[2]}/${p[1]}`; };
function secFila(s, opt = {}) {
  const ev = s.eventos || [];
  const otros = opt.evento ? ev.filter((n) => n !== opt.evento) : ev;
  let act = s.tiene_audio ? `<span class="muted">${esc(fechaDM(s.actualizado)) || "—"}</span>` : "⚠";
  if (s.renovar && opt.fresca === true) act = `<span class="sec-ok" title="Cambiada después de la última emisión">✅ ${esc(fechaDM(s.actualizado))}</span>`;
  else if (s.renovar && opt.fresca === false) act = `<span class="sec-vieja" title="Sigue la de la emisión anterior">⚠ ${esc(fechaDM(s.actualizado)) || "sin audio"}</span>`;
  else if (s.renovar) act = `<span title="Se renueva en cada emisión">🔁 ${esc(fechaDM(s.actualizado)) || "—"}</span>`;
  return `<div class="trow ${opt.fresca === false ? "vieja" : ""}" data-id="${s.id}">
      <span class="chipcol"><span class="chip ${s.tipo}">${s.tipo}</span></span>
      <span class="name"><b>${opt.n ? `<span class="sec-n">${opt.n}.</span> ` : ""}${esc(s.nombre)}</b>${s.regenerar_antes ? " 🔄" : ""}${s.url ? ' <span title="' + LG("Texto desde una dirección", "Text from an address") + '">🌐</span>' : ""}${s.renovar ? ' <span class="sec-ren" title="Se renueva en cada emisión">🔁</span>' : ""}
        <small>${otros.length ? (opt.evento ? LG("También en: ", "Also in: ") : LG("En: ", "In: ")) + otros.map(esc).join(", ") + " · " : ""}${esc(s.tipo === "TTS" ? s.texto_tts : s.ruta_archivo || "")}</small></span>
      <span class="num">${s.tiene_audio ? fmt(s.duracion) : "⚠"}</span>
      <span class="num sec-act">${act}</span>
      <span class="mini">
        <button class="btn ro" data-act="play" title="Escuchar aquí" ${s.tiene_audio ? "" : "disabled"}>▶</button>
        ${s.tiene_audio ? `<a class="btn ro" href="api/secciones/${s.id}/descargar" download title="Descargar el audio">⬇</a>` : `<button class="btn ro" title="Descargar el audio" disabled>⬇</button>`}
        <button class="btn" data-act="air" title="${LG("Transmitir ahora (espera canal libre)", "Transmit now (waits for a clear channel)")}" ${s.tiene_audio ? "" : "disabled"}>📡</button>
        <button class="btn" data-act="anuncio" title="${LG("Programar como anuncio (se copia el audio)", "Schedule as announcement (the audio is copied)")}" ${s.tiene_audio ? "" : "disabled"}>📢</button>
        <button class="btn" data-act="dup" title="${LG("Duplicar", "Duplicate")}">⧉</button>
        <button class="btn" data-act="edit" title="Editar">✎</button>
        <button class="btn" data-act="del" title="Borrar">🗑</button>
      </span>
    </div>`;
}
const SEC_HEAD = `<div class="trow head"><span>Tipo</span><span>Nombre</span><span>Duración</span><span>Actualizada</span><span></span></div>`;
function renderSecciones() {
  const q = $("#secSearch").value.toLowerCase(), t = $("#secFilter").value, vista = $("#secVista").value;
  const pasa = (s) => s && (!t || s.tipo === t) && (!q || (s.nombre + " " + (s.texto_tts || "") + " " + (s.titulo || "")).toLowerCase().includes(q));
  const byId = {}; S.secciones.forEach((s) => (byId[s.id] = s));
  const vacio = `<p class="empty">${S.secciones.length ? "Nada coincide con la búsqueda." : "La biblioteca está vacía. Crea una sección TTS o sube un audio."}</p>`;
  $("#secList").classList.toggle("table", vista !== "evento");
  if (vista !== "evento" || !S.secGrupos) {
    const list = S.secciones.filter(pasa);
    $("#secSub").textContent = `${S.secciones.length} secciones en la biblioteca`;
    $("#secList").innerHTML = SEC_HEAD + (list.length ? list.map((s) => secFila(s)).join("") : vacio);
    return;
  }
  // Cada evento se pliega: con muchos eventos la lista abierta era larguísima. Cerrados por omisión;
  // se recuerda cuáles abriste (hamna.secabiertos) y al buscar se abren los que coinciden.
  let abiertos = [];
  try { abiertos = JSON.parse(localStorage.getItem("hamna.secabiertos") || "[]"); } catch {}
  const html = S.secGrupos.grupos.map((g) => {
    const items = g.secciones.map((x, i) => ({ s: byId[x.id], fresca: x.fresca, n: i + 1 })).filter((x) => pasa(x.s));
    if (!items.length && (q || t)) return "";
    const ren = g.secciones.filter((x) => x.fresca !== null), ok = ren.filter((x) => x.fresca).length;
    const estado = !ren.length ? `<span class="sec-lista nada" title="Marca en cada sección si se renueva en cada emisión">Marca las secciones que cambian en cada emisión</span>`
      : ok === ren.length ? `<span class="sec-lista ok">✅ Lista: ${ok} de ${ren.length} actualizadas</span>`
      : `<span class="sec-lista warn">⚠ Faltan ${ren.length - ok}: ${ok} de ${ren.length} actualizadas</span>`;
    const abierto = abiertos.includes(g.id) || !!(q || t);
    return `<details class="sec-grupo sec-pliega" data-gid="${g.id}" ${abierto ? "open" : ""}>
      <summary class="sec-ghead"><div><span><b>${esc(g.nombre)}</b> <span class="muted">(${g.secciones.length})</span>${g.etiqueta ? ` <span class="chip">${esc(g.etiqueta)}</span>` : ""}</span>
        <small class="muted">${g.proxima ? "Sale " + esc(fechaCorta(g.proxima)) : "Sin programar"}${g.ultima ? " · última emisión " + esc(fechaCorta(g.ultima)) : ""}</small></div>${estado}</summary>
      <div class="table">${SEC_HEAD}${items.length ? items.map((x) => secFila(x.s, { evento: g.nombre, fresca: x.fresca, n: x.n })).join("") : `<p class="empty">Este evento no tiene secciones.</p>`}</div>
    </details>`;
  }).join("");
  const sin = S.secGrupos.sin_usar.map((id) => byId[id]).filter(pasa);
  let abierto = false; try { abierto = localStorage.getItem("hamna.secsin") === "1"; } catch {}
  const sinHtml = sin.length ? `<details class="sec-grupo sec-sin" ${abierto || q ? "open" : ""}><summary><b>Sin usar en ningún evento</b> <span class="muted">(${sin.length})</span></summary>
      <div class="table">${SEC_HEAD}${sin.map((s) => secFila(s)).join("")}</div></details>` : "";
  const nGr = S.secGrupos.grupos.length;
  $("#secSub").textContent = `${S.secciones.length} secciones · ${nGr} evento${nGr === 1 ? "" : "s"}${S.secGrupos.sin_usar.length ? ` · ${S.secGrupos.sin_usar.length} sin usar` : ""}`;
  const nG = S.secGrupos.grupos.length;
  const barra = nG > 1 && !(q || t) ? `<div class="sec-plegar"><button type="button" class="btn sm ghost" data-plegar="1">▾ ${LG("Abrir todos", "Expand all")}</button><button type="button" class="btn sm ghost" data-plegar="0">▸ ${LG("Cerrar todos", "Collapse all")}</button></div>` : "";
  $("#secList").innerHTML = html || sinHtml ? barra + html + sinHtml : vacio;
  const guarda = () => {
    if (q || t) return;   // lo abierto por una búsqueda no se recuerda
    const ids = $$("#secList .sec-pliega").filter((d) => d.open).map((d) => +d.dataset.gid);
    try { localStorage.setItem("hamna.secabiertos", JSON.stringify(ids)); } catch {}
  };
  $$("#secList .sec-pliega").forEach((d) => (d.ontoggle = guarda));
  $$("#secList [data-plegar]").forEach((b) => (b.onclick = () => {
    $$("#secList .sec-pliega").forEach((d) => (d.open = b.dataset.plegar === "1")); guarda();
  }));
  const det = $("#secList .sec-sin");
  if (det) det.ontoggle = () => { try { localStorage.setItem("hamna.secsin", det.open ? "1" : "0"); } catch {} };
}
$("#secVista").onchange = () => { try { localStorage.setItem("hamna.secvista", $("#secVista").value); } catch {} renderSecciones(); };
$("#secSearch").oninput = renderSecciones;
$("#secFilter").onchange = renderSecciones;
$("#btnNewSec").onclick = () => seccionForm(null);
$("#secTxtMany").onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = ""; if (!files.length) return;
  if (files.length > 20) return toast(LG("Máximo 20 archivos a la vez", "20 files at most"), true);
  try {
    const archivos = [];
    for (const f of files) archivos.push({ nombre: f.name, texto: await leerTxt(f) });
    const r = await run(() => api("api/secciones/txt", { method: "POST", json: { archivos } }), LG(`Generando ${files.length} secciones…`, `Generating ${files.length} sections…`));
    const mal = r.resultados.filter((x) => !x.ok);
    toast(LG(`${r.resultados.length - mal.length} secciones nuevas (sin evento)`, `${r.resultados.length - mal.length} new sections (no event)`) + (mal.length ? " · ⚠ " + mal.map((x) => x.nombre + ": " + x.error).join(" · ") : ""), !!mal.length);
  } catch (err) { toast(err.message, true); }
  loadSecciones();
};
$("#secList").onclick = async (e) => {
  const b = e.target.closest("button[data-act]"); if (!b) return;
  const s = S.secciones.find((x) => x.id === +b.closest(".trow").dataset.id);
  if (b.dataset.act === "play") {
    openModal(s.nombre, `<audio controls autoplay src="api/secciones/${s.id}/audio" style="width:100%"></audio>
      ${s.tipo === "TTS" ? `<p class="muted">${esc(s.texto_tts)}</p>` : ""}`);
  } else if (b.dataset.act === "air") {
    const destino = await anElegirVia({ nombre: s.nombre, destino: "local" });
    if (destino) run(() => api(`api/secciones/${s.id}/aire`, { method: "POST", json: { destino } }), LG("En camino al aire", "On its way to air")).catch(() => {});
  } else if (b.dataset.act === "anuncio") {
    if (!S.an) { try { S.an = await api("api/anuncios"); } catch (err) { return toast(err.message, true); } }
    showTab("prog"); progSubTab("anuncios");
    anuncioEditor(null, { id: s.id, seccion: true, nombre: s.nombre, tipo: s.tipo === "TTS" ? "tts" : "audio", texto: s.tipo === "TTS" ? s.texto_tts || "" : "",
      voz: s.voz || "", archivo_nombre: s.ruta_archivo || "", duracion: s.duracion || 0 });
  } else if (b.dataset.act === "dup") {
    await run(() => api(`api/secciones/${s.id}/duplicar`, { method: "POST" }), LG("Duplicada", "Duplicated")).catch(() => {});
    loadSecciones();
  } else if (b.dataset.act === "edit") seccionForm(s);
  else if (b.dataset.act === "del") {
    const warn = s.usos ? ` Se quitará de ${s.usos} evento(s).` : "";
    if (await confirmBox(`¿Borrar «${s.nombre}»?${warn}`, "Borrar")) {
      await run(() => api("api/secciones/" + s.id, { method: "DELETE" }), "Borrada"); loadSecciones();
    }
  }
};
async function getInfo() { if (!S.info) S.info = await api("api/info"); return S.info; }

async function seccionForm(s) {
  const info = await getInfo();
  if (!S.an) { try { S.an = await api("api/anuncios"); } catch {} }
  const dv = S.an && S.an.voz && S.an.voz.motor === "azure" ? S.an : null;
  const puedeGrabar = !!(window.isSecureContext && navigator.mediaDevices && window.MediaRecorder);
  const isNew = !s;
  s = s || { tipo: "TTS", nombre: "", texto_tts: "", titulo: "", descripcion: "", regenerar_antes: 0 };
  openModal(isNew ? "Nueva sección" : "Editar sección", `
    <form id="sf">
      ${isNew ? `<div class="seg" id="sfTipo">${["TTS", "Audio", "Sonido"].map((t) =>
        `<button type="button" class="btn ${t === s.tipo ? "active" : ""}" data-t="${t}">${t === "TTS" ? "🗣 Texto a voz" : t === "Audio" ? "🎵 Audio" : "🔔 Sonido"}</button>`).join("")}</div>` : ""}
      <label>Nombre<input name="nombre" value="${esc(s.nombre)}" required placeholder="Bienvenida"></label>
      ${(s.eventos || []).length > 1 ? `<p class="sec-compartida">ℹ Esta sección se usa en ${s.eventos.length} eventos: ${s.eventos.map(esc).join(", ")}. Lo que cambies aquí cambia en todos.</p>` : ""}
      <label class="check"><input type="checkbox" name="renovar" ${s.renovar ? "checked" : ""}> 🔁 Se renueva en cada emisión (por ejemplo, el editorial o las noticias de la semana). Te aviso si sigue la de la emisión anterior.</label>
      <div class="only-tts">
        <div class="grid2">
          <label>Título<input name="titulo" value="${esc(s.titulo || "")}"><small>Se lee con {titulo}</small></label>
          <label>Descripción<input name="descripcion" value="${esc(s.descripcion || "")}"><small>Se lee con {descripcion}</small></label>
        </div>
        <label>Texto<textarea name="texto_tts" rows="6">${esc(s.texto_tts || "")}</textarea></label>
        <div class="row gap wrap an-txtbar"><label class="btn sm ghost" style="margin:0">📄 ${LG("Cargar .txt", "Load .txt")}<input type="file" id="sfTxt" accept=".txt,text/plain" hidden></label><small class="muted" id="sfCuenta"></small></div>
        ${dv ? `<details class="an-vozsel" id="anVozSel" ${anVozDe(s) ? "open" : ""}><summary>🎙 ${LG("Voz", "Voice")}: <span id="anVozRes"></span></summary>
          <div class="grid2"><label>${LG("Voz", "Voice")}<select id="anVozV"><option value="">${LG("La de Ajustes", "The one in Settings")}</option></select></label>
            <label>${LG("Estilo", "Style")}<select id="anVozE"><option value="general">general</option></select></label>
            <label>${LG("Velocidad (%)", "Speed (%)")}<input id="anVozR" type="number" min="50" max="200"></label>
            <label>${LG("Tono (Hz)", "Pitch (Hz)")}<input id="anVozP" type="number" min="-50" max="50"></label></div>
          <small class="muted">${LG("Solo para esta sección. Si un día esa voz falla al regenerarse, sale con la de Ajustes.", "Only for this section. If that voice ever fails when regenerating, it goes out with the one in Settings.")}</small></details>` : ""}
        <div class="an-dic hidden" id="sfDic"></div>
        <div class="vars">${info.variables.map(([v, d]) => `<button type="button" title="${esc(d)}">${v}</button>`).join("")}</div>
        <div class="hz-box" id="sfHz"></div>
        <label class="check"><input type="checkbox" name="regenerar_antes" ${s.regenerar_antes ? "checked" : ""}> 🔄 Regenerar justo antes de transmitir (para {hora}, {fecha}, etc.)</label>
        ${isAdmin() || s.url ? `<details class="sec-url" ${s.url ? "open" : ""}><summary>🌐 ${LG("Texto desde una dirección (opcional)", "Text from an address (optional)")}</summary>
          <label>${LG("Dirección del texto", "Text address")}<input name="url" type="url" maxlength="500" value="${esc(s.url || "")}" placeholder="https://…/pronostico.txt" spellcheck="false" autocapitalize="off" ${isAdmin() ? "" : "readonly"}></label>
          <small class="muted">ⓘ ${LG("Texto plano por https. Se baja justo antes de esta sección, con el evento ya al aire, y le aplica las variables y el diccionario. Si el servidor responde 204, o la cabecera X-HAMNA-Vence ya pasó, la sección se omite ese día. Con dirección, el «Texto» de arriba es el respaldo. 20 min antes del evento se prueba la dirección y, si falla, avisa por Telegram.",
            "Plain text over https. It's downloaded right before this section, with the event already on air, and gets the variables and the dictionary. If the server answers 204, or the X-HAMNA-Vence header has passed, the section is skipped that day. With an address, the «Text» above is the fallback. 20 min before the event the address is tested and, if it fails, you get a Telegram alert.")}</small>
          <label>${LG("Si la dirección falla", "If the address fails")}<select name="url_falla" ${isAdmin() ? "" : "disabled"}><option value="respaldo">${LG("Decir el texto de arriba", "Say the text above")}</option><option value="saltar">${LG("Omitir la sección", "Skip the section")}</option></select></label>
          ${isAdmin() ? `<div class="row gap wrap"><button type="button" class="btn sm" id="sfUrlProbar">🔎 ${LG("Probar la dirección", "Test the address")}</button><button type="button" class="btn sm" id="sfUrlOir">▶ ${LG("Probar con voz", "Test with voice")}</button></div>` : ""}
          <div id="sfUrlRes" class="an-urlres hidden"></div>
        </details>` : ""}
        <div class="row gap"><button type="button" class="btn" id="sfPrev">▶ Escuchar prueba</button><audio id="sfAudio" controls class="hidden" style="flex:1"></audio></div>
        <p class="muted" id="sfResolved" style="font-size:.85rem"></p>
      </div>
      <div class="only-file">
        <label>Archivo de audio<input type="file" name="archivo" accept="${info.formatos.join(",")},audio/*">
          <small>${!isNew && s.ruta_archivo ? "Actual: " + esc(s.ruta_archivo) + " · " + fmt(s.duracion) + ". Sube otro solo si quieres reemplazarlo." : info.formatos.map((f) => f.slice(1).toUpperCase()).join(", ") + ". Se convierte solo al formato del nodo."}</small></label>
        <label class="sf-bib hidden">📚 ${LG("O un audio de la biblioteca", "Or an audio from the library")}<select name="biblioteca_id"><option value="">—</option></select>
          <small>${LG("La sección se queda con una copia: cambiar la biblioteca después no la cambia.", "The section keeps a copy: changing the library later doesn't change it.")}</small></label>
        ${puedeGrabar ? `<div class="row gap wrap"><button type="button" class="btn sm" id="sfRec">⏺ ${LG("O grabar aquí", "Or record here")}</button><span class="muted" id="sfRecMsg"></span></div>` : ""}
        <div id="sfProg" class="bar hidden"><div></div></div>
        ${!isNew && s.tiene_anterior ? `<div class="prev-box"><span>↩ Versión anterior: ${fmt(s.anterior_duracion)}${s.anterior_fecha ? " · reemplazada " + esc(fechaCorta(s.anterior_fecha)) : ""}</span>
          <audio controls preload="none" src="api/secciones/${s.id}/anterior?t=${encodeURIComponent(s.anterior_fecha || "")}"></audio>
          <button type="button" class="btn sm" id="sfPrevBack">↩ Regresar a la anterior</button></div>` : ""}
      </div>
      <div class="modal-actions">
        <button type="button" class="btn" onclick="closeModal()">Cancelar</button>
        <button class="btn primary" id="sfSave">${isNew ? "Crear" : "Guardar"}</button>
      </div>
    </form>`);
  const f = $("#sf");
  const repinta = pronResaltar(f.texto_tts, info.pronuncia || [], $("#sfDic"));
  api("api/biblioteca?orden=nombre").then((r) => {
    if (!r.items.length) return;
    f.biblioteca_id.innerHTML = `<option value="">—</option>` + r.items.map((b) => `<option value="${b.id}">${esc(b.nombre)} · ${fmt(b.duracion)}</option>`).join("");
    $(".sf-bib", f).classList.remove("hidden");
  }).catch(() => {});
  if (f.url_falla) f.url_falla.value = s.url_falla || "respaldo";
  const ed = { voz: Object.assign({}, anVozDe(s) || {}), grabado: null };
  if (dv && $("#anVozSel")) anVozPanel(ed, dv);
  const sfCuenta = () => { $("#sfCuenta").textContent = `${f.texto_tts.value.length.toLocaleString()} ${LG("caracteres", "characters")}`; };
  f.texto_tts.addEventListener("input", sfCuenta); sfCuenta();
  $("#sfTxt").onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = ""; if (!file) return;
    try {
      const t = await leerTxt(file);
      if (f.texto_tts.value.trim() && !(await confirmBox(LG("¿Reemplazar el texto que ya está escrito?", "Replace the text already written?"), LG("Reemplazar", "Replace")))) return;
      f.texto_tts.value = t; if (!f.nombre.value.trim()) f.nombre.value = file.name.replace(/\.[^.]+$/, "").slice(0, 120);
      repinta(); sfCuenta();
    } catch (err) { toast(err.message, true); }
  };
  if ($("#sfRec")) $("#sfRec").onclick = async () => {
    const x = $("#sfRec");
    if (ed.rec) { ed.rec.stop(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { toast(LG("No hay permiso para usar el micrófono", "No permission to use the microphone"), true); return; }
    const trozos = [], rec = new MediaRecorder(stream); ed.rec = rec;
    const t0 = Date.now(), reloj = setInterval(() => { $("#sfRecMsg").textContent = `⏺ ${fmt((Date.now() - t0) / 1000)}`; }, 250);
    rec.ondataavailable = (ev) => ev.data.size && trozos.push(ev.data);
    rec.onstop = async () => {
      clearInterval(reloj); stream.getTracks().forEach((t) => t.stop()); ed.rec = null;
      x.textContent = "⏺ " + LG("Grabar otra vez", "Record again");
      try {
        const r = await aWav8k(new Blob(trozos, { type: rec.mimeType }), (f.nombre.value || "grabacion").slice(0, 60));
        ed.grabado = r.file; f.archivo.value = "";
        $("#sfRecMsg").textContent = `${LG("Grabado", "Recorded")} · ${fmt(r.dur)} · ${LG("se usa al guardar", "used when you save")}`;
        const a = $("#sfAudio"); if (a) { a.src = URL.createObjectURL(r.file); a.classList.remove("hidden"); }
      } catch (err) { $("#sfRecMsg").textContent = "⚠ " + err.message; }
    };
    rec.start(); x.textContent = "⏹ " + LG("Terminar", "Stop");
  };
  const secUrlProbar = async (conVoz, b) => {
    const box = $("#sfUrlRes"); busy(b, true, conVoz ? LG("Generando voz…", "Generating voice…") : LG("Consultando…", "Checking…"));
    try {
      const r = await api("api/anuncios/url/probar", { method: "POST", json: { url: f.url.value.trim(), con_voz: conVoz, seccion: true,
        respaldo: f.url_falla.value === "respaldo" ? f.texto_tts.value : "" } });
      const est = { ok: ["ok", "✓ " + LG("Llegó el texto", "Text received")], vacio: ["", "○ " + LG("Hoy no hay nada: la sección se omitiría", "Nothing today: the section would be skipped")], error: ["bad", "✗ Error"] }[r.estado] || ["", r.estado];
      box.innerHTML = `<p><span class="chip ${est[0]}">${est[1]}</span> <small class="muted">${esc(r.nota || "")}</small></p>` + (r.texto ? `
        <details ${conVoz ? "" : "open"}><summary>${LG("Como llegó", "As received")} · ${r.texto.length.toLocaleString()} ${LG("caracteres", "characters")}</summary><pre translate="no">${esc(r.texto)}</pre></details>
        <details><summary>${LG("Como se dirá (variables y diccionario)", "As it will be said (variables and dictionary)")}</summary><pre translate="no">${esc(r.dicho || "")}</pre></details>` : "") +
        (r.url_audio ? `<p class="muted">${fmt(r.duracion)}${r.aviso ? " · ⚠ " + esc(r.aviso) : ""}</p>` : "");
      box.classList.remove("hidden");
      if (r.url_audio) { const a = $("#sfAudio"); a.src = r.url_audio; a.classList.remove("hidden"); a.play().catch(() => {}); }
    } catch (e) { box.innerHTML = `<p class="note warn">${esc(e.message)}</p>`; box.classList.remove("hidden"); } finally { busy(b, false); }
  };
  if ($("#sfUrlProbar")) { $("#sfUrlProbar").onclick = (e) => secUrlProbar(false, e.currentTarget); $("#sfUrlOir").onclick = (e) => secUrlProbar(true, e.currentTarget); }
  let tipo = s.tipo;
  const apply = () => {
    $$(".only-tts", f).forEach((x) => x.classList.toggle("hidden", tipo !== "TTS"));
    $$(".only-file", f).forEach((x) => x.classList.toggle("hidden", tipo === "TTS"));
  };
  apply();
  if (isNew) $("#sfTipo").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    tipo = b.dataset.t; $$("#sfTipo button").forEach((x) => x.classList.toggle("active", x === b)); apply();
  };
  const needRegen = () => {
    const t = f.texto_tts.value, hz = /\{hora(_evento)?\s/.test(t);
    if (!f.regenerar_antes.checked && (hz || /\{(numero|emision|emision_anio|anio)\}/.test(t))) {
      f.regenerar_antes.checked = true;
      $("#sfResolved").textContent = hz ? LG("🔄 Activé «Regenerar justo antes de transmitir»: la hora cambia con el horario de verano.", "🔄 I turned on «Regenerate right before transmitting»: the time changes with daylight saving.")
        : "🔄 Activé «Regenerar justo antes de transmitir»: el número de emisión cambia cada vez.";
    }
  };
  f.texto_tts.addEventListener("input", needRegen);
  horaPanel($("#sfHz"), f.texto_tts, () => { repinta(); needRegen(); }, true);
  $(".vars", f).onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const ta = f.texto_tts, p = ta.selectionStart ?? ta.value.length;
    ta.value = ta.value.slice(0, p) + b.textContent + ta.value.slice(ta.selectionEnd ?? p);
    ta.focus(); ta.selectionStart = ta.selectionEnd = p + b.textContent.length;
    needRegen(); repinta();
  };
  $("#sfPrev").onclick = async () => {
    const b = $("#sfPrev"); busy(b, true, "Generando…");
    try {
      const r = await api("api/tts/preview", { method: "POST", json: { texto: f.texto_tts.value, titulo: f.titulo.value || f.nombre.value, descripcion: f.descripcion.value, voz: anVozDatos(ed) } });
      const a = $("#sfAudio"); a.src = r.url; a.classList.remove("hidden"); a.play();
      $("#sfResolved").textContent = "Se leerá: " + r.texto;
    } catch (e) { toast(e.message, true); } finally { busy(b, false); }
  };
  if ($("#sfPrevBack")) $("#sfPrevBack").onclick = async () => {
    if (!(await confirmBox(`¿Regresar «${s.nombre}» a la versión anterior? La actual queda como anterior, por si cambias de opinión.`, "Sí, regresar", false))) return;
    try { await run(() => api(`api/secciones/${s.id}/anterior`, { method: "POST" }), "Versión anterior restaurada"); closeModal(); loadSecciones(); } catch {}
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("nombre", f.nombre.value);
    fd.append("tipo", tipo);
    fd.append("renovar", f.renovar.checked ? "1" : "0");
    if (tipo === "TTS") {
      ["titulo", "descripcion", "texto_tts"].forEach((k) => fd.append(k, f[k].value));
      fd.append("regenerar_antes", f.regenerar_antes.checked ? "1" : "0");
      const vozNueva = JSON.stringify(anVozDatos(ed)), vozAntes = JSON.stringify(anVozDatos({ voz: anVozDe(s) || {} }));
      if (dv) fd.append("voz", vozNueva);
      if (f.url) { fd.append("url", f.url.value.trim()); fd.append("url_falla", f.url_falla.value); }
      const changed = isNew || (dv && vozNueva !== vozAntes) || f.texto_tts.value !== (s.texto_tts || "") || f.titulo.value !== (s.titulo || "") || f.descripcion.value !== (s.descripcion || "") || !s.tiene_audio;
      fd.append("generar", changed ? "1" : "0");
    } else if (f.archivo.files[0]) {
      const af = await nodeReadyAudio(f.archivo.files[0]);
      fd.append("archivo", af, af.name);
    } else if (ed.grabado) {
      fd.append("archivo", ed.grabado, ed.grabado.name);
    } else if (f.biblioteca_id.value) {
      fd.append("biblioteca_id", f.biblioteca_id.value);
    }
    upload(isNew ? "api/secciones" : "api/secciones/" + s.id, fd, $("#sfSave"), $("#sfProg"))
      .then(() => { toast(isNew ? "Sección creada" : "Guardada"); closeModal(); loadSecciones(); S.info = null; })
      .catch((err) => toast(err.message, true));
  };
}
/* Subida con barra de progreso (fetch no informa el avance) */
function upload(url, fd, btn, bar) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open("POST", url); x.setRequestHeader("X-HAMNA", "1");
    busy(btn, true, "Subiendo…");
    if (bar) { bar.classList.remove("hidden"); x.upload.onprogress = (e) => { if (e.lengthComputable) $("div", bar).style.width = (e.loaded / e.total * 100) + "%"; }; }
    x.upload.onload = () => busy(btn, true, "Procesando…");
    x.onload = () => {
      busy(btn, false);
      let d = {}; try { d = JSON.parse(x.responseText); } catch {}
      if (x.status === 401) { showLogin(); return rej(new Error("Inicia sesión")); }
      if (x.status >= 400 || d.ok === false) rej(new Error(d.error || "Error " + x.status)); else res(d);
    };
    x.onerror = () => { busy(btn, false); rej(new Error("Se perdió la conexión con el nodo")); };
    x.send(fd);
  });
}

/* ── Ajustes ─────────────────────────────────────────────────────────────── */
$$("#setNav button").forEach((b) => (b.onclick = () => showSet(b.dataset.set)));
function showSet(k) {
  if (!$(`#setForm fieldset[data-set="${k}"]`)) k = "nodo";       // «Mi cuenta» pasó al panel «Mi perfil»
  S.setSec = k;
  try { localStorage.setItem("hamna.set", k); } catch {}
  $$("#setNav button").forEach((b) => {
    b.classList.toggle("active", b.dataset.set === k);
    if (b.dataset.set === k && b.scrollIntoView && b.parentElement.scrollWidth > b.parentElement.clientWidth)
      b.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  $$("#setForm fieldset").forEach((f) => f.classList.toggle("hidden", f.dataset.set !== k));
  $("#saveBar").classList.toggle("hidden", ["sistema", "usuarios", "celulares", "tonos", "radio"].includes(k) || (k === "respaldo" && S.bkSub === "manual"));
  if (k === "sistema") loadSistema();
  if (k === "voz") loadPron();
  if (k === "respaldo") loadRespaldo();
  if (k === "usuarios") loadUsers();
  if (k === "celulares") loadMoviles();
  if (k === "avisos") loadBotSt();
  if (k === "cxa") loadCxa();
  if (k === "tonos") loadTonos();
  if (k === "nodo") loadDuplex();
  if (k === "radio") { S.radioHecho = null; loadRadio(); }
  if (k === "nodo") loadHubSt();
  if (k === "grabacion") {
    recTituloPrev();
    const i = $("#setForm").rec_titulo;
    if (i && !i.dataset.prev) { i.dataset.prev = 1; let t; i.addEventListener("input", () => { clearTimeout(t); t = setTimeout(recTituloPrev, 300); }); }
  }
}
async function loadBotSt() {
  const el = $("#botSt"); if (!el) return;
  try {
    const b = await api("api/bot");
    el.textContent = b.activo ? `✅ El bot @${b.bot} está escuchando.` : b.error ? "⚠ " + b.error : "El bot no está escuchando (activa Telegram y esta casilla, y guarda).";
    el.className = "muted bot-st" + (b.activo ? " ok" : b.error ? " bad" : "");
  } catch { el.textContent = ""; }
  const bu = $("#botUsers"); if (!bu) return;
  try {
    const r = await api("api/usuarios");
    const act = r.usuarios.filter((u) => u.activo), con = act.filter((u) => u.tg)
      .sort((a, b) => (b.tg_ultimo || 0) - (a.tg_ultimo || 0));
    bu.innerHTML = `<p class="muted" style="margin:6px 0">👥 ${con.length} de ${act.length} usuarios tienen el bot vinculado</p>` +
      (con.length ? `<div class="row gap wrap">${con.map((u) => `<span class="chip" title="${esc(u.tg_nombre || "")}">${esc(u.nombre || u.usuario)} · ${
        u.tg_ultimo ? `<span>${esc(ago(u.tg_ultimo))}</span>` : "<span>sin usar</span>"}</span>`).join("")}</div>` : "") +
      (act.length > con.length ? `<p class="muted" style="margin:6px 0;font-size:.85rem">Sin vincular: ${act.filter((u) => !u.tg).map((u) => esc(u.nombre || u.usuario)).join(", ")}</p>` : "");
  } catch { bu.innerHTML = ""; }
}
async function loadAjustes() {
  S.cfg = await api("api/ajustes");
  api("api/fuente-avisos/estado").then((i) => { $("#avisosEstado").textContent = i.ultimo ? LG(`Última revisión: ${i.ultimo} · ${i.resultado}`, `Last check: ${i.ultimo} · ${i.resultado}`) : ""; }).catch(() => {});
  const info = await getInfo();
  const f = $("#setForm");
  for (const el of f.elements) {
    if (!el.name || !(el.name in S.cfg)) continue;
    if (el.type === "checkbox") el.checked = !!S.cfg[el.name];
    else if (el.name !== "azure_key" && el.name !== "tg_token" && !("secret" in el.dataset)) el.value = S.cfg[el.name] ?? "";
  }
  anTotAviso();
  f.azure_key.placeholder = S.cfg.azure_key_set ? "•••••• (guardada; escribe para cambiarla)" : "Pega aquí tu clave";
  f.tg_token.placeholder = S.cfg.tg_token_set ? "•••••• (guardado; escribe para cambiarlo)" : "123456789:ABC…";
  f.tg_token.value = "";
  f.ab_node_token.value = "";
  f.ab_node_token.placeholder = S.cfg.ab_node_token_set ? "•••••• (guardado; escribe para cambiarlo)" : "hb_…";
  f.azure_key.value = "";
  for (const [k, set] of [["google_key", "google_key_set"], ["eleven_key", "eleven_key_set"]]) {
    f[k].value = ""; f[k].placeholder = S.cfg[set] ? "•••••• (guardada; escribe para cambiarla)" : "Pega aquí tu clave";
  }
  elevenOption(S.cfg.eleven_voice, S.cfg.eleven_voice_name);
  $("#detectHint").textContent = `Detectado en este equipo: ${info.detectado.toUpperCase()}${info.nodo_detectado ? " · nodo " + info.nodo_detectado : ""}`;
  const names = TTS_NOMBRES;
  $("#ttsHint").textContent = LG("Disponibles en este nodo: ", "Available on this node: ") + info.motores_tts.map((m) => names[m]).join(", ");
  $$("#setForm [name=tts_engine] option").forEach((o) => (o.disabled = !info.motores_tts.includes(o.value)));
  syncSetVis();
  renderPauseSounds();
  applyLogo(S.logo);
  const celAsl = (S.cfg.backend && S.cfg.backend !== "auto" ? S.cfg.backend : info.detectado) === "asl";
  $("#setNavCel").classList.toggle("hidden", !celAsl);
  $("#setNavTonos").classList.toggle("hidden", !celAsl);
  $("#setNavRadio").classList.toggle("hidden", !celAsl);
  if (!celAsl && ["tonos", "radio"].includes(S.setSec)) S.setSec = "nodo";
  if (!celAsl && S.setSec === "celulares") S.setSec = "nodo";
  showSet(S.setSec);
  loadVcon(S.cfg.backend === "auto" || !S.cfg.backend ? info.detectado : S.cfg.backend);
}
function syncSetVis() {
  const f = $("#setForm");
  const be = f.backend.value === "auto" ? (S.info ? S.info.detectado : "") : f.backend.value;
  $$(".only-asl", f).forEach((x) => x.classList.toggle("hidden", be !== "asl"));
  $$(".only-irlp", f).forEach((x) => x.classList.toggle("hidden", be !== "irlp"));
  $$(".only-azure", f).forEach((x) => x.classList.toggle("hidden", f.tts_engine.value !== "azure"));
  $$(".only-espeak", f).forEach((x) => x.classList.toggle("hidden", f.tts_engine.value !== "espeak"));
  $$(".only-google", f).forEach((x) => x.classList.toggle("hidden", f.tts_engine.value !== "google"));
  $$(".only-elevenlabs", f).forEach((x) => x.classList.toggle("hidden", f.tts_engine.value !== "elevenlabs"));
  ttsFallbackHint();
}
const TTS_NOMBRES = { azure: "Azure", google: "Google", elevenlabs: "ElevenLabs", piper: "Piper", espeak: "eSpeak" };
// Mismo orden y reglas que tts.cadena() en el nodo
function ttsFallbackHint() {
  const f = $("#setForm"), c = S.cfg || {}, motores = (S.info && S.info.motores_tts) || [];
  const listo = {
    azure: (c.azure_key_set || f.azure_key.value.trim()) && f.azure_region.value.trim(),
    google: c.google_key_set || f.google_key.value.trim(),
    elevenlabs: (c.eleven_key_set || f.eleven_key.value.trim()) && f.eleven_voice.value,
    piper: motores.includes("piper"), espeak: motores.includes("espeak"),
  };
  const resp = ["azure", "google", "elevenlabs", "piper", "espeak"].filter((e) => e !== f.tts_engine.value && listo[e]);
  $("#ttsFallbackHint").textContent = !f.tts_fallback.checked
    ? "Apagado: si el motor falla, la sección no se genera (se avisa por Telegram)."
    : resp.length ? `Si ${TTS_NOMBRES[f.tts_engine.value]} falla, se usará en orden: ${resp.map((e) => TTS_NOMBRES[e]).join(" → ")}. Se avisa por Telegram.`
    : "⚠ No hay otro motor configurado: pon la clave de otro (Azure, Google o ElevenLabs).";
}
function elevenOption(id, name) {
  const sel = $("#elevenVoice");
  if (id && ![...sel.options].some((o) => o.value === id)) sel.insertAdjacentHTML("beforeend", `<option value="${esc(id)}">${esc(name || id)}</option>`);
  sel.value = id || "";
}
$("#elevenVoice").addEventListener("change", (e) => {
  const o = e.target.selectedOptions[0];
  $("#setForm").eleven_voice_name.value = o && o.value ? o.dataset.nombre || o.textContent : "";
});
$("#btnGoogleVoices").onclick = async () => {
  const f = $("#setForm"), b = $("#btnGoogleVoices"); busy(b, true, "…");
  try {
    const r = await api("api/google/voces", { method: "POST", json: { google_key: f.google_key.value } });
    $("#googleVoices").innerHTML = r.voces.map((v) => `<option value="${esc(v.name)}">${esc(v.display)} · ${esc(v.locale)} · ${esc(v.gender)}</option>`).join("");
    toast(`${r.voces.length} voces en español`);
  } catch (e) { toast(e.message, true); } finally { busy(b, false); }
};
$("#btnElevenVoices").onclick = async () => {
  const f = $("#setForm"), b = $("#btnElevenVoices"), sel = $("#elevenVoice"), antes = sel.value; busy(b, true, "…");
  try {
    const r = await api("api/elevenlabs/voces", { method: "POST", json: { eleven_key: f.eleven_key.value } });
    sel.innerHTML = `<option value="">— Elige una voz —</option>` + r.voces.map((v) => `<option value="${esc(v.name)}" data-nombre="${esc(v.display)}">${esc(v.display)}${v.gender ? " · " + esc(v.gender) : ""}${v.locale ? " · " + esc(v.locale) : ""}</option>`).join("");
    if (antes) elevenOption(antes, S.cfg.eleven_voice_name);
    toast(`${r.voces.length} voces en tu cuenta`); ttsFallbackHint();
  } catch (e) { toast(e.message, true); } finally { busy(b, false); }
};
$("#setForm").addEventListener("input", (e) => { if (/_key$|azure_region/.test(e.target.name || "")) ttsFallbackHint(); });
$("#setForm").addEventListener("change", syncSetVis);
/* Fuente de avisos: «Probar la fuente» baja la lista y dice qué haría, sin transmitir */
$("#btnAvisosProbar").onclick = async () => {
  const url = $("#setForm").avisos_url.value.trim(), out = $("#avisosProbado");
  if (!url) return toast(LG("Escribe la dirección de la lista", "Type the list's address"), true);
  out.textContent = LG("Probando…", "Testing…");
  try {
    out.innerHTML = avisosProbadoHtml(await api("api/fuente-avisos/probar", { method: "POST", json: { url } }));
  } catch (err) { out.textContent = "⚠ " + err.message; }
};
function avisosProbadoHtml(r) {
  const fila = (a) => `<li><b translate="no">${esc(a.id)}</b>${a.tipo ? ` · <span translate="no">${esc(a.tipo)}</span>` : ""} · ${LG("vence", "expires")} ${esc(a.vence)} · ${a.destino === "red" ? "RF + Net" : "RF"} · ${a.veces} ${LG(a.veces === 1 ? "vez" : "veces", a.veces === 1 ? "time" : "times")}${a.veces > 1 ? ` ${LG("cada", "every")} ${a.cada_min} min` : ""}${a.dichos ? ` · ${LG("ya dicho", "already said")} ${a.dichos}` : ""}<br><span translate="no">${esc(a.texto)}</span></li>`;
  return `<p>${r.estado === "error" ? "⚠ " : "✓ "}${esc(r.nota)}</p>` +
    (r.tipos && r.tipos.length ? `<p>${LG("Tipos", "Types")}: <span translate="no">${r.tipos.map((x) => esc(x.nombre !== x.id ? `${x.nombre} (${x.id})` : x.id)).join(", ")}</span></p>` : "") +
    (r.avisos.length ? `<ul>${r.avisos.map(fila).join("")}</ul>` : "") +
    (r.descartados.length ? `<p>${LG("Descartados", "Discarded")}: ${r.descartados.map((m) => esc((m.id || "#" + m.n) + " (" + m.motivo + ")")).join(", ")}</p>` : "");
}
$("#setForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, data = {};
  for (const el of f.elements) {
    if (!el.name || el.closest("#pauseSounds")) continue;
    if (el.type === "checkbox") data[el.name] = el.checked;
    else if (el.name === "azure_key" || el.name === "tg_token" || "secret" in el.dataset) { if (el.value.trim()) data[el.name] = el.value.trim(); }
    else data[el.name] = el.value;
  }
  const r = await run(() => api("api/ajustes", { method: "PUT", json: data }), "Ajustes guardados");
  S.cfg = r.ajustes; S.info = null; updateNodeLabel(); loadAjustes();
};
$("#btnCompactar").onclick = async () => {
  if (!(await confirmBox("Se van a convertir todas las secciones al formato del aire y se borrarán los audios originales. Esto no se puede deshacer.", "Sí, convertir y borrar"))) return;
  const b = $("#btnCompactar"); busy(b, true, "Convirtiendo…");
  try {
    const r = await api("api/secciones/compactar", { method: "POST" });
    if (r.errores.length) toast("No se pudieron convertir: " + r.errores.join(", "), true);
    else toast(r.convertidas ? `${r.convertidas} secciones convertidas · ${r.liberado_mb} MB liberados` : "No había originales que convertir");
  } catch (e) { toast(e.message, true); }
  finally { busy(b, false); }
};
function renderPauseSounds() {
  const items = [["alerta", "pause_alert_file", "🔔 Alerta", "Suena encima del audio, segundos antes de la pausa"],
    ["pausa", "pause_announcement_file", "⏸ Anuncio de pausa", "Al cortar, antes de soltar el PTT"],
    ["continuamos", "pause_resume_file", "▶ Continuamos", "Al regresar de la pausa"]];
  $("#pauseSounds").innerHTML = items.map(([k, key, label, hint]) => `
    <div class="psound" data-k="${k}">
      <div><b>${label}</b><br><small class="muted">${hint}</small></div>
      <div>${S.cfg[key] ? `<audio controls preload="none" src="api/ajustes/sonido/${k}?t=${encodeURIComponent(S.cfg[key])}"></audio>` : '<span class="muted">Sin audio</span>'}</div>
      <div class="row gap"><label class="btn sm" style="margin:0">Subir<input type="file" accept="audio/*" hidden></label>
        ${S.cfg[key] ? '<button type="button" class="btn sm ghost" data-del>Quitar</button>' : ""}</div>
    </div>`).join("");
}
$("#pauseSounds").onchange = async (e) => {
  if (e.target.type !== "file" || !e.target.files[0]) return;
  const k = e.target.closest(".psound").dataset.k, fd = new FormData();
  const af = await nodeReadyAudio(e.target.files[0]);
  fd.append("archivo", af, af.name);
  try { await upload("api/ajustes/sonido/" + k, fd); toast("Audio guardado"); S.cfg = await api("api/ajustes"); renderPauseSounds(); }
  catch (err) { toast(err.message, true); }
};
$("#pauseSounds").onclick = async (e) => {
  if (!e.target.closest("[data-del]")) return;
  const k = e.target.closest(".psound").dataset.k;
  await run(() => api("api/ajustes/sonido/" + k, { method: "DELETE" }), "Quitado");
  S.cfg = await api("api/ajustes"); renderPauseSounds();
};
$("#btnTestNode").onclick = async () => {
  const b = $("#btnTestNode"); busy(b, true, "Probando…");
  try { const r = await api("api/prueba/nodo", { method: "POST" });
    $("#testNodeMsg").textContent = (r.ok ? "✅ " : "❌ ") + r.mensaje; }
  catch (e) { $("#testNodeMsg").textContent = "❌ " + e.message; } finally { busy(b, false); }
};
$("#btnTestAir").onclick = async () => {
  if (!(await confirmBox("Se va a activar el transmisor del nodo con un mensaje de prueba. ¿Continuar?", "📡 Transmitir"))) return;
  const b = $("#btnTestAir"); busy(b, true, "Generando…");
  try { await run(() => api("api/prueba/aire", { method: "POST", json: { texto: $("#testAirText").value } }), "Prueba al aire"); setTimeout(poll, 300); }
  catch {} finally { busy(b, false); }
};
$("#btnTtsTest").onclick = async () => {
  const b = $("#btnTtsTest"); busy(b, true, "Generando…");
  try {
    await api("api/ajustes", { method: "PUT", json: collectVoice() });
    const r = await api("api/tts/preview", { method: "POST", json: { texto: $("#ttsTestText").value, sin_respaldo: true } });
    const a = $("#ttsTestAudio"); a.src = r.url; a.classList.remove("hidden"); a.play();
  } catch (e) { toast(e.message, true); } finally { busy(b, false); }
};
function collectVoice() {
  const f = $("#setForm"), d = {};
  ["tts_engine", "azure_region", "azure_voice", "azure_style", "azure_rate", "azure_pitch", "espeak_voice", "espeak_speed", "espeak_pitch",
    "google_voice", "google_rate", "google_pitch", "eleven_voice", "eleven_voice_name", "eleven_model", "eleven_stability", "eleven_similarity", "eleven_speed"]
    .forEach((k) => (d[k] = f[k].value));
  d.tts_fallback = f.tts_fallback.checked;
  for (const k of ["azure_key", "google_key", "eleven_key"]) if (f[k].value.trim()) d[k] = f[k].value.trim();
  return d;
}
$("#btnVoices").onclick = async () => {
  const f = $("#setForm"), b = $("#btnVoices"); busy(b, true, "…");
  try {
    const r = await api("api/azure/voces", { method: "POST", json: { azure_key: f.azure_key.value, azure_region: f.azure_region.value } });
    $("#azureVoices").innerHTML = r.voces.map((v) => `<option value="${esc(v.name)}">${esc(v.display)} · ${esc(v.locale)} · ${esc(v.gender)}</option>`).join("");
    toast(`${r.voces.length} voces en español`);
  } catch (e) { toast(e.message, true); } finally { busy(b, false); }
};
$("#btnMeNombre").onclick = async () => {
  try {
    const r = await run(() => api("api/mi-nombre", { method: "PUT", json: { nombre: $("#meNombre").value } }), "Nombre guardado");
    S.me.nombre = r.nombre; refreshMe();
  } catch {}
};
/* ── Telegram en Mi perfil ─────────────────────────────────────────────── */
async function loadMiTelegram() {
  const box = $("#meTg");
  let r;
  try { r = await api("api/mi-telegram"); } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  clearInterval(S.tgPoll);
  if (r.vinculado) {
    box.innerHTML = `<div class="row gap wrap" style="align-items:center"><span>✅ Vinculado con <b>${esc(r.nombre || "tu Telegram")}</b>${r.bot ? ` · bot ${esc(r.bot)}` : ""}</span>
      <button type="button" class="btn sm" id="btnTgOff">Desvincular</button></div>
      <p class="muted tg-help">Escríbele al bot /estado, /proximo o /ayuda.</p>`;
    $("#btnTgOff").onclick = async () => {
      if (!(await confirmBox("¿Desvincular tu Telegram? El bot ya no te reconocerá hasta que lo vuelvas a vincular.", "Desvincular"))) return;
      try { await run(() => api("api/mi-telegram", { method: "DELETE" }), "Telegram desvinculado"); loadMiTelegram(); } catch {}
    };
  } else if (!r.disponible) {
    box.innerHTML = `<p class="muted tg-help">El bot de Telegram no está activo en este nodo. ${isAdmin() ? "Actívalo en Ajustes → Avisos («Responder comandos y botones»)." : "Pídele al administrador que lo active."}</p>`;
  } else {
    box.innerHTML = `<p class="muted tg-help">Vincula tu Telegram para consultar el nodo desde el celular${S.me && ["operador", "admin"].includes(S.me.rol) ? " y controlar las emisiones con botones" : ""}.</p>
      <button type="button" class="btn sm primary" id="btnTgOn">🔗 Vincular Telegram</button>`;
    $("#btnTgOn").onclick = async () => {
      let c;
      try { c = await api("api/mi-telegram", { method: "POST" }); } catch (e) { return toast(e.message, true); }
      box.innerHTML = `<div class="tg-code"><span class="muted">Tu código</span><b translate="no">${esc(c.codigo)}</b><small class="muted">vale ${c.minutos} min</small></div>
        ${c.enlace ? `<a class="btn primary sm" href="${esc(c.enlace)}" target="_blank" rel="noopener">Abrir Telegram</a>` : ""}
        <p class="muted tg-help">Con el botón se abre el chat con ${esc(c.bot || "el bot")}: toca <b>Iniciar</b> y listo. Si no se abre, mándale al bot <code>/vincular ${esc(c.codigo)}</code>.</p>`;
      const hasta = Date.now() + c.minutos * 60000;
      S.tgPoll = setInterval(async () => {
        if ($("#perfil").classList.contains("hidden") || Date.now() > hasta) return clearInterval(S.tgPoll);
        try { const x = await api("api/mi-telegram"); if (x.vinculado) { toast("Telegram vinculado ✓"); loadMiTelegram(); } } catch {}
      }, 3000);
    };
  }
}
/* ── Mi perfil (todos los usuarios) ─────────────────────────────────────── */
function openPerfil() { $("#perfil").classList.remove("hidden"); loadMyAccount(); }
function closePerfil() { $("#perfil").classList.add("hidden"); $("#pwOld").value = $("#pwNew").value = ""; }
$("#btnPerfil").onclick = openPerfil;
$("#perfilClose").onclick = closePerfil;
$("#perfil").addEventListener("mousedown", (e) => { if (e.target.id === "perfil") closePerfil(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#modal").classList.contains("hidden")) closePerfil(); });
/* Contenido del círculo: la foto si hay (con las iniciales si no carga) o las iniciales */
function avatarInner(u) {
  const ini = esc(initials(u || {}));
  return u && u.foto ? `<img src="api/fotos/${u.id}?v=${encodeURIComponent(u.foto)}" alt="" data-i="${ini}" onerror="this.replaceWith(this.dataset.i)">` : ini;
}
function refreshMe() {
  applyRole();
  if ($("#cbAvatar")) { $("#cbAvatar").innerHTML = avatarInner(S.me); $("#cbUser").textContent = S.me.nombre || S.me.usuario; }
  if (!$("#perfil").classList.contains("hidden")) loadMyAccount();
}
async function fotoJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("No pude leer la imagen")); i.src = url; });
    const s = Math.min(img.naturalWidth, img.naturalHeight), N = 256, c = document.createElement("canvas");
    c.width = c.height = N;
    c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, N, N);
    return await new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
  } finally { URL.revokeObjectURL(url); }
}
$("#meFoto").onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  try {
    const fd = new FormData(); fd.append("foto", await fotoJpeg(file), "foto.jpg");
    const r = await api("api/mi-foto", { method: "POST", form: fd });
    S.me.foto = r.foto; refreshMe(); toast("Foto guardada");
  } catch (err) { toast(err.message, true); }
};
$("#btnFotoDel").onclick = async () => {
  try { await run(() => api("api/mi-foto", { method: "DELETE" }), "Foto quitada"); S.me.foto = ""; refreshMe(); } catch {}
};
$("#btnPw").onclick = async () => {
  try {
    await run(() => api("api/ajustes/password", { method: "POST", json: { actual: $("#pwOld").value, nueva: $("#pwNew").value } }), "Contraseña cambiada; tus otras sesiones se cerraron");
    $("#pwOld").value = $("#pwNew").value = ""; loadMyAccount();
  } catch {}
};
/* ── Diagnóstico («Revisar este nodo») ───────────────────────────────────── */
$("#btnDiag").onclick = async () => {
  const b = $("#btnDiag"), out = $("#diagOut");
  busy(b, true, "Revisando…"); out.innerHTML = `<p class="muted">Revisando… puede tardar unos segundos.</p>`;
  let d;
  try { d = await api("api/diagnostico", { method: "POST" }); }
  catch (e) { out.innerHTML = `<p class="muted">${esc(e.message)}</p>`; busy(b, false); return; }
  busy(b, false);
  const grupos = [];
  d.revisiones.forEach((r) => { let g = grupos.find((x) => x.n === r.grupo); if (!g) grupos.push(g = { n: r.grupo, rs: [] }); g.rs.push(r); });
  const malas = d.revisiones.filter((r) => r.nivel === "grave" || r.nivel === "aviso").length;
  out.innerHTML = `<p style="margin:10px 0 4px"><b>${d.peor === "grave" ? "❌ Hay problemas que arreglar" : d.peor === "aviso" ? "⚠️ Hay cosas por revisar" : "✅ Todo está bien"}</b>
      <span class="muted" style="font-size:.84rem"> · ${malas} por atender · ${esc(d.fecha)} · ${d.segundos} s</span></p>` +
    grupos.map((g) => `<h4 style="margin:12px 0 4px">${esc(g.n)}</h4><ul class="upd-list diag-list">${g.rs.map((r, i) => `
      <li class="h-${r.nivel}"><span class="d"><span>${SALUD_ICO[r.nivel] || "•"}</span> <span>${esc(r.nombre)}</span></span>
        <span><span>${esc(r.detalle)}</span>${r.arreglo ? `<br><i class="muted">${esc(r.arreglo)}</i>` : ""}
        ${r.cmd ? `<pre translate="no" class="diag-cmd">${esc(r.cmd)}</pre><button type="button" class="btn sm ghost" data-copy="${esc(r.cmd)}">Copiar comando</button>` : ""}
        ${r.accion ? `<button type="button" class="btn sm primary" data-fix='${esc(JSON.stringify(r.accion))}'>${esc(r.accion.texto)}</button>` : ""}</span></li>`).join("")}</ul>`).join("");
  $$("[data-copy]", out).forEach((x) => (x.onclick = () => {
    try { navigator.clipboard.writeText(x.dataset.copy); toast("Comando copiado"); } catch { toast(x.dataset.copy); }
  }));
  $$("[data-fix]", out).forEach((x) => (x.onclick = async () => {
    const a = JSON.parse(x.dataset.fix);
    if (a.tipo === "ajuste") {
      await run(() => api("api/ajustes", { method: "PUT", json: { [a.clave]: a.valor } }), "Ajuste guardado");
      S.cfg = null; $("#btnDiag").click();
    }
  }));
};
/* Audio que el nodo no puede leer (p. ej. MP3 sin mpg123): se convierte a WAV en el navegador */
async function nodeReadyAudio(file) {
  const info = await getInfo();
  const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
  if (info.formatos.includes(ext)) return file;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx || !window.OfflineAudioContext) return file;
  toast(`Este nodo no lee ${ext.slice(1).toUpperCase()}: convirtiendo a WAV en tu navegador…`);
  let buf;
  try {
    const ctx = new Ctx();
    buf = await ctx.decodeAudioData(await file.arrayBuffer());
    ctx.close && ctx.close();
  } catch { return file; }          // el navegador tampoco lo entiende: que el nodo diga qué falta
  const RATE = 22050, len = Math.ceil(buf.duration * RATE);
  const off = new OfflineAudioContext(1, len, RATE);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const dv = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); dv.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, RATE, true);
  dv.setUint32(28, RATE * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, "data"); dv.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
  return new File([dv.buffer], file.name.replace(/\.[^.]+$/, "") + ".wav", { type: "audio/wav" });
}
/* ── Grabaciones ─────────────────────────────────────────────────────────── */
function nombreBonito(titulo, archivo) {
  const ext = (archivo.match(/\.[a-z0-9]+$/i) || [".mp3"])[0];
  return ((titulo || "Grabación").replace(/[\\/:*?"<>|\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().replace(/^\.+|\.+$/g, "") || "Grabación").slice(0, 150) + ext;
}
async function recTituloPrev() {
  const f = $("#setForm"), el = $("#recTitPrev"); if (!f || !el || !f.rec_titulo) return;
  try { const r = await api("api/grabaciones/titulo", { method: "POST", json: { plantilla: f.rec_titulo.value } }); el.textContent = LG("Quedaría: ", "Would be: ") + r.titulo; }
  catch { el.textContent = ""; }
}
function recAhora() {
  const r = S.rec || {};
  if (!r.grabando) return null;
  const pasa = (Date.now() - (S.recAt || Date.now())) / 1000;
  return { dur: r.dur + pasa, silencio: r.silencio + pasa, faltan: Math.max(0, r.faltan - pasa), titulo: r.titulo, limite: r.limite };
}
function renderRec() {
  const el = $("#recInfo"); if (!el) return;
  const r = recAhora();
  el.classList.toggle("hidden", !r);
  if (!r) return;
  el.innerHTML = `<span><span class="rec-dot"></span>REC ${fmt(r.dur)}</span>${r.silencio > 15 ? `<small>se detiene en ${fmt(r.faltan)}</small>` : ""}`;
  const b = $("#recEstado .rec-vivo");
  if (b) b.innerHTML = recTexto(r);
}
function recTexto(r) {
  return `<span class="rec-dot"></span><b>Grabando «${esc(r.titulo)}»</b> · ${fmt(r.dur)}
    <div class="muted" style="font-size:.86rem;margin-top:4px">${r.silencio > 15 ? `Sin actividad desde hace ${fmt(r.silencio)}: <b>se detiene en ${fmt(r.faltan)}</b> si nadie habla.` : "Se escucha actividad."} Termina sola tras ${Math.round(r.limite / 60)} min sin actividad.</div>`;
}
$("#recInfo").onclick = () => showTab("grab");
async function loadGrab() {
  let d;
  try { d = await api("api/grabaciones"); } catch (e) { $("#recList").innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  S.rec = d.estado || {}; S.recAt = Date.now(); S.recLista = !!S.rec.grabando;
  const puede = S.me && ["operador", "admin"].includes(S.me.rol);
  $("#btnRecStart").classList.toggle("hidden", !!S.rec.grabando || !puede);
  $("#btnRecStop").classList.toggle("hidden", !S.rec.grabando || !puede);
  const ev = d.envivo || {};
  $("#recEstado").className = "upd-box" + (S.rec.grabando ? " rec-box" : "");
  $("#recEstado").innerHTML = S.rec.grabando ? `<div class="rec-vivo">${recTexto(recAhora())}</div>`
    : !ev.configurado ? (ev.tipo === "irlp"
        ? `⚠ Para grabar, este nodo IRLP necesita «escuchar en vivo». Enciéndelo en Ajustes → Sistema → Audio en vivo.`
        : `⚠ Para grabar, este nodo necesita el audio en vivo (la línea <code>outstreamcmd</code> en rpt.conf). Revísalo en Ajustes → Sistema → «Revisar este nodo».`)
    : `Se graba solo según Ajustes → Grabación (por omisión, al terminar cada evento). También puedes grabar a mano.${d.mp3 ? "" : " Este nodo no puede crear MP3: se guardan en WAV."}`;
  const g = d.grabaciones || [];
  $("#recList").innerHTML = g.length ? g.map((x) => `<div class="card rec-card">
      <div class="rec-head"><b>${esc(x.titulo)}</b><span class="muted">${esc(fechaCorta(x.inicio))} · ${fmt(x.dur)} · ${mb(x.tam)}</span></div>
      <div class="muted rec-sub">${esc(x.origen)}${x.motivo === "silencio" ? " · terminó sin actividad" : x.motivo === "tope" ? " · llegó al tope de duración" : " · detenida a mano"}</div>
      <audio controls preload="none" src="api/grabaciones/${encodeURIComponent(x.archivo)}"></audio>
      <div class="actions"><a class="btn sm ro" href="api/grabaciones/${encodeURIComponent(x.archivo)}" download="${esc(nombreBonito(x.titulo, x.archivo))}">⬇ Descargar</a>
        ${puede ? `<button type="button" class="btn sm danger-soft" data-recdel="${esc(x.archivo)}">🗑 Borrar</button>` : ""}</div>
    </div>`).join("") : `<p class="empty">Todavía no hay grabaciones.</p>`;
}
$("#btnRecStart").onclick = () => {
  openModal("Grabar ahora", `<form id="recForm">
      <label>Título<input name="titulo" maxlength="120" placeholder="Toma de reportes"></label>
      <p class="muted" style="font-size:.86rem">Graba lo que se escucha en el nodo. Termina sola tras ${(S.cfg && S.cfg.rec_silencio_min) || 5} min sin actividad, o cuando la detengas.</p>
      <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary">⏺ Grabar</button></div></form>`);
  $("#recForm").onsubmit = async (e) => {
    e.preventDefault();
    try { await run(() => api("api/grabaciones/iniciar", { method: "POST", json: { titulo: e.target.titulo.value } }), "Grabando"); closeModal(); poll(); loadGrab(); } catch {}
  };
};
$("#btnRecStop").onclick = async () => {
  if (!(await confirmBox("¿Detener la grabación? Se guarda lo que lleva.", "Detener", false))) return;
  try { await run(() => api("api/grabaciones/detener", { method: "POST" }), "Grabación detenida"); setTimeout(() => { poll(); loadGrab(); }, 1500); } catch {}
};
$("#recList").onclick = async (e) => {
  const b = e.target.closest("[data-recdel]"); if (!b) return;
  if (!(await confirmBox("¿Borrar esta grabación? No se puede deshacer.", "Borrar"))) return;
  try { await run(() => api("api/grabaciones/" + encodeURIComponent(b.dataset.recdel), { method: "DELETE" }), "Borrada"); loadGrab(); } catch {}
};
/* ── Panel de nodos ───────────────────────────────────────────────────────── */
const vNum = (v) => String(v || "0").split(".").map((x) => parseInt(x, 10) || 0);
const vMenor = (a, b) => { const x = vNum(a), y = vNum(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };
// Textos de la tarjeta en el idioma de quien la ve (se arman aquí: el traductor
// de la página solo cambia textos fijos y estos llevan fechas y números)
const LG = (es, en) => (window.HAMNA_LANG === "es" ? es : en);
const trTxt = (t) => (window.HAMNA_LANG !== "es" && window.hamnaT ? window.hamnaT(t || "") : t || "");
const DIAS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const fechaCortaLG = (s) => {
  const d = new Date(String(s || "").replace(" ", "T"));
  if (isNaN(d)) return s || "";
  return `${LG(DIAS[d.getDay()], DIAS_EN[d.getDay()])} ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
const lapso = (s) => (s < 90 ? Math.max(1, Math.round(s)) + " s" : s < 5400 ? Math.round(s / 60) + " min"
  : s < 172800 ? Math.round(s / 3600) + " h" : Math.round(s / 86400) + " d");
function haceTxt(s) { return LG("hace " + lapso(s), lapso(s) + " ago"); }
function nodoCard(d, p) {
  const lim = (p.alerta_min || 10) * 60;
  const est = d.propio ? "ok" : d.edad < 180 ? "ok" : d.edad < lim ? "tarde" : "caido";
  const sal = (d.salud || {}).peor, eq = d.equipo || {};
  const volt = ((d.salud || {}).checks || []).find((c) => c.id === "voltaje");
  const chips = [];
  if (eq.temp != null) chips.push(`🌡 ${Math.round(eq.temp)} °C`);
  if (volt && volt.nivel !== "nd") chips.push(volt.nivel === "ok" ? "⚡ " + LG("voltaje bien", "voltage OK") : "⚠️ " + LG("bajo voltaje", "undervoltage"));
  if (eq.disco != null) chips.push(`💾 ${LG("disco", "disk")} ${eq.disco}%`);
  if (eq.cpu != null) chips.push(`CPU ${Math.round(eq.cpu)}%`);
  const malos = ((d.salud || {}).checks || []).filter((c) => c.nivel === "aviso" || c.nivel === "grave");
  const viejo = d.version && vMenor(d.version, p.ultima_version);
  // Nodos con versión vieja no mandan «sistemas»: entonces el tipo de Ajustes, en gris
  const sis = (d.sistemas || []).length ? d.sistemas : d.tipo && d.tipo !== "auto" ? [["", d.tipo.toUpperCase()]] : [];
  const r = d.respaldo || {};
  const titulo = d.estacion || LG("Nodo ", "Node ") + d.nodo;
  const clave = d.clave || d.nodo;
  const url = webUrl(dashUrl(d));
  const ligas = [webUrl(d.url_int) ? `<a href="${esc(d.url_int)}" target="_blank" rel="noopener" title="${esc(d.url_int)}">🏠 ${LG("red local", "local network")}</a>` : "",
    webUrl(d.url_ext) ? `<a href="${esc(d.url_ext)}" target="_blank" rel="noopener" title="${esc(d.url_ext)}">🌐 internet</a>` : ""].filter(Boolean).join(" · ");
  const edad = d.propio ? LG("ahora", "now") : est === "caido" ? "⚠ " + LG("sin reportar " + haceTxt(d.edad), "no report for " + lapso(d.edad)) : haceTxt(d.edad);
  const verTit = viejo ? LG("Hay una versión más nueva: v", "A newer version is available: v") + p.ultima_version : LG("Al día", "Up to date");
  const salud = sal === "ok" ? LG("Salud bien", "Health OK") : sal === "grave" || sal === "aviso"
    ? LG("Salud", "Health") + (malos.length ? ": " + malos.map((c) => esc(trTxt(c.nombre)) + " — " + esc(trTxt(c.detalle))).join("; ") : "")
    : LG("Salud: todavía sin revisar", "Health: not checked yet");
  const resp = (r.ultimo_ok ? LG("Respaldo exitoso: ", "Backup successful: ") + esc(fechaCortaLG(r.ultimo_ok)) : LG("Sin respaldos exitosos", "No successful backups"))
    + (r.ok === false && r.fecha ? ` · <span style="color:var(--warn)">${LG("el último falló", "the last one failed")} (${esc(fechaCortaLG(r.fecha))})</span>` : "")
    + (d.recibido ? ` · ${LG("en este hub", "on this hub")}: ${esc(fechaCortaLG(d.recibido.fecha))} (${mb(d.recibido.tam)})` : "");
  return `<div class="card nodo-card ${est}" translate="no">
    <div class="nodo-head"><span class="dot ${est}"></span><div class="nodo-tit">${url
        ? `<a class="nodo-link" href="${esc(url)}" target="_blank" rel="noopener" title="${LG("Abrir el dashboard del nodo", "Open the node's dashboard")}: ${esc(url)}"><b>${esc(titulo)}</b> ↗</a>`
        : `<b>${esc(titulo)}</b>`}
      <small>${[d.propio ? LG("este hub", "this hub") : esc(d.ip || ""), ligas].filter(Boolean).join(" · ")}</small></div>
      <span class="muted nodo-edad">${esc(edad)}</span></div>
    <div class="nodo-ver">${d.nodo ? `<span class="sys-chip num" title="${LG("Número de nodo", "Node number")}">#${esc(d.nodo)}</span>` : ""}${sysChips(sis)}<span class="sys-chip ${viejo ? "old" : "aldia"}" title="${esc(verTit)}">v${esc(d.version || "?")}${viejo ? LG(" · actualizar", " · update") : ""}</span>${d.bot ? '<span class="sys-chip">🤖 bot</span>' : ""}</div>
    ${d.al_aire ? `<div class="nodo-aire">🔴 <b>${LG("Al aire", "On air")}:</b> ${esc(d.al_aire.evento)}${d.al_aire.seccion ? ` · ${esc(d.al_aire.i)}/${esc(d.al_aire.n)} ${esc(d.al_aire.seccion)}` : ""} · ${LG("faltan", "remaining")} ${fmt(d.al_aire.falta)}</div>`
      : d.proximo ? `<div class="meta">📅 ${esc(d.proximo.evento)}${d.proximo.num ? " " + esc(d.proximo.num) : ""} · ${esc(fechaCortaLG(d.proximo.fecha))}</div>` : `<div class="meta muted">${LG("Sin eventos programados", "No scheduled events")}</div>`}
    ${d.grabando ? `<div class="meta" style="color:var(--danger)">⏺ ${LG("Grabando", "Recording")} «${esc(d.grabando.titulo)}» · ${fmt(d.grabando.dur)}</div>` : ""}
    ${chips.length ? `<div class="nodo-chips">${chips.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : ""}
    <div class="meta">${sal === "grave" ? "❌" : sal === "aviso" ? "⚠️" : sal === "ok" ? "✅" : "➖"} ${salud}</div>
    <div class="meta">💾 ${resp}</div>
    ${!d.propio && (p.control || {})[d.nodo] ? `<div class="meta">${p.control[d.nodo].en_linea ? "🎛 " + LG("Se puede controlar desde el bot", "Can be controlled from the bot") : "⚪ " + LG("Control desde el bot: no escucha ahora", "Bot control: not listening now")}</div>` : ""}
    ${isAdmin() ? `<div class="actions"><button type="button" class="btn sm accent-soft" data-editurl="${esc(clave)}" data-int="${esc(d.url_int || "")}" data-ext="${esc(d.url_ext || "")}" data-nombre="${esc(titulo)}">✏️ ${LG("Editar", "Edit")}</button>` : ""}${!d.propio && isAdmin() ? `<button type="button" class="btn sm" data-control="${esc(d.nodo)}" title="${LG("Quién puede ver o controlar este nodo desde el bot", "Who can view or control this node from the bot")}">🎛 Bot</button>` : ""}${!d.propio && isAdmin() ? `<button type="button" class="btn sm danger-soft" data-quitar="${esc(d.nodo)}" title="${LG("Si el nodo sigue reportando, vuelve a aparecer en un minuto", "If the node keeps reporting, it comes back within a minute")}">🗑 ${LG("Quitar del panel", "Remove from panel")}</button>` : ""}${isAdmin() ? "</div>" : ""}
  </div>`;
}
// Solo enlaces http(s): nunca javascript:, data:…
const webUrl = (u) => /^https?:\/\//i.test(String(u || "")) ? String(u) : "";
// Desde la red de la casa conviene la dirección interna; desde fuera, la de internet
function dashUrl(d) {
  const h = location.hostname;
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/.test(h);
  return local ? d.url_int || d.url_ext || "" : d.url_ext || d.url_int || "";
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-editurl]");
  if (!b) return;
  openModal(LG("Dashboard de ", "Dashboard of ") + b.dataset.nombre, `<form id="urlForm" autocomplete="off" translate="no">
    <label>${LG("Dirección en la red local", "Local network address")}<input name="url_int" value="${esc(b.dataset.int)}" placeholder="http://192.168.1.5/supermon/">
      <small>${LG("Se usa cuando abres HAMNA desde tu red (192.168…, 10…).", "Used when you open HAMNA from your own network (192.168…, 10…).")}</small></label>
    <label>${LG("Dirección de internet", "Internet address")}<input name="url_ext" value="${esc(b.dataset.ext)}" placeholder="https://minodo.ddns.net/supermon/">
      <small>${LG("Se usa cuando abres HAMNA desde fuera. Déjala vacía si no tiene.", "Used when you open HAMNA from outside. Leave it empty if there is none.")}</small></label>
    <p class="muted" style="font-size:.84rem">${LG("Al hacer clic en el nombre del nodo se abre su dashboard en otra pestaña.", "Clicking the node's name opens its dashboard in a new tab.")}</p>
    <div class="modal-actions"><button type="button" class="btn" id="urlNo">${LG("Cancelar", "Cancel")}</button>
      <button type="submit" class="btn primary">${LG("Guardar", "Save")}</button></div></form>`);
  $("#urlNo").onclick = closeModal;
  $("#urlForm").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    try {
      await api("api/nodos/" + encodeURIComponent(b.dataset.editurl) + "/urls", { method: "PUT", json: { url_int: f.url_int.value, url_ext: f.url_ext.value } });
      closeModal(); toast(LG("Direcciones guardadas", "Addresses saved")); loadNodos();
    } catch (err) { toast(err.message, true); }
  };
});
/* ── Nodos → 🎛 Bot: quién puede ver o controlar cada nodo desde el bot del hub ── */
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-control]"); if (!b) return;
  const n = b.dataset.control;
  let r;
  try { r = await api("api/nodos/" + encodeURIComponent(n) + "/control"); } catch (err) { return toast(err.message, true); }
  const c = r.control;
  const estado = !c ? LG("Este nodo todavía no se ha conectado al control. En ese nodo: Ajustes → Panel de nodos → marca «Permitir que el hub controle este nodo».", "This node hasn't connected to the control yet. On that node: Settings → Node panel → tick “Let the hub control this node”.")
    : c.en_linea ? LG(`🟢 Escuchando órdenes · ${c.app} v${c.version}`, `🟢 Listening for orders · ${c.app} v${c.version}`)
    : LG(`⚪ No está escuchando ahora (última vez ${haceTxt(c.edad)})`, `⚪ Not listening now (last time ${haceTxt(c.edad)})`);
  const filas = r.usuarios.map((u) => {
    const v = u.rol === "admin" ? 2 : (r.permisos[u.id] || 0);
    return `<div class="rc-fila"><div><b>${esc(u.usuario)}</b> <span class="muted">${esc(u.nombre || "")} · ${esc(trTxt(u.rol))}${u.telegram ? " · 📱 Telegram" : ""}</span></div>
      ${u.rol === "admin" ? `<span class="chip ok">${LG("Controla todo (administrador)", "Controls everything (administrator)")}</span>`
      : `<select data-rcu="${u.id}"><option value="0" ${v === 0 ? "selected" : ""}>${LG("— Nada", "— Nothing")}</option><option value="1" ${v === 1 ? "selected" : ""}>👁 ${LG("Ver", "View")}</option><option value="2" ${v === 2 ? "selected" : ""}>🎛 ${LG("Controlar", "Control")}</option></select>`}</div>`;
  }).join("");
  openModal(LG("Bot: nodo ", "Bot: node ") + n, `<form id="rcForm" translate="no">
    <p class="muted">${esc(estado)}</p>
    <p class="muted" style="font-size:.86rem">${LG("En el bot de este hub, 🗺 Nodos → el nodo. «Ver» deja ver conexiones, anuncios, clima, emisiones y salud; «Controlar» además conectar, desconectar, transmitir y grabar. Hace falta tener el Telegram vinculado.", "In this hub's bot, 🗺 Nodes → the node. “View” shows connections, announcements, weather, broadcasts and health; “Control” also connects, disconnects, transmits and records. Telegram must be linked.")}</p>
    <div class="rc-lista">${filas}</div>
    <div class="modal-actions">${c ? `<button type="button" class="btn ghost" id="rcOlvidar" title="${LG("Si reinstalaste el nodo con otro código de acceso", "If you reinstalled the node with a different access code")}">${LG("Soltar código", "Release code")}</button>` : ""}
      <button type="button" class="btn" id="rcNo">${LG("Cancelar", "Cancel")}</button><button class="btn primary">${LG("Guardar", "Save")}</button></div></form>`);
  $("#rcNo").onclick = closeModal;
  if ($("#rcOlvidar")) $("#rcOlvidar").onclick = async () => {
    if (!(await confirmBox(LG(`¿Soltar el nodo ${n} de su código de acceso? La próxima vez que pregunte quedará ligado al código que use.`, `Release node ${n} from its access code? Next time it asks it will be bound to the code it uses.`), LG("Soltar", "Release")))) return;
    try { await api("api/nodos/" + encodeURIComponent(n) + "/control", { method: "DELETE" }); toast(LG("Listo", "Done")); loadNodos(); } catch (err) { toast(err.message, true); }
  };
  $("#rcForm").onsubmit = async (ev) => {
    ev.preventDefault();
    const permisos = {};
    $$("#rcForm [data-rcu]").forEach((s) => { if (+s.value) permisos[s.dataset.rcu] = +s.value; });
    try { await api("api/nodos/" + encodeURIComponent(n) + "/control", { method: "PUT", json: { permisos } }); closeModal(); toast(LG("Permisos guardados", "Permissions saved")); loadNodos(); }
    catch (err) { toast(err.message, true); }
  };
});
async function loadNodos() {
  clearTimeout(S.nodosT);
  let p;
  try { p = await api("api/nodos"); } catch (e) { $("#nodosList").innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  S.nodos = p;
  const todos = [p.este].concat(p.nodos);
  $("#nodosList").innerHTML = todos.map((d) => nodoCard(d, p)).join("");
  const caidos = p.nodos.filter((d) => d.edad >= (p.alerta_min || 10) * 60).length;
  const n = p.nodos.length;
  $("#nodosSub").textContent = !n ? LG("Estado de los nodos que reportan a este hub", "Status of the nodes that report to this hub")
    : LG(`${n} ${n > 1 ? "nodos reportan" : "nodo reporta"} a este hub`, `${n} node${n > 1 ? "s report" : " reports"} to this hub`)
      + (caidos ? LG(` · ${caidos} sin reportar`, ` · ${caidos} not reporting`) : "");
  $("#nodosHelp").setAttribute("translate", "no");
  $("#nodosHelp").innerHTML = p.nodos.length
    ? LG("Se actualiza solo cada 30 s. Cada nodo manda su estado cada minuto.", "Refreshes by itself every 30 s. Each node sends its status every minute.")
    : LG("Ningún otro nodo reporta todavía. En cada nodo: <b>Ajustes → Nodo → Panel de nodos</b> → «Reportar el estado de este nodo a un hub» (si ya manda su respaldo a este hub, basta con marcar la casilla).",
      "No other node reports yet. On each node: <b>Settings → Node → Node panel</b> → “Report this node's status to a hub” (if it already sends its backup to this hub, just tick the box).");
  if (S.tab === "nodos") S.nodosT = setTimeout(() => { if (S.tab === "nodos" && !document.hidden) loadNodos(); }, 30000);
}
$("#btnNodosReload").onclick = loadNodos;
$("#nodosList").onclick = async (e) => {
  const b = e.target.closest("[data-quitar]"); if (!b) return;
  if (!(await confirmBox(LG(`¿Quitar el nodo ${b.dataset.quitar} del panel? Si sigue reportando, vuelve a aparecer en un minuto.`,
    `Remove node ${b.dataset.quitar} from the panel? If it keeps reporting, it comes back within a minute.`), LG("Quitar", "Remove")))) return;
  try { await run(() => api("api/nodos/" + encodeURIComponent(b.dataset.quitar), { method: "DELETE" }), "Quitado del panel"); loadNodos(); } catch {}
};
$("#btnHubProbe").onclick = async () => {
  const f = $("#setForm"), m = $("#hubMsg"), b = $("#btnHubProbe");
  busy(b, true, "Probando…"); m.textContent = "";
  try {
    const r = await api("api/hub/probar", { method: "POST", json: { url: f.hub_url.value, codigo: f.hub_token.value } });
    if (f.hub_url.value.trim()) f.hub_pin.value = r.huella || "";
    m.textContent = `✅ Conecta con ${r.estacion || "el hub"}${r.nodo ? " (nodo " + r.nodo + ")" : ""} · v${r.version}. Guarda los ajustes.`;
  } catch (e) { m.textContent = "❌ " + e.message; } finally { busy(b, false); }
};
async function loadHubSt() {
  try {
    const h = await api("api/hub");
    if (!h.activo) return;
    $("#hubMsg").textContent = h.error ? "⚠ " + h.error : h.ultimo_ok ? `✅ Reportando a ${h.hub || h.url} · último latido ${haceTxt(Date.now() / 1000 - h.ultimo_ok)}` : "Enviando el primer latido…";
  } catch {}
}
/* ── Colaborador: «Mis secciones» ────────────────────────────────────────────── */
async function startCollab(me) {
  if (S.me.idioma && S.me.idioma !== window.HAMNA_LANG) { window.hamnaSetLang(S.me.idioma); return; }
  if (!S.me.idioma) api("api/mi-idioma", { method: "PUT", json: { idioma: window.HAMNA_LANG } }).catch(() => {});
  $("#app").classList.add("hidden"); $("#collab").classList.remove("hidden");
  $("#cbStation").textContent = (me && me.station) || "HAMNA Web";
  if (me && me.logo) { $("#cbLogo").src = me.logo; $("#cbLogo").classList.remove("hidden"); }
  $("#cbUser").textContent = S.me.nombre || S.me.usuario;
  $("#cbAvatar").innerHTML = avatarInner(S.me);
  loadCollab();
}
const fechaCorta = (s) => {
  const d = new Date(s.replace(" ", "T"));
  return isNaN(d) ? s : `${DIAS[d.getDay()]} ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
async function loadCollab() {
  const box = $("#cbList");
  let r;
  try { r = await api("api/mis-secciones"); } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  S.info = Object.assign(S.info || {}, { formatos: r.formatos });
  if (!r.secciones.length) { box.innerHTML = `<p class="empty">Todavía no tienes secciones asignadas. Pídele al administrador que te asigne una.</p>`; return; }
  const tg = r.telegram || {};
  $("#cbTg").innerHTML = !tg.disponible ? "" : tg.vinculado
    ? `📲 También puedes <b>mandarle tu audio o una nota de voz al bot ${esc(tg.bot)}</b> por Telegram: lo pone en tu sección y te avisa cuando sale al aire.`
    : `📲 Vincula tu Telegram en <a href="#" id="cbTgLink">Mi perfil</a> y podrás mandar tu audio desde el celular.`;
  $("#cbTg").classList.toggle("hidden", !tg.disponible);
  if ($("#cbTgLink")) $("#cbTgLink").onclick = (e) => { e.preventDefault(); openPerfil(); };
  const hoy = (r.ahora || "").slice(0, 10), prog = r.programacion || [];
  const nxt = prog.find((p) => p.activo && p.faltan_s != null);
  $("#cbProg").innerHTML = prog.length ? `<h2 class="cb-h2">📡 Dónde sale tu colaboración</h2>
    <div class="cards cb-cards">${prog.map((p) => progCard(p, { today: hoy, next: p === nxt,
      acciones: `<button type="button" class="btn sm" data-detalles="${p.evento_id}">📋 Detalles</button>` })).join("")}</div>` : "";
  const nl = $("#cbProg #nextLeft");
  if (nl) nl.textContent = +nl.dataset.left > 86400 ? fmtLeft(+nl.dataset.left) : fmt(Math.max(0, +nl.dataset.left));
  box.innerHTML = r.secciones.map((s) => `<div class="bk-card cb-sec" data-id="${s.id}">
      <div class="cb-head"><h3>${s.tipo === "TTS" ? "🗣" : "🎙"} ${esc(s.nombre)}</h3>
        <span class="muted">${s.tiene_audio ? fmt(s.duracion) + (s.actualizado ? " · actualizado " + esc(fechaCorta(s.actualizado)) : "") : "⚠ Sin audio"}</span></div>
      ${s.eventos.length ? `<p class="muted cb-ev">📡 ${s.eventos.map((e) => esc(e.nombre) + (e.proxima ? " · sale " + esc(fechaCorta(e.proxima)) : "")).join("<br>📡 ")}</p>` : ""}
      ${s.tiene_audio ? `<audio controls preload="none" src="api/mis-secciones/${s.id}/audio?t=${encodeURIComponent(s.actualizado || "")}"></audio>` : ""}
      ${s.tipo === "TTS" ? `<label>Texto que lee la voz<textarea rows="6" data-texto>${esc(s.texto_tts)}</textarea></label>
        <div class="an-dic hidden" data-dic></div>
        <div class="row gap"><button type="button" class="btn primary" data-guardar>Guardar texto</button></div>`
      : `<div class="row gap wrap"><label class="btn primary cb-up">⬆ Subir audio nuevo<input type="file" accept="${r.formatos.join(",")},audio/*" hidden data-file></label>
          <span class="muted" style="font-size:.85rem">${r.formatos.map((f) => f.slice(1).toUpperCase()).join(", ")}</span></div>
        <div class="bar hidden" data-bar><div></div></div>`}
      ${s.anterior ? `<div class="prev-box"><span>↩ Versión anterior: ${fmt(s.anterior.duracion)}${s.anterior.fecha ? " · reemplazada " + esc(fechaCorta(s.anterior.fecha)) : ""}</span>
        <audio controls preload="none" src="api/mis-secciones/${s.id}/anterior?t=${encodeURIComponent(s.anterior.fecha)}"></audio>
        <button type="button" class="btn sm" data-regresar>↩ Regresar a la anterior</button></div>` : ""}
    </div>`).join("");
  $$("#cbList [data-texto]").forEach((ta) => pronResaltar(ta, r.pronuncia || [], ta.closest(".cb-sec").querySelector("[data-dic]")));
}
$("#cbList").addEventListener("change", async (e) => {
  const inp = e.target.closest("[data-file]"); if (!inp || !inp.files[0]) return;
  const card = inp.closest(".cb-sec"), id = card.dataset.id, nombre = $("h3", card).textContent.trim();
  const file = inp.files[0]; inp.value = "";
  if (!(await confirmBox(`¿Reemplazar el audio de ${nombre} con «${file.name}»?`, "Sí, reemplazar", false))) return;
  const btn = $(".cb-up", card);
  try {
    const af = await nodeReadyAudio(file);
    const fd = new FormData(); fd.append("archivo", af, af.name);
    await upload(`api/mis-secciones/${id}`, fd, btn, $("[data-bar]", card));
    toast("Audio actualizado ✓"); loadCollab();
  } catch (err) { toast(err.message, true); }
});
$("#cbList").addEventListener("click", async (e) => {
  const rg = e.target.closest("[data-regresar]");
  if (rg) {
    const card = rg.closest(".cb-sec"), nombre = $("h3", card).textContent.trim();
    if (!(await confirmBox(`¿Regresar ${nombre} a la versión anterior? La actual queda como anterior, por si cambias de opinión.`, "Sí, regresar", false))) return;
    try { await run(() => api(`api/mis-secciones/${card.dataset.id}/anterior`, { method: "POST" }), "Versión anterior restaurada"); loadCollab(); } catch {}
    return;
  }
  const b = e.target.closest("[data-guardar]"); if (!b) return;
  const card = b.closest(".cb-sec"), fd = new FormData();
  fd.append("texto_tts", $("[data-texto]", card).value);
  busy(b, true, "Generando voz…");
  try { await api(`api/mis-secciones/${card.dataset.id}`, { method: "POST", form: fd }); toast("Texto guardado ✓"); loadCollab(); }
  catch (err) { toast(err.message, true); } finally { busy(b, false); }
});
$("#cbProg").onclick = async (e) => {
  const b = e.target.closest("[data-detalles]"); if (!b) return;
  let ev;
  try { ev = await api("api/mis-eventos/" + b.dataset.detalles); } catch (err) { return toast(err.message, true); }
  const tot = ev.secciones.reduce((a, s) => a + s.duracion, 0);
  const num = ev.num_auto && ev.num ? numChip(ev) : ev.numero ? `<span class="chip">#${ev.numero}</span>` : "";
  openModal("Secciones del evento", `
    <h3 class="cb-evname">${esc(ev.nombre)} ${num}</h3>
    ${ev.tipo ? `<p class="muted" style="margin:0 0 6px">${esc(ev.tipo)}</p>` : ""}
    ${ev.num_auto && ev.num ? `<p class="muted" style="margin:0 0 10px">🔢 ${esc(numTexto(ev.num))}</p>` : ""}
    <div class="totals"><span>Duración total <b>${fmt(tot)}</b></span><span>${ev.secciones.length} secciones</span></div>
    <div class="cb-player">
      <button type="button" class="btn primary sm" id="cbPlayAll">▶ Escuchar todo el evento</button>
      <button type="button" class="btn sm hidden" id="cbStop">⏹ Detener</button>
      <span class="muted" id="cbNow"></span>
      <audio id="cbAudio" controls preload="none" class="hidden"></audio>
    </div>
    <div class="cb-evsecs">${ev.secciones.map((s, i) => `<div class="sec-row ${s.mia ? "mia" : ""}" data-i="${i}">
        <span class="n">${i + 1}</span>
        <span class="name"><span class="chip ${s.tipo}">${s.tipo}</span> ${esc(s.nombre)}${s.mia ? ' <span class="chip ok">Tu sección</span>' : ""}
          <small>${fmt(s.duracion)}${s.tiene_audio ? "" : " · ⚠ sin audio"}</small></span>
        ${s.tiene_audio ? `<button type="button" class="btn sm icon" data-play="${i}" title="Escuchar esta sección">▶</button>` : ""}</div>`).join("")}</div>
    <p class="muted" style="font-size:.85rem;margin-top:12px">Puedes escuchar el evento, pero no cambiarlo: las demás secciones las maneja el administrador.</p>
    <div class="modal-actions"><button type="button" class="btn primary" onclick="closeModal()">Cerrar</button></div>`);
  cbPlayer(ev);
};
/* Reproductor del colaborador: una sección o todo el evento en orden (con la pausa entre secciones) */
function cbPlayer(ev) {
  const a = $("#cbAudio"), secs = ev.secciones;
  let cola = [], i = -1, espera = null;
  const marcar = (k) => $$(".cb-evsecs .sec-row").forEach((r) => r.classList.toggle("playing", +r.dataset.i === k));
  const parar = () => {
    clearTimeout(espera); a.pause(); a.removeAttribute("src"); cola = []; i = -1;
    marcar(-1); $("#cbNow").textContent = ""; $("#cbStop").classList.add("hidden"); a.classList.add("hidden");
  };
  const tocar = (k) => {
    if (!a.isConnected) return;               // se cerró la ventana durante la pausa entre secciones
    i = k;
    const s = secs[cola[i]];
    a.src = `api/mis-eventos/${ev.id}/secciones/${s.id}/audio`;
    a.classList.remove("hidden"); $("#cbStop").classList.remove("hidden");
    marcar(cola[i]);
    $("#cbNow").textContent = cola.length > 1 ? `${cola[i] + 1}/${secs.length} · ${s.nombre}` : s.nombre;
    a.play().catch(() => {});
  };
  a.onended = () => {
    if (i + 1 < cola.length) espera = setTimeout(() => tocar(i + 1), (ev.pausa || 0) * 1000);
    else parar();
  };
  a.onerror = () => { if (a.getAttribute("src")) { toast("No se pudo reproducir esta sección", true); a.onended(); } };
  $("#cbPlayAll").onclick = () => {
    parar();
    cola = secs.map((s, k) => (s.tiene_audio ? k : -1)).filter((k) => k >= 0);
    if (cola.length) tocar(0);
  };
  $("#cbStop").onclick = parar;
  $$(".cb-evsecs [data-play]").forEach((b) => (b.onclick = () => { parar(); cola = [+b.dataset.play]; tocar(0); }));
}
$("#cbLogout").onclick = logoutNow;
$("#cbPw").onclick = openPerfil;
/* ── Ajustes → Nodo: tipo de nodo (duplex de rpt.conf) ─────────────────────────
   Decide si hay tono de cortesía y cola y si el nodo repite lo que recibe. Va en rpt.conf (sección del nodo),
   con su propio botón: «Guardar ajustes» no lo toca. Se aplica al reiniciar Asterisk (ofrecerAplicar). */
const DUPLEX_TXT = [
  ["Sin tono ni cola", "No courtesy tone or hang time", "Para un controlador de repetidor externo. Sin tonos de cortesía ni cola.", "For an external repeater controller. No courtesy tones or hang time."],
  ["Simplex o radio de enlace", "Simplex or link radio", "Con tono de cortesía y cola; no repite el audio. Para un nodo simplex o un radio que entra a un repetidor externo.", "Courtesy tone and hang time; doesn't repeat audio. For a simplex node or a radio that goes into an external repeater."],
  ["Repetidor", "Repeater", "Repite el audio, con tono de cortesía y cola. Solo si el nodo ES el repetidor.", "Repeats audio, with courtesy tone and hang time. Only if the node IS the repeater."],
  ["Dúplex sin repetir", "Duplex without repeating", "Dúplex con tono de cortesía y cola, pero no repite el audio.", "Full duplex with courtesy tone and hang time, but doesn't repeat audio."],
  ["Repetidor sin autopatch", "Repeater without autopatch", "Como repetidor, pero repite el audio solo cuando el autopatch está apagado.", "Like a repeater, but repeats audio only when the autopatch is down."]];
const duplexTxt = (v) => (DUPLEX_TXT[v] ? LG(DUPLEX_TXT[v][0], DUPLEX_TXT[v][1]) : "");
async function loadDuplex() {
  const box = $("#duplexBox");
  if (!box) return;
  let st = null;
  if (isAdmin()) { try { st = await api("api/tonos"); } catch {} }
  const r = st && st.disponible && (st.interruptores || {}).duplex;
  if (!r) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  S.dupSt = st; S.dupEd = r.valor != null ? r.valor : r.fabrica;
  box.classList.remove("hidden");
  renderDuplex();
}
function renderDuplex() {
  const box = $("#duplexBox"), st = S.dupSt, r = st.interruptores.duplex, v = S.dupEd;
  const actual = r.valor != null ? r.valor : r.fabrica, cambiado = v !== actual;
  const orig = cambiado ? LG(`cambiado: se escribe en [${esc(st.nodo)}] al guardar`, `changed: written to [${esc(st.nodo)}] on save`)
    : r.de && r.propio ? LG(`escrito en [${esc(r.de)}]`, `set in [${esc(r.de)}]`)
    : r.de ? LG(`de la plantilla [${esc(r.de)}]`, `from template [${esc(r.de)}]`)
    : LG(`no está escrito · de fábrica: ${esc(r.fabrica)}`, `not set · default: ${esc(r.fabrica)}`);
  box.innerHTML = `<div class="bk-card"><h4>${LG("Tipo de nodo", "Node type")} <small class="muted">rpt.conf</small></h4>
    <div class="ct-param${cambiado ? " ct-cambiado" : ""}">
      <div class="ct-p-head"><b>${LG("Cómo trabaja el radio del nodo", "How the node's radio works")}</b><span class="ct-p-val"><code translate="no">duplex = ${r.texto === "" || r.texto == null ? "—" : esc(r.texto)}</code><small class="muted">${orig}</small></span></div>
      <p class="ct-p-desc">${LG("Decide si el nodo da tono de cortesía y cola, y si repite lo que recibe. Si el nodo es un radio que entra a un repetidor externo, usa 1; si el nodo ES el repetidor, 2.", "Decides whether the node gives a courtesy tone and hang time, and whether it repeats what it receives. If the node is a radio that goes into an external repeater, use 1; if the node IS the repeater, 2.")}</p>
      <p class="ct-p-vals muted">${esc(DUPLEX_TXT[v] ? LG(DUPLEX_TXT[v][2], DUPLEX_TXT[v][3]) : "")}</p>
      <div class="ct-p-ctl"><select id="duplexSel">${DUPLEX_TXT.map((_, i) => `<option value="${i}" ${i === v ? "selected" : ""}>${i} · ${esc(duplexTxt(i))}</option>`).join("")}</select>
        <button type="button" class="btn sm primary" id="btnDuplexGuardar" ${cambiado ? "" : "disabled"}>${LG("Guardar en rpt.conf", "Save to rpt.conf")}</button></div>
    </div>
    <p class="muted ct-ayuda">${LG("Cambiarlo afecta todo el audio del radio. Se guarda aparte de «Guardar ajustes», con copia de rpt.conf, y se aplica al reiniciar Asterisk.", "Changing it affects all of the radio's audio. It's saved apart from «Save settings», with a copy of rpt.conf, and applies when Asterisk restarts.")}</p></div>`;
}
document.addEventListener("change", (e) => {
  if (e.target.id !== "duplexSel") return;
  S.dupEd = +e.target.value;
  renderDuplex();
});
document.addEventListener("click", async (e) => {
  const ir = e.target.closest && e.target.closest("[data-irset]");
  if (ir) { e.preventDefault(); return showSet(ir.dataset.irset); }
  if (!e.target.closest || !e.target.closest("#btnDuplexGuardar")) return;
  const r = S.dupSt.interruptores.duplex, antes = r.valor != null ? r.valor : r.fabrica, v = S.dupEd;
  if (!(await confirmBox(LG(`¿Cambiar el tipo de nodo de ${antes} (${duplexTxt(antes)}) a ${v} (${duplexTxt(v)})? Cambia todo el audio del radio: si no estás seguro, cancela.`,
    `Change the node type from ${antes} (${duplexTxt(antes)}) to ${v} (${duplexTxt(v)})? It changes all of the radio's audio: if you're not sure, cancel.`), LG("Cambiar", "Change")))) return;
  try {
    await api("api/tonos", { method: "PUT", json: { tonos: {}, uso: {}, borrar: [], tiempos: {}, interruptores: { duplex: v } } });
  } catch (err) { return toast(err.message, true); }
  toast(LG("Guardado en rpt.conf", "Saved to rpt.conf"));
  await loadDuplex();
  ofrecerAplicar(LG("El tipo de nodo", "The node type"));
});
/* «Silenciar todos / Regresar los tonos»: nounkeyct y linkunkeyct de un jalón (con copia; se aplica al reiniciar) */
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("#btnCtSilencio");
  if (!b) return;
  if (tonosHaySucio()) return toast(LG("Primero guarda (o recarga para descartar) los cambios de abajo.", "First save (or reload to discard) the changes below."), true);
  const apagar = b.dataset.apagar === "1";
  if (!(await confirmBox(apagar
    ? LG("¿Silenciar todos los tonos de cortesía? Se escribe nounkeyct = 1 y linkunkeyct vacío en rpt.conf (con copia) y se recuerda el tono de los enlaces para regresarlo. Se aplica al reiniciar Asterisk.", "Silence all courtesy tones? nounkeyct = 1 and an empty linkunkeyct are written to rpt.conf (with a copy) and the links' tone is remembered to bring it back. Applies when Asterisk restarts.")
    : LG("¿Regresar los tonos de cortesía? nounkeyct = 0 y el tono de los enlaces vuelve al que tenía. Se aplica al reiniciar Asterisk.", "Bring the courtesy tones back? nounkeyct = 0 and the links' tone goes back to what it was. Applies when Asterisk restarts."),
    apagar ? LG("Silenciar", "Silence") : LG("Regresar", "Bring back"), false))) return;
  try { await api("api/tonos/silenciar", { method: "POST", json: { apagar } }); } catch (err) { return toast(err.message, true); }
  toast(LG("Guardado en rpt.conf", "Saved to rpt.conf"));
  await loadTonos();
  ofrecerAplicar(LG("El cambio de tonos", "The tone change"));
});
/* ── Tonos de cortesía (rpt.conf) ────────────────────────────────────────── */
const USOS_CT = [["unlinkedct", "Sin enlaces", "Al soltar el PTT en el radio cuando el nodo no está conectado a ningún otro"],
  ["linkunkeyct", "Al soltar alguien que llega por un enlace", "Cuando termina de hablar alguien desde otro nodo"],
  ["remotect", "Con una base remota enlazada", "Casi nunca se usa"]];
const CT_EN = { "Sin enlaces": "Not linked", "Al soltar alguien que llega por un enlace": "When someone on a link unkeys",
  "Con una base remota enlazada": "With a remote base linked", "Enlazado en transceptor": "Linked in transceive",
  "Enlazado solo en monitor": "Linked in monitor only",
  "Al soltar el PTT en el radio cuando el nodo no está conectado a ningún otro": "When the radio unkeys and the node isn't connected to any other",
  "Cuando termina de hablar alguien desde otro nodo": "When someone on another node stops talking", "Casi nunca se usa": "Rarely used",
  "Al soltar el PTT en el radio mientras hay enlaces en transceptor (casi siempre: es el que más se oye)": "When the radio unkeys while there are transceive links (almost always: it's the one heard most)",
  "Al soltar el PTT en el radio cuando todos los enlaces son solo de monitor": "When the radio unkeys and every link is monitor only" };
const ENLACE_CT = { remotetx: ["Enlazado en transceptor", "Al soltar el PTT en el radio mientras hay enlaces en transceptor (casi siempre: es el que más se oye)"],
  remotemon: ["Enlazado solo en monitor", "Al soltar el PTT en el radio cuando todos los enlaces son solo de monitor"] };
const ctLG = (t) => LG(t, CT_EN[t] || t);
const ctNum = (n) => +String(n).replace(/\D/g, "") || 0;
const ctResumen = (segs) => segs ? segs.filter((x) => x[0] || x[1]).map((x) => x[1] ? `${x[0]}+${x[1]} Hz` : `${x[0]} Hz`).join(" · ") +
  ` · ${segs.reduce((a, x) => a + x[2], 0)} ms` : LG("archivo de sonido", "sound file");
let tonoCtx = null;
function tonoTocar(segs) {
  if (!segs || !segs.length) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!tonoCtx) tonoCtx = new Ctx();
  const ctx = tonoCtx;
  if (ctx.state === "suspended") ctx.resume();
  let t = ctx.currentTime + 0.05;
  for (const [f1, f2, ms, amp] of segs) {
    const dur = ms / 1000, vol = Math.min(0.9, amp / 8192) * ((f1 && f2) ? 0.5 : 1);
    for (const f of [f1, f2]) {
      if (!f || !vol) continue;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.type = "sine";
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.setValueAtTime(vol, t + Math.max(0.005, dur - 0.004)); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.01);
    }
    t += dur;
  }
}
function ctNuevo(segs, nota) {
  const ed = S.tonosEd;
  let i = 1; while (ed.tonos["ct" + i] !== undefined && !ed.borrar.includes("ct" + i)) i++;
  if (i > 99) return toast(LG("Ya no hay lugar: van de ct1 a ct99", "No room left: they go from ct1 to ct99"), true);
  const n = "ct" + i;
  ed.borrar = ed.borrar.filter((x) => x !== n);
  ed.tonos[n] = segs.map((x) => x.slice()); S.tonosSucio.add(n);
  if (nota) S.ctNotas[n] = nota; else delete S.ctNotas[n];
  renderTonos();
  const c = $(`#tonosBox [data-ct="${n}"]`); if (c) c.scrollIntoView({ block: "center" });
}
function ctNotasCambiadas() {
  const st = S.tonosSt || {};
  return Object.keys(S.ctNotas || {}).filter((n) => (S.ctNotas[n] || "") !== (((st.tonos || []).find((x) => x.nombre === n) || {}).nota || ""));
}
function ctTocado(n) {
  const ed = S.tonosEd;
  S.tonosSucio.add(n);
  for (const [k, ct] of Object.entries(ed.enlace || {}))
    if (ct === n) { ed.tonos[k] = ed.tonos[n].map((x) => x.slice()); S.tonosSucio.add(k); }
}
async function loadTonos() {
  const box = $("#tonosBox");
  let st;
  try { st = await api("api/tonos"); } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  S.tonosSt = st;
  S.tonosEd = { tonos: {}, uso: {}, borrar: [] };
  for (const t of st.tonos || []) S.tonosEd.tonos[t.nombre] = t.segmentos ? t.segmentos.map((x) => x.slice()) : null;
  for (const [k] of USOS_CT) S.tonosEd.uso[k] = ((st.uso || {})[k] || {}).valor || "";
  S.tonosEd.tiempos = {};
  for (const [k, v] of Object.entries(st.tiempos || {})) S.tonosEd.tiempos[k] = v.valor;
  S.tonosEd.inter = {};
  for (const [k, v] of Object.entries(st.interruptores || {})) S.tonosEd.inter[k] = v.valor;
  S.tonosSucio = new Set();
  S.ctAbierto = S.ctAbierto || new Set();
  S.ctNotas = {};
  S.tonosEd.enlace = {};
  S.tonosEnlace0 = {};
  const igual = (a, b) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
  for (const k of Object.keys(ENLACE_CT)) {
    if (S.tonosEd.tonos[k] === undefined) continue;
    const vacio = !(((st.tonos || []).find((x) => x.nombre === k) || {}).valor || "").trim();
    const ct = vacio ? "-" : Object.keys(S.tonosEd.tonos).filter((n) => !ENLACE_CT[n]).sort((a, b) => ctNum(a) - ctNum(b))
      .find((n) => igual(S.tonosEd.tonos[n], S.tonosEd.tonos[k]));
    if (vacio) S.tonosEd.tonos[k] = [];
    S.tonosEd.enlace[k] = ct || "";
    S.tonosEnlace0[k] = ct || "";
  }
  renderTonos();
  if (st.aplicando && st.aplicando.estado === "aplicando") setTimeout(() => { if (S.setSec === "tonos") loadTonos(); }, 3000);
}
function renderTonos() {
  const box = $("#tonosBox"), st = S.tonosSt, ed = S.tonosEd;
  if (!st.disponible) { box.innerHTML = `<p class="muted">${esc(st.motivo || "")}</p>`; return; }
  const nombres = Object.keys(ed.tonos).filter((n) => !ed.borrar.includes(n) && !ENLACE_CT[n]).sort((a, b) => ctNum(a) - ctNum(b));
  const enlaceN = Object.keys(ENLACE_CT).filter((n) => ed.tonos[n] !== undefined);
  const ap = st.aplicando || {};
  const sucio = tonosHaySucio();
  const TIEMPO_TXT = {
    unkeywait: [LG("Pausa antes del tono", "Pause before the tone"), LG("Desde que sueltas el PTT hasta que el nodo transmite el tono. Si tu radio no alcanza a pasar a recibir, súbela (HamVOIP traía 800 ms).", "From when you release the PTT until the node transmits the tone. If your radio can't switch back to receive in time, raise it (HamVOIP used 800 ms).")],
    hangtime: [LG("Cola después del tono", "Hang time after the tone"), LG("Cuánto se queda transmitiendo el nodo después del tono.", "How long the node keeps transmitting after the tone.")] };
  const tiempos = Object.keys(st.tiempos || {}).filter((k) => TIEMPO_TXT[k]);
  let aviso = "";
  if (ap.estado === "aplicando") aviso = `<div class="upd-box new"><b>⏳ ${esc(ap.mensaje)}</b><div class="muted" style="font-size:.84rem">${LG("Los enlaces se cortan unos segundos y se reconectan solos.", "Links drop for a few seconds and reconnect by themselves.")}</div></div>`;
  else if (st.pendiente) aviso = `<div class="upd-box new"><div class="upd-head"><div><b>⚠ ${LG("Hay cambios guardados en rpt.conf que todavía no se aplican", "There are saved changes in rpt.conf not applied yet")}</b>
      <div class="muted" style="font-size:.84rem">${LG("Asterisk los lee al reiniciarse. Los enlaces se cortan unos segundos y se reconectan solos.", "Asterisk reads them when it restarts. Links drop for a few seconds and reconnect by themselves.")}</div></div>
      ${st.puede_aplicar ? `<button type="button" class="btn sm primary" id="btnTonosAplicar">${LG("Aplicar ahora (reinicia Asterisk)", "Apply now (restarts Asterisk)")}</button>` : `<span class="muted">${LG("Reinicia Asterisk desde la terminal del nodo (HamVOIP: astres.sh · ASL3: sudo systemctl restart asterisk)", "Restart Asterisk from the node's terminal (HamVOIP: astres.sh · ASL3: sudo systemctl restart asterisk)")}</span>`}</div></div>`;
  else if (ap.estado === "ok" || ap.estado === "error") aviso = `<div class="upd-box${ap.estado === "error" ? " new" : ""}"><b>${ap.estado === "ok" ? "✅" : "❌"} ${esc(ap.mensaje)}</b></div>`;
  const ctNombre = (n) => { const o = ((st.tonos || []).find((x) => x.nombre === n) || {}).nota || ""; const v = n in (S.ctNotas || {}) ? S.ctNotas[n] : o; return v ? ` · ${v}` : ""; };
  const opts = (sel) => `<option value="">${LG("— ninguno —", "— none —")}</option>` + nombres.map((n) =>
    `<option value="${esc(n)}" ${n === sel ? "selected" : ""}>${esc(n)}${esc(ctNombre(n))}</option>`).join("");
  const usado = (n) => enlaceN.filter((k) => ed.enlace[k] === n).map((k) => ctLG(ENLACE_CT[k][0]))
    .concat(USOS_CT.filter(([k]) => ed.uso[k] === n).map(([, l]) => ctLG(l)));
  const propio = (n) => { const t = (st.tonos || []).find((x) => x.nombre === n); return !t || t.propio; };
  const tarjeta = (n) => {
    const segs = ed.tonos[n], u = usado(n), en = ENLACE_CT[n];
    const sucioN = S.tonosSucio.has(n), abierto = sucioN || S.ctAbierto.has(n);
    const notaOrig = ((st.tonos || []).find((x) => x.nombre === n) || {}).nota || "";
    const nota = n in S.ctNotas ? S.ctNotas[n] : notaOrig;
    return `<div class="ct-card${S.tonosSucio.has(n) ? " sucio" : ""}${en ? " ct-enl" : ""}" data-ct="${esc(n)}" translate="no">
        <div class="ct-head">${en ? `<div><b>${esc(ctLG(en[0]))}</b> <code>${esc(n)}</code><small class="muted ct-desc">${esc(ctLG(en[1]))}</small></div>` : `<b>${esc(n)}</b>${nota ? ` <span class="muted ct-nota">${esc(nota)}</span>` : ""}`}${u.length ? `<span class="chip ok">${esc(u.join(" · "))}</span>` : ""}${propio(n) || en ? "" : `<span class="chip" title="${LG("Viene de la plantilla de ASL; al cambiarlo se guarda en tu sección", "Comes from the ASL template; changing it saves it in your section")}">${LG("plantilla", "template")}</span>`}
          <span class="ct-acc"><button type="button" class="btn sm" data-ctplay="${esc(n)}" ${segs ? "" : "disabled"}>▶ ${LG("Escuchar", "Listen")}</button>
          ${segs && !sucioN ? `<button type="button" class="btn sm ghost" data-ctabrir="${esc(n)}" aria-expanded="${abierto}">${abierto ? `▴ ${LG("Cerrar", "Close")}` : `✎ ${LG("Editar", "Edit")}`}</button>` : ""}
          ${!en && propio(n) && !u.length && (st.tonos || []).some((x) => x.nombre === n) ? `<button type="button" class="btn sm ghost" data-ctdel="${esc(n)}" title="${LG("Borrar", "Delete")}">🗑</button>` : ""}
          ${!(st.tonos || []).some((x) => x.nombre === n) ? `<button type="button" class="btn sm ghost" data-ctdel="${esc(n)}" title="${LG("Quitar", "Remove")}">✕</button>` : ""}</span></div>
        ${segs && !abierto ? `<div class="muted ct-res">${esc(ctResumen(segs))}</div>` : ""}
        ${abierto ? `<label class="ct-nombre"><span class="muted">${LG("Nombre", "Name")}</span><input type="text" data-ctnota="${esc(n)}" value="${esc(nota)}" maxlength="40" placeholder="${LG("Opcional, por ejemplo NEXTEL", "Optional, e.g. NEXTEL")}"></label>` : ""}
        ${segs && !abierto ? "" : segs ? `<div class="ct-segs"><div class="ct-seg ct-segh"><span>${LG("Tono 1 (Hz)", "Tone 1 (Hz)")}</span><span>${LG("Tono 2 (Hz)", "Tone 2 (Hz)")}</span><span>ms</span><span>${LG("Volumen", "Volume")}</span><span></span></div>
          ${segs.map((x, i) => `<div class="ct-seg">${x.map((v, j) => `<input type="number" inputmode="numeric" data-ctv="${i}:${j}" value="${v}" min="0" max="${[4000, 4000, 5000, 16384][j]}" step="${j === 3 ? 256 : j === 2 ? 10 : 1}">`).join("")}
            <button type="button" class="btn sm ghost" data-ctsegdel="${i}" ${segs.length < 2 ? "disabled" : ""} title="${LG("Quitar pitido", "Remove beep")}">✕</button></div>`).join("")}
          <div class="row gap wrap"><button type="button" class="btn sm" data-ctsegadd="tono">＋ ${LG("Pitido", "Beep")}</button><button type="button" class="btn sm" data-ctsegadd="pausa">＋ ${LG("Pausa", "Pause")}</button>
            ${segs[0] && !segs[0][0] && !segs[0][1] ? "" : `<button type="button" class="btn sm" data-ctsegadd="inicio" title="${LG("Si el tono no se oye porque el transmisor o los radios tardan en abrir", "If the tone isn't heard because the transmitter or the radios take a moment to open")}">＋ ${LG("Silencio al inicio", "Leading silence")}</button>`}
            <span class="muted ct-res">${esc(ctResumen(segs))}</span></div></div>`
          : `<p class="muted">${LG("Es un archivo de sonido", "It's a sound file")}: <code>${esc(((st.tonos || []).find((x) => x.nombre === n) || {}).valor)}</code></p>`}
      </div>`;
  };
  /* Cada parámetro: arriba su nombre y cómo está en rpt.conf (y de qué sección sale), abajo qué hace y qué
     valores acepta, y al final el control. Lo que no está escrito muestra lo que usa app_rpt de fábrica. */
  const IN = st.interruptores || {}, ei = ed.inter || {}, TI = st.tiempos || {};
  const origen = (r, cambiado, fab) => {
    if (cambiado) return LG(`cambiado: se escribe en [${esc(r.seccion || st.nodo)}] al guardar`, `changed: written to [${esc(r.seccion || st.nodo)}] on save`);
    if (r.de && r.propio) return LG(`escrito en [${esc(r.de)}]`, `set in [${esc(r.de)}]`);
    if (r.de) return LG(`de la plantilla [${esc(r.de)}]`, `from template [${esc(r.de)}]`);
    return fab == null || fab === "" ? LG("no está escrito", "not set") : LG(`no está escrito · de fábrica: ${esc(fab)}`, `not set · default: ${esc(fab)}`);
  };
  const param = (k, titulo, desc, valores, enArchivo, orig, cambiado, ctl) => `<div class="ct-param${cambiado ? " ct-cambiado" : ""}">
      <div class="ct-p-head"><b>${titulo}</b><span class="ct-p-val"><code translate="no"${ENLACE_CT[k] && (((st.tonos || []).find((x) => x.nombre === k) || {}).valor) ? ` title="${esc(k)} = ${esc(((st.tonos || []).find((x) => x.nombre === k) || {}).valor)}"` : ""}>${esc(k)} = ${enArchivo === "" || enArchivo == null ? "—" : esc(enArchivo)}</code><small class="muted">${orig}</small></span></div>
      <p class="ct-p-desc">${desc}</p>${valores ? `<p class="ct-p-vals muted">${valores}</p>` : ""}
      <div class="ct-p-ctl">${ctl}</div></div>`;
  const inVal = (k) => (ei[k] != null ? ei[k] : (IN[k] || {}).fabrica);          // lo que vale (lo de fábrica si no está escrito)
  const inCambio = (k) => ei[k] !== IN[k].valor;
  const inFila = (k, t, h, vals, ctl) => IN[k] ? param(k, t, h, vals, IN[k].texto, origen(IN[k], inCambio(k), IN[k].fabrica), inCambio(k), ctl) : "";
  const inSel = (k, ops) => `<select data-ctinter="${k}">${ops.map(([v, l]) => `<option value="${v}" ${inVal(k) === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  const inNum = (k) => `<label class="ct-ms"><input type="number" data-ctinter="${k}" value="${ei[k] == null ? "" : ei[k]}" placeholder="${IN[k].fabrica == null ? "" : IN[k].fabrica}" min="${IN[k].min}" max="${IN[k].max}" step="1"> dB</label>`;
  const rango = (k, u) => IN[k] ? LG(`En ${u}, de ${IN[k].min} a ${IN[k].max}.`, `In ${u}, from ${IN[k].min} to ${IN[k].max}.`) : "";
  const ctApagado = inVal("nounkeyct") === 1;
  const tarjetaInter = `<div class="bk-card"><h4>${LG("Encender / apagar", "On / off")}</h4>
    ${IN.duplex ? `<p class="${inVal("duplex") === 0 ? "radio-aviso" : "muted ct-ayuda"}">${inVal("duplex") === 0 ? "⚠ " + LG("Con el tipo de nodo 0 no hay tonos de cortesía ni cola.", "With node type 0 there are no courtesy tones or hang time.") + " " : ""}${LG("Tipo de nodo", "Node type")}: <code translate="no">duplex = ${esc(inVal("duplex"))}</code> · ${esc(duplexTxt(inVal("duplex")))} — <a href="#" data-irset="nodo">${LG("se cambia en Ajustes → Nodo", "change it in Settings → Node")}</a></p>` : ""}
    ${inFila("nounkeyct", LG("Tono de cortesía", "Courtesy tone"),
      LG("El tono que da el nodo cuando sueltas el PTT en el radio: el de «Sin enlaces» y los de enlazado. Apagado, esos no suenan y no hay pausa. El de «Al soltar alguien que llega por un enlace» sigue sonando.", "The tone the node gives when you release the PTT on the radio: «Not linked» and the linked ones. Off: those don't play and there's no pause. The «When someone on a link unkeys» one still plays."),
      LG("0 = encendido · 1 = apagado", "0 = on · 1 = off"),
      inSel("nounkeyct", [[0, LG("Encendido", "On")], [1, LG("Apagado", "Off")]]))}
    ${inFila("telemdefault", LG("Telemetría", "Telemetry"),
      LG("Los mensajes de voz y sonidos del nodo: «connected / disconnected», estado de enlaces, respuestas a comandos DTMF. La identificación (ID) no se apaga con esto. Los comandos de control 33 a 36 la cambian mientras Asterisk está corriendo, sin tocar rpt.conf.", "The node's voice messages and sounds: «connected / disconnected», link status, answers to DTMF commands. The station ID is not turned off by this. Control commands 33 to 36 change it while Asterisk is running, without touching rpt.conf."),
      LG("0 = apagada · 1 = encendida · 2 = solo un rato después de un comando", "0 = off · 1 = on · 2 = only for a while after a command"),
      inSel("telemdefault", [[1, LG("Encendida", "On")], [0, LG("Apagada", "Off")], [2, LG("Solo un rato después de un comando", "Only for a while after a command")]]))}
    ${inFila("holdofftelem", LG("Esperar a que nadie hable", "Wait until nobody is talking"),
      LG("La telemetría espera a que no haya señal en el radio ni en los enlaces, para no salir encima de alguien.", "Telemetry waits until there's no signal on the radio or the links, so it doesn't play over someone."),
      LG("0 = no · 1 = sí", "0 = no · 1 = yes"),
      inSel("holdofftelem", [[0, LG("No", "No")], [1, LG("Sí", "Yes")]]))}
    ${inFila("telemnomdb", LG("Volumen de la telemetría", "Telemetry volume"),
      LG("Qué tan fuerte salen los mensajes y sonidos del nodo. 0 = como viene la grabación; negativo = más bajo.", "How loud the node's messages and sounds are. 0 = as recorded; negative = lower."),
      rango("telemnomdb", "dB"), inNum("telemnomdb"))}
    ${inFila("telemduckdb", LG("Cuánto baja mientras alguien habla", "How much it drops while someone talks"),
      LG("Si la telemetría sale mientras alguien habla, se oye así de más baja para no tapar la voz. Siempre negativo.", "If telemetry plays while someone talks, it's this much lower so it doesn't cover the voice. Always negative."),
      rango("telemduckdb", "dB"), inNum("telemduckdb"))}
    ${ctApagado && (ed.uso || {}).linkunkeyct ? `<p class="radio-aviso">⚠ ${LG("Con el tono de cortesía apagado no suenan «Sin enlaces» ni los de enlazado. El de «Al soltar alguien que llega por un enlace» sí suena: para quitarlo, elige «— ninguno —» en ese caso.", "With the courtesy tone off, «Not linked» and the linked ones don't play. The «When someone on a link unkeys» one still does: to remove it, choose «— none —» for that case.")}</p>` : ""}
    <p class="muted ct-ayuda">${LG("También el anuncio de conexión de ASL depende de la telemetría (Ajustes → Avisos de conexión).", "ASL's connection announcement also depends on telemetry (Settings → Connection notices).")}</p></div>`;
  const tiCambio = (k) => ed.tiempos[k] !== TI[k].valor;
  const tarjetaTiempos = tiempos.length ? `<div class="bk-card"><h4>${LG("Tiempos", "Timing")}</h4>${tiempos.map((k) => param(k, esc(TIEMPO_TXT[k][0]), esc(TIEMPO_TXT[k][1]),
      LG(`En milisegundos, de ${TI[k].min} a ${TI[k].max}.`, `In milliseconds, from ${TI[k].min} to ${TI[k].max}.`),
      TI[k].valor, origen(TI[k], tiCambio(k), TI[k].fabrica), tiCambio(k),
      `<label class="ct-ms"><input type="number" inputmode="numeric" data-cttiempo="${k}" value="${ed.tiempos[k] == null ? "" : ed.tiempos[k]}" placeholder="${TI[k].fabrica == null ? "" : TI[k].fabrica}" min="${TI[k].min}" max="${TI[k].max}" step="50"> ms</label>`)).join("")}</div>` : "";
  const sinTono = LG("sin tono", "no tone");
  const tarjetaUso = `<div class="bk-card"><h4>${LG("Qué tono se usa en cada caso", "Which tone is used in each case")}</h4>
      ${enlaceN.map((k) => {
        const sel = ed.enlace[k] || "", orig = ((st.tonos || []).find((x) => x.nombre === k) || {});
        const cambiado = S.tonosSucio.has(k), ct0 = (S.tonosEnlace0 || {})[k];
        const propio0 = ct0 === "", archivo = propio0 && !orig.segmentos, fab = !!orig.fabrica;
        return param(k, esc(ctLG(ENLACE_CT[k][0])), esc(ctLG(ENLACE_CT[k][1])), "", ct0 === "-" || (fab && !ct0) ? "" : ct0 || (archivo ? LG("archivo de sonido", "sound file") : LG("propio", "own")),
          origen({ de: orig.de, propio: orig.propio, seccion: st.seccion_telemetria }, cambiado, fab ? ctResumen(orig.segmentos) : sinTono), cambiado,
          `<select data-ctenlace="${k}" translate="no"><option value="-" ${sel === "-" ? "selected" : ""}>${LG("— ninguno —", "— none —")}</option>${propio0 ? `<option value="" ${sel === "" ? "selected" : ""}>${archivo ? LG("Propio · archivo de sonido", "Own · sound file") : fab ? LG("De fábrica (app_rpt) · abajo, en Tonos disponibles", "Default (app_rpt) · below, in Available tones") : LG("Propio · abajo, en Tonos disponibles", "Own · below, in Available tones")}</option>` : ""}${nombres.filter((n) => ed.tonos[n]).map((n) =>
            `<option value="${esc(n)}" ${n === sel ? "selected" : ""}>${esc(n)}${esc(ctNombre(n))}</option>`).join("")}</select>
          <button type="button" class="btn sm" data-ctplay="${k}" ${ed.tonos[k] && ed.tonos[k].length ? "" : "disabled"} title="${LG("Escuchar", "Listen")}">▶</button>`);
      }).join("")}
      ${USOS_CT.map(([k, l, h]) => {
        const u = (st.uso || {})[k] || {}, cambiado = ed.uso[k] !== (u.valor || "");
        return param(k, esc(ctLG(l)), esc(ctLG(h)), k === "linkunkeyct" ? LG("No se apaga con «Tono de cortesía»: para que no suene, elige «— ninguno —».", "Not turned off by «Courtesy tone»: to silence it, choose «— none —».") : "", u.valor, origen({ de: u.de, propio: u.propio, seccion: st.nodo }, cambiado, sinTono), cambiado,
          `<select data-ctuso="${k}" translate="no">${opts(ed.uso[k])}</select>
          <button type="button" class="btn sm" data-ctplay="${esc(ed.uso[k])}" ${ed.uso[k] && ed.tonos[ed.uso[k]] ? "" : "disabled"} title="${LG("Escuchar", "Listen")}">▶</button>`);
      }).join("")}
    </div>`;
  const nk0 = IN.nounkeyct ? (IN.nounkeyct.valor != null ? IN.nounkeyct.valor : IN.nounkeyct.fabrica) : 0;
  const lk0 = (((st.uso || {}).linkunkeyct) || {}).valor || "";
  const silRadio = nk0 === 1, silEnl = !lk0, silTodos = silRadio && silEnl;
  const silTxt = silTodos ? `🔇 ${LG("Todos silenciados", "All silenced")}` : silRadio || silEnl ? `◐ ${LG("Algunos apagados", "Some off")}` : `🔔 ${LG("Encendidos", "On")}`;
  const silDet = silTodos ? LG("No suena el de tu radio (nounkeyct = 1) ni el de los enlaces (linkunkeyct vacío).", "Neither your radio's tone (nounkeyct = 1) nor the links' tone (linkunkeyct empty) plays.")
    : silRadio ? LG(`El de tu radio está apagado; el de cuando suelta alguien que llega por un enlace sigue sonando (${lk0}).`, `Your radio's tone is off; the one when someone on a link unkeys still plays (${lk0}).`)
    : silEnl ? LG("El de los enlaces está apagado; el de tu radio sigue sonando.", "The links' tone is off; your radio's tone still plays.")
    : LG(`Suenan el de tu radio y el de los enlaces (${lk0}).`, `Your radio's tone and the links' tone (${lk0}) play.`);
  const tarjetaSil = `<div class="bk-card ct-silencio"><div class="ct-sil">
      <div><b>${LG("Tonos de cortesía", "Courtesy tones")}: ${silTxt}</b><small class="muted">${esc(silDet)}</small></div>
      <button type="button" class="btn ${silTodos ? "" : "primary"}" id="btnCtSilencio" data-apagar="${silTodos ? 0 : 1}">${silTodos ? `🔔 ${LG("Regresar los tonos", "Bring tones back")}` : `🔇 ${LG("Silenciar todos", "Silence all")}`}</button></div></div>`;
  box.innerHTML = aviso + tarjetaSil + tarjetaInter + tarjetaTiempos + tarjetaUso + `
    <h4 class="bk-sub">${LG("Tonos disponibles", "Available tones")}</h4>
    <div class="ct-lista">${enlaceN.filter((k) => ed.enlace[k] === "" && ed.tonos[k]).map(tarjeta).join("")}${nombres.map(tarjeta).join("")}</div>
    <p class="muted ct-ayuda">${LG("Frecuencia 0 = silencio. Con dos frecuencias suenan juntas (como DTMF). Volumen normal: 2048.", "Frequency 0 = silence. With two frequencies they sound together (like DTMF). Normal volume: 2048.")}</p>
    <div class="row gap wrap"><button type="button" class="btn" id="btnCtNuevo">＋ ${LG("Nuevo tono", "New tone")}</button>
      <button type="button" class="btn primary" id="btnCtGuardar" ${sucio ? "" : "disabled"}>${LG("Guardar en rpt.conf", "Save to rpt.conf")}</button>
      <span class="muted" id="ctSucioTxt">${sucio ? LG("Cambios sin guardar", "Unsaved changes") : ""}</span></div>`;
}
function tonosHaySucio() {
  const st = S.tonosSt || {}, ed = S.tonosEd || {};
  return !!(S.tonosSucio.size || USOS_CT.some(([k]) => ed.uso[k] !== (((st.uso || {})[k] || {}).valor || "")) || ed.borrar.length
    || Object.keys(ed.tiempos || {}).some((k) => ed.tiempos[k] !== st.tiempos[k].valor)
    || Object.keys(ed.inter || {}).some((k) => ed.inter[k] !== st.interruptores[k].valor)
    || ctNotasCambiadas().length);
}
/* Mientras se escribe: solo el botón y el aviso, sin redibujar (redibujar quita el cursor del campo) */
function tonosBarra() {
  const sucio = tonosHaySucio(), b = $("#btnCtGuardar"), t = $("#ctSucioTxt");
  if (b) b.disabled = !sucio;
  if (t) t.textContent = sucio ? LG("Cambios sin guardar", "Unsaved changes") : "";
  for (const n of S.tonosSucio) { const c = document.querySelector(`#tonosBox [data-ct="${n}"]`); if (c) c.classList.add("sucio"); }
}
/* Al salir de un campo para pulsar un botón no se redibuja: si no, el botón cambia bajo el dedo y el clic se pierde */
const ctSoloCambios = (ed, st) => Object.fromEntries(Object.entries(ed || {}).filter(([k, v]) => v != null && v !== ((st || {})[k] || {}).valor));
const ctRender = () => (S.pulsando ? tonosBarra() : renderTonos());
document.addEventListener("click", async (e) => {
  if (!e.target.closest("#tonosBox")) return;
  const ed = S.tonosEd;
  const card = e.target.closest("[data-ct]"), n = card && card.dataset.ct;
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.ctplay !== undefined) return tonoTocar(ed.tonos[b.dataset.ctplay]);
  if (b.dataset.ctabrir !== undefined) {
    const k = b.dataset.ctabrir;
    if (S.ctAbierto.has(k)) S.ctAbierto.delete(k); else S.ctAbierto.add(k);
    return renderTonos();
  }
  if (b.dataset.ctsegdel !== undefined) { ed.tonos[n].splice(+b.dataset.ctsegdel, 1); ctTocado(n); return renderTonos(); }
  if (b.dataset.ctsegadd) {
    if (ed.tonos[n].length >= 12) return toast(LG("Máximo 12 pitidos por tono", "At most 12 beeps per tone"), true);
    if (b.dataset.ctsegadd === "inicio") ed.tonos[n].unshift([0, 0, 250, 0]);
    else ed.tonos[n].push(b.dataset.ctsegadd === "pausa" ? [0, 0, 50, 0] : [1000, 0, 100, 2048]);
    ctTocado(n); return renderTonos();
  }
  if (b.dataset.ctdel) {
    const esNuevo = !(S.tonosSt.tonos || []).some((x) => x.nombre === b.dataset.ctdel);
    if (esNuevo) { delete ed.tonos[b.dataset.ctdel]; S.tonosSucio.delete(b.dataset.ctdel); }
    else if (await confirmBox(LG(`¿Borrar ${b.dataset.ctdel} de rpt.conf?`, `Delete ${b.dataset.ctdel} from rpt.conf?`), LG("Borrar", "Delete"))) { ed.borrar.push(b.dataset.ctdel); S.tonosSucio.delete(b.dataset.ctdel); }
    return renderTonos();
  }
  if (b.id === "btnCtNuevo") return ctNuevo([[1000, 0, 100, 2048]], "");
  if (b.id === "btnCtGuardar") {
    const tonos = {};
    for (const nn of S.tonosSucio) if (ed.tonos[nn]) tonos[nn] = ed.tonos[nn];
    busy(b, true, LG("Guardando…", "Saving…"));
    try {
      await api("api/tonos", { method: "PUT", json: { tonos, uso: ed.uso, borrar: ed.borrar, tiempos: ctSoloCambios(ed.tiempos, S.tonosSt.tiempos), interruptores: ctSoloCambios(ed.inter, S.tonosSt.interruptores), notas: Object.fromEntries(ctNotasCambiadas().map((n) => [n, S.ctNotas[n]])) } });
      toast(LG("Guardado en rpt.conf", "Saved to rpt.conf")); loadTonos();
    } catch (err) { toast(err.message, true); busy(b, false); }
    return;
  }
  if (b.id === "btnTonosAplicar") {
    if (!(await confirmBox(LG("Se va a reiniciar Asterisk para aplicar los tonos. Los enlaces se cortan unos segundos y se reconectan solos. Si el nodo no vuelve, se regresa la configuración anterior. ¿Continuar?",
      "Asterisk will restart to apply the tones. Links drop for a few seconds and reconnect by themselves. If the node doesn't come back, the previous configuration is restored. Continue?"), LG("Reiniciar Asterisk", "Restart Asterisk")))) return;
    try { await api("api/tonos/aplicar", { method: "POST" }); } catch (err) { return toast(err.message, true); }
    loadTonos();
  }
});
document.addEventListener("change", (e) => {
  if (!e.target.closest("#tonosBox")) return;
  const ed = S.tonosEd, t = e.target;
  if (t.dataset.ctuso) { ed.uso[t.dataset.ctuso] = t.value; return renderTonos(); }
  if (t.dataset.ctinter) {
    const r = S.tonosSt.interruptores[t.dataset.ctinter];
    ed.inter[t.dataset.ctinter] = t.value === "" ? r.valor : Math.max(r.min, Math.min(r.max, Math.round(+t.value || 0)));
    return t.tagName === "SELECT" ? renderTonos() : ctRender();
  }
  if (t.dataset.cttiempo) {
    const r = S.tonosSt.tiempos[t.dataset.cttiempo];
    ed.tiempos[t.dataset.cttiempo] = t.value === "" ? r.valor : Math.max(r.min, Math.min(r.max, Math.round(+t.value || 0)));
    return ctRender();
  }
  if (t.dataset.ctnota !== undefined) {
    S.ctNotas[t.dataset.ctnota] = t.value.replace(/;/g, " ").split(/\s+/).filter(Boolean).join(" ").slice(0, 40);
    return ctRender();
  }
  if (t.dataset.ctenlace) {
    const k = t.dataset.ctenlace;
    const orig = (S.tonosSt.tonos || []).find((x) => x.nombre === k) || {};
    if (t.value === "-") { ed.enlace[k] = "-"; ed.tonos[k] = []; S.tonosSucio.add(k); return renderTonos(); }
    if (!t.value) {     // regresar al tono propio que tenía
      ed.enlace[k] = ""; ed.tonos[k] = orig.segmentos ? orig.segmentos.map((x) => x.slice()) : null; S.tonosSucio.delete(k);
      return renderTonos();
    }
    if (!ed.tonos[t.value]) return;
    ed.enlace[k] = t.value;
    ed.tonos[k] = ed.tonos[t.value].map((x) => x.slice());
    S.tonosSucio.add(k); return renderTonos();
  }
  if (t.dataset.ctv) {
    const n = t.closest("[data-ct]").dataset.ct, [i, j] = t.dataset.ctv.split(":").map(Number);
    const max = [4000, 4000, 5000, 16384][j], min = j === 2 ? 10 : 0;
    ed.tonos[n][i][j] = Math.max(min, Math.min(max, Math.round(+t.value || 0)));
    ctTocado(n); ctRender();
  }
});
/* Mientras se escribe en un campo de Tonos se guarda el valor y se habilita «Guardar» (antes había que dar Enter) */
document.addEventListener("input", (e) => {
  const t = e.target;
  if (!t.closest || !t.closest("#tonosBox") || t.tagName !== "INPUT" || t.value === "") return;
  const ed = S.tonosEd;
  if (t.dataset.ctv) {
    const n = t.closest("[data-ct]").dataset.ct, [i, j] = t.dataset.ctv.split(":").map(Number);
    const max = [4000, 4000, 5000, 16384][j], min = j === 2 ? 10 : 0;
    ed.tonos[n][i][j] = Math.max(min, Math.min(max, Math.round(+t.value || 0)));
    ctTocado(n);
    const r = t.closest("[data-ct]").querySelector(".ct-segs .ct-res"); if (r) r.textContent = ctResumen(ed.tonos[n]);
  } else if (t.dataset.cttiempo) {
    const r = S.tonosSt.tiempos[t.dataset.cttiempo];
    ed.tiempos[t.dataset.cttiempo] = Math.max(r.min, Math.min(r.max, Math.round(+t.value || 0)));
  } else if (t.dataset.ctinter) {
    const r = S.tonosSt.interruptores[t.dataset.ctinter];
    ed.inter[t.dataset.ctinter] = Math.max(r.min, Math.min(r.max, Math.round(+t.value || 0)));
  } else if (t.dataset.ctnota !== undefined) {
    S.ctNotas[t.dataset.ctnota] = t.value.replace(/;/g, " ").split(/\s+/).filter(Boolean).join(" ").slice(0, 40);
  } else return;
  tonosBarra();
});
/* Se está pulsando un botón de Tonos o Radio: el «change» del campo que se deja no redibuja */
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest || !e.target.closest("#tonosBox button, #radioBox button")) return;
  S.pulsando = true;
  setTimeout(() => { S.pulsando = false; }, 800);
}, true);

/* ── Radio: interfaz SimpleUSB (simpleusb.conf) ──────────────────────────── */
const RADIO_NIVELES = [
  ["rxmixerset", () => LG("Nivel de recepción", "Receive level"), () => LG("Cuánto audio del radio entra al nodo. Si la gente te oye bajo, súbelo; si se oye saturado, bájalo.", "How much audio from the radio goes into the node. If people hear you low, raise it; if it sounds distorted, lower it.")],
  ["txmixaset", () => LG("Nivel de transmisión (canal A)", "Transmit level (channel A)"), () => LG("Cuánto audio manda el nodo al radio por el canal izquierdo.", "How much audio the node sends to the radio on the left channel.")],
  ["txmixbset", () => LG("Nivel de transmisión (canal B)", "Transmit level (channel B)"), () => LG("El canal derecho. Casi todas las interfaces usan solo uno de los dos.", "The right channel. Most interfaces use only one of the two.")]];
const RADIO_ORIGEN = {
  carrierfrom: [() => LG("Detección de portadora (COS)", "Carrier detect (COS)"), () => LG("Cómo sabe el nodo que el radio está recibiendo.", "How the node knows the radio is receiving.")],
  ctcssfrom: [() => LG("Detección de tono (CTCSS)", "Tone detect (CTCSS)"), () => LG("Si el radio avisa por un cable aparte que trae el subtono correcto.", "Whether the radio signals on a separate line that the right subtone is present.")] };
const RADIO_OPC = {
  no: () => LG("no — no usar", "no — don't use"),
  usb: () => LG("usb — activo en alto", "usb — active high"),
  usbinvert: () => LG("usbinvert — activo en bajo (invertido)", "usbinvert — active low (inverted)") };
const RADIO_SINO = [
  ["invertptt", () => LG("PTT invertido", "Inverted PTT"), () => LG("Apagado: el radio transmite cuando la línea va a tierra (lo normal). Encendido: transmite cuando la línea queda abierta.", "Off: the radio transmits when the line goes to ground (normal). On: it transmits when the line is open.")],
  ["rxboost", () => LG("Refuerzo de recepción (+20 dB)", "Receive boost (+20 dB)"), () => LG("Quita el atenuador de 20 dB. Úsalo solo si la salida de audio del radio es muy baja.", "Removes the 20 dB attenuator. Use it only if the radio's audio output is very low.")],
  ["plfilter", () => LG("Filtro de subtono (PL)", "Subtone filter (PL)"), () => LG("Quita el subtono del audio recibido para que no se oiga el zumbido.", "Removes the subtone from received audio so the hum isn't heard.")],
  ["deemphasis", () => LG("De-énfasis en recepción", "Receive de-emphasis"), () => LG("Solo si el audio sale del discriminador del radio (sonido muy agudo).", "Only if the audio comes from the radio's discriminator (very bright sound).")],
  ["preemphasis", () => LG("Pre-énfasis en transmisión", "Transmit pre-emphasis"), () => LG("Solo si el audio entra directo al modulador del radio, sin pasar por su micrófono.", "Only if the audio goes straight into the radio's modulator, bypassing its mic input.")]];
const RADIO_RET = [
  ["rxondelay", () => LG("Espera antes de aceptar la recepción", "Wait before accepting receive"), () => LG("Cuánto tiene que durar la señal antes de que el nodo la tome. Sirve en nodos simplex para evitar el «ping-pong»; en repetidores déjalo en 0.", "How long a signal must last before the node takes it. Useful on simplex nodes to avoid «ping-pong»; leave it at 0 on repeaters.")],
  ["txoffdelay", () => LG("Espera después de transmitir", "Wait after transmitting"), () => LG("Cuánto tiempo después de soltar el transmisor se ignora la recepción. Útil si el nodo está detrás de un repetidor con cola.", "How long after unkeying the transmitter the receiver is ignored. Useful if the node is behind a repeater with hang time.")]];
const RADIO_VER = { devstr: ["Dispositivo USB", "USB device"], serial: ["Número de serie", "Serial number"], eeprom: ["EEPROM", "EEPROM"],
  hdwtype: ["Tipo de interfaz", "Interface type"], clipledgpio: ["LED de saturación", "Clip LED"], legacyaudioscaling: ["Escala de audio antigua", "Legacy audio scaling"] };
const RADIO_RIESGO = ["carrierfrom", "ctcssfrom", "invertptt"];

async function loadRadio() {
  const box = $("#radioBox");
  let st;
  try { st = await api("api/radio"); } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  S.radioSt = st;
  S.radioEd = {};
  for (const [k, v] of Object.entries(st.valores || {})) if (!(k in RADIO_VER)) S.radioEd[k] = v.normal;
  renderRadio();
}
function radioSucios() {
  const st = S.radioSt, ed = S.radioEd;
  return Object.keys(ed).filter((k) => ed[k] !== st.valores[k].normal);
}
function renderRadio() {
  const box = $("#radioBox"), st = S.radioSt, ed = S.radioEd;
  if (!st.disponible) { box.innerHTML = `<p class="muted">${esc(st.motivo || "")}</p>`; return; }
  const dis = st.editable ? "" : "disabled";
  const sucios = radioSucios();
  const de = (k) => { const v = st.valores[k]; return v.propio ? "" : `<small class="muted">${v.de ? LG(`de la plantilla [${esc(v.de)}]`, `from template [${esc(v.de)}]`) : LG("valor de fábrica", "driver default")}</small>`; };
  const recien = new Set(S.radioHecho && S.radioHecho.hechos ? S.radioHecho.hechos.map((x) => x.k) : []);
  const fila = (k, t, h, ctl) => `<div class="ct-uso${sucios.includes(k) ? " radio-sucio" : ""}${recien.has(k) && !sucios.includes(k) ? " radio-hecho" : ""}"><div><b>${esc(t())}</b> <code translate="no">${k}</code><small class="muted">${esc(h())}</small>${de(k)}</div>${ctl}</div>`;
  const avisoDup = st.duplex !== "" && +st.duplex >= 2 && (ed.rxondelay > 0 || ed.txoffdelay > 0)
    ? `<p class="radio-aviso">⚠ ${LG(`El nodo tiene duplex = ${esc(st.duplex)} en rpt.conf (repetidor). Estas esperas son para nodos simplex; en un repetidor pueden cortar el principio de cada transmisión.`, `The node has duplex = ${esc(st.duplex)} in rpt.conf (repeater). These waits are for simplex nodes; on a repeater they can clip the start of every transmission.`)}</p>` : "";
  const sino = (k) => `<label class="ct-ms"><input type="checkbox" data-radio="${k}" ${ed[k] ? "checked" : ""} ${dis}> ${k === "invertptt"
    ? (ed[k] ? LG("abierto para transmitir", "open to transmit") : LG("a tierra para transmitir", "ground to transmit")) : (ed[k] ? LG("sí", "yes") : "no")}</label><span></span>`;
  const h = S.radioHecho, hora = h ? `${pad2(h.t.getHours())}:${pad2(h.t.getMinutes())}` : "";
  const hecho = !h ? "" : h.error
    ? `<div class="upd-box new"><b>❌ ${hora} · ${esc(h.error)}</b></div>`
    : `<div class="upd-box"><b>✅ ${LG(`Aplicado en vivo y guardado en simpleusb.conf a las ${hora}`, `Applied live and saved to simpleusb.conf at ${hora}`)}</b>
        <ul class="radio-hechos">${h.hechos.map((x) => `<li><code translate="no">${x.k}</code>: ${esc(radioTxt(x.k, x.antes))} → <b>${esc(radioTxt(x.k, x.ahora))}</b></li>`).join("")}</ul>
        <div class="muted" style="font-size:.84rem">${LG("Ya está funcionando: no hace falta reiniciar Asterisk. Si no te gusta, usa «Deshacer el último cambio».", "It's already working: no need to restart Asterisk. If you don't like it, use «Undo last change».")}</div></div>`;
  box.innerHTML = hecho + `
    ${st.editable ? "" : `<div class="upd-box new"><b>ℹ ${esc(st.motivo_editar || "")}</b></div>`}
    <p class="muted ct-ayuda">${LG("Interfaz", "Interface")} <code translate="no">[${esc(st.dispositivo)}]</code> · rxchannel <code translate="no">${esc(st.rxchannel)}</code></p>
    <div class="bk-card"><h4>${LG("1 · Niveles de audio", "1 · Audio levels")}</h4>
      ${RADIO_NIVELES.map(([k, t, h]) => fila(k, t, h, `<input type="range" min="0" max="999" step="1" value="${ed[k]}" data-radio="${k}" ${dis}>
        <input type="number" inputmode="numeric" class="radio-num" min="0" max="999" value="${ed[k]}" data-radio="${k}" ${dis}>`)).join("")}
      <p class="muted ct-ayuda">${LG("De 0 a 999. Muévelos de poco en poco (20 a 50) y pide un reporte de audio después de cada cambio.", "From 0 to 999. Move them a little at a time (20 to 50) and ask for an audio report after each change.")}</p>
    </div>
    <div class="bk-card"><h4>${LG("2 · Cómo detecta la señal y el PTT", "2 · Signal detect and PTT")}</h4>
      ${Object.entries(RADIO_ORIGEN).map(([k, [t, h]]) => {
        const opc = (st.opciones || {})[k] || [], fuera = opc.includes(ed[k]) ? "" : `<option value="${esc(ed[k])}" selected disabled>${esc(ed[k])}</option>`;
        return fila(k, t, h, `<select data-radio="${k}" translate="no" ${dis}>${fuera}${opc.map((o) => `<option value="${o}" ${o === ed[k] ? "selected" : ""}>${esc(RADIO_OPC[o] ? RADIO_OPC[o]() : o)}</option>`).join("")}</select><span></span>`);
      }).join("")}
      ${fila("invertptt", RADIO_SINO[0][1], RADIO_SINO[0][2], sino("invertptt"))}
      <p class="radio-aviso">⚠ ${LG("Si aquí algo queda mal, el nodo puede quedarse sordo o transmitiendo sin parar. Cámbialo estando junto al radio.", "If something here is wrong, the node can go deaf or keep transmitting. Change it while you're next to the radio.")}</p>
    </div>
    <div class="bk-card"><h4>${LG("3 · Filtros y esperas", "3 · Filters and waits")}</h4>
      ${RADIO_SINO.slice(1).map(([k, t, h]) => fila(k, t, h, sino(k))).join("")}
      ${RADIO_RET.map(([k, t, h]) => fila(k, t, h, `<label class="ct-ms"><input type="number" inputmode="numeric" data-radio="${k}" value="${ed[k] * 20}" min="0" max="${st.max_cuadros * 20}" step="20" ${dis}> ms</label>
        <small class="muted">${ed[k]} ${LG("cuadros de 20 ms", "20 ms frames")}</small>`)).join("")}
      ${avisoDup}
    </div>
    <div class="bk-card"><h4>${LG("4 · Solo para ver", "4 · View only")}</h4>
      <div class="radio-ver">${Object.keys(RADIO_VER).map((k) => `<div><span class="muted">${esc(LG(...RADIO_VER[k]))} <code translate="no">${k}</code></span><code translate="no">${esc(st.valores[k].valor || "—")}</code></div>`).join("")}
        <div><span class="muted">duplex <code translate="no">rpt.conf</code></span><code translate="no">${esc(st.duplex || "—")}</code></div></div>
      <p class="muted ct-ayuda">${LG("Estos se dejan como están: con un valor equivocado el nodo deja de encontrar la interfaz. Si devstr y serial están vacíos, ASL3 la busca solo.", "These stay as they are: with a wrong value the node stops finding the interface. If devstr and serial are empty, ASL3 finds it by itself.")}</p>
      ${st.editable ? `<button type="button" class="btn sm" id="btnRadioCargado">${LG("Ver lo que tiene cargado Asterisk", "See what Asterisk has loaded")}</button><pre class="radio-pre hidden" id="radioCargado"></pre>` : ""}
    </div>
    ${st.editable ? `<div class="row gap wrap">
      <button type="button" class="btn primary" id="btnRadioGuardar" ${sucios.length ? "" : "disabled"}>${LG("Aplicar y guardar", "Apply and save")}</button>
      ${sucios.length ? `<button type="button" class="btn ghost" id="btnRadioDescartar">${LG("Descartar", "Discard")}</button>` : ""}<span class="muted" id="radioSucioTxt">${sucios.length ? `${LG("Sin aplicar", "Not applied")}: ${sucios.map(esc).join(", ")}` : ""}</span>
      ${!sucios.length && S.radioAntes ? `<button type="button" class="btn ghost" id="btnRadioDeshacer">↶ ${LG("Deshacer el último cambio", "Undo last change")}</button>` : ""}</div>` : ""}`;
}
const radioTxt = (k, v) => RADIO_RET.some(([x]) => x === k) ? `${v * 20} ms` : typeof v === "boolean" ? (v ? LG("sí", "yes") : "no") : String(v);
async function radioMandar(cambios, b, msg) {
  busy(b, true, LG("Aplicando…", "Applying…"));
  const previo = {};
  for (const k of Object.keys(cambios)) previo[k] = S.radioSt.valores[k].normal;
  try {
    const r = await api("api/radio", { method: "PUT", json: { cambios } });
    S.radioAntes = r.antes && Object.keys(r.antes).length ? r.antes : null;
    const hechos = (r.cambiados || []).map((k) => ({ k, antes: previo[k], ahora: r.valores[k].normal }));
    S.radioHecho = hechos.length ? { t: new Date(), hechos } : null;
    if (!hechos.length) toast(LG("No había nada que cambiar", "Nothing to change"));
    else toast(msg);
  } catch (err) { S.radioHecho = { t: new Date(), error: err.message }; toast(err.message, true); }
  loadRadio();
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("#radioBox button");
  if (!b) return;
  const st = S.radioSt, ed = S.radioEd;
  if (b.id === "btnRadioDescartar") { for (const k of Object.keys(ed)) ed[k] = st.valores[k].normal; return renderRadio(); }
  if (b.id === "btnRadioGuardar") {
    const sucios = radioSucios(), cambios = {};
    for (const k of sucios) cambios[k] = ed[k];
    const riesgo = sucios.filter((k) => RADIO_RIESGO.includes(k));
    if (riesgo.length && !(await confirmBox(LG(`Vas a cambiar ${riesgo.join(", ")}. Si queda mal, el nodo puede quedarse sordo o transmitiendo sin parar. ¿Estás junto al radio para revisarlo?`,
      `You're about to change ${riesgo.join(", ")}. If it's wrong, the node can go deaf or keep transmitting. Are you next to the radio to check it?`), LG("Sí, aplicar", "Yes, apply")))) return;
    return radioMandar(cambios, b, LG("Aplicado y guardado en simpleusb.conf", "Applied and saved to simpleusb.conf"));
  }
  if (b.id === "btnRadioDeshacer") {
    const antes = S.radioAntes; S.radioAntes = null;
    return radioMandar(antes, b, LG("Se regresaron los valores anteriores", "Previous values restored"));
  }
  if (b.id === "btnRadioCargado") {
    const pre = $("#radioCargado");
    busy(b, true, LG("Preguntando…", "Asking…"));
    try { const r = await api("api/radio/cargado"); pre.textContent = r.texto || "—"; pre.classList.remove("hidden"); }
    catch (err) { toast(err.message, true); }
    busy(b, false);
  }
});
function radioValor(k, v) {
  return RADIO_RET.some(([x]) => x === k) ? Math.max(0, Math.min(S.radioSt.max_cuadros, Math.round((+v || 0) / 20)))
    : Math.max(0, Math.min(999, Math.round(+v || 0)));
}
/* Mientras se escribe o se mueve la barra: guardar el valor y habilitar «Aplicar y guardar» sin redibujar */
function radioBarra() {
  const sucios = radioSucios(), b = $("#btnRadioGuardar"), t = $("#radioSucioTxt");
  if (b) b.disabled = !sucios.length;
  if (t) t.textContent = sucios.length ? `${LG("Sin aplicar", "Not applied")}: ${sucios.join(", ")}` : "";
}
document.addEventListener("input", (e) => {
  const t = e.target;
  if (!t.closest || !t.closest("#radioBox") || !t.dataset.radio || t.tagName !== "INPUT" || t.type === "checkbox") return;
  if (t.type === "range") {
    const n = t.parentElement.querySelector(`input[type=number][data-radio="${t.dataset.radio}"]`);
    if (n) n.value = t.value;
  } else if (t.value === "") return;
  S.radioEd[t.dataset.radio] = radioValor(t.dataset.radio, t.value);
  radioBarra();
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (!t.closest || !t.closest("#radioBox") || !t.dataset.radio) return;
  const k = t.dataset.radio, ed = S.radioEd;
  if (t.type === "checkbox") ed[k] = t.checked;
  else if (t.tagName === "SELECT") ed[k] = t.value;
  else ed[k] = radioValor(k, t.value);
  if (S.pulsando && t.tagName === "INPUT") return radioBarra();
  renderRadio();
});

/* ── Salud del equipo ─────────────────────────────────────────────────────── */
const SALUD_ICO = { ok: "✅", nd: "➖", aviso: "⚠️", grave: "❌" };
/* ── Cambios de Asterisk sin aplicar ─────────────────────────────────────────
   Cuando rpt.conf cambió después de que arrancó Asterisk (un código DTMF, un tono o una edición a mano),
   una franja en todas las pestañas lo dice; el administrador lo aplica desde ahí. */
function renderAsterisk(a) {
  const box = $("#astBanner");
  if (!box) return;
  S.asterisk = a || {};
  const ap = (a && a.aplicando) || {};
  const aplicando = ap.estado === "aplicando";
  // En Ajustes → Tonos ya hay la misma franja dentro de la pantalla
  const propia = S.tab === "ajustes" && S.setSec === "tonos";
  if (!a || !a.disponible || propia || (!a.pendiente && !aplicando && !ap.estado)) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  box.classList.remove("hidden");
  if (aplicando) {
    box.innerHTML = `<b>⏳ ${esc(ap.mensaje || LG("Aplicando…", "Applying…"))}</b><div class="muted" style="font-size:.84rem">${LG("Los enlaces se cortan unos segundos y se reconectan solos.", "Links drop for a few seconds and reconnect by themselves.")}</div>`;
    return;
  }
  if (!a.pendiente) {   // resultado de la última vez
    box.innerHTML = `<b>${ap.estado === "ok" ? "✅" : "❌"} ${esc(ap.mensaje || "")}</b>`;
    box.classList.toggle("new", ap.estado === "error");
    return;
  }
  box.classList.add("new");
  const admin = isAdmin();
  const fallo = ap.estado === "error" ? `<div class="err" style="margin-top:4px">❌ ${esc(ap.mensaje || "")}</div>` : "";
  box.innerHTML = `<div class="upd-head"><div><b>⚠ ${LG("rpt.conf tiene cambios que Asterisk todavía no carga", "rpt.conf has changes Asterisk hasn't loaded yet")}</b>${fallo}
      <div class="muted" style="font-size:.84rem">${LG("Los cambios funcionan hasta reiniciar Asterisk. Los enlaces se cortan unos segundos y se reconectan solos; si hay un evento o un anuncio al aire, espera a que termine.", "Changes work only after Asterisk restarts. Links drop for a few seconds and reconnect by themselves; if an event or an announcement is on the air, it waits for it to finish.")}</div></div>
    ${admin ? (a.puede ? `<button type="button" class="btn sm primary" id="astAplicar">${LG("Aplicar ahora", "Apply now")}</button>`
      : `<span class="muted">${LG("Este nodo no permite reiniciar Asterisk desde la página: hazlo desde la terminal.", "This node can't restart Asterisk from the page: do it from the terminal.")}</span>`)
      : `<span class="muted">${LG("Pídele a un administrador que lo aplique.", "Ask an administrator to apply it.")}</span>`}</div>`;
  const b = $("#astAplicar");
  if (b) b.onclick = () => aplicarAsterisk();
}
async function aplicarAsterisk(preguntar = true) {
  if (preguntar && !(await confirmBox(LG("Se va a reiniciar Asterisk para que tome los cambios de rpt.conf. Los enlaces se cortan unos segundos y se reconectan solos. Si el nodo no vuelve, se regresa la configuración anterior. ¿Continuar?",
    "Asterisk will restart to load the rpt.conf changes. Links drop for a few seconds and reconnect by themselves. If the node doesn't come back, the previous configuration is restored. Continue?"), LG("Reiniciar Asterisk", "Restart Asterisk")))) return;
  try { await api("api/asterisk/aplicar", { method: "POST" }); } catch (err) { return toast(err.message, true); }
  poll();
}
/* Justo después de guardar algo que cambia rpt.conf: preguntar si se aplica ya, en lugar de un aviso que se va solo */
async function ofrecerAplicar(que) {
  if (!isAdmin() || !(S.asterisk || {}).disponible) return;
  try { renderAsterisk((await api("api/status")).asterisk); } catch {}
  const a = S.asterisk || {};
  if (!a.pendiente) return;
  if (!a.puede) return toast(LG(`${que} quedó en rpt.conf. Funciona hasta reiniciar Asterisk (desde la terminal en este nodo).`, `${que} is in rpt.conf. It works only after Asterisk restarts (from the terminal on this node).`));
  if (await confirmBox(LG(`${que} quedó guardado en rpt.conf, pero Asterisk lo lee hasta que se reinicia. ¿Reiniciar Asterisk ahora? Los enlaces se cortan unos segundos y se reconectan solos. Si eliges Cancelar, queda una franja arriba para aplicarlo después.`,
    `${que} was saved to rpt.conf, but Asterisk only reads it after a restart. Restart Asterisk now? Links drop for a few seconds and reconnect by themselves. If you cancel, a banner at the top lets you apply it later.`), LG("Reiniciar ahora", "Restart now"), false)) aplicarAsterisk(false);
}
function renderHealthBadge(worst) {
  const b = $("#monHealth");
  if (!b) return;
  const bad = worst === "aviso" || worst === "grave";
  b.classList.toggle("hidden", !bad);
  b.classList.toggle("bad", worst === "grave");
  b.textContent = bad ? SALUD_ICO[worst] + " " + (window.HAMNA_LANG === "es" ? "Revisar" : "Check") : "";
  b.title = window.HAMNA_LANG === "es" ? "La salud del equipo necesita atención: ver Ajustes → Sistema" : "The node's health needs attention: see Settings → System";
}
$("#monHealth").onclick = () => { S.setSec = "sistema"; showTab("ajustes"); };
async function loadHealth(force) {
  const box = $("#healthBox");
  if (!box) return;
  let d;
  try { d = force ? await api("api/salud/revisar", { method: "POST" }) : await api("api/salud"); }
  catch (e) { box.innerHTML = `<span class="muted">${esc(e.message)}</span>`; return; }
  renderHealthBadge(d.peor);
  const rows = d.checks.map((c) => `<li class="h-${c.nivel}"><span class="d"><span>${SALUD_ICO[c.nivel]}</span> <span>${esc(c.nombre)}</span></span>
      <span>${esc(c.detalle)}${c.consejo ? `<br><i class="muted">${esc(c.consejo)}</i>` : ""}</span></li>`).join("");
  box.className = "upd-box" + (d.peor === "grave" || d.peor === "aviso" ? " new" : "");
  box.innerHTML = `<div class="upd-head"><div><b>${d.peor === "grave" ? "❌ El equipo necesita atención" : d.peor === "aviso" ? "⚠️ Hay algo que revisar en el equipo" : d.checks.length ? "✅ El equipo está bien" : "Revisando el equipo…"}</b>
      <div class="muted" style="font-size:.84rem">Salud del equipo${d.actualizado ? " · revisado " + esc(d.actualizado) : ""} · se revisa cada minuto</div></div>
      ${isAdmin() ? `<button type="button" class="btn sm" id="btnHealth">↻ Revisar ahora</button>` : ""}</div>
    ${rows ? `<ul class="upd-list">${rows}</ul>` : ""}`;
  const b = $("#btnHealth");
  if (b) b.onclick = async () => { busy(b, true, "Revisando…"); await loadHealth(true); };
}
/* ── Respaldo y restauración ──────────────────────────────────────────────── */
const mb = (b) => (b / 1048576 < 10 ? (b / 1048576).toFixed(1) : Math.round(b / 1048576)) + " MB";
/* Sub-pestañas de Respaldo */
try { S.bkSub = localStorage.getItem("hamna.bksub") || "auto"; } catch { S.bkSub = "auto"; }
function showBkSub(k) {
  S.bkSub = k;
  try { localStorage.setItem("hamna.bksub", k); } catch {}
  $$("#bkTabs button").forEach((b) => b.classList.toggle("active", b.dataset.sub === k));
  $$("#setForm .subpane").forEach((p) => p.classList.toggle("hidden", p.dataset.sub !== k));
  if (S.setSec === "respaldo") $("#saveBar").classList.toggle("hidden", k === "manual");
}
$$("#bkTabs button").forEach((b) => (b.onclick = () => showBkSub(b.dataset.sub)));
async function loadRespaldo() {
  showBkSub(S.bkSub || "auto");
  loadAutoBackup(); loadRecv();
  let d;
  try { d = await api("api/respaldo"); } catch (e) { $("#bkSize").textContent = e.message; return; }
  const upd = () => {
    const con = $("#bkAudios").checked;
    $("#btnBackup").href = "api/respaldo/descargar?audios=" + (con ? 1 : 0) + ($("#bkSinClaves").checked ? "&sin_claves=1" : "");
    $("#bkSize").textContent = `Tamaño aproximado: ${mb(d.base + (con ? d.audios : 0))}`;
  };
  $("#bkAudInfo").textContent = `(${d.n_audios} ${d.n_audios === 1 ? "archivo" : "archivos"}, ${mb(d.audios)})`;
  $("#bkAudios").onchange = upd;
  $("#bkSinClaves").onchange = upd;
  upd();
}
$("#btnBackup").onclick = () => toast("Preparando el respaldo; la descarga empieza en unos segundos…");
$("#btnRestore").onclick = async () => {
  const f = $("#bkFile").files[0];
  if (!f) { toast("Elige el archivo de respaldo", true); return; }
  if (!(await confirmBox(`¿Restaurar «${f.name}»? Se reemplazan eventos, secciones, programación, usuarios y ajustes de este nodo; HAMNA se reiniciará y tendrás que entrar de nuevo.`, "Sí, restaurar"))) return;
  const btn = $("#btnRestore"), msg = $("#bkMsg");
  busy(btn, true, "Restaurando…");
  const fd = new FormData();
  fd.append("conservar_nodo", $("#bkKeepNode").checked ? "1" : "0");
  fd.append("archivo", f);
  const xhr = new XMLHttpRequest();
  xhr.open("POST", "api/respaldo/restaurar");
  xhr.setRequestHeader("X-HAMNA", "1");
  xhr.upload.onprogress = (e) => {
    if (e.lengthComputable) msg.textContent = e.loaded < e.total
      ? `Subiendo… ${Math.round(e.loaded * 100 / e.total)} %` : "Revisando y restaurando…";
  };
  xhr.onload = () => {
    let r = null;
    try { r = JSON.parse(xhr.responseText); } catch {}
    if (xhr.status !== 200 || !r || r.ok === false) {
      busy(btn, false); msg.textContent = "";
      toast((r && r.error) || `Error ${xhr.status}`, true); return;
    }
    const aud = r.audios == null ? "audios de secciones sin cambio" : `${r.audios} audios`;
    msg.textContent = `✅ Restaurado (nodo ${r.nodo || "?"}, ${r.fecha}, ${aud}). Reiniciando HAMNA…` + (r.sin_claves ? ` · 🔑 ${LG("El respaldo venía sin claves", "The backup came without keys")}${r.claves_conservadas ? LG(`: se conservaron ${r.claves_conservadas} de este nodo`, `: ${r.claves_conservadas} kept from this node`) : LG(": ponlas en Ajustes", ": set them in Settings")}` : "");
    setTimeout(() => location.reload(), 9000);
  };
  xhr.onerror = () => { busy(btn, false); msg.textContent = ""; toast("Se cortó la conexión al subir el respaldo", true); };
  xhr.send(fd);
};
/* ── Respaldo automático ─────────────────────────────────────────────────── */
const fechaTs = (t) => (t ? new Date(t * 1000).toLocaleString() : "—");
const DEST = { nodo: "otro nodo", nube: "nube", telegram: "Telegram" };
async function loadAutoBackup() {
  let d;
  try { d = await api("api/autorespaldo"); } catch (e) { $("#abStatus").textContent = e.message; return; }
  const u = (d.estado || {}).ultimo;
  let html = "";
  if (d.corriendo) html = `<b>⏳ Haciendo un respaldo…</b>`;
  else if (u) {
    const res = Object.entries(u.resultados || {}).map(([k, v]) =>
      `<li><span class="d">${v.ok ? "✅" : "❌"} ${esc(DEST[k] || k)}</span><span translate="no">${esc(v.detalle || "")}</span></li>`).join("");
    html = `<b>${u.ok ? "✅" : "❌"} ${esc(u.fecha)}</b>
      <div class="muted" style="font-size:.84rem">${esc(u.origen)}${u.tam ? ` · ${u.con_audios ? "con audios" : "sin audios"} · ${mb(u.tam)}` : ""}${u.nota ? " · " + esc(u.nota) : ""}</div>
      ${res ? `<ul class="upd-list">${res}</ul>` : ""}`;
  } else html = `<span class="muted">Todavía no se ha hecho ningún respaldo automático.</span>`;
  html += `<div class="muted" style="font-size:.84rem;margin-top:4px">${d.audios_cambiaron ? "Los audios cambiaron desde el último respaldo con audios: el próximo los incluirá." : "Los audios no han cambiado desde el último respaldo con audios."}</div>`;
  $("#abStatus").innerHTML = html;
  renderCloud(d);
  const t = d.telegram || {};
  $("#abTg").innerHTML = !t.configurado ? "⚠ Primero configura el bot de Telegram en Ajustes → Avisos."
    : t.admins.length ? `✅ Llega a: <b>${t.admins.map(esc).join(", ")}</b>`
    : "⚠ Ningún administrador tiene su Telegram vinculado. Vincúlalo en Mi perfil (clic en tu foto o nombre).";
  clearTimeout(loadAutoBackup._t);
  if (d.corriendo) loadAutoBackup._t = setTimeout(() => { if (S.setSec === "respaldo") loadAutoBackup(); }, 3000);
}
function renderCloud(d) {
  const box = $("#abCloud"), name = { drive: "Google Drive", onedrive: "OneDrive" };
  if (!d.rclone) {
    box.innerHTML = `<b>Falta rclone en este nodo</b>
      <p class="muted" style="margin:4px 0">rclone es el programa que sube los respaldos a Google Drive u OneDrive. Para instalarlo, en la terminal del nodo:</p>
      <pre translate="no">sudo apt install rclone</pre>
      <p class="muted" style="margin:4px 0">Si apt no lo encuentra (por ejemplo en HamVOIP):</p>
      <pre translate="no">curl https://rclone.org/install.sh | sudo bash</pre>`;
    return;
  }
  if (d.nube) {
    box.innerHTML = `<div class="upd-head"><div><b>✅ Conectado a ${esc(name[d.nube] || d.nube)}</b>
      <div class="muted" style="font-size:.84rem">Los respaldos van a <span translate="no">${esc(d.nube_carpeta)}</span> · <span translate="no">${esc(d.rclone)}</span></div></div>
      <button type="button" class="btn sm ghost" id="btnCloudDel">Desconectar</button></div>`;
    $("#btnCloudDel").onclick = async () => {
      if (!(await confirmBox("¿Desconectar la nube? Los respaldos que ya están ahí no se borran."))) return;
      await run(() => api("api/autorespaldo/nube", { method: "DELETE" }), "Nube desconectada");
      loadAutoBackup();
    };
    return;
  }
  box.innerHTML = `<b>Conectar con la nube</b>
    <ol class="muted" style="margin:6px 0;padding-left:20px;font-size:.88rem">
      <li>En tu computadora instala rclone (<a href="https://rclone.org/downloads/" target="_blank" rel="noopener">rclone.org/downloads</a>).</li>
      <li>En una terminal de tu computadora corre el comando de abajo. Se abre el navegador para que autorices con tu cuenta.</li>
      <li>Copia todo el texto que aparece entre <code>---></code> y <code><---</code> y pégalo aquí.</li>
    </ol>
    <label>Servicio<select id="cloudTipo"><option value="drive">Google Drive</option><option value="onedrive">OneDrive</option></select></label>
    <pre translate="no" id="cloudCmd">rclone authorize "drive"</pre>
    <label>Texto que te dio rclone<textarea id="cloudTok" rows="3" placeholder='{"access_token":"…","token_type":"Bearer","refresh_token":"…","expiry":"…"}' translate="no"></textarea></label>
    <div class="row gap"><button type="button" class="btn primary sm" id="btnCloudSet">Conectar</button></div>`;
  $("#cloudTipo").onchange = () => { $("#cloudCmd").textContent = `rclone authorize "${$("#cloudTipo").value}"`; };
  $("#btnCloudSet").onclick = async () => {
    const b = $("#btnCloudSet"); busy(b, true, "Conectando…");
    try {
      await run(() => api("api/autorespaldo/nube", { method: "POST", json: { tipo: $("#cloudTipo").value, token: $("#cloudTok").value } }),
        "Nube conectada");
      loadAutoBackup();
    } catch {} finally { busy(b, false); }
  };
}
$("#btnAbProbe").onclick = async () => {
  const f = $("#setForm"), b = $("#btnAbProbe"), msg = $("#abProbeMsg");
  busy(b, true, "Probando…"); msg.textContent = "";
  try {
    const r = await api("api/autorespaldo/probar-nodo", { method: "POST", json: { url: f.ab_node_url.value, codigo: f.ab_node_token.value } });
    f.ab_node_pin.value = r.huella || "";
    msg.textContent = `✅ Conectado con ${r.estacion || "el nodo"}${r.nodo ? " · nodo " + r.nodo : ""} (v${r.version}, ${r.libre_mb} MB libres). Guarda los ajustes.`;
  } catch (e) { msg.textContent = "❌ " + e.message; }
  finally { busy(b, false); }
};
$("#setForm").ab_node_url.addEventListener("input", () => { $("#setForm").ab_node_pin.value = ""; });
$("#btnAbNow").onclick = async () => {
  // Primero se guardan los ajustes del respaldo tal como están en pantalla
  const f = $("#setForm"), data = {};
  for (const el of f.elements) {
    if (!el.name || !el.name.startsWith("ab_")) continue;
    if (el.type === "checkbox") data[el.name] = el.checked;
    else if ("secret" in el.dataset) { if (el.value.trim()) data[el.name] = el.value.trim(); }
    else data[el.name] = el.value;
  }
  try {
    const r = await api("api/ajustes", { method: "PUT", json: data });
    S.cfg = r.ajustes;
    await run(() => api("api/autorespaldo/ahora", { method: "POST", json: { audios: $("#abNowAud").value } }), "Respaldo iniciado");
  } catch (e) { toast(e.message, true); }
  loadAutoBackup();
};
/* Recibir respaldos de otros nodos */
async function loadRecv() {
  const box = $("#recvBox");
  let d;
  try { d = await api("api/respaldos-recibidos"); } catch (e) { box.textContent = e.message; return; }
  const codes = d.codigos.map((c) => `<li><span class="d">${esc(c.etiqueta || "(sin nombre)")}</span>
      <span>Creado ${esc(fechaTs(c.creado))} · ${c.ultimo_uso ? `último respaldo ${esc(fechaTs(c.ultimo_uso))} del nodo ${esc(c.ultimo_nodo)} (${esc(c.ultima_ip)})` : "sin usar"}</span>
      <button type="button" class="btn sm ghost" data-del="${c.id}">Quitar</button></li>`).join("");
  const nodos = d.nodos.map((n) => `<div class="upd-box"><b>Nodo ${esc(n.nodo)}</b>${n.estacion ? ` · ${esc(n.estacion)}` : ""}
      <div class="muted" style="font-size:.84rem">${n.ultimo ? `Último: ${esc(n.ultimo)} desde ${esc(n.ip || "?")} · HAMNA v${esc(n.version || "?")}` : ""}</div>
      <ul class="upd-list">${n.archivos.map((a) => `<li><span class="d">${esc(a.fecha)}</span><span><a href="api/respaldos-recibidos/${encodeURIComponent(n.nodo)}/${encodeURIComponent(a.nombre)}" download translate="no">${esc(a.nombre)}</a> · ${mb(a.tam)}</span></li>`).join("")}</ul></div>`).join("");
  box.innerHTML = `<h4>Códigos de acceso</h4>
    ${codes ? `<ul class="upd-list">${codes}</ul>` : `<p class="muted">No hay códigos. Crea uno para cada nodo que mandará respaldos aquí.</p>`}
    <div class="row gap wrap" style="margin:8px 0 14px"><input id="recvLabel" placeholder="Nombre (p. ej. nodo 58788)" style="max-width:260px"><button type="button" class="btn sm" id="btnRecvNew">+ Nuevo código</button></div>
    <h4>Respaldos guardados</h4>
    ${nodos || `<p class="muted">Todavía no ha llegado ningún respaldo.</p>`}`;
  $$("[data-del]", box).forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox("¿Quitar este código? El nodo que lo usa ya no podrá mandar respaldos aquí. Los respaldos guardados no se borran."))) return;
    await run(() => api("api/respaldos-recibidos/codigos/" + b.dataset.del, { method: "DELETE" }), "Código quitado");
    loadRecv();
  }));
  $("#btnRecvNew").onclick = async () => {
    const r = await run(() => api("api/respaldos-recibidos/codigos", { method: "POST", json: { etiqueta: $("#recvLabel").value } }));
    const url = location.origin + location.pathname.replace(/[^/]*$/, "");
    openModal("Código para recibir respaldos", `<p>En el nodo que mandará los respaldos, ve a Ajustes → Respaldo → Respaldo automático → «A otro nodo HAMNA» y pega:</p>
      <label>Dirección del nodo destino<input readonly value="${esc(url)}" translate="no"></label>
      <label>Código de acceso<input readonly value="${esc(r.codigo)}" translate="no" id="newRecvCode"></label>
      <p class="muted">Copia el código ahora: por seguridad no se vuelve a mostrar.</p>
      <div class="modal-actions"><button class="btn" id="cpRecv">Copiar código</button><button class="btn primary" id="okRecv">Listo</button></div>`);
    $("#cpRecv").onclick = () => { const i = $("#newRecvCode"); i.select(); try { navigator.clipboard.writeText(i.value); toast("Código copiado"); } catch { document.execCommand("copy"); } };
    $("#okRecv").onclick = () => closeModal();
    loadRecv();
  };
}
/* ── Actualizaciones (GitHub) ─────────────────────────────────────────────── */
function updCmd(d) {
  return d.sabor === "hamvoip" ? "/opt/hamna-web/update.sh" : "sudo /opt/hamna-web/update.sh";
}
async function loadUpdates(force) {
  const box = $("#updBox");
  if (!box) return;
  if (!isAdmin()) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden");
  if (force) box.innerHTML = '<p class="muted">Buscando actualizaciones…</p>';
  let d;
  try { d = await api("api/actualizaciones" + (force ? "?forzar=1" : "")); }
  catch (e) {
    markUpdate(null);
    box.className = "upd-box";
    box.innerHTML = `<div class="upd-head"><span class="muted">${esc(e.message)}</span>
      <button type="button" class="btn sm" id="btnUpd">↻ Buscar de nuevo</button></div>`;
    $("#btnUpd").onclick = () => loadUpdates(true); return;
  }
  markUpdate(d);
  box.className = "upd-box" + (d.hay_actualizacion ? " new" : "");
  box.innerHTML = `<div class="upd-head">
      <div>${d.hay_actualizacion ? `<b>Hay una versión nueva: v${esc(d.ultima)}</b>` : `<b>HAMNA Web está al día</b>`}
        <div class="muted" style="font-size:.84rem">Instalada: v${esc(d.instalada)} · En GitHub: v${esc(d.ultima || "?")} · Consultado: ${esc(d.consultado)}</div></div>
      <div class="row gap"><a class="btn sm ghost" href="${esc(d.notas || d.url)}" target="_blank" rel="noopener">GitHub ↗</a>
        <button type="button" class="btn sm" id="btnUpd">↻ Buscar de nuevo</button></div></div>
    ${d.cambios.length ? `<ul class="upd-list">${d.cambios.map((c) =>
      `<li><span class="d">${esc(c.fecha)}</span><span>${esc(c.titulo)}</span></li>`).join("")}</ul>` : ""}
    ${d.hay_actualizacion ? `<div class="upd-cmd">Para instalarla, en la terminal del nodo:
      <pre translate="no">${esc(updCmd(d))}</pre>
      <span class="muted">Conserva los datos, usuarios y ajustes. Antes de correrlo, revisa que nada esté al aire.</span></div>` : ""}`;
  $("#btnUpd").onclick = () => loadUpdates(true);
}
/* Etiqueta de versión: verde = al día, ámbar = hay versión nueva, gris = sin saber */
function markUpdate(d) {
  const v = $("#appVer"), es = window.HAMNA_LANG === "es";
  const nueva = !!(d && d.hay_actualizacion), aldia = !!(d && d.ultima && !d.hay_actualizacion);
  v.classList.toggle("has-update", nueva);
  v.classList.toggle("up-to-date", aldia);
  v.title = nueva ? (es ? `Hay una versión nueva: v${d.ultima}` : `A new version is available: v${d.ultima}`)
    : aldia ? (es ? "HAMNA Web está al día" : "HAMNA Web is up to date") : "";
}
$("#appVer").onclick = () => { if ($("#appVer").classList.contains("has-update")) { S.setSec = "sistema"; showTab("ajustes"); } };

async function loadSistema() {
  S.info = null;
  loadUpdates(false);
  loadHealth(false);
  const i = await getInfo();
  const be = i.backend || {};
  const rows = [["Versión", "HAMNA Web " + i.version], ["Salida al aire", (be.backend || "").toUpperCase() + (be.mode ? " · " + be.mode : "")],
    ["Nodo", be.node || be.stationid || "—"], ["Asterisk", be.asterisk], ["Nodo responde", be.nodo_ok == null ? null : be.nodo_ok ? "Sí" : "No"],
    ["Enlazado con", be.enlaces || be.conectado_a], ["Zona horaria", i.zona_horaria], ["Espacio libre", i.disco_libre_mb + " MB"],
    ["Sistema", { asl3: "AllStarLink 3", hamvoip: "HamVOIP", asl: "AllStarLink" }[i.sabor] || i.detectado],
    ["Audio", Object.entries(i.herramientas).filter(([, v]) => v).map(([k]) => k).join(", ") || "sin herramientas"],
    ["Formatos que acepta", i.formatos.map((f) => f.slice(1).toUpperCase()).join(", ")], ["Error", be.error]].filter((r) => r[1] != null && r[1] !== "");
  $("#sysInfo").innerHTML = `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    <h3>Últimas transmisiones</h3>
    <div class="hist">${i.historial.length ? i.historial.map((h) => `<div><span>${esc(h.inicio)}</span><b>${esc(h.evento)}</b><span class="muted">${esc(h.origen)}</span><span>${esc(h.resultado || "en curso")}</span></div>`).join("") : '<p class="muted">Todavía no hay transmisiones.</p>'}</div>`;
}

/* ── Cron ────────────────────────────────────────────────────────────────── */
const CRON_F = [/^[\d*,\/-]+$/, /^[\d*,\/-]+$/, /^[\d*,\/-]+$/, /^[\d*,\/a-z-]+$/i, /^[\d*,\/a-z-]+$/i];
const CRON_SP = { "@reboot": "Al arrancar el equipo", "@hourly": "Cada hora", "@daily": "Cada día a medianoche",
  "@midnight": "Cada día a medianoche", "@weekly": "Cada domingo a medianoche", "@monthly": "El día 1 de cada mes",
  "@yearly": "Cada 1 de enero", "@annually": "Cada 1 de enero" };
function cronParse(raw) {
  if (!raw.trim()) return { kind: "blank", raw };
  let on = true, body = raw;
  const c = raw.match(/^\s*#\s?(.*)$/);
  if (c) { on = false; body = c[1]; }
  const sp = body.match(/^\s*(@(?:reboot|yearly|annually|monthly|weekly|daily|midnight|hourly))\s+(\S.*)$/);
  if (sp) return { kind: "entry", on, sched: sp[1], cmd: sp[2], raw };
  const m = body.match(/^\s*(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S.*)$/);
  if (m && m.slice(1, 6).every((x, i) => CRON_F[i].test(x))) return { kind: "entry", on, sched: m.slice(1, 6).join(" "), cmd: m[6], raw };
  if (!on) return { kind: "comment", raw, text: body };
  return { kind: "other", raw };
}
const cronLine = (e) => (e.on ? "" : "#") + e.sched + " " + e.cmd;
function expandDow(d) {
  if (d === "*") return [0, 1, 2, 3, 4, 5, 6];
  const out = new Set();
  for (const part of d.split(",")) {
    const r = part.match(/^(\d)(?:-(\d))?$/);
    if (!r) return null;
    const a = +r[1], b = r[2] != null ? +r[2] : a;
    for (let i = a; i <= b; i++) out.add(i % 7);
  }
  return [...out].sort();
}
function dowText(d) {
  const days = expandDow(d);
  if (!days) return "días " + d;
  if (days.length === 7) return "Todos los días";
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  const contiguous = days.length >= 3 && days.every((d, i) => !i || d === days[i - 1] + 1);
  if (contiguous) return cap(`${DIAS[days[0]]} a ${DIAS[days[days.length - 1]]}`);
  const t = days.map((i) => DIAS[i]).join(", ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function cronDesc(s) {
  if (CRON_SP[s]) return CRON_SP[s];
  const [m, h, dom, mon, dow] = s.split(" ");
  const num = (x) => /^\d+$/.test(x), nums = (x) => /^\d+(,\d+)*$/.test(x);
  const p2 = (x) => String(x).padStart(2, "0");
  let when;
  if (num(m) && nums(h)) when = "a las " + h.split(",").map((x) => `${p2(x)}:${p2(m)}`).join(" y ");
  else if (/^\*\/\d+$/.test(m) && h === "*") when = `cada ${m.slice(2)} min`;
  else if (num(m) && h === "*") when = `cada hora, al minuto ${m}`;
  else if (m === "*" && h === "*") when = "cada minuto";
  else if (nums(m)) when = `a los minutos ${m}` + (h === "*" ? "" : ` (horas ${h})`);
  else when = `min ${m}, hora ${h}`;
  let days;
  if (dom === "*" && mon === "*") days = dowText(dow);
  else if (mon === "*" && dow === "*" && nums(dom)) days = `Día ${dom} de cada mes`;
  else days = `Día ${dom}, mes ${mon}, semana ${dow}`;
  return `${days} ${when}`;
}
async function loadCron() {
  const el = $("#cronList");
  let r;
  try {
    const [c, prog] = await Promise.all([api("api/cron"), api("api/programacion").catch(() => null)]);
    r = c; if (prog) S.prog = prog;
  }
  catch (e) { el.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
  if (!r.disponible) {
    el.innerHTML = `<p class="empty">Este equipo no tiene el ayudante de cron. Vuelve a ejecutar <code>install.sh</code> en el nodo.</p>`;
    return;
  }
  S.cron = r.tablas;
  S.cronEntries = cronEntries(r.tablas);
  const rel = cronRelations(S.cronEntries, S.prog || []);
  el.innerHTML = r.tablas.map((t, ti) => {
    if (t.error) return `<div class="cron-card"><header><h2>${esc(t.titulo)}</h2></header><p class="note err">${esc(t.error)}</p></div>`;
    const lines = t.texto.split("\n").map(cronParse);
    const rows = lines.map((l, li) => {
      if (l.kind === "entry") return `
        <div class="cron-row ${l.on ? "" : "off"}" data-li="${li}">
          <label class="check" style="margin:0" title="${l.on ? "Activa" : "Desactivada"}"><input type="checkbox" data-tog ${l.on ? "checked" : ""} ${t.editable ? "" : "disabled"}></label>
          <span class="when"><b>${esc(cronDesc(l.sched))}</b><small>${esc(l.sched)}</small></span>
          <code>${esc(l.cmd)}</code>
          <span class="mini">${t.editable ? `<button class="btn" data-edit title="Editar">✎</button><button class="btn" data-del title="Borrar">✕</button>` : ""}</span>
          ${cronTags(l, rel.get(t.id + ":" + li))}
        </div>`;
      if (l.kind === "comment" && l.text.trim()) return `<div class="cron-row comment"># ${esc(l.text)}</div>`;
      if (l.kind === "other") return `<div class="cron-row comment"><code>${esc(l.raw)}</code></div>`;
      return "";
    }).join("");
    const n = lines.filter((l) => l.kind === "entry").length;
    return `<div class="cron-card" data-ti="${ti}">
      <header><h2>${esc(t.titulo)} <span class="chip">${n} tareas</span></h2>
        ${t.editable ? `<div class="row gap wrap"><button class="btn" data-raw>Editar como texto</button><button class="btn primary" data-add>+ Agregar tarea</button></div>` : `<span class="muted">solo lectura</span>`}</header>
      ${t.nota ? `<p class="note">${esc(t.nota)}</p>` : ""}
      <div>${rows || `<p class="muted" style="padding:10px 14px">Sin tareas.</p>`}</div>
    </div>`;
  }).join("");
}
async function cronSave(t, text, msg) {
  try {
    await api("api/cron", { method: "PUT", json: { id: t.id, hash: t.hash, texto: text } });
    toast(msg || "Cron guardado");
  } catch (e) { toast(e.message, true); }
  loadCron();
}
function cronLines(t) { return t.texto.split("\n").map(cronParse); }
const cronJoin = (lines) => lines.map((l) => l.raw).join("\n");
$("#btnCronReload").onclick = loadCron;
$("#cronList").onclick = async (e) => {
  const card = e.target.closest(".cron-card"); if (!card || card.dataset.ti == null) return;
  const t = S.cron[+card.dataset.ti];
  const b = e.target.closest("button");
  if (!b || !t.editable) return;
  const lines = cronLines(t);
  if ("add" in b.dataset) return cronForm(t, null, (entry, comment) => {
    const add = [];
    if (comment) add.push({ raw: "# " + comment });
    add.push({ raw: cronLine(entry) });
    while (lines.length && lines[lines.length - 1].kind === "blank") lines.pop();
    cronSave(t, cronJoin([...lines, ...add]) + "\n", "Tarea agregada");
  });
  if ("raw" in b.dataset) return cronRaw(t);
  const li = +b.closest(".cron-row").dataset.li, l = lines[li];
  if ("del" in b.dataset) {
    if (!(await confirmBox(`¿Borrar esta tarea?\n\n${l.sched} ${l.cmd}`, "Borrar"))) return;
    lines.splice(li, 1);
    cronSave(t, cronJoin(lines), "Tarea borrada");
  } else if ("edit" in b.dataset) {
    cronForm(t, l, (entry) => { lines[li] = { raw: cronLine(entry) }; cronSave(t, cronJoin(lines), "Tarea guardada"); });
  }
};
$("#cronList").onchange = (e) => {
  if (!("tog" in e.target.dataset)) return;
  const t = S.cron[+e.target.closest(".cron-card").dataset.ti];
  const lines = cronLines(t), li = +e.target.closest(".cron-row").dataset.li, l = lines[li];
  l.on = e.target.checked; lines[li] = { raw: cronLine(l) };
  cronSave(t, cronJoin(lines), l.on ? "Tarea activada" : "Tarea desactivada");
};
function cronForm(t, l, onSave) {
  l = l || { on: true, sched: "0 8 * * *", cmd: "" };
  const f5 = l.sched.split(" ");
  const simple = f5.length === 5 && /^\d+$/.test(f5[0]) && /^\d+$/.test(f5[1]) && f5[2] === "*" && f5[3] === "*" && expandDow(f5[4]);
  const days = simple ? expandDow(f5[4]) : [0, 1, 2, 3, 4, 5, 6];
  const hhmm = simple ? `${f5[1].padStart(2, "0")}:${f5[0].padStart(2, "0")}` : "08:00";
  openModal(l.cmd ? "Editar tarea" : "Nueva tarea de cron", `
    <form id="cf">
      <div class="seg" id="cfMode"><button type="button" data-m="s" class="${simple ? "active" : ""}">Hora y días</button><button type="button" data-m="a" class="${simple ? "" : "active"}">Avanzado</button></div>
      <div id="cfS" class="${simple ? "" : "hidden"}">
        <label>Hora<input name="hora" type="time" value="${hhmm}"></label>
        <label>Días</label>
        <div class="days">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<label><input type="checkbox" name="d" value="${i}" ${days.includes(i) ? "checked" : ""}> ${DIAS[i].slice(0, 3)}</label>`).join("")}</div>
      </div>
      <div id="cfA" class="${simple ? "hidden" : ""}">
        <label>Programación (minuto hora día-del-mes mes día-de-semana)<input name="sched" value="${esc(l.sched)}" class="cron-raw" style="min-height:0"><small id="cfDesc"></small></label>
      </div>
      <label>Comando<textarea name="cmd" rows="3" class="cron-raw" style="min-height:0" placeholder="/usr/sbin/asterisk -rx &quot;rpt cmd 59624 ilink 3 2000&quot;">${esc(l.cmd)}</textarea></label>
      ${l.cmd ? "" : `<label>Comentario (opcional)<input name="comment" placeholder="Conectar al boletín dominical"></label>`}
      <label class="check"><input type="checkbox" name="on" ${l.on ? "checked" : ""}> Activa</label>
      <p class="err" id="cfErr"></p>
      <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary">Guardar</button></div>
    </form>`);
  const f = $("#cf");
  let mode = simple ? "s" : "a";
  const build = () => {
    if (mode === "a") return f.sched.value.trim().replace(/\s+/g, " ");
    const [h, m] = (f.hora.value || "00:00").split(":").map(Number);
    const d = $$("input[name=d]:checked", f).map((x) => +x.value).sort();
    return `${m} ${h} * * ${d.length === 7 || !d.length ? "*" : d.join(",")}`;
  };
  const desc = () => { const s = build(); $("#cfDesc").textContent = cronParse(s + " x").kind === "entry" ? cronDesc(s) : "Formato no válido"; };
  $("#cfMode").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.m === "a" && mode === "s") f.sched.value = build();
    mode = b.dataset.m;
    $$("#cfMode button").forEach((x) => x.classList.toggle("active", x === b));
    $("#cfS").classList.toggle("hidden", mode !== "s"); $("#cfA").classList.toggle("hidden", mode !== "a");
    desc();
  };
  f.oninput = desc; desc();
  f.onsubmit = (e) => {
    e.preventDefault();
    const sched = build(), cmd = f.cmd.value.replace(/\s*\n\s*/g, " ").trim();
    if (mode === "s" && !$$("input[name=d]:checked", f).length) { $("#cfErr").textContent = "Elige al menos un día"; return; }
    if (!cmd) { $("#cfErr").textContent = "Escribe el comando"; return; }
    if (cronParse(sched + " " + cmd).kind !== "entry") { $("#cfErr").textContent = "La programación no es válida"; return; }
    closeModal();
    onSave({ on: f.on.checked, sched, cmd }, f.comment ? f.comment.value.trim().replace(/\n/g, " ") : "");
  };
}
function cronRaw(t) {
  openModal("Editar " + t.titulo, `
    <p class="muted">Texto completo de la tabla. Se valida antes de guardar y se respalda la versión anterior.</p>
    <textarea id="crTxt" class="cron-raw" spellcheck="false">${esc(t.texto)}</textarea>
    <div class="modal-actions"><button class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary" id="crOk">Guardar</button></div>`);
  $("#crOk").onclick = () => {
    const text = $("#crTxt").value;
    closeModal();
    cronSave(t, text, "Cron guardado");
  };
}

/* ── Cron ↔ programación ─────────────────────────────────────────────────── */
// Cruza las tareas del cron con los eventos programados: qué corre antes,
// durante y después de cada evento, y cuánto tiempo queda conectado un nodo.
const WEEK = 7 * 1440;
const MARGEN = 60; // minutos antes y después del evento en los que se busca
const CRON_ALIAS = { "@hourly": "0 * * * *", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@weekly": "0 0 * * 0" };
const DOW_N = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
function cronSet(f, lo, hi, names) {
  const out = new Set();
  for (let part of f.toLowerCase().split(",")) {
    if (names) part = part.replace(/[a-z]{3}/g, (x) => (x in names ? names[x] : x));
    const m = part.match(/^(\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/);
    if (!m) return null;
    const a = m[1] === "*" ? lo : +m[2];
    const b = m[1] === "*" ? hi : m[3] != null ? +m[3] : m[4] ? hi : a;
    const st = m[4] ? +m[4] : 1;
    if (!st || a < lo || b > hi || a > b) return null;
    for (let i = a; i <= b; i += st) out.add(i);
  }
  return out;
}
// Minutos de la semana (0 = domingo 00:00) en que corre la tarea; null si no es semanal.
function cronTimes(sched) {
  const f = (CRON_ALIAS[sched] || sched).split(" ");
  if (f.length !== 5 || f[2] !== "*" || f[3] !== "*") return null;
  const mi = cronSet(f[0], 0, 59), ho = cronSet(f[1], 0, 23), dw = cronSet(f[4], 0, 7, DOW_N);
  if (!mi || !ho || !dw) return null;
  const out = [];
  for (const d of new Set([...dw].map((x) => x % 7))) for (const h of ho) for (const m of mi) out.push(d * 1440 + h * 60 + m);
  return out.sort((a, b) => a - b);
}
// Qué hace un comando, lo que se pueda adivinar. Lo que va después de un # no lo ejecuta el shell.
function cronWhat(cmd) {
  const run = cmd.replace(/(^|[\s;&|])#.*$/, "$1").trim();
  const r = { act: "", text: "", ignorado: run.length < cmd.trim().length ? cmd.trim().slice(run.length).trim() : "" };
  let m;
  if ((m = run.match(/ilink\s+(\d+)(?:\s+(\d+))?/))) {
    const c = +m[1];
    if (c === 6) Object.assign(r, { act: "off", node: "*", text: "Desconecta todos los enlaces" });
    else if ((c === 1 || c === 11) && m[2]) Object.assign(r, { act: "off", node: m[2], text: "Desconecta " + m[2] });
    else if ([2, 3, 12, 13].includes(c) && m[2]) Object.assign(r, { act: "on", node: m[2], text: "Conecta a " + m[2] + (c % 10 === 2 ? " (monitor)" : "") });
  } else if ((m = run.match(/disconnect[_-]?(?:from[_-]?|to[_-]?)?(\d{3,7})/i))) Object.assign(r, { act: "off", node: m[1], text: "Desconecta " + m[1] });
  else if ((m = run.match(/connect[_-]?(?:to[_-]?)?(\d{3,7})/i))) Object.assign(r, { act: "on", node: m[1], text: "Conecta a " + m[1] });
  else if ((m = run.match(/\bdecode\s+(\d{4,6})/))) Object.assign(r, { act: "on", node: "irlp", text: "IRLP: conecta a " + m[1] });
  else if (/(^|[\/\s])end(\s|$)/.test(run) && /irlp|SCRIPT/i.test(run)) Object.assign(r, { act: "off", node: "irlp", text: "IRLP: desconecta" });
  else if ((m = run.match(/duplex[_-]?(\d)/i))) Object.assign(r, { act: "duplex", text: "Cambia a duplex=" + m[1] });
  else if (/saytime/i.test(run)) Object.assign(r, { act: "audio", text: "Anuncia la hora" });
  else if (/random\.sh|playback|localplay|\.wav\b|\.ul\b|\.gsm\b|say_/i.test(run)) Object.assign(r, { act: "audio", text: "Reproduce audio" });
  return r;
}
function cronEntries(tablas) {
  const out = [];
  for (const t of tablas || []) {
    if (t.error || !t.texto) continue;
    t.texto.split("\n").forEach((raw, li) => {
      const l = cronParse(raw);
      if (l.kind !== "entry" || !l.on) return;
      const times = cronTimes(l.sched);
      if (!times || !times.length) return;
      const days = new Set(times.map((x) => Math.floor(x / 1440))).size;
      out.push({ key: t.id + ":" + li, tabla: t.titulo, l, times, periodic: times.length / days > 3, what: cronWhat(l.cmd) });
    });
  }
  return out;
}
async function loadCronEntries() {
  try {
    if (!(await getInfo()).cron) return false;
    const r = await api("api/cron");
    S.cron = r.tablas; S.cronEntries = cronEntries(r.tablas);
    return true;
  } catch { return false; }
}
const hm = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
function progDays(p) {
  if (p.recurrencia === "diaria") return [0, 1, 2, 3, 4, 5, 6];
  if (p.recurrencia === "lun-vie") return [1, 2, 3, 4, 5];
  return [new Date((p.fecha_local || p.fecha) + "T12:00").getDay()];
}
const durMin = (p) => Math.round((p.duracion || 0) / 60);
// Tareas que caen cerca de un evento: {spec: [{e, off, days}], periodic: [{e, n}]}
function progCrons(p, entries) {
  const dur = durMin(p), cx = p.conexiones || [];
  const pre = Math.max(MARGEN, ...cx.filter((a) => a.momento === "antes").map((a) => +a.minutos + 15));
  const post = Math.max(MARGEN, ...cx.filter((a) => a.momento !== "antes").map((a) => +a.minutos + 15));
  const pd = progDays(p), spec = [], periodic = [];
  for (const e of entries) {
    const hits = new Map();
    let n = 0;
    for (const d of pd) {
      const s = d * 1440 + hm(p.hora_local || p.hora);
      for (const t of e.times) {
        let off = (((t - s) % WEEK) + WEEK) % WEEK;
        if (off > WEEK / 2) off -= WEEK;
        if (e.periodic) { if (off >= 0 && off <= dur) n++; }
        else if (off >= -pre && off <= dur + post) {
          if (!hits.has(off)) hits.set(off, new Set());
          hits.get(off).add(d);
        }
      }
    }
    if (n) periodic.push({ e, n: Math.round(n / pd.length) || 1 });
    hits.forEach((days, off) => spec.push({ e, off, days: days.size < pd.length ? [...days] : null }));
  }
  return { spec, periodic };
}
const p2 = (x) => String(x).padStart(2, "0");
function clock(p, off) {
  const t = hm(p.hora_local || p.hora) + off, d = Math.floor(t / 1440), m = ((t % 1440) + 1440) % 1440;
  return `${p2(Math.floor(m / 60))}:${p2(m % 60)}` + (d < 0 ? " (día anterior)" : d > 0 ? " (día siguiente)" : "");
}
const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)} h` + (m % 60 ? ` ${m % 60} min` : "") : `${m} min`);
const diasTxt = (days) => (days ? " · solo " + days.map((d) => DIAS[d]).join(", ") : "");
function linkAct(a) {
  if (a.accion === "conectar") return { act: "on", node: a.sistema === "irlp" ? "irlp" : a.destino };
  return { act: "off", node: a.sistema === "irlp" || a.accion === "desconectar_todo" ? "*" : a.destino };
}
function progTimeline(p) {
  const dur = durMin(p), cx = p.conexiones || [];
  // En la tarjeta del evento solo cuentan las tareas de usuarios (root, asterisk,
  // IRLP); las del sistema se ven solo en la pestaña Cron:
  //  · /etc/crontab y /etc/cron.d;
  //  · en IRLP, el crontab de repeater (irlp.crons de fábrica + una copia de custom.crons,
  //    que ya viene en su propia tabla);
  //  · las que corren muchas veces al día sin conectar ni reproducir nada (process_check,
  //    ipupdate_cron, …): solo se avisa de las periódicas que hacen algo al aire.
  const irlp = (S.cron || []).some((t) => t.id === "irlp");
  const rel = progCrons(p, (S.cronEntries || []).filter((e) => !e.key.startsWith("file:")
    && !(irlp && e.key.startsWith("user:repeater:")) && !(e.periodic && !e.what.act)));
  if (!cx.length && !rel.spec.length && !rel.periodic.length) return "";
  // rango para ordenar empates: antes → cron → inicio → fin → después
  const items = [{ off: 0, r: 2, ico: "▶", cls: "ev", html: `Inicia «${esc(p.evento_nombre)}»` },
    { off: dur, r: 3, ico: "⏹", cls: "ev", html: `Termina · dura ${fmt(p.duracion)} aprox.` }];
  for (const a of cx) {
    const antes = a.momento === "antes";
    items.push({ off: antes ? -(+a.minutos || 0) : dur + (+a.minutos || 0), r: antes ? 0 : 4, ico: "🔗", lk: linkAct(a),
      html: `<span class="chip ${a.sistema}">${a.sistema.toUpperCase()}</span> ${linkText(a)} <span class="muted">· del evento</span>` });
  }
  for (const s of rel.spec) {
    const w = s.e.what;
    items.push({ off: s.off, r: 1, ico: "⏰", lk: w.act === "on" || w.act === "off" ? w : null, title: s.e.l.cmd,
      html: `<span class="chip cron">CRON</span> ${esc(w.text || s.e.l.cmd.slice(0, 60))}${diasTxt(s.days)}` });
  }
  items.sort((a, b) => a.off - b.off || a.r - b.r);
  // Tramos conectados: de cada "conecta" al siguiente "desconecta" de ese nodo (o de todos)
  const open = new Map(), spans = [];
  for (const it of items) {
    if (!it.lk) continue;
    if (it.lk.act === "on" && !open.has(it.lk.node)) open.set(it.lk.node, it.off);
    if (it.lk.act === "off") {
      for (const [node, from] of [...open]) if (it.lk.node === "*" || it.lk.node === node) { spans.push({ node, from, to: it.off }); open.delete(node); }
    }
  }
  open.forEach((from, node) => spans.push({ node, from, to: null }));
  const nodeTxt = (n) => (n === "irlp" ? "IRLP" : n);
  const sum = spans.map((s) => `<div class="tl-span">🔗 Conectado a <b>${esc(nodeTxt(s.node))}</b> de ${clock(p, s.from)} ` +
    (s.to == null ? `<span class="warn-t">sin desconexión programada</span>` : `a ${clock(p, s.to)} · <b>${fmtMin(s.to - s.from)}</b>`) + `</div>`).join("");
  const warn = rel.periodic.map((x) => `<div class="tl-warn" title="${esc(x.e.l.cmd)}">⚠ Durante el evento también corre (cron) ~${x.n} ${x.n === 1 ? "vez" : "veces"}:
    ${esc(x.e.what.text || x.e.l.cmd.slice(0, 50))} · <span class="muted">${esc(cronDesc(x.e.l.sched))}</span></div>`).join("");
  const rows = items.map((it) => `<div class="tl-row ${it.cls || ""}"${it.title ? ` title="${esc(it.title)}"` : ""}>
      <span class="t">${clock(p, it.off)}</span><span>${it.ico}</span><span>${it.html}</span></div>`).join("");
  return `<details class="tl"${spans.length || rel.periodic.length ? " open" : ""}>
    <summary>Línea de tiempo${spans.length ? " · " + spans.map((s) => "🔗 " + esc(nodeTxt(s.node)) + (s.to == null ? "" : " " + fmtMin(s.to - s.from))).join(", ") : ""}</summary>
    ${sum}${rows}${warn}</details>`;
}
// Para la pestaña Cron: clave de tarea → [{p, off, periodic, days}]
function cronRelations(entries, prog) {
  const out = new Map();
  for (const p of prog) {
    if (!p.activo) continue;
    const rel = progCrons(p, entries);
    const add = (k, v) => { if (!out.has(k)) out.set(k, []); out.get(k).push(v); };
    rel.spec.forEach((s) => add(s.e.key, { p, off: s.off, days: s.days }));
    rel.periodic.forEach((s) => add(s.e.key, { p, periodic: true, n: s.n }));
  }
  return out;
}
function cronTags(l, rels) {
  const w = l.kind === "entry" ? cronWhat(l.cmd) : null;
  const tags = [];
  if (w && w.text) tags.push(`<span class="chip cron-what ${w.act}">${w.act === "on" || w.act === "off" ? "🔗 " : ""}${esc(w.text)}</span>`);
  for (const r of rels || []) {
    const name = esc(r.p.evento_nombre), dur = durMin(r.p);
    let txt;
    if (r.periodic) txt = `⚠ suena durante «${name}»`;
    else if (r.off < 0) txt = `📅 ${fmtMin(-r.off)} antes de «${name}»`;
    else if (r.off === 0) txt = `📅 al iniciar «${name}»`;
    else if (r.off <= dur) txt = `📅 durante «${name}»`;
    else txt = `📅 ${fmtMin(r.off - dur)} después de «${name}»`;
    tags.push(`<span class="chip ev-rel ${r.periodic ? "warn" : ""}" title="${esc(recText(r.p))} a las ${esc(r.p.hora)}">${txt} · ${esc(r.p.hora)}${esc(diasTxt(r.days))}</span>`);
  }
  if (w && w.ignorado && /\S/.test(w.ignorado)) tags.push(`<span class="chip muted-chip" title="${esc(w.ignorado)}">lo que va después de # no se ejecuta</span>`);
  return tags.length ? `<div class="cron-rel">${tags.join("")}</div>` : "";
}

/* ── Aviso: la página se abrió por http sin cifrar desde otro equipo ──────── */
(function avisoHttp() {
  const h = location.hostname;
  if (location.protocol !== "http:" || h === "localhost" || h === "127.0.0.1" || h === "[::1]") return;
  let cerrado = false; try { cerrado = sessionStorage.getItem("hamna.http") === "1"; } catch {}
  if (cerrado) return;
  const d = document.createElement("div");
  d.className = "http-aviso";
  const seguro = esc("https://" + h + "/hamna/");
  d.innerHTML = `<span>🔓 ${LG(`Entraste por http sin cifrar: tu contraseña y tu sesión viajan sin protección por la red. Úsalo así solo dentro de tu casa; desde fuera entra por ${seguro} o por un túnel SSH.`,
    `You're on plain http: your password and session travel unprotected over the network. Use it like this only at home; from outside use ${seguro} or an SSH tunnel.`)}</span><button type="button" aria-label="${LG("Cerrar", "Close")}">✕</button>`;
  d.querySelector("button").onclick = () => { d.remove(); try { sessionStorage.setItem("hamna.http", "1"); } catch {} };
  document.body.prepend(d);
})();

/* ── Tema claro / oscuro ─────────────────────────────────────────────────── */
function applyTheme(th) {
  if (th === "light" || th === "dark") document.documentElement.dataset.theme = th;
  else delete document.documentElement.dataset.theme;
}
try { applyTheme(localStorage.getItem("hamna.theme")); } catch {}
$$(".live-btn").forEach((b) => { b.onclick = () => (LIVE.on ? liveStop() : liveStart()); });
$("#btnTheme").onclick = () => {
  const cur = document.documentElement.dataset.theme ||
    (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  const next = cur === "light" ? "dark" : "light";
  applyTheme(next);
  try { localStorage.setItem("hamna.theme", next); } catch {}
};

/* ── Conexiones: nodos conectados ──────────────────────────────────────────────
   Se consulta cada 4 s solo con esta pestaña abierta y visible. */
const SES_EVERY = 4000;
const ICON_NODE = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4"/></svg>';
function stopSesiones() { clearTimeout(S.sesTimer); clearInterval(S.sesTick); S.sesTimer = S.sesTick = null; }
async function loadSesiones() {
  clearTimeout(S.sesTimer);
  if (S.tab !== "conexiones" || document.hidden) return;
  try {
    const q = S.sesNodo ? "?nodo=" + encodeURIComponent(S.sesNodo) : "";
    S.ses = await api("api/sesiones" + q); S.sesAt = Date.now();
    renderSesiones();
    loadHist();
  } catch (e) {
    $("#sesList").innerHTML = `<p class="empty">${esc(e.message)}</p>`;
  }
  if (!S.sesTick) S.sesTick = setInterval(tickSesiones, 1000);
  // IRLP: COS y PTT cambian rápido, se leen más seguido
  S.sesTimer = setTimeout(loadSesiones, S.ses && S.ses.sistema === "irlp" ? 1500 : SES_EVERY);
}
const fmtUp = (s) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min ${String(s % 60).padStart(2, "0")} s`;
};
function tickSesiones() {
  if (!S.ses || document.hidden) return;
  const add = Math.floor((Date.now() - S.sesAt) / 1000);
  $$("#sesList [data-secs]").forEach((el) => (el.textContent = fmtUp(+el.dataset.secs + add)));
}
function renderSesiones() {
  const s = S.ses;
  const sel = $("#sesNodo");
  if ((s.nodos_locales || []).length > 1) {
    sel.innerHTML = s.nodos_locales.map((n) => `<option ${n === s.nodo ? "selected" : ""}>${esc(n)}</option>`).join("");
    sel.classList.remove("hidden");
  } else sel.classList.add("hidden");
  $("#sesConnect").classList.toggle("hidden", s.sistema !== "asl");
  $("#aslBuscar").classList.toggle("hidden", s.sistema !== "asl");
  if (S.bus) renderBuscar();
  $("#irlpCtl").classList.toggle("hidden", s.sistema !== "irlp");
  if (s.sistema === "irlp") renderIrlpCtl(s);
  renderAslFavs(s);
  if (s.sistema !== "asl" && s.sistema !== "irlp") {
    $("#sesStats").innerHTML = "";
    $("#sesList").innerHTML = `<p class="empty">En modo simulado no hay enlaces que mostrar.</p>`;
    $("#sesRedWrap").classList.add("hidden");
    return;
  }
  const loc = s.local || {};
  $("#sesSub").textContent = `Nodo ${s.nodo}${loc.indicativo ? " · " + loc.indicativo : ""} — el nodo y sus conexiones en este momento`;
  const estado = s.tx ? ["Transmitiendo", "tx"] : s.rx ? ["Recibiendo", "rx"] : ["En reposo", ""];
  const talking = s.enlaces.filter((e) => e.transmitiendo);
  const hm = s.hamna || {};
  const hmTxt = !hm.on_air ? "Sin transmitir" : hm.state === "tx" ? "Transmitiendo" :
    hm.state === "preparing" ? "Preparando audio" : (hm.state === "paused" || hm.state === "manual_pause") ? "En pausa" : "Entre secciones";
  const line = (on, label, cls) => `<span class="chip ${on ? cls : ""}">${label} ${on == null ? "?" : on ? "●" : "○"}</span>`;
  $("#sesStats").innerHTML = s.sistema === "irlp" ? `
    <div class="stat"><div class="k">IRLP</div><div class="v sm">${s.activo ? "Conectado a " + esc(s.activo) : "Sin conexión"}</div>${s.detalle ? `<div class="d">${esc(s.detalle)}</div>` : ""}</div>
    <div class="stat ${estado[1]}"><div class="k">Radio</div><div class="v sm">${estado[0]}</div>
      <div class="d row gap">${line(s.cos, "COS", "ok")}${line(s.ptt, "PTT", "live")}</div></div>
    <div class="stat ${hm.on_air ? "tx" : ""}"><div class="k">HAMNA</div><div class="v sm">${hmTxt}</div>
      <div class="d">${hm.on_air && hm.evento ? esc(hm.evento) : "&nbsp;"}</div></div>` : `
    <div class="stat"><div class="k">Enlaces directos</div><div class="v">${s.enlaces.length}</div>
      <div class="d">${s.enlaces.filter((e) => e.direccion === "IN").length} entrantes · ${s.enlaces.filter((e) => e.direccion === "OUT").length} salientes</div></div>
    <div class="stat"><div class="k">Nodos en la red</div><div class="v">${s.total_red}</div><div class="d">alcanzables a través de los enlaces</div></div>
    <div class="stat ${estado[1]}"><div class="k">Estado del nodo</div><div class="v sm">${estado[0]}</div>
      <div class="d">${talking.length ? "Habla: " + talking.map((e) => esc(e.indicativo || e.nodo)).join(", ") : "Nadie transmitiendo"}${hm.on_air ? " · " + LG("HAMNA al aire", "HAMNA on air") : ""}</div></div>`;
  if (!s.enlaces.length) {
    $("#sesList").innerHTML = `<p class="empty">No hay nodos conectados.</p>`;
  } else {
    const asl = s.sistema === "asl";
    // Encabezados (escritorio); en celular cada fila es una tarjeta y el grupo lleva su etiqueta
    const cab = `<div class="lnk-h" aria-hidden="true"><span></span><span>${LG("Nodo", "Node")}</span>
      ${asl ? `<span title="${LG("La categoría de tus favoritos en la que está el nodo", "The category of your favorites the node is in")}">${LG("Grupo de favoritos", "Favorites group")}</span>` : ""}
      <span class="r">${LG("Modo · dirección", "Mode · direction")}</span><span class="r">${LG("Conectado · IP", "Connected · IP")}</span></div>`;
    $("#sesList").innerHTML = cab + s.enlaces.map((e) => {
      const desc = [e.descripcion, e.ubicacion].filter(Boolean).join(" · ");
      const dir = e.direccion === "IN" ? "↘ Entrante" : e.direccion === "OUT" ? "↗ Saliente" : "";
      const disc = s.sistema === "asl" ? `<button class="btn sm danger-soft" data-disc="${esc(e.nodo)}" title="Desconectar">Desconectar</button>` : "";
      return `<div class="lnk ${e.modo === "monitor" ? "monitor" : ""} ${e.transmitiendo ? "keyed" : ""}">
        <div class="av">${ICON_NODE}</div>
        <div class="who"><b>${esc(e.indicativo || "Nodo " + e.nodo)}</b><span class="num">${esc(e.nodo)}</span>
          <small>${esc(desc || e.ip || "")}</small></div>
        ${s.sistema === "asl" ? `<div class="grp" data-grp="${esc(e.nodo)}" data-lbl="${LG("Grupo", "Group")}"></div>` : ""}
        <div class="tags">
          ${e.transmitiendo ? '<span class="chip ok talk">Hablando</span>' : ""}
          ${e.modo ? `<span class="chip ${e.modo === "monitor" ? "warn" : ""}">${esc(e.modo[0].toUpperCase() + e.modo.slice(1))}</span>` : ""}
          ${dir ? `<span class="chip">${dir}</span>` : ""}
          ${e.estado && e.estado !== "ESTABLISHED" ? `<span class="chip warn">${esc(e.estado)}</span>` : ""}
        </div>
        <div class="row gap"><div class="time">${e.segundos != null ? `<span data-secs="${e.segundos}">${fmtUp(e.segundos)}</span>` : ""}<small>${esc(e.ip || "")}</small></div>${disc}</div>
      </div>`;
    }).join("");
    marcarGrupos(s);
  }
  const red = s.red || [];
  $("#sesRedWrap").classList.toggle("hidden", !red.length);
  if (s.sistema === "irlp") {
    // status.irlp.net: quién más está en el mismo reflector (se ve abierto)
    if (red.length && !S.sesRedOpened) { $("#sesRedWrap").open = true; S.sesRedOpened = true; }
    $("#sesRedTitle").textContent = LG(`En ${s.activo} · ${red.length} ${red.length === 1 ? "nodo más" : "nodos más"}`,
      `On ${s.activo} · ${red.length} more node${red.length === 1 ? "" : "s"}`);
    $("#sesRed").innerHTML = red.map((r) => `<span class="nchip" title="${esc([r.descripcion, r.frecuencia, (window.HAMNA_LANG === "es" ? "conectado " : "connected ") + r.tiempo].filter(Boolean).join(" · "))}">
      <b>${esc(r.nodo)} ${esc(r.indicativo || "")}</b><small>${esc(r.ubicacion || r.descripcion || "—")}</small></span>`).join("") +
      `<p class="muted small" style="flex-basis:100%">Según status.irlp.net (se actualiza cada pocos minutos).</p>`;
    return;
  }
  $("#sesRedTitle").textContent = `Red completa · ${red.length} nodos más`;
  $("#sesRed").innerHTML = red.map((r) => `<span class="nchip" title="${esc([r.descripcion, r.ubicacion].filter(Boolean).join(" · "))}">
    <b>${esc(r.nodo)}</b><small>${esc(r.indicativo || "—")}</small></span>`).join("");
}
$("#sesNodo").onchange = (e) => { S.sesNodo = e.target.value; loadSesiones(); };
$("#btnSesReload").onclick = () => loadSesiones();
$("#sesList").onclick = async (e) => {
  const b = e.target.closest("[data-disc]"); if (!b) return;
  const n = b.dataset.disc;
  if (!(await confirmBox(`¿Desconectar el nodo ${n}? Dejará de oír y de mandar audio por este enlace.`, "Desconectar"))) return;
  try {
    await run(() => api("api/sesiones/desconectar", { method: "POST", json: { destino: n, nodo: S.ses.nodo } }), "Desconectando " + n);
    setTimeout(loadSesiones, 1500);
  } catch {}
};
/* ── Historial de conexiones: línea de tiempo (historial.py lo registra en el nodo) ──
   Cada conexión da hasta dos eventos: cuando se conectó y cuando se desconectó. */
const HIST_EVERY = 15000;
async function loadHist(force) {
  if (!force && S.histAt && Date.now() - S.histAt < HIST_EVERY) return;
  S.histAt = Date.now();
  try {
    const q = new URLSearchParams({ dias: $("#histDias").value });
    if (S.ses && S.ses.sistema === "asl" && S.ses.nodo) q.set("nodo", S.ses.nodo);
    S.hist = await api("api/sesiones/historial?" + q);
    renderHist();
  } catch (e) {
    $("#histList").innerHTML = `<p class="empty">${esc(e.message)}</p>`;
  }
}
function renderHist() {
  const d = S.hist; if (!d) return;
  const filtro = $("#histFiltro").value;
  const ev = [];
  for (const c of d.conexiones) {
    if (filtro === "fallida" && c.estado !== "fallida") continue;
    if ((filtro === "IN" || filtro === "OUT") && c.direccion !== filtro) continue;
    if (c.estado === "fallida") ev.push({ t: c.hora_inicio, k: "bad", c });
    else {
      ev.push({ t: c.hora_inicio, k: "on", c });
      if (c.estado === "cerrada" && c.hora_fin) ev.push({ t: c.hora_fin, k: "off", c });
    }
  }
  ev.sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : a.k === "off" ? -1 : 1));
  if (!ev.length) {
    $("#histList").innerHTML = `<p class="empty">${d.conexiones.length && filtro ? LG("Nada con este filtro.", "Nothing matches this filter.")
      : LG("Aún no hay conexiones registradas en este periodo. Se anotan desde que se instaló esta versión.", "No connections recorded in this period yet. They are logged since this version was installed.")}</p>`;
    return;
  }
  const hoy = d.ahora.slice(0, 10);
  const ayer = new Date(Date.parse(hoy + "T12:00:00") - 86400000).toISOString().slice(0, 10);
  const dia = (f) => {
    if (f === hoy) return LG("Hoy", "Today");
    if (f === ayer) return LG("Ayer", "Yesterday");
    const x = new Date(f + "T12:00:00");
    return isNaN(x) ? f : `${LG(DIAS[x.getDay()], DIAS_EN[x.getDay()])} ${pad2(x.getDate())}/${pad2(x.getMonth() + 1)}`;
  };
  const dirTxt = (x) => (x === "IN" ? LG("↘ Entrante", "↘ Incoming") : x === "OUT" ? LG("↗ Saliente", "↗ Outgoing") : "");
  const modoTxt = (m) => (m ? LG(m[0].toUpperCase() + m.slice(1), { transceptor: "Transceiver", monitor: "Monitor", "monitor local": "Local monitor" }[m] || m) : "");
  let html = "", ultDia = "";
  for (const e of ev) {
    const c = e.c, f = e.t.slice(0, 10);
    if (f !== ultDia) { ultDia = f; html += `<div class="hday">${esc(dia(f))}</div>`; }
    // Un nodo AllStar con número se puede tocar: agregarlo a favoritos o conectarlo (histNodoMenu)
    const esNodo = /^\d{3,7}$/.test(c.remoto || "") && S.ses && S.ses.sistema === "asl";
    const esFav = esNodo && (((S.aslFavs || {})[S.ses.nodo]) || []).some((f) => f.nodo === c.remoto);
    const nom = `<b>${esc(c.remoto)}</b>${c.indicativo ? ` <span class="hcall">${esc(c.indicativo)}</span>` : ""}${esFav ? " ⭐" : ""}`;
    const quien = esNodo ? `<button type="button" class="hlink" data-hnodo="${esc(c.remoto)}" title="${esc(LG("Agregar a favoritos o conectar", "Add to favorites or connect"))}">${nom}</button>` : nom;
    const lugar = [c.descripcion, c.ubicacion].filter(Boolean).join(" · ");
    let tit, meta = [], extra = "";
    if (e.k === "bad") {
      tit = LG("No se pudo conectar", "Connection failed");
      meta = [dirTxt(c.direccion), c.ip && "IP " + c.ip,
        c.nota === "no respondió" ? LG("el nodo no respondió", "the node did not answer") : LG("no terminó de conectar", "did not finish connecting"),
        c.origen && LG("pedido desde ", "requested from ") + c.origen];
    } else if (e.k === "on") {
      tit = LG("Conectado", "Connected");
      meta = [dirTxt(c.direccion), modoTxt(c.modo), c.ip && "IP " + c.ip, c.origen && LG("desde ", "from ") + c.origen];
      if (c.estado === "activa") extra = `<span class="chip ok">${LG("Sigue conectado", "Still connected")} · <span data-hsecs="${c.duracion}">${fmtUp(c.duracion)}</span></span>`;
      else extra = `<span class="chip">${LG("Duró", "Lasted")} ${fmtUp(c.duracion)}</span>`;
    } else {
      tit = LG("Desconectado", "Disconnected");
      meta = [`${LG("estuvo conectado", "was connected for")} ${fmtUp(c.duracion)} (${c.hora_inicio.slice(11, 16)} → ${c.hora_fin.slice(11, 16)})`,
        c.cerro && LG("pedido desde ", "requested from ") + c.cerro,
        c.nota === "reconectó" && LG("se cayó y volvió a conectar", "dropped and reconnected"),
        c.aprox && LG("hora aproximada: HAMNA estaba detenido", "approximate time: HAMNA was stopped")];
    }
    html += `<div class="hev ${e.k}">
      <time>${esc(e.t.slice(11, 19))}</time><span class="hdot"></span>
      <div class="hbody"><div class="htit">${tit} · ${quien}${lugar ? ` <small>${esc(lugar)}</small>` : ""}</div>
        <div class="hmeta">${meta.filter(Boolean).map(esc).join(" · ")}</div></div>
      <div class="hext">${extra}</div></div>`;
  }
  $("#histList").innerHTML = html;
  S.histShown = Date.now();
}
setInterval(() => {
  if (!S.hist || document.hidden || S.tab !== "conexiones") return;
  const add = Math.floor((Date.now() - S.histShown) / 1000);
  $$("#histList [data-hsecs]").forEach((el) => (el.textContent = fmtUp(+el.dataset.hsecs + add)));
}, 1000);
/* Historial: tocar el nodo o el indicativo → agregarlo a favoritos (o quitarlo) y conectarlo */
$("#histList").addEventListener("click", (e) => {
  const b = e.target.closest("[data-hnodo]"); if (b) histNodoMenu(b.dataset.hnodo);
});
function histNodoMenu(n) {
  const c = ((S.hist || {}).conexiones || []).find((x) => x.remoto === n) || {};
  const info = { nodo: n, indicativo: c.indicativo || "", descripcion: c.descripcion || "", ubicacion: c.ubicacion || "" };
  const fav = (((S.aslFavs || {})[S.ses && S.ses.nodo]) || []).find((f) => f.nodo === n);
  const admin = isAdmin(), op = admin || (S.me && S.me.rol === "operador");
  const conectado = ((S.ses && S.ses.enlaces) || []).some((x) => x.nodo === n);
  const sel = $("#sesConnect") && $("#sesConnect").modo;
  const modoTxt = sel ? sel.options[sel.selectedIndex].text.toLowerCase() : "";
  const lugar = [info.descripcion, info.ubicacion].filter(Boolean).join(" · ");
  openModal(LG("Nodo ", "Node ") + n, `<div translate="no">
    <p style="margin-top:0"><b>${esc(n)}</b>${info.indicativo ? ` <span class="hcall">${esc(info.indicativo)}</span>` : ""}${lugar ? `<br><small class="muted">${esc(lugar)}</small>` : ""}</p>
    ${conectado ? `<p class="muted">● ${LG("Conectado ahora", "Connected now")}</p>` : ""}
    <div class="hm-acc">
      ${admin ? (fav ? `<button type="button" class="btn" data-hm="quitar">⭐ ${LG("En favoritos", "In favorites")} (${esc(fav.categoria || FAV_GENERAL)}) · ${LG("quitar", "remove")}</button>`
        : `<button type="button" class="btn primary" data-hm="fav">☆ ${LG("Agregar a favoritos", "Add to favorites")}</button>`) : ""}
      ${op && !conectado ? `<button type="button" class="btn" data-hm="con">🔗 ${LG("Conectar como", "Connect as")} ${esc(modoTxt)}</button>` : ""}
    </div>
    ${!admin ? `<p class="muted" style="font-size:.84rem">${LG("Solo el administrador agrega o quita favoritos.", "Only the administrator adds or removes favorites.")}</p>` : ""}
    <div class="modal-actions"><button type="button" class="btn" id="hmNo">${LG("Cerrar", "Close")}</button></div></div>`);
  $("#hmNo").onclick = closeModal;
  $("#modalBody").onclick = async (e) => {
    const b = e.target.closest("[data-hm]"); if (!b) return;
    $("#modalBody").onclick = null;
    closeModal();
    if (b.dataset.hm === "con") {
      try {
        await run(() => api("api/sesiones/conectar", { method: "POST", json: { destino: n, modo: sel ? sel.value : "transceptor", nodo: S.ses.nodo } }), LG("Conectando ", "Connecting ") + n);
        setTimeout(loadSesiones, 2500);
      } catch {}
      return;
    }
    const tmp = document.createElement("button");
    tmp.dataset.busfav = n;
    if (b.dataset.hm === "quitar") tmp.dataset.quitar = "1";
    busFavorito(tmp, info);
  };
}
$("#histDias").onchange = () => loadHist(true);
$("#histFiltro").onchange = () => renderHist();
$("#sesConnect").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, n = f.destino.value.trim();
  const b = $("button", f); busy(b, true, "Conectando…");
  try {
    await run(() => api("api/sesiones/conectar", { method: "POST", json: { destino: n, modo: f.modo.value, nodo: S.ses && S.ses.nodo } }), "Conectando " + n);
    f.destino.value = "";
    setTimeout(loadSesiones, 2500);
  } catch {} finally { busy(b, false); }
};

// Favoritos como mini tarjetas: el número grande a la izquierda y la descripción abajo.
// Con más de una categoría, arriba van pestañas (Todos + una por categoría); la elegida se recuerda.
const FAV_TODOS = "__todos__";
const FAV_COLORES = 6;                  // --g0 … --g5 en app.css
const catNom = (c) => (c === "Generales" ? LG("Generales", "General") : c);
/* [[categoría, favoritos]] en orden, sin categorías vacías; los sin categoría van en «Generales» */
function favGrupos(favs, cats) {
  const grupos = (cats || []).map((c) => [c, favs.filter((f) => f.categoria === c)]).filter(([, fs]) => fs.length);
  const sueltos = favs.filter((f) => !(cats || []).includes(f.categoria));
  if (sueltos.length) grupos.push(["Generales", sueltos]);
  return grupos;
}
/* Columna «Grupo» de los enlaces directos: la categoría de favoritos de cada nodo conectado */
function marcarGrupos(s) {
  if (!s || s.sistema !== "asl") return;
  const favs = (S.aslFavs || {})[s.nodo];
  if (!favs) return;
  const grupos = favGrupos(favs, (S.aslCats || {})[s.nodo] || []), de = {};
  grupos.forEach(([c, fs], i) => fs.forEach((f) => { de[f.nodo] = [c, i]; }));
  $$("#sesList [data-grp]").forEach((el) => {
    const g = de[el.dataset.grp];
    const html = !g ? `<span class="grp-none" title="${LG("No está en tus favoritos", "Not in your favorites")}">—</span>`
      : grupos.length < 2 ? `<span class="grp-chip" title="${LG("Está en tus favoritos", "It's in your favorites")}">⭐ ${LG("Favorito", "Favorite")}</span>`
      : `<span class="grp-chip" style="--gc:var(--g${g[1] % FAV_COLORES})" title="${LG("Grupo de favoritos", "Favorites group")}" translate="no"><i class="gdot"></i>${esc(catNom(g[0]))}</span>`;
    if (el.innerHTML !== html) el.innerHTML = html;
  });
}        // valor de la pestaña «Todos» (no choca con un nombre real)
function favTab(tipo, cats) {
  S.favTab = S.favTab || {};
  if (S.favTab[tipo] === undefined) { try { S.favTab[tipo] = localStorage.getItem("hamna.favtab." + tipo) || FAV_TODOS; } catch { S.favTab[tipo] = FAV_TODOS; } }
  return cats.includes(S.favTab[tipo]) ? S.favTab[tipo] : FAV_TODOS;
}
function favCards(favs, conectado, attr, titulo, editar, estado, cats) {
  const head = `<div class="fav-head"><span class="lbl">${titulo}</span>${editar && isAdmin() ? `<button type="button" class="btn sm ghost ro" data-favedit="${editar}">✏️ Editar</button>` : ""}</div>`;
  if (!favs.length) return head + `<p class="muted fav-empty">Todavía no hay favoritos.${editar && isAdmin() ? " Agrégalos con ✏️ Editar." : ""}</p>`;
  const tarjeta = (f) => {
    const on = conectado(f.nodo);
    return `<button type="button" class="favc ${on ? "on" : ""}" ${attr}="${esc(f.nodo)}" title="${on ? "Conectado" : "Conectar a " + esc(f.nodo)}">
      <span class="n"><span>${esc(f.nodo)}</span>${on ? '<span class="st">● Conectado</span>' : (estado && estado(f.nodo)) || '<span class="st">⭐</span>'}</span>
      <small>${esc(f.nombre || "Sin descripción")}</small></button>`;
  };
  const grupos = favGrupos(favs, cats);
  if (grupos.length < 2) return head + `<div class="fav-grid">${favs.map(tarjeta).join("")}</div>`;
  const tab = favTab(editar, grupos.map(([c]) => c));
  // Cada categoría con su color (por su lugar en la lista: no cambia al elegir otra pestaña)
  const color = (c) => "--gc:var(--g" + (grupos.findIndex(([x]) => x === c) % FAV_COLORES) + ")";
  const tabs = `<div class="fav-tabs" role="tablist" translate="no">` +
    [[FAV_TODOS, LG("Todos", "All"), favs.length]].concat(grupos.map(([c, fs]) => [c, catNom(c), fs.length])).map(([k, txt, n]) =>
      `<button type="button" role="tab" class="fav-tab ${k === tab ? "active" : ""}" aria-selected="${k === tab}" data-favtab="${editar}" data-cat="${esc(k)}"${k === FAV_TODOS ? "" : ` style="${color(k)}"`}>${k === FAV_TODOS ? "" : '<i class="gdot"></i>'}${esc(txt)}<span class="cnt">${n}</span></button>`).join("") + `</div>`;
  const conectados = (fs) => fs.filter((f) => conectado(f.nodo)).length;
  const grupo = ([c, fs]) => `<section class="fav-cat" style="${color(c)}"><div class="fav-cat-h" translate="no"><i class="gdot"></i><b>${esc(catNom(c))}</b>
      <span class="cnt">${fs.length}</span>${conectados(fs) ? `<span class="fav-cat-on">● ${conectados(fs)} ${LG("conectado" + (conectados(fs) > 1 ? "s" : ""), "connected")}</span>` : ""}</div>
      <div class="fav-grid">${fs.map(tarjeta).join("")}</div></section>`;
  const cuerpo = tab === FAV_TODOS ? grupos.map(grupo).join("") : grupo(grupos.find(([c]) => c === tab));
  return head + tabs + cuerpo;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-favtab]"); if (!b) return;
  const tipo = b.dataset.favtab;
  S.favTab = S.favTab || {}; S.favTab[tipo] = b.dataset.cat;
  try { localStorage.setItem("hamna.favtab." + tipo, b.dataset.cat); } catch {}
  if (tipo === "asl" && S.ses) renderAslFavs(S.ses); else if (S.ses) renderIrlpCtl(S.ses);
});

/* ── Control del nodo IRLP (lo que hacía IRLPvCON) ─────────────────────────── */
async function irlpInfo(force) {
  if (!S.irlp || force) { try { S.irlp = await api("api/irlp"); } catch { S.irlp = { favoritos: [] }; } }
  return S.irlp;
}
const irlpEn = (activo, nodo) => { const d = String(activo || "").replace(/\D/g, ""); return !!d && d.slice(-4) === nodo.slice(-4); };
function setHtml(el, html) { if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } }
async function renderIrlpCtl(s) {
  const info = await irlpInfo();
  $("#irlpEnd").classList.toggle("hidden", !s.activo);
  const favs = info.favoritos || [];
  setHtml($("#irlpFavs"), favCards(favs, (n) => irlpEn(s.activo, n), "data-irlpfav", "Favoritos", "irlp", null, info.categorias || []));
  const hab = s.habilitado !== false;
  const aux = info.aux ? [1, 2, 3].map((n) => `<span class="grp"><span class="lbl">AUX${n}</span>
      <button type="button" class="btn sm" data-irlpaux="${n}on">Encender</button><button type="button" class="btn sm" data-irlpaux="${n}off">Apagar</button></span>`).join("") : "";
  setHtml($("#irlpRow"), `
    <span class="grp"><span class="chip ${hab ? "ok" : "warn"}">${hab ? "✅ Habilitado" : "⛔ Deshabilitado"}</span>
      <button type="button" class="btn sm ${hab ? "danger-soft" : "primary"}" data-irlpacc="${hab ? "deshabilitar" : "habilitar"}">${hab ? "Deshabilitar" : "Habilitar"}</button></span>
    <span class="grp" title="IRLP se desconecta solo tras un rato sin actividad"><span class="lbl">Desconexión por inactividad</span>
      <span class="chip ${s.timeout ? "ok" : ""}">${s.timeout ? "Activada" : "Desactivada"}</span>
      <button type="button" class="btn sm" data-irlptout="${s.timeout ? "off" : "on"}">${s.timeout ? "Desactivar" : "Activar"}</button></span>${aux}`);
}
async function irlpHacer(accion, valor, msg) {
  await run(() => api("api/irlp/" + accion, { method: "POST", json: { valor } }), msg);
  setTimeout(loadSesiones, 1200);
}
async function irlpConectar(n) {
  await run(() => api("api/sesiones/conectar", { method: "POST", json: { destino: n } }), "Conectando a " + n);
  setTimeout(loadSesiones, 3000);
}
$("#irlpConnect").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, n = f.destino.value.trim(), b = $("button[type=submit]", f);
  const s = S.ses || {};
  if (s.activo && !(await confirmBox(`El nodo está conectado a ${s.activo}. ¿Conectar a ${n}?`, "Conectar", false))) return;
  busy(b, true, "Conectando…");
  try { await irlpConectar(n); f.destino.value = ""; } catch {} finally { busy(b, false); }
};
$("#irlpEnd").onclick = async () => {
  const s = S.ses || {};
  if (!(await confirmBox(`¿Desconectar de ${s.activo || "IRLP"}?`, "Desconectar"))) return;
  try {
    await run(() => api("api/sesiones/desconectar", { method: "POST", json: {} }), "Desconectando");
    setTimeout(loadSesiones, 2000);
  } catch {}
};
$("#irlpDtmf").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, c = f.codigo.value.trim().toUpperCase();
  if (!(await confirmBox(`¿Ejecutar el código DTMF ${c}? IRLP lo toma como si llegara por el radio.`, "Ejecutar", false))) return;
  try { await irlpHacer("dtmf", c, "Código " + c + " enviado"); f.codigo.value = ""; } catch {}
};
$("#irlpCtl").addEventListener("click", async (e) => {
  const fav = e.target.closest("[data-irlpfav]"), acc = e.target.closest("[data-irlpacc]");
  const tout = e.target.closest("[data-irlptout]"), aux = e.target.closest("[data-irlpaux]");
  try {
    if (fav) {
      const n = fav.dataset.irlpfav, s = S.ses || {};
      if (irlpEn(s.activo, n)) return toast(LG("Ya está conectado a ", "Already connected to ") + n);
      if (!(await confirmBox(s.activo ? `El nodo está conectado a ${s.activo}. ¿Conectar a ${n}?` : `¿Conectar a ${n}?`, "Conectar", false))) return;
      await irlpConectar(n);
    } else if (acc) {
      const a = acc.dataset.irlpacc;
      if (a === "deshabilitar" && !(await confirmBox("¿Deshabilitar el nodo? IRLP deja de aceptar conexiones y códigos DTMF del radio hasta que lo habilites.", "Deshabilitar"))) return;
      await irlpHacer(a, "", a === "habilitar" ? "Nodo habilitado" : "Nodo deshabilitado");
    } else if (tout) {
      const on = tout.dataset.irlptout === "on";
      await irlpHacer("timeout", tout.dataset.irlptout, on ? "Desconexión por inactividad activada" : "Desconexión por inactividad desactivada");
    } else if (aux) {
      const v = aux.dataset.irlpaux;
      await irlpHacer("aux", v, "AUX" + v[0] + (v.endsWith("on") ? " encendida" : " apagada"));
    }
  } catch {}
});
/* Editor de favoritos por categorías: una sección por categoría (nombre editable, ↑↓ para
   moverla, 🗑 para borrarla); en cada una sus nodos con el nombre editable, ↑↓ y arrastre
   (también entre categorías) y un selector para cambiarlo de categoría. Abajo se agrega
   (en ASL buscando en el directorio) a la categoría elegida. Nada se guarda hasta Guardar. */
const FAV_MAX = 120, FAV_MAX_CATS = 30, FAV_GENERAL = "Generales";
function favEditor(tipo) {
  const asl = tipo === "asl";
  const src = asl ? ((S.aslFavs || {})[S.ses.nodo] || []) : ((S.irlp && S.irlp.favoritos) || []);
  const C = ((asl ? (S.aslCats || {})[S.ses.nodo] : S.irlp && S.irlp.categorias) || []).slice();
  const L = src.map((f) => ({ nodo: f.nodo, nombre: f.nombre || "", categoria: f.categoria || FAV_GENERAL }));
  L.forEach((f) => { if (!C.includes(f.categoria)) C.push(f.categoria); });
  if (!C.length) C.push(FAV_GENERAL);
  const numOk = asl ? /^\d{3,7}$/ : /^\d{4,6}$/;
  let catAdd = C[0];
  openModal(asl ? LG("Favoritos de ASL", "ASL favorites") : LG("Favoritos de IRLP", "IRLP favorites"), `<form id="favForm" autocomplete="off">
    <p class="muted fe-help">${LG("Cada categoría es una pestaña en el Dashboard y un botón en el bot. Cambia los nombres ahí mismo, arrastra ⠿ (o usa ↑ ↓) para ordenar, y el selector o el arrastre para pasar un nodo a otra categoría.", "Each category is a tab in the Dashboard and a button in the bot. Edit names in place, drag ⠿ (or use ↑ ↓) to reorder, and use the selector or drag to move a node to another category.")}</p>
    <div class="fe-list" id="feList" translate="no"></div>
    <div class="fe-catbar"><button type="button" class="btn sm" id="feNewCat">＋ ${LG("Nueva categoría", "New category")}</button></div>
    <div class="fe-add">
      <div class="fe-add-row">
        <input id="feQ" placeholder="${asl ? LG("Agregar: indicativo, nodo o lugar…", "Add: callsign, node or place…") : LG("Nodo o reflector", "Node or reflector")}" maxlength="40" spellcheck="false" ${asl ? "" : 'inputmode="numeric"'}>
        ${asl ? "" : `<input id="feNom" placeholder="${LG("Descripción", "Description")}" maxlength="40">`}
        <label class="fe-en">${LG("en", "in")} <select id="feCatAdd" translate="no"></select></label>
        ${asl ? "" : `<button type="button" class="btn" id="feAddIrlp">＋ ${LG("Agregar", "Add")}</button>`}
      </div>
      <div class="fe-res" id="feRes" translate="no"></div>
    </div>
    <div class="modal-actions"><button type="button" class="btn" id="favNo">${LG("Cancelar", "Cancel")}</button><button class="btn primary">${LG("Guardar", "Save")}</button></div></form>`);
  const list = $("#feList"), res = $("#feRes");
  let feRes = [], feSeq = 0, feT = 0;
  const nombreDe = (r) => [r.indicativo, r.descripcion, r.ubicacion].filter(Boolean).join(" · ").slice(0, asl ? 60 : 40);
  const opciones = (sel) => C.map((c) => `<option value="${esc(c)}" ${c === sel ? "selected" : ""}>${esc(c)}</option>`).join("");

  function pintar(foco) {
    if (!C.includes(catAdd)) catAdd = C[0];
    list.innerHTML = C.map((c, ci) => {
      const filas = L.map((f, i) => [f, i]).filter(([f]) => f.categoria === c);
      const borrable = C.length > 1;
      return `<section class="fe-cat" data-ci="${ci}">
        <div class="fe-cat-h" data-ci="${ci}">
          <span class="fe-cat-ic">📁</span>
          <input class="fe-catnom" data-ci="${ci}" value="${esc(c)}" maxlength="40" aria-label="${LG("Nombre de la categoría", "Category name")}">
          <span class="muted fe-cnt">${filas.length}</span>
          <span class="fe-btns">
            <button type="button" class="btn sm ghost" data-fec="up" data-ci="${ci}" ${ci === 0 ? "disabled" : ""} title="${LG("Subir la categoría", "Move category up")}">↑</button>
            <button type="button" class="btn sm ghost" data-fec="down" data-ci="${ci}" ${ci === C.length - 1 ? "disabled" : ""} title="${LG("Bajar la categoría", "Move category down")}">↓</button>
            <button type="button" class="btn sm ghost fe-del" data-fec="del" data-ci="${ci}" ${borrable ? "" : "disabled"} title="${borrable ? LG("Borrar la categoría (sus nodos pasan a otra)", "Delete the category (its nodes move to another one)") : LG("Tiene que quedar al menos una categoría", "At least one category must remain")}">🗑</button>
          </span>
        </div>
        ${filas.length ? filas.map(([f, i], k) => `<div class="fe-row" draggable="true" data-i="${i}">
          <span class="fe-grip" title="${LG("Arrastra para moverlo (también a otra categoría)", "Drag to move it (also to another category)")}">⠿</span>
          <b class="fe-n">${esc(f.nodo)}</b>
          <input class="fe-nom" data-i="${i}" value="${esc(f.nombre)}" maxlength="${asl ? 60 : 40}" placeholder="${LG("Sin descripción", "No description")}">
          ${C.length > 1 ? `<select class="fe-catsel" data-i="${i}" title="${LG("Categoría", "Category")}">${opciones(f.categoria)}</select>` : ""}
          <span class="fe-btns">
            <button type="button" class="btn sm ghost" data-fe="up" data-i="${i}" ${k === 0 ? "disabled" : ""} title="${LG("Subir", "Move up")}">↑</button>
            <button type="button" class="btn sm ghost" data-fe="down" data-i="${i}" ${k === filas.length - 1 ? "disabled" : ""} title="${LG("Bajar", "Move down")}">↓</button>
            <button type="button" class="btn sm ghost fe-del" data-fe="del" data-i="${i}" title="${LG("Quitar", "Remove")}">🗑</button>
          </span></div>`).join("")
        : `<p class="muted fe-vacia" data-ci="${ci}">${LG("Vacía: agrega nodos abajo o arrástralos aquí.", "Empty: add nodes below or drag them here.")}</p>`}
      </section>`;
    }).join("");
    $("#feCatAdd").innerHTML = opciones(catAdd);
    if (asl) pintarRes();
    if (foco) { const el = $(foco, list); if (el) { el.focus(); if (el.select) el.select(); if (el.scrollIntoView) el.scrollIntoView({ block: "nearest" }); } }
  }
  function pintarRes() {
    const q = $("#feQ").value.trim(), ya = new Map(L.map((f) => [f.nodo, f.categoria]));
    let filas = feRes.slice(0, 8).map((r) => `<div class="fe-hit"><b>${esc(r.nodo)}</b><span>${esc(nombreDe(r))}</span>${ya.has(r.nodo)
      ? `<span class="muted fe-ya">⭐ ${esc(ya.get(r.nodo))}</span>`
      : `<button type="button" class="btn sm" data-feadd="${esc(r.nodo)}">＋ ${LG("Agregar", "Add")}</button>`}</div>`).join("");
    if (numOk.test(q) && !feRes.some((r) => r.nodo === q) && !ya.has(q))
      filas += `<div class="fe-hit"><b>${esc(q)}</b><span class="muted">${LG("No está en el directorio (EchoLink, privado o nuevo)", "Not in the directory (EchoLink, private or new)")}</span><button type="button" class="btn sm" data-feadd="${esc(q)}">＋ ${LG("Agregar", "Add")}</button></div>`;
    if (feRes.length > 8) filas += `<p class="muted fe-mas">${LG(`y ${feRes.length - 8} más; escribe más para afinar.`, `and ${feRes.length - 8} more; type more to narrow it down.`)}</p>`;
    res.innerHTML = filas;
  }
  // Índices (en L) de los nodos de una categoría, en orden
  const deCat = (c) => L.map((f, i) => (f.categoria === c ? i : -1)).filter((i) => i >= 0);
  // Pone el nodo i justo antes del nodo j (o al final de la categoría c si j < 0)
  function colocar(i, j, c) {
    const x = L[i], ref = j >= 0 ? L[j] : null;
    L.splice(i, 1);
    x.categoria = c;
    if (ref && ref !== x) L.splice(L.indexOf(ref), 0, x);
    else { const idx = deCat(c); L.splice(idx.length ? idx[idx.length - 1] + 1 : L.length, 0, x); }
  }
  list.oninput = (e) => {
    const t = e.target;
    if (t.classList.contains("fe-nom")) L[+t.dataset.i].nombre = t.value;
  };
  list.onchange = (e) => {
    const t = e.target;
    if (t.classList.contains("fe-catsel")) { const i = +t.dataset.i; colocar(i, -1, t.value); pintar(); }
    else if (t.classList.contains("fe-catnom")) {
      const ci = +t.dataset.ci, viejo = C[ci], nuevo = t.value.replace(/\s+/g, " ").trim().slice(0, 40);
      if (!nuevo) { toast(LG("La categoría necesita un nombre.", "The category needs a name."), true); t.value = viejo; return; }
      if (nuevo !== viejo && C.some((c, k) => k !== ci && c.toLowerCase() === nuevo.toLowerCase())) { toast(LG(`Ya hay una categoría «${nuevo}».`, `There's already a category “${nuevo}”.`), true); t.value = viejo; return; }
      C[ci] = nuevo; L.forEach((f) => { if (f.categoria === viejo) f.categoria = nuevo; });
      if (catAdd === viejo) catAdd = nuevo;
      pintar();
    }
  };
  list.onclick = (e) => {
    const b = e.target.closest("[data-fe],[data-fec]"); if (!b) return;
    if (b.dataset.fec) {
      const ci = +b.dataset.ci, c = C[ci];
      if (b.dataset.fec === "up" || b.dataset.fec === "down") {
        const cj = ci + (b.dataset.fec === "up" ? -1 : 1); if (cj < 0 || cj >= C.length) return;
        [C[ci], C[cj]] = [C[cj], C[ci]]; return pintar();
      }
      if (C.length < 2) return;
      const destino = c !== FAV_GENERAL && C.includes(FAV_GENERAL) ? FAV_GENERAL : (c !== FAV_GENERAL ? FAV_GENERAL : C.find((x) => x !== c));
      const n = deCat(c).length;
      C.splice(ci, 1);
      if (n) { if (!C.includes(destino)) C.push(destino); L.forEach((f) => { if (f.categoria === c) f.categoria = destino; }); }
      if (n) toast(LG(`${n === 1 ? "Su nodo pasó" : `Sus ${n} nodos pasaron`} a «${destino}».`, `${n === 1 ? "Its node moved" : `Its ${n} nodes moved`} to “${destino}”.`));
      return pintar();
    }
    const i = +b.dataset.i, c = L[i].categoria, idx = deCat(c), k = idx.indexOf(i);
    if (b.dataset.fe === "up" && k > 0) { [L[idx[k - 1]], L[i]] = [L[i], L[idx[k - 1]]]; pintar(); }
    else if (b.dataset.fe === "down" && k < idx.length - 1) { [L[idx[k + 1]], L[i]] = [L[i], L[idx[k + 1]]]; pintar(); }
    else if (b.dataset.fe === "del") { L.splice(i, 1); pintar(); }
  };
  // Arrastrar y soltar (computadora); en el celular quedan ↑ ↓ y el selector de categoría
  let desde = -1;
  const limpiar = () => $$(".over", list).forEach((x) => x.classList.remove("over"));
  list.ondragstart = (e) => {
    const r = e.target.closest && e.target.closest(".fe-row");
    if (!r || e.target.closest("input,select")) { e.preventDefault(); return; }
    desde = +r.dataset.i; r.classList.add("drag"); e.dataTransfer.effectAllowed = "move";
    try { e.dataTransfer.setData("text/plain", String(desde)); } catch {}
  };
  list.ondragover = (e) => {
    if (desde < 0) return; e.preventDefault();
    const t = e.target.closest(".fe-row, .fe-cat-h, .fe-vacia"); limpiar(); if (t) t.classList.add("over");
  };
  list.ondrop = (e) => {
    e.preventDefault(); limpiar();
    if (desde < 0) return;
    const r = e.target.closest(".fe-row"), h = e.target.closest(".fe-cat-h, .fe-vacia, .fe-cat");
    if (r) { const j = +r.dataset.i; if (j !== desde) colocar(desde, j, L[j].categoria); }
    else if (h) colocar(desde, -1, C[+h.dataset.ci]);
    desde = -1; pintar();
  };
  list.ondragend = () => { desde = -1; limpiar(); $$(".fe-row", list).forEach((x) => x.classList.remove("drag")); };
  list.onkeydown = (e) => { if (e.key === "Enter" && e.target.closest(".fe-nom, .fe-catnom")) { e.preventDefault(); e.target.blur(); } };

  $("#feNewCat").onclick = () => {
    if (C.length >= FAV_MAX_CATS) return toast(LG(`Máximo ${FAV_MAX_CATS} categorías.`, `${FAV_MAX_CATS} categories at most.`), true);
    let base = LG("Nueva categoría", "New category"), nom = base, k = 2;
    while (C.some((c) => c.toLowerCase() === nom.toLowerCase())) nom = base + " " + k++;
    C.push(nom); catAdd = nom;
    pintar(`.fe-catnom[data-ci="${C.length - 1}"]`);
  };
  $("#feCatAdd").onchange = (e) => { catAdd = e.target.value; };

  const agregar = (nodo, nombre) => {
    nodo = String(nodo).trim();
    if (!numOk.test(nodo)) { toast(asl ? LG("El número de nodo debe tener de 3 a 7 dígitos.", "The node number must have 3 to 7 digits.") : LG("El nodo o reflector debe tener de 4 a 6 dígitos.", "The node or reflector must have 4 to 6 digits."), true); return false; }
    const ya = L.find((f) => f.nodo === nodo);
    if (ya) { toast(LG(`El nodo ${nodo} ya está en «${ya.categoria}».`, `Node ${nodo} is already in “${ya.categoria}”.`), true); return false; }
    if (L.length >= FAV_MAX) { toast(LG(`Máximo ${FAV_MAX} favoritos.`, `${FAV_MAX} favorites at most.`), true); return false; }
    const c = C.includes(catAdd) ? catAdd : C[0];
    const idx = deCat(c);
    L.splice(idx.length ? idx[idx.length - 1] + 1 : L.length, 0, { nodo, nombre: String(nombre || "").slice(0, asl ? 60 : 40), categoria: c });
    pintar(`.fe-nom[data-i="${L.findIndex((f) => f.nodo === nodo)}"]`);
    return true;
  };

  if (asl) {
    $("#feQ").oninput = () => {
      clearTimeout(feT);
      feT = setTimeout(async () => {
        const q = $("#feQ").value.trim(), seq = ++feSeq;
        if (q.length < (/^\d+$/.test(q) ? 3 : 2)) { feRes = []; pintarRes(); return; }
        try { const r = await api("api/sesiones/buscar?q=" + encodeURIComponent(q)); if (seq === feSeq) { feRes = r.resultados || []; pintarRes(); } } catch {}
      }, 300);
    };
    res.onclick = (e) => {
      const b = e.target.closest("[data-feadd]"); if (!b) return;
      const n = b.dataset.feadd, r = feRes.find((x) => x.nodo === n);
      if (agregar(n, r ? nombreDe(r) : "")) $("#feQ").focus();
    };
  } else {
    const add = () => { if (agregar($("#feQ").value, $("#feNom").value.trim())) { $("#feQ").value = ""; $("#feNom").value = ""; $("#feQ").focus(); } };
    $("#feAddIrlp").onclick = add;
    $("#feNom").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  }
  $("#feQ").onkeydown = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (asl) { const b = $("[data-feadd]", res); if (b) b.click(); } else $("#feNom").focus();
  };
  pintar();
  $("#favNo").onclick = closeModal;
  $("#favForm").onsubmit = async (e) => {
    e.preventDefault();
    if (document.activeElement && document.activeElement.classList.contains("fe-catnom")) document.activeElement.blur();
    const lista = L.map((f) => ({ nodo: f.nodo, nombre: f.nombre.trim(), categoria: f.categoria }));
    try {
      const r = await run(() => api(asl ? "api/sesiones/favoritos" : "api/irlp/favoritos", { method: "PUT", json: { favoritos: lista, categorias: C } }), LG("Favoritos guardados", "Favorites saved"));
      if (asl) { S.aslFavs = { [S.ses.nodo]: r.favoritos }; S.aslCats = { [S.ses.nodo]: r.categorias }; }
      else { S.irlp.favoritos = r.favoritos; S.irlp.categorias = r.categorias; }
      closeModal();
      if (S.ses) renderSesiones();
      if (S.bus) renderBuscar();
    } catch {}
  };
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-favedit]"); if (b) favEditor(b.dataset.favedit); });
async function loadIrlpLog() {
  const pre = $("#irlpLog");
  try { const r = await api("api/irlp/bitacora?n=100"); pre.textContent = r.lineas.slice().reverse().join("\n") || "(vacía)"; }
  catch (e) { pre.textContent = e.message; }
}
$("#irlpLogWrap").addEventListener("toggle", (e) => { if (e.target.open) loadIrlpLog(); });
$("#irlpLogReload").onclick = loadIrlpLog;

/* Favoritos de ASL en el Dashboard: los mismos que ofrece el bot (la primera vez, los de AllScan) */
async function aslFavsLoad(nodo, force) {
  S.aslFavs = S.aslFavs || {}; S.aslCats = S.aslCats || {};
  if (!S.aslFavs[nodo] || force) {
    try {
      const r = await api("api/sesiones/favoritos?nodo=" + encodeURIComponent(nodo));
      S.aslFavs[nodo] = r.favoritos || []; S.aslCats[nodo] = r.categorias || [];
    } catch { S.aslFavs[nodo] = S.aslFavs[nodo] || []; S.aslCats[nodo] = S.aslCats[nodo] || []; }
  }
  return S.aslFavs[nodo];
}
async function renderAslFavs(s) {
  const box = $("#aslFavs");
  const favs = s.sistema === "asl" ? await aslFavsLoad(s.nodo) : [];
  box.classList.toggle("hidden", s.sistema !== "asl" || (!favs.length && !isAdmin()));
  const con = new Set((s.enlaces || []).map((e) => e.nodo));
  setHtml(box, favCards(favs, (n) => con.has(n), "data-aslfav", "Favoritos", "asl", presChip, (S.aslCats || {})[s.nodo] || []));
  marcarGrupos(s);
  presenciaCargar(favs.map((f) => f.nodo).filter((n) => !con.has(n) && n !== s.nodo));
  $("#sesAll").classList.toggle("hidden", !(s.enlaces || []).length);
}
$("#aslFavs").onclick = async (e) => {
  const b = e.target.closest("[data-aslfav]"); if (!b) return;
  const n = b.dataset.aslfav, sel = $("#sesConnect").modo, modo = sel.value;
  const modoTxt = sel.options[sel.selectedIndex].text.toLowerCase();
  const ya = (S.ses.enlaces || []).some((x) => x.nodo === n);
  if (!(await confirmBox(ya ? `El nodo ${n} ya está conectado. ¿Cambiarlo a ${modoTxt}?` : `¿Conectar el nodo ${n} como ${modoTxt}?`, "Conectar", false))) return;
  try {
    await run(() => api("api/sesiones/conectar", { method: "POST", json: { destino: n, modo, nodo: S.ses.nodo } }), "Conectando " + n);
    setTimeout(loadSesiones, 2500);
  } catch {}
};
/* Buscar nodos en el directorio de AllStar (astdb.txt del propio nodo) */
let busTimer = 0, busSeq = 0;
$("#busQ").oninput = () => { clearTimeout(busTimer); busTimer = setTimeout(buscarNodos, 350); };
$("#busForm").onsubmit = (e) => { e.preventDefault(); clearTimeout(busTimer); buscarNodos(); };
async function buscarNodos() {
  const q = $("#busQ").value.trim();
  const seq = ++busSeq;
  if (q.length < (/^\d+$/.test(q) ? 3 : 2)) {
    S.bus = null; $("#busList").innerHTML = "";
    $("#busInfo").textContent = q ? LG("Escribe al menos 2 letras o 3 dígitos.", "Type at least 2 letters or 3 digits.")
      : LG("Busca en el directorio de AllStar: el indicativo o el número de nodo por cómo empiezan; con 3 letras o más también por descripción o lugar.",
           "Searches the AllStar directory: callsign or node number by how they start; with 3 letters or more also by description or location.");
    return;
  }
  $("#busInfo").textContent = LG("Buscando…", "Searching…");
  try {
    const r = await api("api/sesiones/buscar?q=" + encodeURIComponent(q));
    if (seq !== busSeq) return;             // llegó tarde: ya se escribió otra cosa
    S.bus = { q, ...r };
    renderBuscar();
  } catch (e) {
    if (seq === busSeq) $("#busInfo").textContent = LG("No se pudo buscar: ", "Search failed: ") + (e.message || e);
  }
}
function renderBuscar() {
  const b = S.bus; if (!b) return;
  const info = $("#busInfo"), box = $("#busList");
  if (!b.directorio) {
    info.textContent = LG("Este nodo no tiene el directorio de AllStar (astdb.txt); no hay dónde buscar.", "This node has no AllStar directory (astdb.txt); nothing to search.");
    box.innerHTML = ""; return;
  }
  const n = b.resultados.length;
  info.textContent = !n ? LG(`Sin resultados para “${b.q}”.`, `No results for “${b.q}”.`)
    : b.total > n ? LG(`${b.total} nodos; se muestran los primeros ${n}. Escribe más para afinar.`, `${b.total} nodes; showing the first ${n}. Type more to narrow it down.`)
    : LG(`${n} ${n === 1 ? "nodo" : "nodos"}`, `${n} ${n === 1 ? "node" : "nodes"}`);
  const con = new Set(((S.ses && S.ses.enlaces) || []).map((e) => e.nodo));
  const local = S.ses && S.ses.nodo;
  const Q = b.q.toUpperCase();
  const hl = (txt, pref) => {        // resalta lo que coincide
    const t = String(txt || ""), i = pref ? (t.toUpperCase().startsWith(Q) ? 0 : -1) : t.toUpperCase().indexOf(Q);
    return i < 0 || Q.length < 1 ? esc(t) : esc(t.slice(0, i)) + "<mark>" + esc(t.slice(i, i + Q.length)) + "</mark>" + esc(t.slice(i + Q.length));
  };
  const txtHl = Q.length >= 3;
  setHtml(box, !n ? "" : `<div class="bus-rows" translate="no">` + b.resultados.map((r) => {
    const on = con.has(r.nodo), yo = r.nodo === local;
    return `<div class="bus-row ${on ? "on" : ""}">
      <span class="n">${hl(r.nodo, true)}</span>
      <span class="c">${hl(r.indicativo, true)}</span>
      <span class="d">${txtHl ? hl(r.descripcion) : esc(r.descripcion)}${r.ubicacion ? `<small>${txtHl ? hl(r.ubicacion) : esc(r.ubicacion)}</small>` : ""}</span>
      <span class="acc">${yo ? `<span class="st">${LG("Este nodo", "This node")}</span>`
        : `${on ? `<span class="st">● ${LG("Conectado", "Connected")}</span>` : presChip(r.nodo)}<button type="button" class="btn sm" data-buscon="${esc(r.nodo)}">${on ? LG("Cambiar modo", "Change mode") : LG("Conectar", "Connect")}</button>`}${favBtn(r)}</span>
    </div>`;
  }).join("") + `</div>`);
  presenciaCargar(b.resultados.map((r) => r.nodo).filter((n) => n !== local && !con.has(n)));
}

/* ¿En línea? responde (verde) / registrado pero no contesta (amarillo) / fuera (gris).
   El servidor lo averigua (DNS de AllStar + POKE de IAX) y lo guarda unos minutos. */
const PRES_TTL = 120000;
S.pres = S.pres || {}; var presPend = presPend || new Set(), presTimer = presTimer || 0;
function presChip(n) {
  const p = S.pres[n];
  if (!p || !p.estado) return p && p.cargando ? `<span class="pres wait" title="${LG("Revisando si está en línea…", "Checking whether it's online…")}">···</span>` : "";
  if (p.estado === "responde") return `<span class="pres ok" title="${LG(`Registrado en AllStar y responde (${p.ms} ms): se le puede conectar.`, `Registered with AllStar and answering (${p.ms} ms): it can be connected.`)}">● ${LG("En línea", "Online")}</span>`;
  if (p.estado === "registrado") return `<span class="pres warn" title="${LG("Está prendido y registrado en AllStar, pero no contesta conexiones de fuera (casi siempre falta reenviar el puerto UDP " + (p.puerto || 4569) + " en su router). Él sí puede conectarse a ti.", "It's on and registered with AllStar, but doesn't answer incoming connections (usually UDP port " + (p.puerto || 4569) + " isn't forwarded on its router). It can still connect to you.")}">● ${LG("Sin resp.", "No reply")}</span>`;
  return `<span class="pres off" title="${LG("No está registrado en AllStar: apagado o sin internet.", "Not registered with AllStar: off or without internet.")}">○ ${LG("Apagado", "Offline")}</span>`;
}
function presenciaCargar(nodos) {
  const ahora = Date.now();
  nodos.forEach((n) => {
    const p = S.pres[n];
    if (/^\d{4,7}$/.test(n) && (!p || (!p.cargando && ahora - p.t > PRES_TTL))) presPend.add(n);
  });
  if (presPend.size && !presTimer) presTimer = setTimeout(presenciaPedir, 150);
}
async function presenciaPedir() {
  presTimer = 0;
  const lote = [...presPend].slice(0, 200);
  lote.forEach((n) => { presPend.delete(n); S.pres[n] = { ...(S.pres[n] || {}), cargando: true }; });
  if (!lote.length) return;
  presPintar();
  let r = {};
  try { r = (await api("api/sesiones/presencia?nodos=" + lote.join(","))).estados || {}; } catch {}
  const t = Date.now();
  lote.forEach((n) => { S.pres[n] = { ...(r[n] || { estado: "" }), t, cargando: false }; });
  presPintar();
  if (presPend.size) presTimer = setTimeout(presenciaPedir, 50);
}
function presPintar() {
  if (S.bus && !$("#aslBuscar").classList.contains("hidden")) renderBuscar();
  if (S.ses && S.ses.sistema === "asl") renderAslFavs(S.ses);
}
/* ☆ Agregar a favoritos desde el buscador (solo admin: la lista es la misma del bot).
   Pregunta en qué categoría (o crea una nueva ahí mismo). */
function favBtn(r) {
  if (!isAdmin()) return "";
  const favs = ((S.aslFavs || {})[S.ses && S.ses.nodo]) || [];
  const ya = favs.find((f) => f.nodo === r.nodo);
  return ya ? `<button type="button" class="btn sm fav-on" data-busfav="${esc(r.nodo)}" data-quitar="1" title="${LG(`Está en favoritos (${ya.categoria || "Generales"}). Clic para quitarlo.`, `In favorites (${ya.categoria || "Generales"}). Click to remove it.`)}">⭐ ${LG("En favoritos", "In favorites")}</button>`
    : `<button type="button" class="btn sm" data-busfav="${esc(r.nodo)}" title="${LG("Agregarlo a los favoritos del Dashboard y del bot", "Add it to the Dashboard and bot favorites")}">☆ ${LG("Agregar a favoritos", "Add to favorites")}</button>`;
}
function elegirCategoria(n, cats) {
  return new Promise((ok) => {
    openModal(LG(`Agregar ${n} a favoritos`, `Add ${n} to favorites`), `<form id="ecForm" autocomplete="off">
      <p class="muted" style="margin-top:0">${LG("¿En qué categoría?", "Which category?")}</p>
      <div class="ec-cats" translate="no">${cats.map((c, i) => `<button type="button" class="btn ec-cat" data-ec="${i}">📁 ${esc(c)}</button>`).join("")}</div>
      <div class="ec-new"><input id="ecNueva" maxlength="40" placeholder="${LG("O una nueva, p. ej. Nodos XE", "Or a new one, e.g. XE nodes")}">
        <button class="btn primary" id="ecCrear">＋ ${LG("Crear y agregar", "Create and add")}</button></div>
      <div class="modal-actions"><button type="button" class="btn" id="ecNo">${LG("Cancelar", "Cancel")}</button></div></form>`);
    $("#ecNo").onclick = () => { closeModal(); ok(null); };
    $(".ec-cats").onclick = (e) => { const b = e.target.closest("[data-ec]"); if (b) { closeModal(); ok(cats[+b.dataset.ec]); } };
    $("#ecForm").onsubmit = (e) => {
      e.preventDefault();
      const v = $("#ecNueva").value.replace(/\s+/g, " ").trim().slice(0, 40);
      if (!v) return toast(LG("Escribe el nombre de la categoría nueva o elige una de arriba.", "Type the new category's name or pick one above."), true);
      closeModal(); ok(cats.find((c) => c.toLowerCase() === v.toLowerCase()) || v);
    };
    setTimeout(() => { const b = $(".ec-cat"); if (b) b.focus(); }, 40);
  });
}
async function busFavorito(b, info) {
  const n = b.dataset.busfav, quitar = !!b.dataset.quitar;
  const r = info || ((S.bus && S.bus.resultados) || []).find((x) => x.nodo === n) || { nodo: n };
  // Se lee la lista del servidor justo antes, por si alguien la cambió en otra pestaña o el bot
  let favs, cats;
  try { const d = await api("api/sesiones/favoritos?nodo=" + encodeURIComponent(S.ses.nodo)); favs = d.favoritos || []; cats = d.categorias || []; }
  catch { return; }
  const guardarLocal = (f, c) => {
    S.aslFavs = { [S.ses.nodo]: f }; S.aslCats = { [S.ses.nodo]: c };
    if (S.bus) renderBuscar();
    renderAslFavs(S.ses);
    if (S.hist) renderHist();                       // la ⭐ del historial
  };
  if (quitar) {
    if (!(await confirmBox(LG(`¿Quitar el nodo ${n} de favoritos?`, `Remove node ${n} from favorites?`), LG("Quitar", "Remove")))) return;
    favs = favs.filter((f) => f.nodo !== n);
  } else {
    if (favs.some((f) => f.nodo === n)) return guardarLocal(favs, cats);
    if (favs.length >= FAV_MAX) { toast(LG(`Ya hay ${FAV_MAX} favoritos, que es el máximo. Quita alguno con ✏️ Editar.`, `There are already ${FAV_MAX} favorites (the maximum). Remove one with ✏️ Edit.`), true); return; }
    const cat = await elegirCategoria(n, cats.length ? cats : [FAV_GENERAL]);
    if (!cat) return;
    if (!cats.includes(cat)) {
      if (cats.length >= FAV_MAX_CATS) { toast(LG(`Máximo ${FAV_MAX_CATS} categorías.`, `${FAV_MAX_CATS} categories at most.`), true); return; }
      cats = cats.concat([cat]);
    }
    const nombre = [r.indicativo, r.descripcion, r.ubicacion].filter(Boolean).join(" · ").slice(0, 60);
    favs = favs.concat([{ nodo: n, nombre, categoria: cat }]);
    b = $(`[data-busfav="${n}"]`) || b;
  }
  busy(b, true, "…");
  try {
    const res = await run(() => api("api/sesiones/favoritos", { method: "PUT", json: { favoritos: favs, categorias: cats } }),
      quitar ? LG(`Nodo ${n} quitado de favoritos`, `Node ${n} removed from favorites`)
        : LG(`Nodo ${n} agregado a «${favs[favs.length - 1].categoria}»`, `Node ${n} added to “${favs[favs.length - 1].categoria}”`));
    guardarLocal(res.favoritos, res.categorias);
  } catch {} finally { busy(b, false); }
}
$("#busList").onclick = async (e) => {
  const fb = e.target.closest("[data-busfav]"); if (fb) return busFavorito(fb);
  const b = e.target.closest("[data-buscon]"); if (!b) return;
  const n = b.dataset.buscon, sel = $("#sesConnect").modo, modo = sel.value;
  const modoTxt = sel.options[sel.selectedIndex].text.toLowerCase();
  const ya = (S.ses.enlaces || []).some((x) => x.nodo === n);
  if (!(await confirmBox(ya ? LG(`El nodo ${n} ya está conectado. ¿Cambiarlo a ${modoTxt}?`, `Node ${n} is already connected. Change it to ${modoTxt}?`)
    : LG(`¿Conectar el nodo ${n} como ${modoTxt}?`, `Connect node ${n} as ${modoTxt}?`), LG("Conectar", "Connect"), false))) return;
  try {
    await run(() => api("api/sesiones/conectar", { method: "POST", json: { destino: n, modo, nodo: S.ses.nodo } }), "Conectando " + n);
    setTimeout(loadSesiones, 2500);
  } catch {}
};
$("#sesAll").onclick = async () => {
  const n = (S.ses.enlaces || []).length;
  if (!(await confirmBox(`¿Desconectar los ${n} enlaces del nodo ${S.ses.nodo}? También se sueltan los permanentes.`, "Desconectar todos"))) return;
  try {
    await run(() => api("api/sesiones/desconectar", { method: "POST", json: { nodo: S.ses.nodo } }), "Desconectando todos");
    setTimeout(loadSesiones, 3000);
  } catch {}
};

/* IRLPvCON: el admin lo apaga o enciende desde Ajustes → Sistema */
async function loadVcon(be) {
  const box = $("#vconBox");
  if (be !== "irlp") { box.classList.add("hidden"); return; }
  let st;
  try { st = await api("api/irlp/vcon"); } catch { box.classList.add("hidden"); return; }
  box.classList.toggle("hidden", !st.instalado);
  if (!st.instalado) return;
  box.innerHTML = `<div class="upd-head"><div><b>IRLPvCON</b> <span class="chip ${st.encendido ? "warn" : "ok"}">${st.encendido ? "Encendido" : "Apagado"}</span>
      <div class="muted" style="font-size:.84rem">La consola web vieja de IRLP (/irlpvcon/). Su contraseña viaja sin cifrar y no tiene límite de intentos; el Dashboard de HAMNA hace lo mismo con tus usuarios. Al apagarla, Apache deja de servirla; al encenderla vuelve exactamente como estaba.</div></div>
    <button type="button" class="btn sm ${st.encendido ? "danger-soft" : ""}" id="btnVcon" data-on="${st.encendido ? 0 : 1}">${st.encendido ? "Apagar IRLPvCON" : "Encender IRLPvCON"}</button></div>`;
  $("#btnVcon").onclick = async (e) => {
    const encender = e.target.dataset.on === "1";
    if (!encender && !(await confirmBox("¿Apagar IRLPvCON? Nadie podrá abrir /irlpvcon/ hasta que lo vuelvas a encender aquí.", "Apagar"))) return;
    try { await run(() => api("api/irlp/vcon", { method: "POST", json: { encender } }), encender ? "IRLPvCON encendido" : "IRLPvCON apagado"); } catch {}
    loadVcon(be);
  };
}


/* ── Usuarios, roles y sesiones ─────────────────────────────────────────────── */
const ROL_TXT = { admin: "Administrador", operador: "Operador", lectura: "Solo lectura", colaborador: "Colaborador" };
const isAdmin = () => S.me && S.me.rol === "admin";
const initials = (u) => ((u.nombre || u.usuario || "?").trim().split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w))
  .map((w) => w[0]).join("").slice(0, 2) || "?").toUpperCase();
function applyRole() {
  const u = S.me || {};
  document.body.classList.remove("rol-admin", "rol-operador", "rol-lectura", "rol-colaborador");
  if (u.rol) document.body.classList.add("rol-" + u.rol);
  $("#userAvatar").innerHTML = avatarInner(u);
  // Ajustes es del nodo: solo el admin. Lo personal está en «Mi perfil».
  $('#tabs [data-tab="ajustes"]').classList.toggle("hidden", u.rol !== "admin");
  $("#userName").textContent = u.nombre || u.usuario || "";
  $("#userRole").textContent = (u.usuario ? u.usuario + " · " : "") + (ROL_TXT[u.rol] || "");
}
async function logoutNow() {
  liveStop();
  await api("api/logout", { method: "POST" }).catch(() => {});
  S.me = null; showLogin();
}
$("#btnSideLogout").onclick = logoutNow;

function uaShort(ua) {
  ua = ua || "";
  const b = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /curl|python/i.test(ua) ? "Programa" : "Navegador";
  const o = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Windows/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return o ? `${b} en ${o}` : b;
}
function ago(ts) {
  const s = Math.max(0, Math.round((Date.now() + (S.skew || 0)) / 1000 - ts));
  if (s < 90) return "ahora";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return `hace ${Math.round(s / 86400)} d`;
}
function sessionRows(list, mine, showUser) {
  if (!list.length) return '<p class="muted">No hay sesiones abiertas.</p>';
  return list.map((s) => `<div class="srow">
      <div class="sico"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg></div>
      <div class="sinfo"><b>${esc(uaShort(s.agente))}</b>${s.id === mine ? ' <span class="chip ok">Esta sesión</span>' : ""}
        <small>${showUser ? `<b>${esc(s.nombre || s.usuario)}</b> (${esc(s.usuario)}) · ` : ""}${esc(s.ip || "IP desconocida")} · activa ${ago(s.ultima)} · entró ${ago(s.creada)}</small></div>
      ${s.id === mine ? "" : `<button type="button" class="btn icon ghost ses-out" data-close-ses="${s.id}" title="Cerrar la sesión en ese equipo" aria-label="Cerrar la sesión en ese equipo"><svg viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/></svg></button>`}
    </div>`).join("");
}
$("#meLang").onchange = async (e) => {
  const l = e.target.value;
  try { await api("api/mi-idioma", { method: "PUT", json: { idioma: l } }); window.hamnaSetLang(l); }
  catch (err) { toast(err.message, true); }
};
async function loadMyAccount() {
  const u = S.me || {};
  $("#meLang").value = window.HAMNA_LANG;
  $("#meAvatar").innerHTML = avatarInner(u);
  $("#btnFotoDel").classList.toggle("hidden", !u.foto);
  $("#meName").textContent = u.nombre || u.usuario || "";
  $("#meNombre").value = u.nombre || "";
  $("#meRole").textContent = `${u.usuario || ""} · ${ROL_TXT[u.rol] || ""}`;
  try {
    const r = await api("api/mis-sesiones");
    $("#mySessions").innerHTML = sessionRows(r.sesiones, r.mi_sesion, false);
    loadMiTelegram();
    // «Cerrar las demás» solo vale la pena con 2 o más sesiones en otros equipos
    $("#btnCloseOthers").classList.toggle("hidden", r.sesiones.filter((s) => s.id !== r.mi_sesion).length < 2);
  } catch (e) { $("#mySessions").innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}
const ROL_AYUDA = {
  admin: "Todo, incluidos usuarios, ajustes y respaldos.",
  operador: "Programa, transmite y edita eventos y secciones.",
  lectura: "Solo ve; no puede cambiar nada.",
  colaborador: "Solo entra a «Mis secciones» y sube el audio de las secciones que le asignes. Te llega un aviso por Telegram cada vez.",
};
async function loadUsers() {
  let r;
  try { r = await api("api/usuarios"); } catch (e) { $("#userList").innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  S.users = r.usuarios;
  if (r.usuarios.some((u) => u.rol === "colaborador") && !(S.secciones || []).length) { try { S.secciones = await api("api/secciones"); } catch {} }
  const secNom = (id) => ((S.secciones || []).find((s) => s.id === id) || {}).nombre || "#" + id;
  $("#userList").innerHTML = r.usuarios.map((u) => `<div class="urow ${u.activo ? "" : "off"}">
      <div class="avatar">${avatarInner(u)}</div>
      <div class="uinfo"><b>${esc(u.nombre || u.usuario)}</b>${u.id === r.yo ? ' <span class="chip ok">Tú</span>' : ""}
        <small>${esc(u.usuario)} · ${u.ultimo_acceso ? "último acceso " + esc(u.ultimo_acceso.slice(0, 16)) : "nunca ha entrado"}${u.sesiones ? ` · ${u.sesiones} sesión${u.sesiones > 1 ? "es" : ""} abierta${u.sesiones > 1 ? "s" : ""}` : ""}</small>
        ${u.rol === "colaborador" ? `<small>📤 ${u.secciones.length ? u.secciones.map((i) => esc(secNom(i))).join(", ") : "Sin secciones asignadas"}</small>` : ""}
        ${tgLinea(u)}</div>
      <span class="chip rol-${u.rol}">${esc(u.rol_nombre)}</span>
      ${u.activo ? "" : '<span class="chip warn">Desactivado</span>'}
      <div class="mini"><button type="button" class="btn" data-uedit="${u.id}" title="Editar">✎</button>
        ${u.id === r.yo ? "" : `<button type="button" class="btn" data-udel="${u.id}" title="Borrar">🗑</button>`}</div>
    </div>`).join("");
  $("#allSessions").innerHTML = sessionRows(r.sesiones, r.mi_sesion, true);
  const lk = r.bloqueos || [];
  $("#lockBox").classList.toggle("hidden", !lk.length);
  $("#lockBox").innerHTML = lk.length ? `<div class="tl-warn row gap wrap" style="justify-content:space-between;margin-top:14px">
      <span>🔒 Bloqueados por intentos fallidos: ${lk.map((l) => esc(l.clave.replace("|", " desde ")) + ` (${Math.ceil(l.segundos / 60)} min)`).join(", ")}</span>
      <button type="button" class="btn sm" id="btnUnlock">Desbloquear</button></div>` : "";
}
/* Telegram de cada usuario: con quién está vinculado y cuándo usó el bot por última vez */
const tgUso = (u) => u.tg_ultimo ? `<span>usó el bot ${esc(ago(u.tg_ultimo))}</span>` : `<span>vinculado, sin usar</span>`;
function tgLinea(u) {
  if (!u.tg) return `<small class="muted tg-line"><span>Sin Telegram</span></small>`;
  return `<small class="tg-line" title="${u.tg_desde ? "Vinculado el " + esc(fmtTs(u.tg_desde)) : ""}"><span>📲 ${esc(u.tg_nombre || "Telegram")}</span> · ${tgUso(u)}</small>`;
}
function userForm(u) {
  const isNew = !u;
  u = u || { usuario: "", nombre: "", rol: "operador", activo: 1 };
  openModal(isNew ? "Nuevo usuario" : "Editar usuario", `<form id="ufForm" autocomplete="off">
      <div class="grid2">
        <label>Usuario<input name="usuario" value="${esc(u.usuario)}" ${isNew ? "required" : "disabled"} pattern="[A-Za-z0-9._\\-]{2,32}" autocapitalize="off" spellcheck="false">
          <small>Para entrar. Letras, números, punto o guion.</small></label>
        <label>Nombre<input name="nombre" value="${esc(u.nombre || "")}" placeholder="Pedro · XE2ABC"></label>
      </div>
      <label>Rol<select name="rol">${Object.entries(ROL_TXT).map(([k, v]) => `<option value="${k}" ${u.rol === k ? "selected" : ""}>${v}</option>`).join("")}</select>
        <small id="ufRolHelp"></small></label>
      <div id="ufSecs" class="hidden"><b>Secciones que puede actualizar</b>
        <div class="pick" id="ufSecList"><p class="muted">Cargando…</p></div></div>
      <label>${isNew ? "Contraseña" : "Contraseña nueva"}<input name="password" type="password" autocomplete="new-password" minlength="8" ${isNew ? "required" : ""} placeholder="${isNew ? "" : "Déjala vacía para no cambiarla"}">
        <small>Al menos 8 caracteres.${isNew ? "" : " Si la cambias, se cierran sus sesiones."}</small></label>
      ${isNew ? "" : `<label class="check"><input type="checkbox" name="activo" ${u.activo ? "checked" : ""}> Activo (si lo desactivas, sale de inmediato y no puede entrar)</label>`}
      ${!isNew && u.tg ? `<div class="row gap wrap tg-box" style="justify-content:space-between;align-items:center;margin:10px 0">
          <span><b>📲 Telegram:</b> <span>${esc(u.tg_nombre || "vinculado")}</span> · ${tgUso(u)}${u.tg_desde ? ` · <span>vinculado el ${esc(fmtTs(u.tg_desde))}</span>` : ""}</span>
          <button type="button" class="btn sm" id="ufTgOff">Desvincular Telegram</button></div>` : ""}
      <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Cancelar</button>
        <button class="btn primary">${isNew ? "Crear usuario" : "Guardar"}</button></div>
    </form>`);
  const uf = $("#ufForm");
  const rolUi = () => {
    $("#ufRolHelp").textContent = ROL_AYUDA[uf.rol.value] || "";
    $("#ufSecs").classList.toggle("hidden", uf.rol.value !== "colaborador");
  };
  uf.rol.onchange = rolUi; rolUi();
  const tgOff = $("#ufTgOff");
  if (tgOff) tgOff.onclick = async () => {
    if (!(await confirmBox(`¿Desvincular el Telegram de «${u.usuario}»? El bot deja de reconocerlo hasta que lo vuelva a vincular desde Mi perfil.`, "Desvincular"))) return;
    try { await run(() => api("api/usuarios/" + u.id, { method: "PUT", json: { desvincular_tg: true } }), "Telegram desvinculado"); closeModal(); loadUsers(); } catch {}
  };
  (async () => {
    try { S.secciones = await api("api/secciones"); } catch (err) { $("#ufSecList").textContent = err.message; return; }
    const mine = new Set(u.secciones || []);
    $("#ufSecList").innerHTML = S.secciones.length ? S.secciones.map((s) => `<label><input type="checkbox" value="${s.id}" ${mine.has(s.id) ? "checked" : ""}>
      <span class="chip ${s.tipo}">${s.tipo}</span> ${esc(s.nombre)}</label>`).join("") : `<p class="muted">Todavía no hay secciones.</p>`;
  })();
  $("#ufForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, body = { nombre: f.nombre.value, rol: f.rol.value };
    if (f.rol.value === "colaborador" && $("#ufSecList input")) body.secciones = $$("#ufSecList input:checked").map((c) => +c.value);
    if (f.password.value) body.password = f.password.value;
    try {
      if (isNew) { body.usuario = f.usuario.value.trim(); await api("api/usuarios", { method: "POST", json: body }); }
      else { body.activo = f.activo.checked; await api("api/usuarios/" + u.id, { method: "PUT", json: body }); }
      closeModal(); toast(isNew ? "Usuario creado" : "Usuario guardado"); loadUsers();
    } catch (err) { toast(err.message, true); }
  };
}
/* ── Ajustes → Celulares (usuarios IAX) ──────────────────────────────────── */
const MOV_TIPO = {
  radio: ["Radio", "Radio", "QSO One, DVSwitch Mobile, iaxRpt", "con botón de PTT", "with a PTT button"],
  telefono: ["Teléfono", "Phone", "Zoiper, DVSwitch Mobile", "modo teléfono; aparece como INDICATIVO-P", "phone mode; shows up as CALLSIGN-P"],
};
const MOV_CTX = { radio: "iaxrpt", telefono: "iax-client" };
const movHost = () => (S.mov && S.mov.host) || location.hostname;
async function loadMoviles() {
  try { S.mov = await api("api/moviles"); } catch (e) { $("#movBox").innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  renderMoviles();
}
function renderMoviles() {
  const st = S.mov, box = $("#movBox");
  if (!st.disponible) { box.innerHTML = `<p class="muted">${esc(st.motivo || "")}</p>`; return; }
  const q = (S.movQ || "").toLowerCase();
  const us = st.usuarios.filter((u) => !q || (u.usuario + " " + u.indicativo).toLowerCase().includes(q));
  const privada = !st.host && /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/.test(location.hostname);
  let h = "";
  if (!st.asterisk) h += `<div class="tl-warn">⚠ ${LG("Asterisk no contesta: los cambios se guardan y se toman cuando arranque.", "Asterisk isn't answering: changes are saved and take effect when it starts.")}</div>`;
  for (const a of st.avisos) {
    if (a.tipo === "radio" || st.usuarios.some((u) => u.tipo === a.tipo && !u.fijo))
      h += `<div class="tl-warn">⚠ ${LG(`extensions.conf no tiene el nodo ${esc(st.nodo)} en el contexto [${a.contexto}]: los usuarios de tipo ${MOV_TIPO[a.tipo][0]} no podrán entrar.`, `extensions.conf doesn't have node ${esc(st.nodo)} in context [${a.contexto}]: ${MOV_TIPO[a.tipo][1]} users won't be able to connect.`)}</div>`;
  }
  h += `<div class="card mov-con"><h3>🌐 ${LG("Dirección del nodo para las aplicaciones", "Node address for the apps")}</h3>
    <div class="grid2"><label>${LG("Dirección", "Address")}<input id="movHost" value="${esc(st.host)}" placeholder="${esc(location.hostname)}" spellcheck="false" autocapitalize="off"></label>
      <label>${LG("Puerto UDP (desde internet)", "UDP port (from the internet)")}<input id="movPuerto" inputmode="numeric" value="${st.puerto_fijo ? st.puerto : ""}" placeholder="${st.puerto_local}"></label></div>
    <p class="muted">${LG(`Es lo que cada quien pone en su aplicación. Asterisk usa el puerto UDP <b>${st.puerto_local}</b> en este equipo: el router debe mandar el puerto de fuera a ese.`, `This is what each person enters in their app. Asterisk uses UDP port <b>${st.puerto_local}</b> on this machine: the router must forward the outside port to it.`)}${privada ? `<br>⚠ ${LG("Estás entrando con una dirección local: escribe la de internet para poder compartirla.", "You're on a local address: enter the internet one so you can share it.")}` : ""}</p>
    <button type="button" class="btn sm" data-mov="conexion">${LG("Guardar dirección", "Save address")}</button></div>`;
  h += `<div class="row gap wrap mov-barra"><input id="movBuscar" placeholder="${LG("Buscar indicativo o usuario…", "Search callsign or user…")}" value="${esc(S.movQ || "")}">
    <button type="button" class="btn primary" data-mov="nuevo">+ ${LG("Nuevo usuario", "New user")}</button></div>`;
  h += `<div class="ulist" translate="no">${us.map((u) => {
    const t = MOV_TIPO[u.tipo];
    return `<div class="urow"><div class="avatar">${u.tipo === "radio" ? "📻" : "📞"}</div>
      <div class="uinfo"><b>${esc(u.indicativo || u.usuario)}</b><small>${LG("usuario", "user")}: ${esc(u.usuario)} · ${esc(t[2])}</small>
        ${u.fijo === "repetido" ? `<small>⚠ ${LG("Está repetido en los archivos de IAX: corrígelo a mano", "Duplicated in the IAX files: fix it by hand")}</small>` : u.fijo ? `<small>${LG("Cuenta compartida de iax.conf (se cambia ahí)", "Shared account in iax.conf (change it there)")}</small>` : ""}</div>
      <span class="chip ${u.tipo === "radio" ? "ok" : "asl"}">${LG(t[0], t[1])}</span>
      ${u.cargado === false ? `<span class="chip warn">${LG("Sin cargar", "Not loaded")}</span>` : ""}
      ${u.fijo ? "" : `<div class="mini"><button type="button" class="btn" data-mov="datos" data-u="${esc(u.usuario)}" title="${LG("Ver sus datos de conexión", "Show connection details")}">📱</button>
        <button type="button" class="btn" data-mov="editar" data-u="${esc(u.usuario)}" title="${LG("Editar", "Edit")}">✎</button>
        <button type="button" class="btn" data-mov="borrar" data-u="${esc(u.usuario)}" title="${LG("Borrar", "Delete")}">🗑</button></div>`}</div>`;
  }).join("") || `<p class="muted" style="padding:12px 14px">${q ? LG("Nada coincide con la búsqueda", "Nothing matches your search") : LG("Todavía no hay usuarios", "No users yet")}</p>`}</div>
    <p class="muted">${LG("Da acceso solo a radioaficionados con licencia: pueden transmitir por tu nodo. Estos usuarios no pasan por las listas de permitidos y bloqueados.", "Only give access to licensed hams: they can transmit through your node. These users bypass the allow and deny lists.")}</p>`;
  const foco = document.activeElement && document.activeElement.id === "movBuscar";
  box.innerHTML = h;
  if (foco) { const i = $("#movBuscar"); i.focus(); i.selectionStart = i.selectionEnd = i.value.length; }
}
function movHecho(r, msg) {
  S.mov = r.estado; renderMoviles();
  toast(r.aplicado ? msg : LG("Guardado; se toma cuando Asterisk arranque", "Saved; it takes effect when Asterisk starts"));
}
function movEditor(u) {
  const st = S.mov, nuevo = !u;
  u = u || { usuario: "", indicativo: "", tipo: "radio" };
  openModal(nuevo ? LG("Nuevo acceso", "New access") : LG("Editar acceso de ", "Edit access for ") + u.usuario, `<form id="movForm" autocomplete="off" translate="no">
    <div class="grid2"><label>${LG("Indicativo", "Callsign")}<input name="indicativo" value="${esc(u.indicativo)}" maxlength="${Math.max(8, u.indicativo.length)}" required placeholder="XE2ABC" spellcheck="false" autocapitalize="characters"><small>${LG("Así aparece en el Dashboard. Hasta 8 letras.", "Shown on the Dashboard. Up to 8 characters.")}</small></label>
      <label>${LG("Usuario", "Username")}<input name="usuario" value="${esc(u.usuario)}" maxlength="15" ${nuevo ? "" : "disabled"} placeholder="${LG("el indicativo", "the callsign")}" spellcheck="false" autocapitalize="off"><small>${LG("Para entrar; distingue mayúsculas. Vacío = el indicativo.", "To sign in; case-sensitive. Empty = the callsign.")}</small></label></div>
    <label>${LG("Tipo de aplicación", "App type")}<select name="tipo">${Object.entries(MOV_TIPO).map(([k, t]) => `<option value="${k}" ${k === u.tipo ? "selected" : ""}>${esc(LG(t[0], t[1]))} — ${esc(t[2])} (${esc(LG(t[3], t[4]))})</option>`).join("")}</select>
      <small>${LG("QSO One necesita el tipo Radio.", "QSO One needs the Radio type.")}${nuevo ? "" : " " + LG("Al cambiar el tipo se conserva la contraseña, pero la aplicación que usa ahora podría dejar de entrar.", "Changing the type keeps the password, but the app they use now might stop connecting.")}</small></label>
    <label>${nuevo ? LG("Contraseña", "Password") : LG("Contraseña nueva", "New password")}<div class="row gap mov-clave"><input name="clave" value="${nuevo ? esc(st.sugerida) : ""}" minlength="10" maxlength="40" pattern="[-A-Za-z0-9._@%+!]{10,40}" ${nuevo ? "required" : ""} placeholder="${nuevo ? "" : LG("Vacía = no cambiarla", "Empty = keep it")}" autocomplete="off" spellcheck="false" autocapitalize="off">
      <button type="button" class="btn sm" id="movGen">🎲 ${LG("Generar", "Generate")}</button></div><small>${LG("De 10 a 40 letras, números o . _ @ % + ! -", "10 to 40 letters, numbers or . _ @ % + ! -")}</small></label>
    <div class="modal-actions"><button type="button" class="btn" id="movNo">${LG("Cancelar", "Cancel")}</button><button class="btn primary">${nuevo ? LG("Crear acceso", "Create access") : LG("Guardar", "Save")}</button></div></form>`);
  const f = $("#movForm");
  $("#movNo").onclick = closeModal;
  $("#movGen").onclick = () => {
    const L = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", r = new Uint32Array(14);
    crypto.getRandomValues(r);
    f.clave.value = Array.from(r, (x) => L[x % L.length]).join("");
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = f.querySelector("button.primary"); if (b.disabled) return;
    b.disabled = true;
    try {
      const r = await api("api/moviles", { method: "POST", json: { antes: nuevo ? "" : u.usuario, usuario: f.usuario.value.trim(),
        indicativo: f.indicativo.value.trim(), tipo: f.tipo.value, clave: f.clave.value } });
      const conClave = nuevo || f.clave.value || f.tipo.value !== u.tipo;
      closeModal(); movHecho(r, nuevo ? LG("Acceso creado", "Access created") : LG("Acceso guardado", "Access saved"));
      if (conClave) movDatos(r.usuario);
    } catch (err) { b.disabled = false; toast(err.message, true); }
  };
}
async function movDatos(usuario) {
  let d;
  try { d = await api("api/moviles/datos", { method: "POST", json: { usuario } }); } catch (e) { toast(e.message, true); return; }
  const st = S.mov, radio = d.tipo === "radio";
  const filas = [[LG("Servidor", "Host"), movHost()], [LG("Puerto", "Port"), st.puerto], [LG("Nodo", "Node"), st.nodo],
    [LG("Usuario", "Username"), d.usuario], [LG("Contraseña", "Password"), d.clave], ["Caller ID", d.indicativo || d.usuario]]
    .concat(radio ? [["Called Context", MOV_CTX.radio]] : []);
  const pasos = radio ? [
    ["QSO One", LG("Networks → IAX Direct → Add Credential, y copia estos datos. Conviene usar la versión 2.6.0 o más nueva.", "Networks → IAX Direct → Add Credential, then copy these details. Version 2.6.0 or newer is best.")],
    ["DVSwitch Mobile", LG("Cuenta IAX2 (modo IAXRpt) con estos datos; Caller Number: 0 y marca Phone Mode.", "IAX2 account (IAXRpt mode) with these details; Caller Number: 0 and check Phone Mode.")],
  ] : [["Zoiper", LG(`Cuenta IAX2 con estos datos; para entrar marca ${st.nodo}.`, `IAX2 account with these details; dial ${st.nodo} to connect.`)]];
  const texto = [LG(`Acceso al nodo ${st.nodo}`, `Access to node ${st.nodo}`), ...filas.map(([k, v]) => `${k}: ${v}`), "", ...pasos.map(([a, t]) => `${a}: ${t}`)].join("\n");
  openModal(LG("Datos de conexión de ", "Connection details for ") + (d.indicativo || d.usuario), `<div translate="no">
    <dl class="mov-datos">${filas.map(([k, v]) => `<dt>${esc(k)}</dt><dd><code>${esc(String(v))}</code></dd>`).join("")}</dl>
    ${pasos.map(([a, t]) => `<p><b>${esc(a)}:</b> ${esc(t)}</p>`).join("")}
    <p class="muted">${LG("Mándaselos solo a esa persona, por un medio privado.", "Send them only to that person, over a private channel.")}</p>
    <div class="modal-actions"><button type="button" class="btn" id="movNo">${LG("Cerrar", "Close")}</button><button type="button" class="btn primary" id="movCopiar">📋 ${LG("Copiar todo", "Copy all")}</button></div></div>`);
  $("#movNo").onclick = closeModal;
  $("#movCopiar").onclick = async () => {
    try { await navigator.clipboard.writeText(texto); }
    catch {                                   // sin https no hay portapapeles
      const t = document.createElement("textarea");
      t.value = texto; $("#modalBody").appendChild(t); t.select();
      const bien = document.execCommand("copy"); t.remove();
      if (!bien) return toast(LG("No se pudo copiar: selecciónalo a mano", "Couldn't copy: select it by hand"), true);
    }
    toast(LG("Datos copiados", "Details copied"));
  };
}
$("#movBox").addEventListener("input", (e) => {
  if (e.target.id !== "movBuscar") return;
  // Que buscar no borre lo que se esté escribiendo en la dirección
  const h = $("#movHost").value, p = $("#movPuerto").value;
  S.movQ = e.target.value; renderMoviles();
  $("#movHost").value = h; $("#movPuerto").value = p;
});
// Están dentro del formulario de Ajustes: Enter aquí no debe guardar los demás ajustes
$("#movBox").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.target.tagName !== "INPUT") return;
  e.preventDefault();
  if (e.target.id !== "movBuscar") $('#movBox [data-mov="conexion"]').click();
});
$("#movBox").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-mov]"); if (!b) return;
  const a = b.dataset.mov, n = b.dataset.u, u = ((S.mov || {}).usuarios || []).find((x) => x.usuario === n);
  if (a === "nuevo") return movEditor(null);
  if (a === "editar" && u) return movEditor(u);
  if (a === "datos") return movDatos(n);
  if (a === "conexion") {
    try { movHecho(await api("api/moviles/conexion", { method: "POST", json: { host: $("#movHost").value, puerto: $("#movPuerto").value } }), LG("Dirección guardada", "Address saved")); }
    catch (err) { toast(err.message, true); }
    return;
  }
  if (a === "borrar") {
    if (!(await confirmBox(LG(`¿Borrar el acceso de «${n}»? Ya no podrá volver a entrar. Si está conectado ahora, sigue hasta que se desconecte.`, `Delete access for "${n}"? They won't be able to connect again. If connected now, they stay until they disconnect.`), LG("Borrar", "Delete")))) return;
    try { movHecho(await api("api/moviles/borrar", { method: "POST", json: { usuario: n } }), LG("Acceso borrado", "Access deleted")); }
    catch (err) { toast(err.message, true); }
  }
});

$("#btnUserNew").onclick = () => userForm(null);
$("#userList").onclick = async (e) => {
  const ed = e.target.closest("[data-uedit]"), del = e.target.closest("[data-udel]");
  if (ed) return userForm(S.users.find((u) => u.id === +ed.dataset.uedit));
  if (del) {
    const u = S.users.find((x) => x.id === +del.dataset.udel);
    if (!(await confirmBox(`¿Borrar el usuario «${u.usuario}»? Se cierran sus sesiones. Si solo quieres quitarle el acceso por un tiempo, mejor desactívalo.`, "Borrar"))) return;
    try { await run(() => api("api/usuarios/" + u.id, { method: "DELETE" }), "Usuario borrado"); loadUsers(); } catch {}
  }
};
$("#lockBox").onclick = async (e) => {
  if (!e.target.closest("#btnUnlock")) return;
  try { await run(() => api("api/usuarios/desbloquear", { method: "POST" }), "Desbloqueado"); loadUsers(); } catch {}
};
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-close-ses]"); if (!b) return;
  try {
    await run(() => api("api/mis-sesiones/" + b.dataset.closeSes, { method: "DELETE" }), "Sesión cerrada");
    if (!$("#perfil").classList.contains("hidden")) loadMyAccount();
    if (S.tab === "ajustes" && S.setSec === "usuarios") loadUsers();
  } catch {}
});
$("#btnCloseOthers").onclick = async () => {
  if (!(await confirmBox("¿Cerrar todas tus sesiones en otros equipos?", "Cerrar las demás"))) return;
  try { await run(() => api("api/mis-sesiones/otras", { method: "POST" }), "Listo: solo queda esta sesión"); loadMyAccount(); } catch {}
};

/* ── Sincronizar desde otro nodo / compartir con otros nodos ───────────────── */
const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const fmtTs = (ts) => {
  if (!ts) return "—";
  const d = new Date(ts * 1000);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
function syncSched(c) {
  const parts = [];
  const dias = (c.dias || "").split(",").filter((x) => x !== "").map(Number);
  if (c.hora && dias.length) parts.push((dias.length === 7 ? "Todos los días" : dias.map((d) => DIAS[d]).join(", ")) + " a las " + c.hora);
  if (+c.antes_horas > 0) parts.push(`${+c.antes_horas} h antes de cada programación`);
  return parts.length ? parts.join(" · ") : "Solo a mano";
}
async function renderSync(ev) {
  const box = $("#evSync"); if (!box) return;
  let d;
  try { d = await api(`api/eventos/${ev.id}/sincronizacion`); } catch { box.innerHTML = ""; return; }
  const c = d.config;
  if (!c) {
    box.innerHTML = isAdmin() ? `<h3>Sincronización desde otro nodo</h3>
      <p class="muted" style="margin:0 0 8px">Trae las secciones y audios de un evento de otro HAMNA (por ejemplo, el Boletín Dominical del hub) y los mantiene al día solo.</p>
      <button class="btn" id="syncCfg">⇅ Configurar sincronización</button>` : "";
    const b = $("#syncCfg"); if (b) b.onclick = () => syncForm(ev, null);
    return;
  }
  const estado = d.ocupado ? '<span class="chip warn">Sincronizando…</span>'
    : c.ultimo ? (c.ok ? '<span class="chip ok">OK</span>' : '<span class="chip live">Error</span>') : '<span class="chip">Nunca</span>';
  const locales = d.secciones.filter((s) => s.sincronizada);
  box.innerHTML = `<h3>Sincronización desde otro nodo</h3>
    <div class="sync-card">
      <div class="sync-row"><span class="k">Origen</span><span><b>${esc(c.remoto || "—")}</b> <small class="muted">${esc(c.url)}</small></span></div>
      <div class="sync-row"><span class="k">Programación</span><span>${esc(syncSched(c))}${c.activo ? "" : ' <span class="chip warn">Pausada</span>'}</span></div>
      <div class="sync-row"><span class="k">Última vez</span><span>${estado} ${esc(fmtTs(c.ultimo))} <small class="muted">${esc(c.resultado || "")}</small></span></div>
      <div class="row gap wrap" style="margin-top:10px">
        <button class="btn primary sm" id="syncNow" ${d.ocupado ? "disabled" : ""}>⇅ Sincronizar ahora</button>
        ${isAdmin() ? `<button class="btn sm" id="syncEdit">Editar</button><button class="btn sm ghost" id="syncDel">Quitar</button>` : ""}
      </div>
      ${locales.length ? `<details class="tl"><summary>Secciones sincronizadas (${locales.length})</summary>
        ${locales.map((s) => `<div class="sync-sec"><span><span class="chip ${esc(s.tipo)}">${esc(s.tipo)}</span> ${esc(s.nombre)}</span>
          ${isAdmin() ? `<label class="check" style="margin:0" title="Una sección local no se sobreescribe al sincronizar">
            <input type="checkbox" data-local="${s.id}" ${s.local ? "checked" : ""}> 📌 Local</label>`
            : (s.local ? '<span class="chip">📌 Local</span>' : "")}</div>`).join("")}
        <p class="muted" style="margin:6px 0 0;font-size:.82rem">📌 Local = propia de este nodo: la sincronización no la cambia (p. ej. una Entrada con el nombre de tu estación).</p></details>` : ""}
    </div>`;
  $("#syncNow").onclick = async () => {
    try { await run(() => api(`api/eventos/${ev.id}/sincronizar`, { method: "POST" }), "Sincronizando…"); } catch { return; }
    const t = setInterval(async () => {
      let s; try { s = await api(`api/eventos/${ev.id}/sincronizacion`); } catch { clearInterval(t); return; }
      if (!s.ocupado) {
        clearInterval(t);
        toast(s.config && s.config.ok ? "Sincronizado: " + s.config.resultado : "La sincronización falló: " + ((s.config && s.config.resultado) || ""), !(s.config && s.config.ok));
        if (S.evSel === ev.id) loadEvento(ev.id);
      }
    }, 3000);
    renderSync(ev);
  };
  const e = $("#syncEdit"); if (e) e.onclick = () => syncForm(ev, c);
  const del = $("#syncDel"); if (del) del.onclick = async () => {
    if (!(await confirmBox("¿Quitar la sincronización? Las secciones que ya se trajeron se quedan en el evento.", "Quitar"))) return;
    try { await run(() => api(`api/eventos/${ev.id}/sincronizacion`, { method: "DELETE" }), "Sincronización quitada"); renderSync(ev); } catch {}
  };
  box.onchange = async (x) => {
    const cb = x.target.closest("[data-local]"); if (!cb) return;
    try { await api(`api/eventos/${ev.id}/sincronizacion/local`, { method: "PUT", json: { seccion_id: +cb.dataset.local, local: cb.checked } }); toast("Guardado"); }
    catch (err) { toast(err.message, true); cb.checked = !cb.checked; }
  };
}
function syncForm(ev, c) {
  c = c || { url: "", dias: "0", hora: "07:00", antes_horas: 2, activo: 1 };
  const dias = new Set((c.dias || "").split(",").filter((x) => x !== "").map(Number));
  openModal("Sincronización desde otro nodo", `<form id="sfForm" autocomplete="off">
    <label>Dirección de HAMNA en el nodo de origen<input name="url" value="${esc(c.url)}" required placeholder="https://299081.nodes.allstarlink.org/hamna/">
      <small>La misma dirección con la que se entra a su página.</small></label>
    <label>Código de acceso<input name="codigo" placeholder="${c.token_set ? "(guardado; pega uno nuevo para cambiarlo)" : "hs_…"}" ${c.token_set ? "" : "required"}>
      <small>Lo genera un administrador del nodo de origen en su evento → «Compartir con otros nodos».</small></label>
    <div class="row gap wrap"><button type="button" class="btn sm" id="sfProbe">Probar conexión</button><span id="sfProbeMsg" class="muted"></span></div>
    <h3>Cuándo sincronizar</h3>
    <div class="days">${DIAS_CORTOS.map((n, i) => `<label><input type="checkbox" name="d${i}" ${dias.has(i) ? "checked" : ""}> ${n}</label>`).join("")}</div>
    <div class="grid2" style="margin-top:10px">
      <label>A las (hora del nodo)<input type="time" name="hora" value="${esc(c.hora || "")}"></label>
      <label>Y además, horas antes de cada programación de este evento<input type="number" name="antes" min="0" max="72" step="0.5" value="${esc(c.antes_horas ?? 0)}"><small>0 = no.</small></label>
    </div>
    <label class="check"><input type="checkbox" name="activo" ${c.activo ? "checked" : ""}> Sincronización automática activa</label>
    <p class="muted" style="font-size:.84rem">Siempre puedes sincronizar a mano con «Sincronizar ahora». Si el origen no responde, se conserva lo de la vez anterior.</p>
    <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary">Guardar</button></div>
  </form>`);
  const f = $("#sfForm");
  let probe = null;
  $("#sfProbe").onclick = async () => {
    const b = $("#sfProbe"); busy(b, true, "Probando…");
    try {
      probe = await api("api/sincronizacion/probar", { method: "POST", json: { url: f.url.value, codigo: f.codigo.value, evento_id: ev.id } });
      $("#sfProbeMsg").innerHTML = `✅ <b>${esc(probe.evento)}</b>${probe.numero ? " #" + esc(probe.numero) : ""} · ${probe.secciones} secciones · ${probe.audios_mb} MB` +
        (probe.huella ? `<br><small>Certificado ${esc(probe.huella.slice(0, 16))}… (se guardará para comprobarlo cada vez)</small>` : "");
    } catch (e) { probe = null; $("#sfProbeMsg").textContent = "❌ " + e.message; }
    finally { busy(b, false); }
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const body = { url: f.url.value.trim(), codigo: f.codigo.value.trim(), hora: f.hora.value, antes_horas: +f.antes.value || 0,
      activo: f.activo.checked, dias: DIAS_CORTOS.map((_, i) => (f["d" + i].checked ? i : null)).filter((x) => x !== null),
      huella: probe ? probe.huella : "", remoto: probe ? probe.evento : (c.remoto || "") };
    try {
      await api(`api/eventos/${ev.id}/sincronizacion`, { method: "PUT", json: body });
      closeModal(); toast("Sincronización guardada"); renderSync(ev);
    } catch (err) { toast(err.message, true); }
  };
}
async function renderShare(ev) {
  const box = $("#evShare"); if (!box) return;
  if (!isAdmin()) { box.innerHTML = ""; return; }
  let d; try { d = await api(`api/eventos/${ev.id}/compartir`); } catch { box.innerHTML = ""; return; }
  box.innerHTML = `<h3>Compartir con otros nodos</h3>
    <p class="muted" style="margin:0 0 8px">Un código de acceso deja que otro HAMNA traiga las secciones y audios de este evento (solo lectura, solo este evento).</p>
    ${d.codigos.map((k) => `<div class="link-row"><span class="when">${esc(k.etiqueta || LG("Código #", "Code #") + k.id)}</span>
      <span class="muted" style="font-size:.85rem">creado ${esc(fmtTs(k.creado))} · ${k.ultimo_uso ? "último uso " + esc(fmtTs(k.ultimo_uso)) + " desde " + esc(k.ultima_ip || "?") : "sin usar"}</span>
      <span class="mini"><button class="btn" data-revoke="${k.id}" title="Revocar">✕</button></span></div>`).join("")}
    <button class="btn" id="shareNew">+ Crear código de acceso</button>`;
  $("#shareNew").onclick = async () => {
    openModal("Nuevo código de acceso", `<form id="shForm"><label>¿Para quién es?<input name="etiqueta" placeholder="Nodo de Tijuana" maxlength="60"></label>
      <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary">Crear</button></div></form>`);
    $("#shForm").onsubmit = async (e) => {
      e.preventDefault();
      let r; try { r = await api(`api/eventos/${ev.id}/compartir`, { method: "POST", json: { etiqueta: e.target.etiqueta.value } }); } catch (err) { toast(err.message, true); return; }
      const here = location.origin + location.pathname.replace(/[^/]*$/, "");
      openModal("Código de acceso creado", `<p>Pásalo al otro nodo. <b>Solo se muestra esta vez.</b></p>
        <label>Dirección de este HAMNA<input readonly value="${esc(here)}" onclick="this.select()"></label>
        <label>Código de acceso<input readonly value="${esc(r.codigo)}" onclick="this.select()" translate="no"></label>
        <p class="muted" style="font-size:.84rem">En el otro nodo: evento → «Sincronización desde otro nodo» → pega los dos datos. Puedes revocarlo cuando quieras.</p>
        <div class="modal-actions"><button class="btn primary" onclick="closeModal()">Listo</button></div>`);
      renderShare(ev);
    };
  };
  box.onclick = async (x) => {
    const b = x.target.closest("[data-revoke]"); if (!b) return;
    if (!(await confirmBox("¿Revocar este código? El nodo que lo usa ya no podrá sincronizar.", "Revocar"))) return;
    try { await run(() => api("api/compartir/" + b.dataset.revoke, { method: "DELETE" }), "Código revocado"); renderShare(ev); } catch {}
  };
}

/* ── Avisos por Telegram ─────────────────────────────────────────────────── */
$("#btnTgChats").onclick = async () => {
  const f = $("#setForm"), b = $("#btnTgChats"); busy(b, true, "Buscando…");
  try {
    const r = await api("api/avisos/chats", { method: "POST", json: { token: f.tg_token.value.trim() } });
    const box = $("#tgChats");
    $("#tgChatsMsg").textContent = r.chats.length ? `Bot ${r.bot}: elige el chat` : `Bot ${r.bot}: todavía no hay mensajes. Escríbele algo al bot y vuelve a buscar.`;
    box.classList.toggle("hidden", !r.chats.length);
    box.innerHTML = r.chats.map((c) => `<div class="srow"><div class="sinfo"><b>${esc(c.nombre)}</b><small>${esc(c.tipo)} · ${esc(c.id)}</small></div>
      <button type="button" class="btn sm" data-chat="${esc(c.id)}">Usar este</button></div>`).join("");
  } catch (e) { $("#tgChatsMsg").textContent = "❌ " + e.message; }
  finally { busy(b, false); }
};
$("#tgChats").onclick = (e) => {
  const b = e.target.closest("[data-chat]"); if (!b) return;
  $("#setForm").tg_chat.value = b.dataset.chat; $("#tgChats").classList.add("hidden");
  $("#tgChatsMsg").textContent = "Listo. Guarda los ajustes.";
};
$("#tgTestKind").onchange = async () => {
  const need = $("#tgTestKind").value !== "simple";
  $("#tgTestEvWrap").classList.toggle("hidden", !need);
  if (!need || $("#tgTestEv").options.length) return;
  try {
    const ev = await api("api/eventos");
    $("#tgTestEv").innerHTML = ev.eventos.length
      ? ev.eventos.map((e) => `<option value="${e.id}">${esc(e.nombre)}${e.numero ? " #" + esc(e.numero) : ""}</option>`).join("")
      : `<option value="">(no hay eventos)</option>`;
  } catch (e) { $("#tgTestMsg").textContent = "❌ " + e.message; }
};
$("#btnTgTest").onclick = async () => {
  const f = $("#setForm"), b = $("#btnTgTest"); busy(b, true, "Enviando…");
  $("#tgTestMsg").textContent = "";
  try {
    await api("api/avisos/probar", { method: "POST", json: {
      token: f.tg_token.value.trim(), chat: f.tg_chat.value.trim(),
      tipo: $("#tgTestKind").value, evento_id: +$("#tgTestEv").value || 0 } });
    $("#tgTestMsg").textContent = "✅ Enviado: revisa Telegram";
  } catch (e) { $("#tgTestMsg").textContent = "❌ " + e.message; }
  finally { busy(b, false); }
};

/* ── Arranque ────────────────────────────────────────────────────────────── */
(async () => {
  try {
    const me = await (await fetch("api/me", { credentials: "same-origin" })).json();
    if (me.station) {
      document.title = "HAMNA Web · " + me.station;
      $("#loginStation").textContent = me.station; $("#loginStation").classList.remove("hidden");
    }
    applyLogo(me.logo);
    if (me.version) $("#loginVer").textContent = "HAMNA Web v" + me.version;
    me.auth ? start() : showLogin();
  } catch { showLogin(); }
})();

/* Programación: pestañas Eventos | Anuncios | Avisos (la elegida se recuerda) */
try { S.progSub = localStorage.getItem("hamna.progsub") || "eventos"; } catch { S.progSub = "eventos"; }
function progSubTab(k) {
  S.progSub = ["anuncios", "biblioteca", "avisos"].includes(k) ? k : "eventos";
  try { localStorage.setItem("hamna.progsub", S.progSub); } catch {}
  $$("#progTabs [data-prog]").forEach((b) => { b.classList.toggle("active", b.dataset.prog === S.progSub); b.setAttribute("aria-selected", b.dataset.prog === S.progSub); });
  $$("#view-prog [data-progpane]").forEach((p) => p.classList.toggle("hidden", p.dataset.progpane !== S.progSub));
  $("#btnNewProg").classList.toggle("hidden", S.progSub !== "eventos");
  $("#progSub").textContent = S.progSub === "eventos" ? LG("Eventos disponibles para transmitir", "Events available to broadcast")
    : S.progSub === "biblioteca" ? LG("Audios guardados para usar después", "Audio kept to use later")
    : S.progSub === "avisos" ? LG("Avisos que el nodo dice solo, de la fuente de avisos", "Alerts the node says on its own, from the alerts feed")
    : LG("Anuncios cortos que el nodo transmite solo", "Short announcements the node transmits on its own");
  // El panel de voz usa los mismos id que el editor de anuncios: la pestaña Avisos solo existe mientras se ve
  if (S.progSub !== "avisos") $("#avPane").innerHTML = "";
  if (S.progSub === "avisos") { $("#btnNewAnuncio").classList.add("hidden"); clearTimeout(S.anT); loadAvisosTab(); return; }
  if (S.progSub === "biblioteca") { $("#btnNewAnuncio").classList.add("hidden"); clearTimeout(S.anT); loadBiblioteca(); return; }
  if (S.progSub === "anuncios") { $("#btnNewAnuncio").classList.toggle("hidden", !(S.an && puedeAnunciar())); loadAnuncios(); }
  else { $("#btnNewAnuncio").classList.add("hidden"); clearTimeout(S.anT); loadProg(); }
}
function loadProgTab() {
  progSubTab(S.progSub);
  // Contadores de las dos pestañas
  api("api/anuncios").then((d) => { $("#anCnt").textContent = d.anuncios.length || ""; }).catch(() => {});
}
$("#progTabs").onclick = (e) => { const b = e.target.closest("[data-prog]"); if (b) progSubTab(b.dataset.prog); };
/* ── Programación → Anuncios ─────────────────────────────────────────────────
   Anuncios cortos que el nodo transmite solo. El audio subido o grabado se
   convierte aquí, en el navegador, a WAV 8 kHz mono (lo que lee Asterisk). */
const AN_DIAS = () => LG("L M X J V S D", "Mo Tu We Th Fr Sa Su").split(" ");
const AN_DIAS_LARGO = () => LG("Lun Mar Mié Jue Vie Sáb Dom", "Mon Tue Wed Thu Fri Sat Sun").split(" ");
const AN_VAR_EN = { "{hora}": "Current time (HH:MM)", "{dia}": "Day of the week", "{fecha}": "Date (dd/mm/yyyy)",
  "{fecha_larga}": "Date in words (2 de noviembre de 2026)", "{saludo}": "Buenos días / buenas tardes / buenas noches (by time of day)",
  "{despedida}": "Buen día / buena tarde / buena noche (by time of day)", "{nodo}": "Node number" };
const anDetalle = (t) => LG(t, String(t || "").replace(/^manual · /, "manual · ").replace("solo este nodo", "this node only").replace("nodo y enlaces", "node and links")
  .replace(/^El canal estuvo ocupado (\d+) min$/, "The channel was busy for $1 min")
  .replace(/^Los anuncios solo salen en nodos AllStar.*$/, "Announcements only go out on AllStar nodes with a node number (Settings → Node)")
  .replace(/^Falta el audio del anuncio.*$/, "The announcement's audio is missing; edit it and save it again"));
const puedeAnunciar = () => S.me && (S.me.rol === "admin" || S.me.rol === "operador");
async function loadAnuncios() {
  clearTimeout(S.anT);
  try { S.an = await api("api/anuncios"); renderAnuncios(); }
  catch (e) { $("#anList").innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
  // Mientras se ve la pestaña: el estado (esperando canal / al aire) y el próximo se refrescan solos
  const ocupado = S.an && S.an.emisor && (S.an.emisor.actual || S.an.emisor.en_cola.length);
  S.anT = setTimeout(() => { if (S.tab === "prog" && S.progSub === "anuncios" && !document.hidden) loadAnuncios(); }, ocupado ? 3000 : 20000);
}
const anFecha = (s) => { const [d, h] = (s || "").split(" "); if (!d) return ""; const [y, m, dd] = d.split("-"); return `${dd}/${m}/${y}${h ? " " + h : ""}`; };
const anMinutos = (desde, hasta) => Math.round((new Date(hasta.replace(" ", "T")) - new Date(desde.replace(" ", "T"))) / 60000);
function anDiasTxt(d) {
  if (d === "0123456") return LG("Todos los días", "Every day");
  if (d === "01234") return LG("Lun a Vie", "Mon to Fri");
  if (d === "56") return LG("Sáb y Dom", "Sat and Sun");
  return d.split("").map((i) => AN_DIAS_LARGO()[+i]).join(", ");
}
/* Conexión temporal de un anuncio o de los avisos (issue #14): conectar justo antes de decirlo y desconectar
   al terminar. Solo «conectar»: nunca «desconectar todo». Si ya estaba conectado a ese nodo, no se toca. */
const enlaceTxt = (e) => e && e.destino ? `${e.sistema.toUpperCase()} ${e.destino}${e.sistema === "asl" && e.modo && e.modo !== "transceptor" ? ` (${MODO[e.modo] || e.modo})` : ""}` : "";
function enlaceHtml(pre, e, puede = true) {
  e = e || {};
  const on = !!e.destino, dis = puede ? "" : "disabled";
  return `<div class="enl" id="${pre}Enl">
    <label class="check"><input type="checkbox" id="${pre}EnlOn" ${on ? "checked" : ""} ${dis}> 🔗 ${LG("Conectar a otro nodo antes de decirlo", "Connect to another node before saying it")}</label>
    <div class="enl-campos ${on ? "" : "hidden"}">
      <div class="grid2">
        <label class="enl-sis">${LG("Sistema", "System")}<select id="${pre}EnlSis" ${dis}><option value="asl" ${e.sistema !== "irlp" ? "selected" : ""}>ASL</option><option value="irlp" ${e.sistema === "irlp" ? "selected" : ""}>IRLP</option></select></label>
        <label>${LG("Nodo", "Node")}<input id="${pre}EnlNodo" inputmode="numeric" maxlength="7" placeholder="2000" value="${esc(e.destino || "")}" ${dis}></label>
        <label class="enl-modo">${LG("Modo", "Mode")}<select id="${pre}EnlModo" ${dis}>${Object.entries(MODO).map(([k, v]) => `<option value="${k}" ${k === (e.modo || "transceptor") ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      </div>
      <label class="check"><input type="checkbox" id="${pre}EnlDesc" ${e.desconectar === false ? "" : "checked"} ${dis}> ${LG("Desconectar al terminar", "Disconnect when finished")}</label>
      <small class="muted">ⓘ ${LG("Solo cuando sale por 🌐 Net. Con el canal ya libre, conecta, espera unos segundos a que el enlace quede y lo dice; al terminar desconecta ese nodo y nada más. Si ya estaba conectado a ese nodo, no lo toca (ni lo desconecta).",
        "Only when it goes out over 🌐 Net. With the channel clear, it connects, waits a few seconds for the link to settle and says it; when finished it disconnects that node and nothing else. If it was already connected to that node, it leaves it alone (and doesn't disconnect it).")}</small>
    </div></div>`;
}
function enlaceVivo(pre) {
  const box = $(`#${pre}Enl`); if (!box) return;
  const pinta = () => {
    box.querySelector(".enl-campos").classList.toggle("hidden", !$(`#${pre}EnlOn`).checked);
    box.querySelector(".enl-modo").classList.toggle("hidden", $(`#${pre}EnlSis`).value !== "asl");
  };
  box.addEventListener("change", pinta); pinta();
  getInfo().then((info) => {   // con un solo sistema en el nodo, no hace falta elegirlo
    const s = info.sistemas || {};
    if (s.asl !== s.irlp && !$(`#${pre}EnlNodo`).value) $(`#${pre}EnlSis`).value = s.irlp ? "irlp" : "asl";
    if (s.asl !== s.irlp) box.querySelector(".enl-sis").classList.add("hidden");
    pinta();
  }).catch(() => {});
}
function enlaceLeer(pre) {
  if (!$(`#${pre}EnlOn`) || !$(`#${pre}EnlOn`).checked) return {};
  const destino = $(`#${pre}EnlNodo`).value.trim();
  if (!destino) throw new Error(LG("Escribe el nodo al que se conecta, o quita la casilla «Conectar a otro nodo»", "Type the node to connect to, or uncheck «Connect to another node»"));
  return { sistema: $(`#${pre}EnlSis`).value, destino, modo: $(`#${pre}EnlModo`).value, desconectar: $(`#${pre}EnlDesc`).checked };
}
/* Por dónde sale: RF (el radio de este nodo) siempre; Net (los nodos enlazados) solo con destino «red» */
const anNet = (a) => (a.modo === "horas" ? a.horas.some((x) => x.red) : a.destino === "red");
const anVia = (a) => {
  // En «A estas horas» cada hora tiene su destino: Net puede ser «siempre», «solo a ciertas horas» o «nunca»
  const rojas = a.modo === "horas" ? a.horas.filter((x) => x.red).map((x) => x.h) : null;
  const net = rojas ? rojas.length > 0 : a.destino === "red";
  const solo = rojas && net && rojas.length < a.horas.length;
  return `<span class="via rf on" title="${LG("Sale por el radio de este nodo", "Goes out on this node's radio")}">📻 RF</span>` +
    `<span class="via net ${net ? "on" : ""}" title="${net ? LG("También sale a los nodos enlazados", "Also goes out to the linked nodes") : LG("No sale a los nodos enlazados", "Doesn't go out to the linked nodes")}">🌐 Net${solo ? " " + LG("solo", "only") + " " + rojas.join(", ") : ""}</span>`;
};
const anHoraTxt = (x) => x.h + (x.red ? " 🌐" : "");
const anY = (l) => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + LG(" y ", " and ") + l[l.length - 1];
function anCuandoTxt(a) {
  let t;
  if (a.modo === "una") t = LG("Una vez", "Once") + " · " + anFecha(a.una_vez);
  else if (a.modo === "cada") {
    const m = a.cada_min, c = m % 60 === 0 ? `${m / 60} h` : `${m} min`;
    t = anDiasTxt(a.dias) + " · " + LG(`Cada ${c} de ${a.desde_h} a ${a.hasta_h}`, `Every ${c} from ${a.desde_h} to ${a.hasta_h}`);
  } else if (a.modo === "evento") {
    const m = anY(a.antes.map(String));
    return LG(`${m} min antes de «${a.evento_nombre || "evento borrado"}»`, `${m} min before «${a.evento_nombre || "deleted event"}»`);
  } else t = anDiasTxt(a.dias) + " · " + anY(a.horas.map(anHoraTxt));
  if (a.vig_desde || a.vig_hasta) t += " · " + (a.vig_desde && a.vig_hasta ? LG(`del ${anFecha(a.vig_desde)} al ${anFecha(a.vig_hasta)}`, `from ${anFecha(a.vig_desde)} to ${anFecha(a.vig_hasta)}`)
    : a.vig_desde ? LG("desde el ", "from ") + anFecha(a.vig_desde) : LG("hasta el ", "until ") + anFecha(a.vig_hasta));
  return t;
}
function renderAnuncios() {
  pzCargar();
  const d = S.an, lst = d.anuncios, puede = puedeAnunciar(), act = (d.emisor || {}).actual;
  $("#btnNewAnuncio").classList.toggle("hidden", !puede || !d.asl || S.progSub !== "anuncios");
  $("#anCnt").textContent = lst.length || "";
  $("#anAviso").innerHTML = !d.asl ? `<div class="note warn">${LG("Los anuncios salen al aire solo en nodos AllStar (ASL). Este nodo no es ASL o no tiene número de nodo en Ajustes → Nodo.", "Announcements only go on air on AllStar (ASL) nodes. This node isn't ASL or has no node number in Settings → Node.")}</div>`
    : !d.voz.lista ? `<div class="note warn">${LG("La voz no está configurada", "The voice isn't set up")} (${esc(d.voz.nombre || "")}). ${isAdmin() ? LG("Revisa Ajustes → Voz. Mientras, puedes subir o grabar el audio.", "Check Settings → Voice. Meanwhile you can upload or record the audio.") : LG("Pídele al administrador que la configure; mientras, puedes subir o grabar el audio.", "Ask the administrator to set it up; meanwhile you can upload or record the audio.")}</div>` : "";
  const sig = d.siguiente;
  $("#anNext").innerHTML = act ? `<div class="an-next live"><span class="lbl">${act.estado === "al_aire" ? "📡 " + LG("Al aire", "On air") : "⏳ " + LG("Esperando a que se libere el canal", "Waiting for the channel to clear")}</span><b translate="no">${esc(act.nombre)}</b></div>`
    : sig ? `<div class="an-next"><span class="lbl">${LG("Próximo", "Next")}</span><b translate="no">📢 ${esc(sig.nombre)}</b><span>${anFecha(sig.cuando)} · ${LG("en", "in")} ${fmtLeft(anMinutos(d.ahora, sig.cuando) * 60)} · ${sig.red ? "📻 RF + 🌐 Net" : "📻 RF"}</span></div>` : "";
  if (!lst.length) {
    $("#anList").innerHTML = `<p class="empty">${LG("Todavía no hay anuncios.", "No announcements yet.")}${puede && d.asl ? " " + LG("Crea el primero con «＋ Nuevo anuncio».", "Create the first one with «＋ New announcement».") : ""}</p>`;
  } else $("#anList").innerHTML = lst.map((a) => {
    const enCola = act && act.id === a.id ? act.estado : (d.emisor.en_cola || []).includes(a.id) ? "cola" : "";
    const ult = a.ultimo ? `${LG("Último", "Last")}: ${anFecha(a.ultimo)} ${{ ok: "✓", saltado: "⚠ " + LG("saltado (canal ocupado)", "skipped (channel busy)"), vacio: "○ " + LG("sin contenido", "no content"), reintento: "↻ " + LG("falló; se intentará otra vez", "failed; it will try again"), error: "✗ " + LG("error", "error") }[a.ultimo_estado] || ""}` : LG("Todavía no ha salido", "Hasn't gone out yet");
    return `<div class="card an-card ${a.activo ? "" : "off"} ${enCola ? "live" : ""}">
      <div class="an-top"><h3 translate="no">📢 ${esc(a.nombre)}</h3>
        ${puede ? `<label class="switch" title="${a.activo ? LG("Activo: clic para pausarlo", "Active: click to pause it") : LG("Pausado: clic para activarlo", "Paused: click to activate it")}"><input type="checkbox" data-anon="${a.id}" ${a.activo ? "checked" : ""}><span></span></label>`
          : `<span class="chip ${a.activo ? "ok" : ""}">${a.activo ? LG("Activo", "Active") : LG("Pausado", "Paused")}</span>`}</div>
      <div class="an-via">${anVia(a)}</div>
      <div class="an-que">${a.tipo === "url" ? `🌐 <span translate="no" title="${esc(a.url)}">${esc(String(a.url || "").replace(/^https:\/\//, "").slice(0, 70))}</span> <span class="an-dur">${a.url_falla === "saltar" ? LG("sin respaldo", "no fallback") : LG("con respaldo", "with fallback")}</span>` : a.tipo === "tts" ? `🗣 <span translate="no">«${esc(a.texto.length > 140 ? a.texto.slice(0, 140) + "…" : a.texto)}»</span>` : `🎵 <span translate="no">${esc(a.archivo_nombre || "audio.wav")}</span>`}<span class="an-dur">${fmt(a.duracion)}</span></div>
      ${anVozDe(a) ? `<div class="meta">🎙 ${LG("Voz", "Voice")}: <span translate="no">${esc(anVozNombre(anVozDe(a)))}</span></div>` : ""}
      ${a.enlace && a.enlace.destino ? `<div class="meta">🔗 ${LG("Conecta a", "Connects to")} <b translate="no">${esc(enlaceTxt(a.enlace))}</b>${a.enlace.desconectar === false ? "" : " " + LG("y desconecta al terminar", "and disconnects when done")}${anNet(a) ? "" : ` · <span class="warn-t">⚠ ${LG("solo cuando sale por 🌐 Net, y este anuncio sale solo por RF", "only when it goes out over 🌐 Net, and this announcement is RF only")}</span>`}</div>` : ""}
      <div class="meta">${esc(anCuandoTxt(a))}</div>
      <div class="meta">${enCola === "al_aire" ? "📡 " + LG("Al aire ahora", "On air now") : enCola ? "⏳ " + LG("Esperando canal libre", "Waiting for a clear channel")
        : a.activo && a.proximo ? LG("Próximo", "Next") + ": " + anFecha(a.proximo) + (a.proximo_red ? " · 📻🌐 RF + Net" : " · 📻 RF") : a.activo ? LG("Sin próximos turnos", "No upcoming slots") : ""}${a.creado_por ? ` · <span class="muted">${LG("creado por", "created by")} ${esc(a.creado_por)}</span>` : ""}</div>
      <div class="meta muted">${ult}</div>
      <div class="actions">
        ${a.tipo === "url" ? "" : `<button type="button" class="btn sm ro" data-anplay="${a.id}" data-v="${esc(a.modificado)}">▶ ${LG("Escuchar", "Listen")}</button>`}
        <a class="btn sm ro ${a.tipo === "url" ? "hidden" : ""}" href="api/anuncios/${a.id}/descargar" download title="${LG("Descargar el audio (WAV 8 kHz, el que sale al aire)", "Download the audio (8 kHz WAV, what goes on air)")}">⬇</a>
        ${puede && d.asl ? `<button type="button" class="btn sm danger-soft" data-anaire="${a.id}" ${enCola ? "disabled" : ""}>📡 ${LG("Transmitir ahora", "Transmit now")}</button>` : ""}
        ${puede ? `<button type="button" class="btn sm" data-anedit="${a.id}">✏️ ${LG("Editar", "Edit")}</button>
          <button type="button" class="btn sm ghost" data-andel="${a.id}" title="${LG("Borrar", "Delete")}">🗑</button>` : ""}
      </div></div>`;
  }).join("");
  const log = d.bitacora || [];
  $("#anLogWrap").classList.toggle("hidden", !log.length);
  $("#anLog").innerHTML = log.map((l) => `<div class="an-log-row ${esc(l.estado)}"><span class="when">${anFecha(l.cuando)}</span>
    <b translate="no">${esc(l.nombre)}</b><span>${{ ok: "✓ " + LG("Salió", "Went out"), saltado: "⚠ " + LG("Saltado", "Skipped"), vacio: "○ " + LG("Sin contenido", "No content"), reintento: "↻ " + LG("Se reintenta", "Retrying"), error: "✗ Error" }[l.estado] || esc(l.estado)}</span>
    <small class="muted">${esc(anDetalle(l.detalle || ""))}</small></div>`).join("");
}
let anAudio = null;
$("#anList").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.anplay) {
    if (anAudio && !anAudio.paused && anAudio.dataset.id === b.dataset.anplay) { anAudio.pause(); b.textContent = "▶ " + LG("Escuchar", "Listen"); return; }
    if (anAudio) anAudio.pause();
    $$("#anList [data-anplay]").forEach((x) => (x.textContent = "▶ " + LG("Escuchar", "Listen")));
    anAudio = new Audio(`api/anuncios/${b.dataset.anplay}/audio?v=${encodeURIComponent(b.dataset.v)}`);
    anAudio.dataset.id = b.dataset.anplay;
    anAudio.onended = () => (b.textContent = "▶ " + LG("Escuchar", "Listen"));
    b.textContent = "⏸ " + LG("Detener", "Stop");
    anAudio.play().catch((err) => { toast(err.message, true); b.textContent = "▶ " + LG("Escuchar", "Listen"); });
    return;
  }
  const id = +(b.dataset.anaire || b.dataset.anedit || b.dataset.andel);
  const a = (S.an.anuncios || []).find((x) => x.id === id); if (!a) return;
  if (b.dataset.anedit) return anuncioEditor(a);
  if (b.dataset.andel) {
    if (!(await confirmBox(LG(`¿Borrar el anuncio «${a.nombre}»? No se puede deshacer.`, `Delete the announcement «${a.nombre}»? This can't be undone.`), LG("Borrar", "Delete")))) return;
    await run(() => api("api/anuncios/" + id, { method: "DELETE" }), LG("Anuncio borrado", "Announcement deleted")).catch(() => {});
    return loadAnuncios();
  }
  if (b.dataset.anaire) {
    const destino = await anElegirVia(a);
    if (!destino) return;
    await run(() => api(`api/anuncios/${id}/ahora`, { method: "POST", json: { destino } }), LG("En camino al aire", "On its way to air")).catch(() => {});
    return loadAnuncios();
  }
});
$("#anList").addEventListener("change", async (e) => {
  const t = e.target.closest("[data-anon]"); if (!t) return;
  try { await run(() => api(`api/anuncios/${t.dataset.anon}/activo`, { method: "POST", json: { activo: t.checked } }), t.checked ? LG("Anuncio activado", "Announcement activated") : LG("Anuncio pausado", "Announcement paused")); }
  catch { t.checked = !t.checked; }
  loadAnuncios();
});
$("#btnNewAnuncio").onclick = () => anuncioEditor(null);
/* «Transmitir ahora»: por dónde sale esta vez (marcado el destino de siempre del anuncio) */
function anElegirVia(a) {
  return new Promise((res) => {
    const sinRf = !!(S.cfg && S.cfg.sin_rf);
    const red = sinRf || a.destino === "red";
    openModal(LG("Transmitir ahora", "Transmit now"), `<p translate="no"><b>📢 ${esc(a.nombre)}</b></p>
      <p class="muted">${LG("¿Por dónde sale esta vez? Si alguien está hablando, espera a que se libere el canal.", "Where should it go out this time? If someone is talking, it waits for the channel to clear.")}</p>
      <div class="an-elegir">
        ${sinRf ? "" : `<button type="button" class="btn ${red ? "" : "primary"}" data-via="local"><span class="via rf on">📻 RF</span> ${LG("Solo este nodo", "This node only")}</button>`}
        <button type="button" class="btn ${red ? "primary" : ""}" data-via="red"><span class="via rf on">📻 RF</span><span class="via net on">🌐 Net</span> ${LG("Este nodo y los enlazados", "This node and the linked ones")}</button>
      </div>
      ${sinRf ? `<p class="muted">ⓘ ${LG("Este nodo no tiene radio propio (Ajustes → Nodo): sale por la red.", "This node has no radio of its own (Settings → Node): it goes out over the network.")}</p>` : ""}
      <div class="modal-actions"><button type="button" class="btn" id="anViaNo">${LG("Cancelar", "Cancel")}</button></div>`);
    $("#modalBody").onclick = (e) => {
      const b = e.target.closest("[data-via]"), no = e.target.closest("#anViaNo");
      if (!b && !no) return;
      $("#modalBody").onclick = null; closeModal(); res(b ? b.dataset.via : null);
    };
  });
}

/* Audio del navegador → WAV 8 kHz mono 16 bits, con el pico a -1 dB */
async function aWav8k(blob, nombre) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx || !window.OfflineAudioContext) throw new Error(LG("Este navegador no puede convertir audio", "This browser can't convert audio"));
  let buf;
  try { const ctx = new Ctx(); buf = await ctx.decodeAudioData(await blob.arrayBuffer()); ctx.close && ctx.close(); }
  catch { throw new Error(LG("No pude leer ese audio. Prueba con MP3, WAV, M4A u OGG.", "Couldn't read that audio. Try MP3, WAV, M4A or OGG.")); }
  const RATE = 8000, len = Math.max(1, Math.ceil(buf.duration * RATE));
  const off = new OfflineAudioContext(1, len, RATE);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  let pico = 0; for (let i = 0; i < pcm.length; i++) pico = Math.max(pico, Math.abs(pcm[i]));
  const g = pico > 0.001 ? Math.min(8, 0.89 / pico) : 1;
  const dv = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); dv.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE"); w(12, "fmt ");
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, RATE, true);
  dv.setUint32(28, RATE * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, "data"); dv.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i] * g)); dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
  return { file: new File([dv.buffer], (nombre || "anuncio").replace(/\.[^.]+$/, "") + ".wav", { type: "audio/wav" }), dur: buf.duration };
}

/* ── Programación → Biblioteca de voz (biblioteca.py) ────────────────────── */
async function loadBiblioteca() {
  clearTimeout(S.anT);
  try {
    if (!S.an) S.an = await api("api/anuncios");
    const q = new URLSearchParams({ q: S.biQ || "", orden: S.biOrden || "fecha" });
    S.bi = await api("api/biblioteca?" + q);
    renderBiblioteca();
  } catch (e) { $("#biList").innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
}
function renderBiblioteca() {
  const d = S.bi, puede = puedeAnunciar(), asl = S.an && S.an.asl;
  $("#biCnt").textContent = d.items.length && !S.biQ ? d.items.length : "";
  $("#biNew").classList.toggle("hidden", !puede);
  $("#biTxtLbl").classList.toggle("hidden", !puede || !(S.an && S.an.voz.lista));
  if (!d.items.length) {
    $("#biList").innerHTML = `<p class="empty">${S.biQ ? LG("Nada coincide con la búsqueda.", "Nothing matches the search.")
      : LG("La biblioteca está vacía. Guarda aquí audios para usarlos después: en un anuncio, o transmitirlos una vez.", "The library is empty. Keep audio here to use later: in an announcement, or to transmit once.")}</p>`;
    return;
  }
  $("#biList").innerHTML = d.items.map((b) => {
    const voz = anVozDe(b);
    return `<div class="card an-card bi-card">
      <div class="an-top"><h3 translate="no">📚 ${esc(b.nombre)}</h3><span class="an-dur">${fmt(b.duracion)}</span></div>
      ${b.notas ? `<div class="meta" translate="no">${esc(b.notas)}</div>` : ""}
      <div class="an-que">${b.tipo === "tts" ? `🗣 <span translate="no">«${esc(b.texto.length > 140 ? b.texto.slice(0, 140) + "…" : b.texto)}»</span>` : `🎵 <span translate="no">${esc(b.archivo_nombre || "audio.wav")}</span>`}</div>
      ${voz ? `<div class="meta">🎙 ${LG("Voz", "Voice")}: <span translate="no">${esc(anVozNombre(voz))}</span></div>` : ""}
      <div class="meta muted">${anFecha(b.modificado)}${b.creado_por ? " · " + esc(b.creado_por) : ""}</div>
      <div class="actions">
        <button type="button" class="btn sm ro" data-biplay="${b.id}" data-v="${esc(b.modificado)}">▶ ${LG("Escuchar", "Listen")}</button>
        <a class="btn sm ro" href="api/biblioteca/${b.id}/descargar" download title="${LG("Descargar (WAV 8 kHz)", "Download (8 kHz WAV)")}">⬇</a>
        ${puede && asl ? `<button type="button" class="btn sm danger-soft" data-biaire="${b.id}">📡 ${LG("Transmitir ahora", "Transmit now")}</button>
          <button type="button" class="btn sm" data-biprog="${b.id}" title="${LG("Abre un anuncio nuevo con este audio (se copia)", "Opens a new announcement with this audio (it's copied)")}">📢 ${LG("Programar como anuncio", "Schedule as announcement")}</button>` : ""}
        ${puede ? `<button type="button" class="btn sm" data-biedit="${b.id}">✏️ ${LG("Editar", "Edit")}</button>
          <button type="button" class="btn sm ghost" data-bidup="${b.id}" title="${LG("Duplicar", "Duplicate")}">⧉</button>
          <button type="button" class="btn sm ghost" data-bidel="${b.id}" title="${LG("Borrar", "Delete")}">🗑</button>` : ""}
      </div></div>`;
  }).join("");
}
let biAudio = null;
$("#biList").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.biplay) {
    const L = "▶ " + LG("Escuchar", "Listen");
    if (biAudio && !biAudio.paused && biAudio.dataset.id === b.dataset.biplay) { biAudio.pause(); b.textContent = L; return; }
    if (biAudio) biAudio.pause();
    $$("#biList [data-biplay]").forEach((x) => (x.textContent = L));
    biAudio = new Audio(`api/biblioteca/${b.dataset.biplay}/audio?v=${encodeURIComponent(b.dataset.v)}`);
    biAudio.dataset.id = b.dataset.biplay; biAudio.onended = () => (b.textContent = L);
    b.textContent = "⏸ " + LG("Detener", "Stop");
    biAudio.play().catch((err) => { toast(err.message, true); b.textContent = L; });
    return;
  }
  const id = +(b.dataset.biaire || b.dataset.biprog || b.dataset.biedit || b.dataset.bidup || b.dataset.bidel);
  const it = (S.bi.items || []).find((x) => x.id === id); if (!it) return;
  if (b.dataset.biedit) return bibEditor(it);
  if (b.dataset.biprog) { progSubTab("anuncios"); return anuncioEditor(null, it); }
  if (b.dataset.bidup) { await run(() => api(`api/biblioteca/${id}/duplicar`, { method: "POST" }), LG("Duplicado", "Duplicated")).catch(() => {}); return loadBiblioteca(); }
  if (b.dataset.bidel) {
    if (!(await confirmBox(LG(`¿Borrar «${it.nombre}» de la biblioteca? Los anuncios que ya lo usan no cambian (tienen su copia).`, `Delete «${it.nombre}» from the library? Announcements already using it don't change (they have their own copy).`), LG("Borrar", "Delete")))) return;
    await run(() => api("api/biblioteca/" + id, { method: "DELETE" }), LG("Borrado", "Deleted")).catch(() => {});
    return loadBiblioteca();
  }
  if (b.dataset.biaire) {
    const destino = await anElegirVia({ nombre: it.nombre, destino: "local" });
    if (!destino) return;
    await run(() => api(`api/biblioteca/${id}/ahora`, { method: "POST", json: { destino } }), LG("En camino al aire", "On its way to air")).catch(() => {});
  }
});
$("#biQ").addEventListener("input", (e) => { clearTimeout(S.biQT); S.biQT = setTimeout(() => { S.biQ = e.target.value.trim(); loadBiblioteca(); }, 300); });
$("#biOrden").onchange = (e) => { S.biOrden = e.target.value; loadBiblioteca(); };
$("#biNew").onclick = () => bibEditor(null);
$("#biTxtMany").onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = ""; if (!files.length) return;
  const max = (S.bi && S.bi.max_lote) || 20;
  if (files.length > max) return toast(LG(`Máximo ${max} archivos a la vez`, `${max} files at most`), true);
  try {
    const archivos = [];
    for (const f of files) archivos.push({ nombre: f.name, texto: await leerTxt(f) });
    const r = await run(() => api("api/biblioteca/txt", { method: "POST", json: { archivos } }), LG(`Generando ${files.length} audios…`, `Generating ${files.length} audios…`));
    const mal = r.resultados.filter((x) => !x.ok);
    toast(LG(`${r.resultados.length - mal.length} agregados`, `${r.resultados.length - mal.length} added`) + (mal.length ? " · ⚠ " + mal.map((x) => x.nombre + ": " + x.error).join(" · ") : ""), !!mal.length);
  } catch (err) { toast(err.message, true); }
  loadBiblioteca();
};
function bibEditor(b) {
  const d = S.an, nuevo = !b;
  b = b || { nombre: "", notas: "", tipo: d.voz.lista ? "tts" : "audio", texto: "", voz: "" };
  const ed = { tipo: b.tipo, archivo: null, archivoNombre: b.archivo_nombre || "", dur: b.duracion || 0, voz: Object.assign({}, anVozDe(b) || {}) };
  const max = (S.bi && S.bi.max_seg) || 170, maxC = d.max_chars || 2000;
  const puedeGrabar = !!(window.isSecureContext && navigator.mediaDevices && window.MediaRecorder);
  const vars = (d.voz.variables || []).map(([v, t]) => `<button type="button" class="chip" data-anvar="${esc(v)}" title="${esc(LG(t, AN_VAR_EN[v] || t))}" translate="no">${esc(v)}</button>`).join("");
  openModal(nuevo ? LG("Agregar a la biblioteca", "Add to the library") : LG("Editar audio de la biblioteca", "Edit library audio"), `<form id="biForm" class="an-form" autocomplete="off">
    <label>${LG("Nombre", "Name")}<input name="nombre" maxlength="80" required value="${esc(b.nombre)}" placeholder="${LG("Bienvenida a la red", "Net welcome")}"></label>
    <label>${LG("Notas (opcional)", "Notes (optional)")}<input name="notas" maxlength="500" value="${esc(b.notas || "")}"></label>
    <div class="an-sec"><b>${LG("Qué dice", "What it says")}</b>
      <div class="seg" id="biTipo">
        <button type="button" data-tipo="tts">🗣 ${LG("Texto → voz", "Text → voice")}</button>
        <button type="button" data-tipo="audio">🎵 ${LG("Subir audio", "Upload audio")}</button>
        ${puedeGrabar ? `<button type="button" data-tipo="grabar">🎙 ${LG("Grabar aquí", "Record here")}</button>` : ""}
      </div>
      <div data-pane="tts"><textarea name="texto" rows="4" maxlength="${maxC}">${esc(b.texto || "")}</textarea>
        <div class="row gap wrap an-txtbar"><label class="btn sm ghost" style="margin:0">📄 ${LG("Cargar .txt", "Load .txt")}<input type="file" id="anTxt" accept=".txt,text/plain" hidden></label><small class="muted" id="anCuenta"></small></div>
        <div class="an-vars"><span class="muted">${LG("Variables", "Variables")}:</span> ${vars}</div>
        ${d.voz.motor === "azure" ? `<details class="an-vozsel" id="anVozSel" ${anVozDe(b) ? "open" : ""}><summary>🎙 ${LG("Voz", "Voice")}: <span id="anVozRes"></span></summary>
          <div class="grid2"><label>${LG("Voz", "Voice")}<select id="anVozV"><option value="">${LG("La de Ajustes", "The one in Settings")}</option></select></label>
            <label>${LG("Estilo", "Style")}<select id="anVozE"><option value="general">general</option></select></label>
            <label>${LG("Velocidad (%)", "Speed (%)")}<input id="anVozR" type="number" min="50" max="200"></label>
            <label>${LG("Tono (Hz)", "Pitch (Hz)")}<input id="anVozP" type="number" min="-50" max="50"></label></div></details>` : ""}
        <div class="row gap wrap"><button type="button" class="btn sm" id="anVozPlay">▶ ${LG("Escuchar", "Listen")}</button><span class="muted" id="anVozMsg">${esc(d.voz.nombre || "")}</span></div></div>
      <div data-pane="audio" class="hidden"><label class="btn sm" style="margin:0">📁 ${LG("Elegir archivo", "Choose file")}<input type="file" id="biFile" accept="audio/*" hidden></label>
        <span class="muted" id="biFileMsg">${ed.archivoNombre ? esc(ed.archivoNombre) + " · " + fmt(ed.dur) : LG("MP3, WAV, M4A u OGG", "MP3, WAV, M4A or OGG")}</span></div>
      <div data-pane="grabar" class="hidden"><button type="button" class="btn sm" id="biRec">⏺ ${LG("Grabar", "Record")}</button> <span class="muted" id="biRecMsg">${LG("Habla cerca del micrófono", "Speak close to the microphone")}</span></div>
      <audio id="anPrev" controls class="hidden"></audio>
      <small class="muted">${LG(`Máximo ${max} s. Si el texto lleva variables ({hora}, {fecha_larga}…), la voz se hace otra vez al transmitirse.`, `${max} s maximum. If the text has variables ({hora}, {fecha_larga}…), the voice is made again when it's transmitted.`)}</small>
    </div>
    <div class="modal-actions"><button type="button" class="btn" id="biCancel">${LG("Cancelar", "Cancel")}</button><button class="btn primary" id="biSave">${LG("Guardar", "Save")}</button></div>
  </form>`);
  const f = $("#biForm"), prev = $("#anPrev");
  const oye = (url) => { prev.src = url; prev.classList.remove("hidden"); prev.play().catch(() => {}); };
  const setTipo = (t) => {
    ed.tipo = t === "tts" ? "tts" : "audio";
    $$("#biTipo button").forEach((x) => x.classList.toggle("active", x.dataset.tipo === t));
    $$("#biForm [data-pane]").forEach((p) => p.classList.toggle("hidden", p.dataset.pane !== t));
  };
  setTipo(b.tipo === "audio" ? "audio" : "tts");
  if (!nuevo && b.tipo === "audio") { prev.src = `api/biblioteca/${b.id}/audio?v=${encodeURIComponent(b.modificado)}`; prev.classList.remove("hidden"); }
  $("#biTipo").onclick = (e) => { const x = e.target.closest("[data-tipo]"); if (x) setTipo(x.dataset.tipo); };
  const cuenta = () => { const n = f.texto.value.length; $("#anCuenta").textContent = `${n.toLocaleString()} / ${maxC.toLocaleString()} ${LG("caracteres", "characters")}`; };
  f.texto.addEventListener("input", cuenta); cuenta();
  f.addEventListener("click", (e) => {
    const x = e.target.closest(".an-vars [data-anvar]"); if (!x) return;
    const t = f.texto, p = t.selectionStart ?? t.value.length;
    t.value = t.value.slice(0, p) + x.dataset.anvar + t.value.slice(t.selectionEnd ?? p); t.focus(); cuenta();
  });
  $("#anTxt").onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = ""; if (!file) return;
    try {
      let t = await leerTxt(file);
      if (t.length > maxC) { toast(LG(`Se cortó a ${maxC} caracteres`, `Cut to ${maxC} characters`), true); t = t.slice(0, maxC); }
      f.texto.value = t; if (!f.nombre.value.trim()) f.nombre.value = file.name.replace(/\.[^.]+$/, "").slice(0, 80);
      cuenta(); setTipo("tts");
    } catch (err) { toast(err.message, true); }
  };
  if ($("#anVozSel")) anVozPanel(ed, d);
  $("#anVozPlay").onclick = async () => {
    const x = $("#anVozPlay"); busy(x, true, LG("Generando…", "Generating…"));
    try { const r = await api("api/anuncios/voz", { method: "POST", json: { texto: f.texto.value, voz: anVozDatos(ed) } });
      $("#anVozMsg").textContent = fmt(r.duracion) + (r.duracion > max ? " · ⚠ " + LG("muy largo", "too long") : ""); oye(r.url);
    } catch (err) { toast(err.message, true); } finally { busy(x, false); }
  };
  $("#biFile").onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    $("#biFileMsg").textContent = LG("Convirtiendo…", "Converting…");
    try {
      const r = await aWav8k(file, file.name);
      if (r.dur > max + 0.5) throw new Error(LG(`Dura ${Math.round(r.dur)} s; el máximo es ${max} s`, `It's ${Math.round(r.dur)} s long; the maximum is ${max} s`));
      ed.archivo = r.file; ed.archivoNombre = file.name; ed.dur = r.dur;
      $("#biFileMsg").textContent = `${file.name} · ${fmt(r.dur)}`; oye(URL.createObjectURL(r.file));
    } catch (err) { $("#biFileMsg").textContent = "⚠ " + err.message; ed.archivo = null; }
  };
  if (puedeGrabar) $("#biRec").onclick = async () => {
    const x = $("#biRec");
    if (ed.rec) { ed.rec.stop(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { toast(LG("No hay permiso para usar el micrófono", "No permission to use the microphone"), true); return; }
    const trozos = [], rec = new MediaRecorder(stream); ed.rec = rec;
    const t0 = Date.now(), reloj = setInterval(() => {
      const sg = (Date.now() - t0) / 1000;
      $("#biRecMsg").textContent = `⏺ ${fmt(sg)} ${LG("de", "of")} ${max} s`;
      if (sg >= max) rec.stop();
    }, 250);
    rec.ondataavailable = (ev) => ev.data.size && trozos.push(ev.data);
    rec.onstop = async () => {
      clearInterval(reloj); stream.getTracks().forEach((t) => t.stop()); ed.rec = null;
      x.textContent = "⏺ " + LG("Grabar otra vez", "Record again");
      try {
        const r = await aWav8k(new Blob(trozos, { type: rec.mimeType }), "grabacion");
        ed.archivo = r.file; ed.archivoNombre = LG("Grabación", "Recording") + " " + new Date().toLocaleDateString(); ed.dur = r.dur;
        $("#biRecMsg").textContent = `${LG("Grabado", "Recorded")} · ${fmt(r.dur)}`; oye(URL.createObjectURL(r.file));
      } catch (err) { $("#biRecMsg").textContent = "⚠ " + err.message; }
    };
    rec.start(); x.textContent = "⏹ " + LG("Terminar", "Stop");
  };
  $("#biCancel").onclick = () => { if (ed.rec) ed.rec.stop(); closeModal(); };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("datos", JSON.stringify({ nombre: f.nombre.value, notas: f.notas.value, tipo: ed.tipo, texto: f.texto.value, voz: anVozDatos(ed) }));
    if (ed.tipo === "audio" && ed.archivo) fd.append("archivo", ed.archivo, ed.archivo.name);
    const x = $("#biSave"); busy(x, true, ed.tipo === "tts" ? LG("Generando voz…", "Generating voice…") : LG("Guardando…", "Saving…"));
    try {
      await run(() => api(nuevo ? "api/biblioteca" : "api/biblioteca/" + b.id, { method: nuevo ? "POST" : "PUT", form: fd }), LG("Guardado en la biblioteca", "Saved to the library"));
      closeModal(); loadBiblioteca();
    } catch {} finally { busy(x, false); }
  };
}

/* ── Programación → Avisos ─────────────────────────────────────────────────────
   La fuente de avisos (avisos.py) vista desde la programación. Prenderla, su dirección y cada cuánto revisa siguen
   en Ajustes → Voz (administrador); aquí un operador cambia la voz de los avisos y hasta dónde llegan, y cualquiera
   con «Solo lectura» ve el estado y lo último que se dijo. */
const AV_PRUEBA = "Este es un aviso de prueba de la fuente de avisos. Así se van a oír los avisos de este nodo.";
async function loadAvisosTab() {
  const box = $("#avPane");
  let d;
  try { d = await api("api/fuente-avisos"); } catch (e) { box.innerHTML = `<p class="muted">⚠ ${esc(e.message)}</p>`; return; }
  if (S.progSub !== "avisos") return;
  const puede = puedeAnunciar(), admin = S.me && S.me.rol === "admin", i = d.info || {};
  const estado = !d.url ? LG("Sin dirección", "No address") : d.on ? LG("Encendida", "On") : LG("Apagada", "Off");
  const dest = d.sin_rf ? "red" : d.destino;
  const ESTADO = { ok: "✓ " + LG("Salió", "Went out"), saltado: "⚠ " + LG("Saltado", "Skipped"), error: "✗ Error" };
  const nomGeneral = d.voz_avisos && d.voz_avisos.azure_voice ? anVozNombre(d.voz_avisos) : LG("la de Ajustes", "the one in Settings") + " (" + d.voz.nombre + ")";
  const nomTipo = (t) => ((d.voces_tipo || {})[t] ? anVozNombre(d.voces_tipo[t]) : LG("la de todos los avisos", "the one for all alerts"));
  const tituloTipo = (t) => { const n = (d.nombres_tipo || {})[t]; return n && n !== t ? `${n} (${t})` : t; };
  const encendida = d.on && d.url;
  const viaRed = dest === "red";
  const host = String(d.url || "").replace(/^https?:\/\//, "").split("/")[0];
  box.innerHTML = `
    ${encendida ? "" : `<div class="note warn">${!d.url ? LG("La fuente de avisos no tiene dirección.", "The alerts feed has no address.") : LG("La fuente de avisos está apagada.", "The alerts feed is off.")}
      ${admin ? LG("Se prende y se le pone la dirección en ", "Turn it on and set its address in ") + `<a href="#ajustes">${LG("Ajustes → Voz → Fuente de avisos", "Settings → Voice → Alerts feed")}</a>.`
        : LG("Un administrador la prende en Ajustes → Voz.", "An administrator turns it on in Settings → Voice.")}</div>`}
    ${encendida ? `<div class="an-next"><span class="lbl">📣 ${LG("Fuente de avisos", "Alerts feed")}</span><b translate="no">${esc(host)}</b>
      <span>${LG(`Revisa cada ${d.cada_min} min`, `Checks every ${d.cada_min} min`)}${i.ultimo ? ` · ${LG("última vez", "last time")} ${esc(i.ultimo)}` : ""}</span></div>` : ""}
    <div class="cards av-cards">
      <div class="card an-card ${encendida ? "" : "off"}">
        <div class="an-top"><h3>📣 ${LG("Fuente de avisos", "Alerts feed")}</h3><span class="chip ${encendida ? "ok" : ""}">${estado}</span></div>
        <div class="an-via"><span class="via rf on">📻 RF</span><span class="via net ${viaRed ? "on" : ""}">🌐 Net</span></div>
        ${d.url ? `<div class="an-que">🌐 <span translate="no" title="${esc(d.url)}">${esc(String(d.url).replace(/^https:\/\//, "").slice(0, 70))}</span></div>` : ""}
        ${i.resultado ? `<div class="meta">${LG("Última revisión", "Last check")}: ${esc(i.resultado)}</div>` : ""}
        <div class="meta muted">${LG("Los avisos van por la cola de los anuncios: esperan a que el canal esté libre, nunca interrumpen un evento y un aviso largo sale en tramos. Qué avisos hay y cuándo salen lo decide el servidor de la lista.",
          "Alerts go through the announcement queue: they wait for a free channel, never interrupt an event, and a long alert goes out in parts. Which alerts there are and when they go out is decided by the list's server.")}</div>
        ${puede && d.url ? `<div class="actions"><button type="button" class="btn sm ro" id="avProbar">🔎 ${LG("Probar la fuente", "Test the feed")}</button></div><div id="avProbado" class="meta muted"></div>` : ""}
      </div>
      <div class="card an-card">
        <div class="an-top"><h3>🎙 ${LG("Cómo se dicen", "How they are said")}</h3></div>
        ${!puede ? `<div class="meta">🎙 ${LG("Todos los avisos", "All alerts")}: <span translate="no">${esc(nomGeneral)}</span></div>` +
            d.tipos.map((t) => `<div class="meta">🎙 <b translate="no">${esc(tituloTipo(t))}</b>: <span translate="no">${esc(nomTipo(t))}</span></div>`).join("")
          : d.voz.motor === "azure" ? `<label>${LG("Para", "For")}<select id="avPara"></select>
            <small class="muted">${d.tipos.length ? LG("Los tipos salen de la lista de avisos (su catálogo «tipos» o el «tipo» de cada aviso). Un tipo sin voz propia sale con la de todos los avisos.", "The types come from the alerts list (its «tipos» catalog or each alert's «tipo»). A type without a voice of its own uses the one for all alerts.")
              : LG("Cuando la lista mande avisos con «tipo» (clima espacial, satélites…), aquí se le podrá dar una voz a cada tipo.", "When the list sends alerts with a «tipo» (space weather, satellites…), each type can get its own voice here.")}</small></label>
            <div id="avVozBox"></div>`
          : `<p class="muted">${LG(`La voz es la de Ajustes (${esc(d.voz.nombre)}). Una voz propia para los avisos, como en los anuncios, es solo con Azure.`,
            `The voice is the one in Settings (${esc(d.voz.nombre)}). A voice of their own, as in announcements, is only with Azure.`)}</p>`}
        <label>${LG("Hasta dónde llegan", "How far they reach")}<select id="avDestino" ${puede && !d.sin_rf ? "" : "disabled"}>
          <option value="red" ${dest === "red" ? "selected" : ""}>📻 RF + 🌐 Net — ${LG("este nodo y los enlazados (un aviso puede pedir solo RF)", "this node and the linked ones (an alert can ask for RF only)")}</option>
          <option value="local" ${dest === "local" ? "selected" : ""}>📻 RF — ${LG("solo este nodo, aunque el aviso pida la red", "this node only, even if the alert asks for the network")}</option></select>
          ${d.sin_rf ? `<small class="muted">${LG("Este nodo no tiene RF: todo sale por la red.", "This node has no RF: everything goes out over the network.")}</small>` : ""}</label>
        ${puede ? enlaceHtml("av", d.enlace) : d.enlace && d.enlace.destino ? `<div class="meta">🔗 ${LG("Antes de cada aviso conecta a", "Before each alert it connects to")} <b translate="no">${esc(enlaceTxt(d.enlace))}</b></div>` : ""}
        ${puede ? `<div class="actions"><button type="button" class="btn sm ro" id="avEscuchar">▶ ${LG("Escuchar", "Listen")}</button><button type="button" class="btn sm primary" id="avGuardar">💾 ${LG("Guardar", "Save")}</button><span class="muted" id="avMsg"></span></div>
          <audio id="avAudio" controls class="hidden" style="width:100%;margin-top:8px"></audio>`
          : `<div class="meta muted">${LG("La voz y el destino los cambia un operador.", "An operator changes the voice and the reach.")}</div>`}
      </div>
    </div>
    <details class="an-logwrap" ${d.recientes.length ? "" : "open"}><summary>${LG("Bitácora de avisos", "Alerts log")} <span class="muted">(${d.recientes.length})</span></summary>
      ${d.recientes.length ? d.recientes.map((l) => `<div class="an-log-row ${esc(l.estado)}"><span class="when">${anFecha(l.cuando)}</span>
        <b translate="no">${esc(l.nombre.replace(/^Aviso · /, ""))}</b><span>${ESTADO[l.estado] || esc(l.estado)}</span>
        <small class="muted">${esc(anDetalle(l.detalle || ""))}</small></div>`).join("") : `<p class="muted">${LG("Todavía no ha salido ningún aviso.", "No alert has gone out yet.")}</p>`}
    </details>`;
  if (!puede) return;
  // Voces: "" = todos los avisos; cada tipo, la suya ({} = la de todos los avisos). Se edita una a la vez con el panel
  // de voz de los anuncios; al cambiar de «Para» se guarda lo editado en `voces` y se pinta el panel del otro.
  const voces = { "": Object.assign({}, d.voz_avisos || {}) };
  d.tipos.forEach((t) => { voces[t] = Object.assign({}, (d.voces_tipo || {})[t] || {}); });
  let para = "";
  const ed = { voz: Object.assign({}, voces[""]) };
  const pintarPara = () => {
    const sel = $("#avPara"); if (!sel) return;
    const resumen = (t) => (voces[t] && voces[t].azure_voice ? anVozNombre(voces[t]) : t ? LG("la de todos los avisos", "the one for all alerts") : LG("la de Ajustes", "the one in Settings"));
    sel.innerHTML = `<option value="">${LG("Todos los avisos", "All alerts")} · ${esc(resumen(""))}</option>` +
      d.tipos.map((t) => `<option value="${esc(t)}" ${t === para ? "selected" : ""}>${esc(tituloTipo(t))} · ${esc(resumen(t))}</option>`).join("");
  };
  const pintarVoz = () => {
    const box = $("#avVozBox"); if (!box) return;
    box.innerHTML = `<details class="an-vozsel" id="anVozSel" open><summary>🎙 ${LG("Voz", "Voice")}: <span id="anVozRes"></span></summary>
      <div class="grid2"><label>${LG("Voz", "Voice")}<select id="anVozV"><option value=""></option></select></label>
        <label>${LG("Estilo", "Style")}<select id="anVozE"><option value="general">general</option></select></label>
        <label>${LG("Velocidad (%)", "Speed (%)")}<input id="anVozR" type="number" min="50" max="200"></label>
        <label>${LG("Tono (Hz)", "Pitch (Hz)")}<input id="anVozP" type="number" min="-50" max="50"></label></div></details>`;
    // en un tipo, «seguir la base» es seguir la voz de todos los avisos (o la de Ajustes si esa tampoco hay)
    const base = para && voces[""].azure_voice ? voces[""] : d.voz.ajustes;
    anVozPanel(ed, { voz: Object.assign({}, d.voz, { ajustes: base }) }, para ? LG("La de todos los avisos", "The one for all alerts") : LG("La de Ajustes", "The one in Settings"));
  };
  const guardarPara = () => { voces[para] = anVozDatos(ed); };
  if ($("#avPara")) {
    pintarPara(); pintarVoz();
    $("#avPara").onchange = (e) => { guardarPara(); para = e.target.value; ed.voz = Object.assign({}, voces[para] || {}); pintarPara(); pintarVoz(); };
  }
  $("#avEscuchar").onclick = async () => {
    const b = $("#avEscuchar"); busy(b, true, LG("Generando…", "Generating…"));
    const v = anVozDatos(ed), voz = v.azure_voice ? v : para ? voces[""] : {};
    try { const r = await api("api/anuncios/voz", { method: "POST", json: { texto: AV_PRUEBA, voz } }); $("#avMsg").textContent = fmt(r.duracion);
      const au = $("#avAudio"); au.src = r.url; au.classList.remove("hidden"); au.play().catch(() => {}); }
    catch (e) { toast(e.message, true); } finally { busy(b, false); }
  };
  enlaceVivo("av");
  $("#avGuardar").onclick = async () => {
    let enlace;
    try { enlace = enlaceLeer("av"); } catch (err) { return toast(err.message, true); }
    if ($("#avPara")) guardarPara();
    const vt = {}; d.tipos.forEach((t) => { vt[t] = voces[t] || {}; });
    await run(() => api("api/fuente-avisos", { method: "PUT", json: Object.assign({ destino: $("#avDestino").value, enlace },
      $("#avPara") ? { voz: voces[""], voces_tipo: vt } : {}) }), LG("Avisos guardados", "Alerts saved"));
    if ($("#avPara")) pintarPara();
  };
  if ($("#avProbar")) $("#avProbar").onclick = async () => {
    const out = $("#avProbado"); out.textContent = LG("Probando…", "Testing…");
    try { out.innerHTML = avisosProbadoHtml(await api("api/fuente-avisos/probar", { method: "POST", json: {} })); }
    catch (e) { out.textContent = "⚠ " + e.message; }
  };
}

/* Voz propia de un anuncio (Azure): {} o {azure_voice, azure_style, azure_rate, azure_pitch} */
function anVozDe(a) {
  let v = a && a.voz;
  if (typeof v === "string") { try { v = v ? JSON.parse(v) : null; } catch { v = null; } }
  return v && v.azure_voice ? v : null;
}
const anVozNombre = (v) => {
  const n = String(v.azure_voice || "").replace(/^[a-z]{2,3}-[A-Z0-9]{2,8}-/, "").replace(/Neural$/, "");
  const ex = [v.azure_style && v.azure_style !== "general" ? v.azure_style : "", +v.azure_rate && +v.azure_rate !== 100 ? v.azure_rate + " %" : "",
    +v.azure_pitch ? (v.azure_pitch > 0 ? "+" : "") + v.azure_pitch + " Hz" : ""].filter(Boolean);
  return n + (ex.length ? " · " + ex.join(" · ") : "");
};
function anVozDatos(ed) {
  const v = ed.voz || {};
  return v.azure_voice ? { azure_voice: v.azure_voice, azure_style: v.azure_style || "general",
    azure_rate: +v.azure_rate || 100, azure_pitch: +v.azure_pitch || 0 } : {};
}
async function anVozPanel(ed, d, etq) {
  etq = etq || LG("La de Ajustes", "The one in Settings");
  // Estilo, velocidad y tono se pueden cambiar también con la voz de Ajustes: si algo es distinto
  // de Ajustes se guarda como voz propia del anuncio; si todo es igual, el anuncio sigue a Ajustes.
  const base = d.voz.ajustes || {}, selV = $("#anVozV"), selE = $("#anVozE"), r = $("#anVozR"), p = $("#anVozP");
  const bV = base.azure_voice || "es-MX-DaliaNeural", bE = base.azure_style || "general", bR = +base.azure_rate || 100, bP = +base.azure_pitch || 0;
  const baseNom = anVozNombre({ azure_voice: bV, azure_style: bE, azure_rate: bR, azure_pitch: bP });
  const res = () => { $("#anVozRes").textContent = ed.voz.azure_voice ? anVozNombre(ed.voz) : etq.charAt(0).toLowerCase() + etq.slice(1) + " (" + baseNom + ")"; };
  const estilos = (quiero) => {
    const v = (S.anVoces || []).find((x) => x.name === (selV.value || bV));
    const lista = ["general"].concat((v && v.styles) || []).concat(quiero && quiero !== "general" ? [quiero] : []);
    const ok = lista.includes(quiero) ? quiero : "general";
    selE.innerHTML = lista.filter((x, i, arr) => arr.indexOf(x) === i).map((x) => `<option ${x === ok ? "selected" : ""}>${esc(x)}</option>`).join("");
  };
  const usar = () => {
    const st = selE.value || "general", rr = +r.value || 100, pp = +p.value || 0;
    ed.voz = !selV.value && st === bE && rr === bR && pp === bP ? {}
      : { azure_voice: selV.value || bV, azure_style: st, azure_rate: rr, azure_pitch: pp };
    res();
  };
  const ya = ed.voz.azure_voice || "";
  r.value = ed.voz.azure_rate || bR; p.value = ed.voz.azure_pitch ?? bP;
  if (ya) selV.insertAdjacentHTML("beforeend", `<option value="${esc(ya)}" selected>${esc(ya)}</option>`);
  estilos(ed.voz.azure_style || bE);
  res();
  selV.onchange = () => { estilos(selE.value); usar(); };
  selE.onchange = r.oninput = p.oninput = usar;
  if (!S.anVoces) {
    try { S.anVoces = (await api("api/anuncios/voces")).voces; } catch (e) { toast(e.message, true); S.anVoces = null; return; }
  }
  const lista = S.anVoces;
  selV.innerHTML = `<option value="">${esc(etq)} (${esc(baseNom)})</option>` + lista.map((v) =>
    `<option value="${esc(v.name)}" ${v.name === ya ? "selected" : ""}>${esc(v.display)} · ${esc(v.locale)} · ${esc(LG(v.gender, { Female: "Female", Male: "Male" }[v.gender] || v.gender))}</option>`).join("") +
    (ya && !lista.some((v) => v.name === ya) ? `<option value="${esc(ya)}" selected>⚠ ${esc(ya)} (${LG("ya no existe", "no longer exists")})</option>` : "");
  estilos(ed.voz.azure_style || bE);
}
/* Archivo .txt → texto: UTF-8 y, si no lo es, Windows-1252 (el Bloc de notas viejo). Renglón en blanco = pausa breve. */
async function leerTxt(file) {
  if (file.size > 200000) throw new Error(LG("Ese archivo es muy grande para un anuncio", "That file is too big for an announcement"));
  const buf = await file.arrayBuffer();
  let t;
  try { t = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch { t = new TextDecoder("windows-1252").decode(buf); }
  return t.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

async function anTotAviso() {
  const f = $("#setForm"), h = $("#anTotHint"); if (!h) return;
  if (S.vozTot === undefined) { try { S.vozTot = (await api("api/anuncios")).tot_s; } catch { S.vozTot = null; } }
  const seg = +f.anuncio_max_seg.value || 60, tot = S.vozTot;
  h.classList.toggle("warn-txt", !!(tot && seg >= tot - 5));
  h.textContent = LG("De 30 a 170 s. Por omisión 60.", "From 30 to 170 s. Default 60.") + (tot
    ? " " + (seg >= tot - 5 ? "⚠ " + LG(`El TOT de este nodo es de ${tot} s: un anuncio tan largo lo cortaría. Déjalo al menos 5 s abajo, y revisa el TOT de los nodos enlazados.`,
        `This node's TOT is ${tot} s: an announcement that long would be cut. Keep it at least 5 s below, and check the TOT of the linked nodes.`)
      : LG(`TOT de este nodo: ${tot} s (revisa también el de los nodos enlazados).`, `This node's TOT: ${tot} s (check the linked nodes' too).`)) : "");
}
$("#setForm").anuncio_max_seg.addEventListener("input", anTotAviso);
function anuncioEditor(a, base) {
  const d = S.an, nuevo = !a;
  a = a || { nombre: "", tipo: d.voz.lista ? "tts" : "audio", texto: "", dias: "0123456", modo: "horas", horas: [{ h: "09:00", red: false }], antes: [15, 5], evento_id: 0, cada_min: 60,
    desde_h: "08:00", hasta_h: "22:00", una_vez: "", vig_desde: "", vig_hasta: "", destino: S.cfg && S.cfg.sin_rf ? "red" : "local", activo: true };
  if (base) Object.assign(a, { nombre: base.nombre, tipo: base.tipo, texto: base.texto || "", voz: base.voz || "",
    archivo_nombre: base.archivo_nombre || "", duracion: base.duracion || 0 });
  const ed = { tipo: a.tipo, horas: a.horas.map((x) => ({ h: x.h, red: !!x.red })), antes: (a.antes || []).slice(), archivo: null, archivoNombre: a.archivo_nombre || "", dur: a.duracion || 0 };
  const puedeGrabar = !!(window.isSecureContext && navigator.mediaDevices && window.MediaRecorder);
  const vars = (d.voz.variables || []).map(([v, t]) => `<button type="button" class="chip" data-anvar="${esc(v)}" title="${esc(LG(t, AN_VAR_EN[v] || t))}" translate="no">${esc(v)}</button>`).join("");
  openModal(nuevo ? LG("Nuevo anuncio", "New announcement") : LG("Editar anuncio", "Edit announcement"), `<form id="anForm" class="an-form" autocomplete="off">
    <label>${LG("Nombre", "Name")}<input name="nombre" maxlength="80" required value="${esc(a.nombre)}" placeholder="${LG("Red de los martes", "Tuesday net")}"></label>
    <div class="an-sec"><b>${LG("Qué dice", "What it says")}</b>
      <div class="seg" id="anTipo">
        <button type="button" data-tipo="tts">🗣 ${LG("Texto → voz", "Text → voice")}</button>
        <button type="button" data-tipo="audio">🎵 ${LG("Subir audio", "Upload audio")}</button>
        ${isAdmin() || a.tipo === "url" ? `<button type="button" data-tipo="url" title="${LG("El texto se baja de una dirección justo antes de salir", "The text is downloaded from an address right before it goes out")}">🌐 ${LG("Desde una dirección", "From an address")}</button>` : ""}
        ${puedeGrabar ? `<button type="button" data-tipo="grabar">🎙 ${LG("Grabar aquí", "Record here")}</button>` : ""}
      </div>
      <div data-pane="url" class="hidden an-url">
        <label>${LG("Dirección del texto", "Text address")}<input name="url" type="url" maxlength="500" value="${esc(a.url || "")}" placeholder="https://…/pronostico.txt" spellcheck="false" autocapitalize="off" ${isAdmin() ? "" : "readonly title=\"" + LG("Solo un administrador cambia la dirección", "Only an administrator changes the address") + "\""}></label>
        <small class="muted an-hint">ⓘ ${LG(`Texto plano por https. Se baja justo antes de salir, ya con el canal libre, y le aplica las variables y el diccionario. Si el servidor responde 204, o la cabecera X-HAMNA-Vence ya pasó, ese día no sale (no es error). Si dura más de ${d.max_seg} s se divide en tramos, solo entre párrafos (separados por un renglón en blanco), con una pausa entre ellos para que el TOT vuelva a empezar.`,
          `Plain text over https. It's downloaded right before it goes out, with the channel already clear, and gets the variables and the dictionary. If the server answers 204, or the X-HAMNA-Vence header has passed, it doesn't go out that day (not an error). If it's longer than ${d.max_seg} s it's split into parts, only between paragraphs (separated by a blank line), with a pause between them so the TOT starts over.`)}</small>
        <label>${LG("Si la dirección falla", "If the address fails")}<select name="url_falla"><option value="respaldo">${LG("Decir el texto de respaldo (abajo)", "Say the fallback text (below)")}</option><option value="saltar">${LG("No transmitir (queda en la bitácora)", "Don't transmit (it's logged)")}</option></select></label>
        ${isAdmin() ? `<div class="row gap wrap"><button type="button" class="btn sm" id="anUrlProbar">🔎 ${LG("Probar la dirección", "Test the address")}</button><button type="button" class="btn sm" id="anUrlOir">▶ ${LG("Probar con voz", "Test with voice")}</button></div>` : ""}
        <div id="anUrlRes" class="an-urlres hidden"></div>
        <b class="an-resp-tit">${LG("Texto de respaldo", "Fallback text")}</b>
      </div>
      <div data-pane="tts url"><textarea name="texto" rows="3" maxlength="${d.max_chars || 2000}" placeholder="${LG("Les recordamos que hoy martes a las 21:00 tenemos la red…", "Remember that tonight at 9 pm we have the net…")}">${esc(a.texto)}</textarea>
        <div class="row gap wrap an-txtbar"><label class="btn sm ghost" style="margin:0" title="${LG("Llena el texto con un archivo .txt de tu equipo", "Fill the text from a .txt file on your computer")}">📄 ${LG("Cargar .txt", "Load .txt")}<input type="file" id="anTxt" accept=".txt,text/plain" hidden></label>
          <small class="muted" id="anCuenta"></small></div>
        <div class="an-dic hidden" id="anDic"></div>
        <div class="an-vars"><span class="muted">${LG("Variables", "Variables")}:</span> ${vars}</div>
        <div class="hz-box" id="anHz"></div>
        ${d.voz.motor === "azure" ? `<details class="an-vozsel" id="anVozSel" ${anVozDe(a) ? "open" : ""}><summary>🎙 ${LG("Voz", "Voice")}: <span id="anVozRes"></span></summary>
          <div class="grid2"><label>${LG("Voz", "Voice")}<select id="anVozV"><option value="">${LG("La de Ajustes", "The one in Settings")}</option></select></label>
            <label>${LG("Estilo", "Style")}<select id="anVozE"><option value="general">general</option></select></label>
            <label>${LG("Velocidad (%)", "Speed (%)")}<input id="anVozR" type="number" min="50" max="200"></label>
            <label>${LG("Tono (Hz)", "Pitch (Hz)")}<input id="anVozP" type="number" min="-50" max="50"></label></div>
          <small class="muted">${LG("Solo para este anuncio. Si un día esa voz falla, sale con la de Ajustes y queda anotado en la bitácora.", "Only for this announcement. If that voice ever fails, it goes out with the one in Settings and it's noted in the log.")}</small></details>` : ""}
        <div class="row gap wrap"><button type="button" class="btn sm" id="anVozPlay">▶ ${LG("Escuchar", "Listen")}</button><span class="muted" id="anVozMsg">${esc(d.voz.nombre || "")}${d.voz.lista ? "" : " · ⚠ " + LG("sin configurar", "not set up")}</span></div></div>
      <div data-pane="audio" class="hidden"><label class="btn sm" style="margin:0">📁 ${LG("Elegir archivo", "Choose file")}<input type="file" id="anFile" accept="audio/*" hidden></label>
        <span class="muted" id="anFileMsg">${ed.archivoNombre ? esc(ed.archivoNombre) + " · " + fmt(ed.dur) : LG("MP3, WAV, M4A u OGG", "MP3, WAV, M4A or OGG")}</span></div>
      <div data-pane="grabar" class="hidden"><button type="button" class="btn sm" id="anRec">⏺ ${LG("Grabar", "Record")}</button> <span class="muted" id="anRecMsg">${LG("Habla cerca del micrófono", "Speak close to the microphone")}</span></div>
      <audio id="anPrev" controls class="hidden"></audio>
      <small class="muted">${LG(`Máximo ${d.max_seg} s.`, `${d.max_seg} s maximum.`)}${puedeGrabar ? "" : " " + LG("Para grabar desde aquí la página debe abrirse con https.", "To record here the page must be opened over https.")}</small>
    </div>
    <div class="an-sec"><b>${LG("Cuándo", "When")}</b>
      <div class="seg" id="anModo">
        <button type="button" data-modo="horas">${LG("A estas horas", "At these times")}</button>
        <button type="button" data-modo="cada">${LG("Cada cierto tiempo", "Every so often")}</button>
        <button type="button" data-modo="una">${LG("Una sola vez", "Just once")}</button>
        ${d.eventos ? `<button type="button" data-modo="evento">${LG("Antes de un evento", "Before an event")}</button>` : ""}
      </div>
      <div class="an-dias" data-ver="horas cada">${AN_DIAS().map((t, i) => `<button type="button" data-dia="${i}" class="${a.dias.includes(String(i)) ? "on" : ""}">${t}</button>`).join("")}
        <button type="button" class="btn sm ghost" data-diasrap="0123456">${LG("Todos", "All")}</button><button type="button" class="btn sm ghost" data-diasrap="01234">${LG("Lun–Vie", "Mon–Fri")}</button></div>
      <div data-ver="horas"><div class="an-horas" id="anHoras"></div>
        <div class="row gap"><input type="time" id="anHoraNueva" value="12:00"><button type="button" class="btn sm" id="anHoraAdd">＋ ${LG("Hora", "Time")}</button></div>
        <small class="muted an-hint">ⓘ ${LG("📻 RF siempre va. Marca 🌐 Net en las horas que también deban salir a los nodos enlazados.", "📻 RF always goes. Check 🌐 Net on the times that should also go out to the linked nodes.")}</small></div>
      ${d.eventos ? `<div data-ver="evento" class="an-ev">
        <label>${LG("Evento", "Event")}<select name="evento_id"><option value="">— ${LG("Elige el evento", "Choose the event")} —</option>${d.eventos.map((e) => `<option value="${e.id}" ${+a.evento_id === e.id ? "selected" : ""}>${esc(e.nombre)}${e.programado ? "" : " · " + LG("sin programar", "not scheduled")}</option>`).join("")}</select></label>
        <div class="an-horas" id="anAntes"></div>
        <div class="row gap"><input type="number" id="anAntesNuevo" min="1" max="720" value="10"> ${LG("min antes", "min before")} <button type="button" class="btn sm" id="anAntesAdd">＋</button></div>
        <small class="muted an-hint">ⓘ ${LG("Sigue al evento: si cambias su hora, su zona horaria o lo pausas, el anuncio se mueve o se pausa solo.", "It follows the event: if you change its time or time zone, or pause it, the announcement moves or pauses with it.")}</small>
      </div>` : ""}
      <div data-ver="cada" class="row gap wrap an-cada">${LG("Cada", "Every")} <select name="cada_min">${[15, 30, 60, 90, 120, 180, 240, 360].map((m) => `<option value="${m}" ${+a.cada_min === m ? "selected" : ""}>${m % 60 ? m + " min" : m / 60 + " h"}</option>`).join("")}</select>
        ${LG("de", "from")} <input type="time" name="desde_h" value="${esc(a.desde_h)}"> ${LG("a", "to")} <input type="time" name="hasta_h" value="${esc(a.hasta_h)}"></div>
      <div data-ver="una"><input type="datetime-local" name="una_vez" value="${esc((a.una_vez || "").replace(" ", "T"))}"></div>
      <details class="an-vig" ${a.vig_desde || a.vig_hasta ? "open" : ""} data-ver="horas cada"><summary>${LG("Vigencia (opcional)", "Valid dates (optional)")}</summary>
        <div class="row gap wrap">${LG("desde", "from")} <input type="date" name="vig_desde" value="${esc(a.vig_desde)}"> ${LG("hasta", "to")} <input type="date" name="vig_hasta" value="${esc(a.vig_hasta)}"></div></details>
    </div>
    <div class="an-sec"><b>${LG("Dónde", "Where")}</b>
      <label class="check"><input type="radio" name="destino" value="local" ${a.destino !== "red" ? "checked" : ""} ${S.cfg && S.cfg.sin_rf ? "disabled" : ""}> <span class="via rf on">📻 RF</span> ${LG("Solo este nodo (el radio local)", "This node only (the local radio)")}</label>
      <label class="check"><input type="radio" name="destino" value="red" ${a.destino === "red" ? "checked" : ""}> <span class="via rf on">📻 RF</span><span class="via net on">🌐 Net</span> ${LG("Este nodo y los nodos enlazados", "This node and the linked nodes")}</label>
      ${S.cfg && S.cfg.sin_rf ? `<small class="muted">ⓘ ${LG("Este nodo no tiene radio propio (Ajustes → Nodo): siempre sale por la red.", "This node has no radio of its own (Settings → Node): it always goes out over the network.")}</small>` : ""}
      <small class="muted hidden" id="anRedAviso">⚠ ${LG("Se oye en todos los nodos conectados en ese momento.", "It's heard on every node connected at that moment.")}</small>
      ${enlaceHtml("an", a.enlace)}
      <small class="muted an-hint" id="anDondeNota" data-ver="horas">ⓘ ${LG("En «A estas horas» esto pone todas las horas igual; después cambia arriba la que deba ser distinta. También es lo que se marca primero en «Transmitir ahora».", "In «At these times» this sets every time the same; then change above the one that should be different. It's also what's preselected in «Transmit now».")}</small>
    </div>
    <p class="muted an-nota">ⓘ ${LG(`Si alguien está hablando, espera hasta ${d.espera_min} min a que se libere el canal; si no se libera, ese turno se salta y queda en la bitácora.`, `If someone is talking, it waits up to ${d.espera_min} min for the channel to clear; if it doesn't, that slot is skipped and logged.`)}</p>
    <div class="modal-actions"><button type="button" class="btn" id="anCancel">${LG("Cancelar", "Cancel")}</button><button class="btn primary" id="anSave">${LG("Guardar", "Save")}</button></div>
  </form>`);
  const f = $("#anForm"), prev = $("#anPrev");
  const repinta = pronResaltar(f.texto, d.pronuncia || [], $("#anDic"));
  const maxC = d.max_chars || 2000;
  const cuenta = () => { const n = f.texto.value.length; $("#anCuenta").textContent = `${n.toLocaleString()} / ${maxC.toLocaleString()} ${LG("caracteres", "characters")}`; $("#anCuenta").classList.toggle("warn-txt", n > maxC * 0.95); };
  f.texto.addEventListener("input", cuenta); cuenta();
  $("#anTxt").onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = ""; if (!file) return;
    try {
      let t = await leerTxt(file);
      if (t.length > maxC) { toast(LG(`El archivo tiene ${t.length} caracteres; se cortó a ${maxC} (Ajustes → Voz cambia el tope)`, `The file has ${t.length} characters; it was cut to ${maxC} (Settings → Voice changes the limit)`), true); t = t.slice(0, maxC); }
      if (f.texto.value.trim() && !(await confirmBox(LG("¿Reemplazar el texto que ya está escrito?", "Replace the text already written?"), LG("Reemplazar", "Replace")))) return;
      f.texto.value = t; if (!f.nombre.value.trim()) f.nombre.value = file.name.replace(/\.[^.]+$/, "").slice(0, 80);
      repinta(); cuenta(); setTipo("tts");
    } catch (err) { toast(err.message, true); }
  };
  ed.voz = Object.assign({}, anVozDe(a) || {});
  if ($("#anVozSel")) anVozPanel(ed, d);
  horaPanel($("#anHz"), f.texto, repinta, !!d.eventos);
  enlaceVivo("an");
  const setTipo = (t) => {
    ed.tipo = t === "tts" || t === "url" ? t : "audio"; ed.pane = t;
    $$("#anTipo button").forEach((b) => b.classList.toggle("active", b.dataset.tipo === t));
    $$("#anForm [data-pane]").forEach((p) => p.classList.toggle("hidden", !p.dataset.pane.split(" ").includes(t)));
  };
  const setModo = (m) => {
    // Un anuncio nuevo «antes de un evento» casi siempre es para toda la red
    if (m === "evento" && nuevo && !ed.dondeTocado) { f.destino.value = "red"; red(); }
    ed.modo = m;
    $$("#anModo button").forEach((b) => b.classList.toggle("active", b.dataset.modo === m));
    $$("#anForm [data-ver]").forEach((p) => p.classList.toggle("hidden", !p.dataset.ver.split(" ").includes(m)));
  };
  // Cada hora en su renglón con dos casillas: 📻 RF (siempre: AllStar no puede mandar solo a los enlazados) y 🌐 Net
  const pintaHoras = () => {
    $("#anHoras").innerHTML = ed.horas.length ? ed.horas.map((x) => `<div class="an-hrow ${x.red ? "red" : ""}">
      <b>${x.h}</b>
      <label class="an-cas rf" title="${LG("Siempre sale por el radio de este nodo: AllStar no puede mandar un audio solo a los nodos enlazados", "It always goes out on this node's radio: AllStar can't send audio only to the linked nodes")}"><input type="checkbox" checked disabled> 📻 RF</label>
      <label class="an-cas net" title="${LG("Marcada: también sale a los nodos enlazados", "Checked: also goes out to the linked nodes")}"><input type="checkbox" data-hnet="${x.h}" ${x.red ? "checked" : ""}> 🌐 Net</label>
      <button type="button" class="an-hdel" data-hdel="${x.h}" title="${LG("Quitar", "Remove")} ${x.h}">✕</button></div>`).join("")
      : `<span class="muted">${LG("Agrega al menos una hora", "Add at least one time")}</span>`;
  };
  const pintaAntes = () => {
    const box = $("#anAntes"); if (!box) return;
    box.innerHTML = ed.antes.length ? ed.antes.map((m) => `<span class="chip">${m} min <button type="button" data-adel="${m}" title="${LG("Quitar", "Remove")}">✕</button></span>`).join("")
      : `<span class="muted">${LG("Agrega cuántos minutos antes", "Add how many minutes before")}</span>`;
  };
  const oye = (url) => { prev.src = url; prev.classList.remove("hidden"); prev.play().catch(() => {}); };
  const red = () => $("#anRedAviso").classList.toggle("hidden", f.destino.value !== "red");
  setTipo(a.tipo === "audio" ? "audio" : a.tipo === "url" ? "url" : "tts"); setModo(a.modo);
  if (f.url_falla) f.url_falla.value = a.url_falla || "respaldo";
  const urlProbar = async (conVoz, b) => {
    const box = $("#anUrlRes"); busy(b, true, conVoz ? LG("Generando voz…", "Generating voice…") : LG("Consultando…", "Checking…"));
    try {
      const r = await api("api/anuncios/url/probar", { method: "POST", json: { url: f.url.value.trim(), voz: anVozDatos(ed), con_voz: conVoz,
        respaldo: f.url_falla.value === "respaldo" ? f.texto.value : "" } });
      const est = { ok: ["ok", "✓ " + LG("Llegó el texto", "Text received")], vacio: ["", "○ " + LG("Hoy no hay nada", "Nothing today")], error: ["bad", "✗ Error"] }[r.estado] || ["", r.estado];
      box.innerHTML = `<p><span class="chip ${est[0]}">${est[1]}</span> <small class="muted">${esc(r.nota || "")}</small></p>` + (r.texto ? `
        <details ${conVoz ? "" : "open"}><summary>${LG("Como llegó", "As received")} · ${r.texto.length.toLocaleString()} ${LG("caracteres", "characters")} · ${r.parrafos} ${LG(r.parrafos === 1 ? "párrafo" : "párrafos", r.parrafos === 1 ? "paragraph" : "paragraphs")}</summary><pre translate="no">${esc(r.texto)}</pre></details>
        <details><summary>${LG("Como se dirá (variables y diccionario)", "As it will be said (variables and dictionary)")}</summary><pre translate="no">${esc(r.dicho || "")}</pre></details>` : "") +
        (r.url_audio ? `<p class="muted">${fmt(r.duracion)} · ${r.tramos.length > 1 ? LG(`${r.tramos.length} tramos: `, `${r.tramos.length} parts: `) + r.tramos.map((x) => fmt(x)).join(" + ") : LG("un solo tramo", "a single part")}${r.aviso ? " · ⚠ " + esc(r.aviso) : ""}</p>` : "");
      box.classList.remove("hidden");
      if (r.url_audio) oye(r.url_audio);
    } catch (e) { box.innerHTML = `<p class="note warn">${esc(e.message)}</p>`; box.classList.remove("hidden"); } finally { busy(b, false); }
  };
  if ($("#anUrlProbar")) { $("#anUrlProbar").onclick = (e) => urlProbar(false, e.currentTarget); $("#anUrlOir").onclick = (e) => urlProbar(true, e.currentTarget); } pintaHoras(); pintaAntes(); red();
  if (!nuevo && a.tipo === "audio") oyeGuardado();
  if (base && base.tipo === "audio") { prev.src = `api/${base.seccion ? "secciones" : "biblioteca"}/${base.id}/audio`; prev.classList.remove("hidden"); }
  function oyeGuardado() { prev.src = `api/anuncios/${a.id}/audio?v=${encodeURIComponent(a.modificado)}`; prev.classList.remove("hidden"); }
  $("#anTipo").onclick = (e) => { const b = e.target.closest("[data-tipo]"); if (b) setTipo(b.dataset.tipo); };
  $("#anModo").onclick = (e) => { const b = e.target.closest("[data-modo]"); if (b) setModo(b.dataset.modo); };
  f.addEventListener("change", (e) => {
    if (e.target.name !== "destino") return;
    ed.dondeTocado = true; red();
    if (ed.modo === "horas") { ed.horas.forEach((x) => (x.red = f.destino.value === "red")); pintaHoras(); }
  });
  f.querySelector(".an-dias").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.diasrap) $$("#anForm [data-dia]").forEach((x) => x.classList.toggle("on", b.dataset.diasrap.includes(x.dataset.dia)));
    else b.classList.toggle("on");
  };
  $("#anHoras").onchange = (e) => {
    const net = e.target.closest("[data-hnet]");
    if (net) { ed.horas.find((y) => y.h === net.dataset.hnet).red = net.checked; pintaHoras(); }
  };
  $("#anHoras").onclick = (e) => {
    const del = e.target.closest("[data-hdel]");
    if (del) { ed.horas = ed.horas.filter((x) => x.h !== del.dataset.hdel); return pintaHoras(); }
  };
  $("#anHoraAdd").onclick = () => {
    const v = $("#anHoraNueva").value;
    if (v && !ed.horas.some((x) => x.h === v)) { ed.horas.push({ h: v, red: f.destino.value === "red" }); ed.horas.sort((p, q) => p.h.localeCompare(q.h)); pintaHoras(); }
  };
  if ($("#anAntes")) {
    $("#anAntes").onclick = (e) => { const b = e.target.closest("[data-adel]"); if (b) { ed.antes = ed.antes.filter((m) => m !== +b.dataset.adel); pintaAntes(); } };
    $("#anAntesAdd").onclick = () => {
      const v = Math.round(+$("#anAntesNuevo").value);
      if (v >= 1 && v <= 720 && !ed.antes.includes(v)) { ed.antes.push(v); ed.antes.sort((p, q) => q - p); pintaAntes(); }
    };
  }
  f.querySelector(".an-vars").onclick = (e) => {
    const b = e.target.closest("[data-anvar]"); if (!b) return;
    const t = f.texto, p = t.selectionStart ?? t.value.length;
    t.value = t.value.slice(0, p) + b.dataset.anvar + t.value.slice(t.selectionEnd ?? p); t.focus(); repinta();
  };
  $("#anVozPlay").onclick = async () => {
    const b = $("#anVozPlay"); busy(b, true, LG("Generando…", "Generating…"));
    try {
      const r = await api("api/anuncios/voz", { method: "POST", json: { texto: f.texto.value, voz: anVozDatos(ed) } });
      $("#anVozMsg").textContent = `${fmt(r.duracion)} ${LG("de", "of")} ${r.max_seg} s` + (r.duracion > r.max_seg ? " · ⚠ " + LG("muy largo", "too long") : "");
      oye(r.url);
    } catch (e) { toast(e.message, true); } finally { busy(b, false); }
  };
  $("#anFile").onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    $("#anFileMsg").textContent = LG("Convirtiendo…", "Converting…");
    try {
      const r = await aWav8k(file, file.name);
      if (r.dur > d.max_seg + 0.5) throw new Error(LG(`Dura ${Math.round(r.dur)} s; el máximo es ${d.max_seg} s`, `It's ${Math.round(r.dur)} s long; the maximum is ${d.max_seg} s`));
      ed.archivo = r.file; ed.archivoNombre = file.name; ed.dur = r.dur;
      $("#anFileMsg").textContent = `${file.name} · ${fmt(r.dur)}`;
      oye(URL.createObjectURL(r.file));
    } catch (err) { $("#anFileMsg").textContent = "⚠ " + err.message; ed.archivo = null; }
  };
  if (puedeGrabar) $("#anRec").onclick = async () => {
    const b = $("#anRec");
    if (ed.rec) { ed.rec.stop(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { toast(LG("No hay permiso para usar el micrófono", "No permission to use the microphone"), true); return; }
    const trozos = [], rec = new MediaRecorder(stream); ed.rec = rec;
    const t0 = Date.now(), reloj = setInterval(() => {
      const s = (Date.now() - t0) / 1000;
      $("#anRecMsg").textContent = `⏺ ${fmt(s)} ${LG("de", "of")} ${d.max_seg} s`;
      if (s >= d.max_seg) rec.stop();
    }, 250);
    rec.ondataavailable = (e) => e.data.size && trozos.push(e.data);
    rec.onstop = async () => {
      clearInterval(reloj); stream.getTracks().forEach((t) => t.stop()); ed.rec = null;
      b.textContent = "⏺ " + LG("Grabar otra vez", "Record again");
      try {
        const r = await aWav8k(new Blob(trozos, { type: rec.mimeType }), "grabacion");
        ed.archivo = r.file; ed.archivoNombre = LG("Grabación", "Recording") + " " + new Date().toLocaleDateString(); ed.dur = r.dur;
        $("#anRecMsg").textContent = `${LG("Grabado", "Recorded")} · ${fmt(r.dur)}`;
        oye(URL.createObjectURL(r.file));
      } catch (err) { $("#anRecMsg").textContent = "⚠ " + err.message; }
    };
    rec.start(); b.textContent = "⏹ " + LG("Terminar", "Stop");
  };
  $("#anCancel").onclick = () => { if (ed.rec) ed.rec.stop(); closeModal(); };
  f.onsubmit = async (e) => {
    e.preventDefault();
    let enlace;
    try { enlace = enlaceLeer("an"); } catch (err) { return toast(err.message, true); }
    const datos = {
      nombre: f.nombre.value, tipo: ed.tipo, texto: f.texto.value, modo: ed.modo, enlace,
      dias: $$("#anForm [data-dia].on").map((x) => x.dataset.dia).join(""), horas: ed.horas,
      cada_min: f.cada_min.value, desde_h: f.desde_h.value, hasta_h: f.hasta_h.value, una_vez: f.una_vez.value,
      vig_desde: f.vig_desde.value, vig_hasta: f.vig_hasta.value, destino: f.destino.value, activo: a.activo,
      evento_id: f.evento_id ? f.evento_id.value : 0, antes: ed.antes, voz: anVozDatos(ed),
      url: f.url ? f.url.value.trim() : "", url_falla: f.url_falla ? f.url_falla.value : "respaldo",
    };
    const fd = new FormData();
    if (base) datos[base.seccion ? "seccion_id" : "biblioteca_id"] = base.id;
    fd.append("datos", JSON.stringify(datos));
    if (ed.tipo === "audio" && ed.archivo) fd.append("archivo", ed.archivo, ed.archivo.name);
    const b = $("#anSave"); busy(b, true, ed.tipo === "tts" ? LG("Generando voz…", "Generating voice…") : LG("Guardando…", "Saving…"));
    try {
      await run(() => api(nuevo ? "api/anuncios" : "api/anuncios/" + a.id, { method: nuevo ? "POST" : "PUT", form: fd }), LG("Anuncio guardado", "Announcement saved"));
      closeModal(); loadAnuncios();
    } catch {} finally { busy(b, false); }
  };
}

const PRON_VOZ = "api/tts/preview";      // dónde se oye la prueba
/* ── Ajustes → Voz: diccionario de pronunciación ─────────────────────────────
   «Escrito» → «Cómo se dice». Se edita aquí y se guarda con su propio botón;
   las pruebas usan la lista tal como está en pantalla, aunque no se haya guardado. */
const pronLimpia = () => (S.pron ? S.pron.lista : []).map((x) => ({ e: (x.e || "").trim().replace(/\s+/g, " "), d: (x.d || "").trim().replace(/\s+/g, " "), i: !!x.i })).filter((x) => x.e || x.d);
const pronSucio = () => S.pron && JSON.stringify(pronLimpia()) !== S.pron.guardada;
async function loadPron() {
  const box = $("#pronBox"); if (!box) return;
  try {
    const r = await api("api/pronuncia");
    S.pron = { lista: r.lista.map((x) => ({ e: x.e, d: x.d, i: !!x.i })), guardada: JSON.stringify(r.lista), max: r.max };
  } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  box.innerHTML = `<h3>${LG("Diccionario de pronunciación", "Pronunciation dictionary")}</h3>
    <p class="muted pron-ayuda">${LG("Cómo debe decir la voz las siglas y palabras difíciles. Se aplica a todo lo que dice la voz (secciones, anuncios y pruebas); lo escrito no cambia. Solo palabras completas y primero los términos más largos.",
      "How the voice should say acronyms and tricky words. It applies to everything the voice says (sections, announcements and tests); what's written doesn't change. Whole words only, longest terms first.")}
      <b>Aa</b> = ${LG("ignorar mayúsculas (si no está marcada, «WSPR» cambia pero «wspr» no)", "ignore case (unchecked: «WSPR» changes but «wspr» doesn't)")}.</p>
    <div class="pron-head" aria-hidden="true"><span>${LG("Escrito", "Written")}</span><span>${LG("Cómo se dice", "How it's said")}</span><span title="${LG("Ignorar mayúsculas", "Ignore case")}">Aa</span><span></span></div>
    <div id="pronRows"></div>
    <div class="row gap wrap pron-acc">
      <button type="button" class="btn sm" id="pronAdd">＋ ${LG("Agregar", "Add")}</button>
      <button type="button" class="btn sm" id="pronPaste">📋 ${LG("Pegar lista", "Paste list")}</button>
      <button type="button" class="btn sm" id="pronCopy">⧉ ${LG("Copiar lista", "Copy list")}</button>
      <span class="muted" id="pronCnt"></span>
    </div>
    <label>${LG("Probar un texto", "Try a text")}<input id="pronTest" value="${esc(S.pronTest || LG("Esta noche escuchamos WSPR y FT8 desde ON4KST.", "Tonight we listen to WSPR and FT8 from ON4KST."))}" spellcheck="false"></label>
    <div class="pron-out"><span class="muted">${LG("La voz recibe", "The voice gets")}:</span> <span id="pronOut" translate="no"></span></div>
    <div class="row gap wrap"><button type="button" class="btn sm" id="pronPlay">▶ ${LG("Escuchar", "Listen")}</button><audio id="pronAudio" class="hidden" controls></audio></div>
    <div class="row gap wrap pron-save"><button type="button" class="btn primary" id="pronSave">${LG("Guardar diccionario", "Save dictionary")}</button><span class="muted" id="pronMsg"></span></div>`;
  S.pron.lista.sort((a, b) => a.e.localeCompare(b.e, undefined, { sensitivity: "base" }));
  pronFilas(); pronProbar();
}
function pronFilas() {
  const l = S.pron.lista;
  $("#pronRows").innerHTML = l.length ? l.map((x, i) => `<div class="pron-row" data-i="${i}">
      <input data-k="e" value="${esc(x.e)}" maxlength="80" spellcheck="false" placeholder="${LG("p. ej. WSPR", "e.g. WSPR")}" translate="no">
      <input data-k="d" value="${esc(x.d)}" maxlength="200" spellcheck="false" placeholder="${LG("p. ej. uísper", "e.g. whisper")}" translate="no">
      <label class="pron-aa" title="${LG("Ignorar mayúsculas", "Ignore case")}"><input type="checkbox" data-k="i" ${x.i ? "checked" : ""}><span class="pron-aa-t">Aa</span></label>
      <span class="pron-btns"><button type="button" class="btn sm ghost" data-pplay="${i}" title="${LG("Escuchar este término", "Listen to this term")}">▶</button><button type="button" class="btn sm ghost" data-pdel="${i}" title="${LG("Quitar", "Remove")}">🗑</button></span>
    </div>`).join("")
    : `<p class="muted">${LG("Todavía no hay términos. Agrega uno o pega una lista.", "No terms yet. Add one or paste a list.")}</p>`;
  pronEstado();
}
function pronEstado() {
  const n = pronLimpia().length, sucio = pronSucio();
  $("#pronCnt").textContent = LG(`${n} de ${S.pron.max} términos`, `${n} of ${S.pron.max} terms`);
  $("#pronSave").disabled = !sucio;
  $("#pronMsg").textContent = sucio ? LG("Cambios sin guardar", "Unsaved changes") : "";
}
let pronT = null;
function pronProbar() {
  clearTimeout(pronT);
  pronT = setTimeout(async () => {
    const t = $("#pronTest"); if (!t) return;
    S.pronTest = t.value;
    try {
      const r = await api("api/pronuncia/probar", { method: "POST", json: { texto: t.value, diccionario: pronLimpia() } });
      $("#pronOut").innerHTML = `«${esc(r.texto)}»` + (r.usados.length ? ` <span class="muted">· ${LG("cambió", "changed")}: ${r.usados.map(esc).join(", ")}</span>` : "");
    } catch (e) { $("#pronOut").textContent = "⚠ " + e.message; }
  }, 300);
}
async function pronOir(texto, btn) {
  busy(btn, true, "…");
  try {
    const r = await api(PRON_VOZ, { method: "POST", json: { texto, diccionario: pronLimpia() } });
    const a = $("#pronAudio"); a.src = r.url; a.classList.remove("hidden"); a.play().catch(() => {});
  } catch (e) { toast(e.message, true); } finally { busy(btn, false); }
}
/* Lista en texto: «escrito = cómo se dice», y « | Aa» al final para ignorar mayúsculas */
function pronTexto(l) { return l.map((x) => `${x.e} = ${x.d}${x.i ? " | Aa" : ""}`).join("\n"); }
function pronLeer(txt) {
  const ok = [], mal = [];
  txt.split(/\r?\n/).forEach((linea, n) => {
    const s = linea.trim(); if (!s || s.startsWith("#")) return;
    let i = false, t = s;
    const m = t.match(/\s*\|\s*aa\s*$/i); if (m) { i = true; t = t.slice(0, m.index); }
    const p = t.match(/^(.+?)\s*(?:=|→|->|\t)\s*(.+)$/);
    if (!p || !p[1].trim() || !p[2].trim()) mal.push(`${n + 1}: ${s}`);
    else ok.push({ e: p[1].trim().replace(/\s+/g, " "), d: p[2].trim().replace(/\s+/g, " "), i });
  });
  return { ok, mal };
}
document.addEventListener("input", (e) => {
  if (!e.target.closest("#pronBox")) return;
  if (e.target.id === "pronTest") return pronProbar();
  const row = e.target.closest(".pron-row"); if (!row) return;
  const x = S.pron.lista[+row.dataset.i], k = e.target.dataset.k;
  if (k === "i") x.i = e.target.checked; else if (k) x[k] = e.target.value;
  pronEstado(); pronProbar();
});
document.addEventListener("change", (e) => {
  const c = e.target.closest("#pronBox .pron-row [data-k=i]"); if (!c) return;
  S.pron.lista[+c.closest(".pron-row").dataset.i].i = c.checked; pronEstado(); pronProbar();
});
// Enter en la tabla no debe mandar el formulario de Ajustes
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest("#pronBox") && e.target.tagName === "INPUT") e.preventDefault(); });
document.addEventListener("click", async (e) => {
  const b = e.target.closest("#pronBox button"); if (!b) return;
  if (b.id === "pronAdd") {
    if (pronLimpia().length >= S.pron.max) return toast(LG(`Máximo ${S.pron.max} términos`, `${S.pron.max} terms maximum`), true);
    S.pron.lista.push({ e: "", d: "", i: false }); pronFilas();
    const r = $$("#pronRows .pron-row"); r[r.length - 1].querySelector("input").focus();
    return;
  }
  if (b.dataset.pdel) { S.pron.lista.splice(+b.dataset.pdel, 1); pronFilas(); pronProbar(); return; }
  if (b.dataset.pplay) {
    const x = S.pron.lista[+b.dataset.pplay];
    if (!x.e.trim()) return;
    return pronOir(x.e, b);
  }
  if (b.id === "pronPlay") return pronOir($("#pronTest").value, b);
  if (b.id === "pronCopy") {
    const t = pronTexto(pronLimpia());
    try { await navigator.clipboard.writeText(t); toast(LG("Lista copiada", "List copied")); }
    catch {
      openModal(LG("Copiar lista", "Copy list"), `<textarea rows="12" readonly style="width:100%" id="pronCopiaTxt">${esc(t)}</textarea>
        <div class="modal-actions"><button type="button" class="btn" onclick="closeModal()">${LG("Cerrar", "Close")}</button></div>`);
      $("#pronCopiaTxt").select();
    }
    return;
  }
  if (b.id === "pronPaste") return pronPegar();
  if (b.id === "pronSave") {
    busy(b, true, LG("Guardando…", "Saving…"));
    try {
      const r = await api("api/pronuncia", { method: "PUT", json: { lista: pronLimpia() } });
      S.pron.lista = r.lista.map((x) => ({ e: x.e, d: x.d, i: !!x.i })); S.pron.guardada = JSON.stringify(r.lista); S.info = null;
      S.pron.lista.sort((p, q) => p.e.localeCompare(q.e, undefined, { sensitivity: "base" }));
      pronFilas();
      const rehace = r.secciones.length + r.anuncios.length;
      toast(LG("Diccionario guardado", "Dictionary saved") + (rehace ? " · " + (rehace === 1 ? LG("se vuelve a generar 1 voz", "1 voice is being regenerated") : LG(`se vuelven a generar ${rehace} voces`, `${rehace} voices are being regenerated`)) : ""));
      if (rehace) $("#pronMsg").textContent = LG("Volviendo a generar", "Regenerating") + ": " + r.secciones.concat(r.anuncios).join(", ");
    } catch (err) { toast(err.message, true); } finally { busy(b, false); pronEstado(); }
  }
});
function pronPegar() {
  openModal(LG("Pegar lista", "Paste list"), `<p class="muted" style="margin-top:0">${LG("Un término por renglón:", "One term per line:")} <code>WSPR = uísper</code> · ${LG("agrega", "add")} <code>| Aa</code> ${LG("al final para ignorar mayúsculas. Si un término ya existe, se reemplaza.", "at the end to ignore case. If a term already exists, it's replaced.")}</p>
    <textarea id="pronPegarTxt" rows="10" style="width:100%" spellcheck="false" placeholder="ON4KST = o ene cuatro ka ese te&#10;iGates = ai géits | Aa&#10;CTCSS = ce te ce ese ese"></textarea>
    <p class="muted" id="pronPegarRes"></p>
    <div class="modal-actions"><button type="button" class="btn" id="pronPegarNo">${LG("Cancelar", "Cancel")}</button><button type="button" class="btn primary" id="pronPegarSi" disabled>${LG("Agregar a la tabla", "Add to the table")}</button></div>`);
  const ta = $("#pronPegarTxt"), res = $("#pronPegarRes"), si = $("#pronPegarSi");
  let leido = { ok: [], mal: [] };
  ta.oninput = () => {
    leido = pronLeer(ta.value);
    const clave = (x) => (x.i ? x.e.toLowerCase() : x.e);
    const ya = new Map(pronLimpia().map((x) => [clave(x), x]));
    const nuevos = leido.ok.filter((x) => !ya.has(clave(x))).length, cambian = leido.ok.filter((x) => ya.has(clave(x)) && ya.get(clave(x)).d !== x.d).length;
    res.innerHTML = leido.ok.length || leido.mal.length ? `✅ ${LG(`${nuevos} nuevos`, `${nuevos} new`)} · ✏️ ${LG(`${cambian} cambian`, `${cambian} change`)}` +
      (leido.mal.length ? `<br>⚠ ${LG("No entendí estos renglones", "I didn't understand these lines")}:<br><code>${leido.mal.map(esc).join("<br>")}</code>` : "") : "";
    si.disabled = !leido.ok.length;
  };
  $("#pronPegarNo").onclick = closeModal;
  si.onclick = () => {
    const clave = (x) => (x.i ? x.e.toLowerCase() : x.e);
    for (const x of leido.ok) {
      const j = S.pron.lista.findIndex((y) => clave({ e: y.e.trim(), i: y.i }) === clave(x));
      if (j >= 0) S.pron.lista[j] = x; else S.pron.lista.push(x);
    }
    S.pron.lista = S.pron.lista.filter((x) => x.e.trim() || x.d.trim());
    if (S.pron.lista.length > S.pron.max) toast(LG(`Quedaron más de ${S.pron.max} términos: quita algunos antes de guardar`, `More than ${S.pron.max} terms: remove some before saving`), true);
    S.pron.lista.sort((p, q) => p.e.localeCompare(q.e, undefined, { sensitivity: "base" }));
    closeModal(); pronFilas(); pronProbar();
    toast(LG("Agregados a la tabla: falta guardar", "Added to the table: remember to save"));
  };
  setTimeout(() => ta.focus(), 30);
}

/* Diccionario en el editor: mismas reglas que pronuncia.py (palabras completas, primero lo más
   largo, mayúsculas exactas salvo «Aa»). Devuelve [{i, j, e, d}] con las posiciones en el texto. */
function pronMarcas(texto, lista) {
  if (!texto || !lista || !lista.length) return [];
  const terms = lista.slice().sort((a, b) => b.e.length - a.e.length);
  const mapa = new Map();
  for (const t of terms) { const k = t.e.toLowerCase(); if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(t); }
  const esc_ = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let rx;
  try { rx = new RegExp("(?<![\\p{L}\\p{N}_])(?:" + terms.map((t) => t.e.split(" ").map(esc_).join("\\s+")).join("|") + ")(?![\\p{L}\\p{N}_])", "giu"); }
  catch { return []; }
  const out = []; let m;
  while ((m = rx.exec(texto))) {
    const plano = m[0].replace(/\s+/g, " ");
    const t = (mapa.get(plano.toLowerCase()) || []).find((x) => x.i || x.e === plano);
    if (t) out.push({ i: m.index, j: m.index + m[0].length, e: t.e, d: t.d });
    if (!m[0].length) rx.lastIndex++;
  }
  return out;
}
/* Capa detrás del cuadro de texto que pinta las mismas letras y resalta las palabras del
   diccionario (azul) y las horas con zona {hora 21:00 America/Chicago} (verde, con lo que dirán hoy) */
const HZ_RX = /\{hora(_evento)?\s+[^{}|]+?\s*(?:\|\s*(?:palabras|24h|12h)\s*)?\}/g;
function pronResaltar(ta, lista, resumen) {
  const caja = document.createElement("div"); caja.className = "pron-caja";
  const capa = document.createElement("div"); capa.className = "pron-capa"; capa.setAttribute("aria-hidden", "true");
  ta.parentNode.insertBefore(caja, ta); caja.appendChild(capa); caja.appendChild(ta);
  const cs = getComputedStyle(ta);
  for (const p of ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderRadius", "boxSizing", "textIndent", "tabSize"]) capa.style[p] = cs[p];
  capa.style.backgroundColor = cs.backgroundColor;
  ta.classList.add("pron-ta");
  let horasHtml = "", dicHtml = "", tHz = null, ultimo = null;
  const muestra = () => {
    if (!resumen) return;
    resumen.innerHTML = [horasHtml, dicHtml].filter(Boolean).join("<br>");
    resumen.classList.toggle("hidden", !horasHtml && !dicHtml);
  };
  const horas = (t) => {
    const toks = t.match(HZ_RX) || [];
    const clave = toks.join("\n");
    if (clave === ultimo) return;
    ultimo = clave; clearTimeout(tHz);
    if (!toks.length) { horasHtml = ""; return muestra(); }
    tHz = setTimeout(async () => {
      try {
        const r = await api("api/horas/probar", { method: "POST", json: { texto: toks.join(" ") } });
        horasHtml = `🕗 ${LG("Hoy dirá", "Today it says")}: ` + r.items.map((x) => x.ok
          ? `<span class="pron-par" translate="no"><mark class="hz">${esc(x.detalle)}</mark> → «${esc(x.dice)}»</span>`
          : `<span class="pron-par hz-mal" translate="no">⚠ <code>${esc(x.token)}</code>: ${esc(x.error)}</span>`).join(" ");
      } catch (e) { horasHtml = "⚠ " + esc(e.message); }
      muestra();
    }, 350);
  };
  const pinta = () => {
    const t = ta.value, marcas = [];
    let m; HZ_RX.lastIndex = 0;
    while ((m = HZ_RX.exec(t))) marcas.push({ i: m.index, j: m.index + m[0].length, hz: true });
    // Las palabras del diccionario dentro de un token de hora no cuentan (la hora se calcula antes)
    const dentro = (x) => marcas.some((h) => x.i < h.j && x.j > h.i);
    const dic = pronMarcas(t, lista).filter((x) => !dentro(x));
    const todas = marcas.concat(dic).sort((a, b) => a.i - b.i);
    let h = "", k = 0;
    for (const x of todas) { h += esc(t.slice(k, x.i)) + `<mark${x.hz ? ' class="hz"' : ""}>${esc(t.slice(x.i, x.j))}</mark>`; k = x.j; }
    capa.innerHTML = h + esc(t.slice(k)) + "\n";
    capa.scrollTop = ta.scrollTop;
    const vistos = new Map(); dic.forEach((x) => vistos.set(x.e, x.d));
    dicHtml = vistos.size ? `📖 ${LG("Del diccionario", "From the dictionary")}: ` + [...vistos].map(([e, d]) => `<span class="pron-par" translate="no"><mark>${esc(e)}</mark> → «${esc(d)}»</span>`).join(" ") : "";
    muestra(); horas(t);
  };
  ta.addEventListener("input", pinta);
  ta.addEventListener("scroll", () => { capa.scrollTop = ta.scrollTop; });
  if (window.ResizeObserver) new ResizeObserver(() => { capa.style.height = ta.offsetHeight + "px"; }).observe(ta);
  pinta();
  return pinta;
}

/* Botones «🕗 Hora de otra zona» y «📅 Hora de un evento»: arman el token y lo insertan en el texto */
async function horaPanel(box, ta, despues, eventos) {
  if (!box) return;
  box.innerHTML = `<div class="row gap wrap hz-btns">
      <button type="button" class="btn sm" data-hzabre="zona">🕗 ${LG("Hora de otra zona", "Time in another zone")}</button>
      ${eventos ? `<button type="button" class="btn sm" data-hzabre="evento">📅 ${LG("Hora de un evento", "Time of an event")}</button>` : ""}
    </div>
    <div class="hz-panel hidden" data-hzp="zona">
      <div class="row gap wrap"><label>${LG("Hora allá", "Time there")}<input type="time" data-hz="h" value="21:00"></label>
        <label class="hz-zona">${LG("Zona", "Zone")}<select data-hz="z"><option>…</option></select></label></div>
      ${hzFormatos("z")}
      <p class="muted hz-prev" data-hzprev="zona"></p>
      <div class="row gap"><button type="button" class="btn sm primary" data-hzins="zona">${LG("Insertar", "Insert")}</button><button type="button" class="btn sm ghost" data-hzcerrar>${LG("Cerrar", "Close")}</button></div>
    </div>
    ${eventos ? `<div class="hz-panel hidden" data-hzp="evento">
      <label>${LG("Evento", "Event")}<select data-hz="ev"><option>…</option></select></label>
      ${hzFormatos("e")}
      <p class="muted hz-prev" data-hzprev="evento"></p>
      <div class="row gap"><button type="button" class="btn sm primary" data-hzins="evento">${LG("Insertar", "Insert")}</button><button type="button" class="btn sm ghost" data-hzcerrar>${LG("Cerrar", "Close")}</button></div>
    </div>` : ""}`;
  const q = (s) => box.querySelector(s);
  const token = (tipo) => {
    const fmt = (box.querySelector(`[name=hzf_${tipo === "zona" ? "z" : "e"}]:checked`) || {}).value || "palabras";
    if (tipo === "zona") return `{hora ${q("[data-hz=h]").value || "21:00"} ${q("[data-hz=z]").value}${fmt === "palabras" ? "" : " | " + fmt}}`;
    const ev = q("[data-hz=ev]").value;
    return ev ? `{hora_evento ${ev}${fmt === "palabras" ? "" : " | " + fmt}}` : "";
  };
  let tPrev = null;
  const prev = (tipo) => {
    clearTimeout(tPrev);
    tPrev = setTimeout(async () => {
      const t = token(tipo), out = q(`[data-hzprev=${tipo}]`); if (!out) return;
      if (!t) { out.textContent = ""; return; }
      try {
        const r = await api("api/horas/probar", { method: "POST", json: { texto: t } }), x = r.items[0];
        out.innerHTML = x && x.ok ? `${LG("Hoy aquí", "Today here")}: <b>${esc(anFecha(x.aqui))}</b> → ${LG("dirá", "it says")} «<b>${esc(x.dice)}</b>»`
          : "⚠ " + esc(x ? x.error : "");
      } catch (e) { out.textContent = "⚠ " + e.message; }
    }, 250);
  };
  box.onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.hzabre) {
      const tipo = b.dataset.hzabre;
      box.querySelectorAll("[data-hzp]").forEach((p) => p.classList.toggle("hidden", p.dataset.hzp !== tipo || !p.classList.contains("hidden")));
      if (tipo === "zona" && !S.hzZonas) {
        try { S.hzZonas = await api("api/zonas"); } catch { S.hzZonas = { zonas: [] }; }
      }
      if (tipo === "zona") {
        const sel = q("[data-hz=z]"), zs = S.hzZonas.zonas.filter((z) => z.id);
        if (sel.options.length < 2) sel.innerHTML = zs.map((z) => `<option value="${esc(z.id)}" ${z.id === "America/Chicago" ? "selected" : ""}>${esc(z.nombre)}</option>`).join("");
      }
      if (tipo === "evento") {
        const sel = q("[data-hz=ev]");
        if (sel.options.length < 2) {
          let evs = (S.an && S.an.eventos) || null;
          if (!evs) { try { evs = (await api("api/eventos")).eventos; } catch { evs = []; } }
          sel.innerHTML = `<option value="">— ${LG("Elige el evento", "Choose the event")} —</option>` + evs.map((x) => `<option value="${esc(x.nombre)}">${esc(x.nombre)}</option>`).join("");
        }
      }
      return prev(tipo);
    }
    if (b.dataset.hzcerrar !== undefined) { box.querySelectorAll("[data-hzp]").forEach((p) => p.classList.add("hidden")); return; }
    if (b.dataset.hzins) {
      const t = token(b.dataset.hzins); if (!t) return toast(LG("Elige el evento", "Choose the event"), true);
      const p = ta.selectionStart ?? ta.value.length;
      ta.value = ta.value.slice(0, p) + t + ta.value.slice(ta.selectionEnd ?? p);
      ta.focus(); ta.selectionStart = ta.selectionEnd = p + t.length;
      box.querySelectorAll("[data-hzp]").forEach((x) => x.classList.add("hidden"));
      if (despues) despues();
    }
  };
  box.addEventListener("input", (e) => { const p = e.target.closest("[data-hzp]"); if (p) prev(p.dataset.hzp); });
  box.addEventListener("change", (e) => { const p = e.target.closest("[data-hzp]"); if (p) prev(p.dataset.hzp); });
}
function hzFormatos(k) {
  return `<div class="hz-fmt"><span class="muted">${LG("Decir", "Say")}:</span>
    <label class="check"><input type="radio" name="hzf_${k}" value="palabras" checked> ${LG("9 de la noche", "9 de la noche (words)")}</label>
    <label class="check"><input type="radio" name="hzf_${k}" value="24h"> 21:00</label>
    <label class="check"><input type="radio" name="hzf_${k}" value="12h"> 9 pm</label></div>`;
}

/* ── Ajustes → Avisos de conexión (conexaviso.py) ────────────────────────────
   Las casillas y frases se guardan con la barra de Ajustes; aquí, los ejemplos, ▶ escuchar y
   el anuncio robótico de ASL (telemdefault), que cambia rpt.conf y se aplica al reiniciar Asterisk. */
async function loadCxa() {
  let d;
  try { d = await api("api/conexion-avisos"); } catch (e) { $("#cxaTelem").textContent = e.message; return; }
  S.cxa = d;
  for (const ev of ["entrante", "saliente", "desconexion"]) {
    const inp = $(`#setForm [name="cxa_frase_${ev}"]`);
    inp.placeholder = d.fabrica[ev];
    $(`.cxa-ev[data-ev="${ev}"] .cxa-ej`).textContent = LG("Así queda: ", "Result: ") + "«" + d.ejemplos[ev].texto + "»";
  }
  renderCxaTelem(d.telemetria);
}
function renderCxaTelem(t) {
  const box = $("#cxaTelem");
  if (!t || !t.disponible) { box.innerHTML = esc((t && t.motivo) || ""); return; }
  const donde = t.seccion && t.seccion !== t.nodo ? LG(` (viene de la plantilla [${t.seccion}])`, ` (from template [${t.seccion}])`) : "";
  box.innerHTML = `<p style="margin:0 0 8px">${LG("Es la telemetría de app_rpt: «node 2 0 0 0 connected to node…». ", "It's app_rpt's telemetry: «node 2 0 0 0 connected to node…». ")}
      ${t.apagado ? LG("<b>Está apagada</b> en este nodo (telemdefault = 0).", "<b>It's off</b> on this node (telemdefault = 0).")
        : LG(`<b>Está encendida</b>: telemdefault = ${esc(t.valor)}${esc(donde)}.`, `<b>It's on</b>: telemdefault = ${esc(t.valor)}${esc(donde)}.`)}
      ${LG("Al apagarla también se callan las confirmaciones de los comandos DTMF y los anuncios de otros nodos enlazados no cambian (eso lo decide cada nodo).", "Turning it off also silences DTMF command confirmations; what other linked nodes announce doesn't change (each node decides).")}</p>
    <button type="button" class="btn sm ${t.apagado ? "" : "danger"}" id="cxaTelemBtn">${t.apagado ? LG("Regresar el anuncio de ASL", "Bring back the ASL announcement") : LG("Apagar el anuncio de ASL", "Turn off the ASL announcement")}</button>
    <small class="muted" style="display:block;margin-top:6px">${LG("Cambia rpt.conf (se guarda una copia antes) y funciona al reiniciar Asterisk.", "Changes rpt.conf (a copy is saved first) and works after Asterisk restarts.")}</small>`;
  $("#cxaTelemBtn").onclick = async () => {
    const apagar = !t.apagado;
    try {
      const r = await run(() => api("api/conexion-avisos/telemetria", { method: "POST", json: { apagar } }),
        apagar ? LG("Anuncio de ASL apagado en rpt.conf", "ASL announcement turned off in rpt.conf") : LG("Anuncio de ASL regresado en rpt.conf", "ASL announcement restored in rpt.conf"));
      renderCxaTelem(r.telemetria);
      ofrecerAplicar(apagar ? LG("Apagar el anuncio de ASL", "Turning off the ASL announcement") : LG("Regresar el anuncio de ASL", "Restoring the ASL announcement"));
    } catch {}
  };
}
$("#setForm").addEventListener("input", (e) => {
  const m = (e.target.name || "").match(/^cxa_frase_(\w+)$/);
  if (!m) return;
  clearTimeout(S.cxaT);
  S.cxaT = setTimeout(async () => {
    const ej = $(`.cxa-ev[data-ev="${m[1]}"] .cxa-ej`);
    try { const r = await api("api/conexion-avisos/ejemplo", { method: "POST", json: { evento: m[1], frase: e.target.value } }); ej.textContent = LG("Así queda: ", "Result: ") + "«" + r.texto + "»"; ej.classList.remove("err"); }
    catch (err) { ej.textContent = err.message; ej.classList.add("err"); }
  }, 400);
});
$("#setForm").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-cxa-oir]"); if (!b) return;
  const ev = b.dataset.cxaOir;
  busy(b, true, "…");
  try {
    const r = await api("api/conexion-avisos/ejemplo", { method: "POST", json: { evento: ev, frase: $(`#setForm [name="cxa_frase_${ev}"]`).value, oir: true } });
    const a = $("#cxaAudio"); a.src = r.url; a.play().catch(() => {});
  } catch (err) { toast(err.message, true); }
  finally { busy(b, false); }
});

/* ── Programación → Anuncios → Pausas (pausas.py) ────────────────────────────
   Horarios en que el nodo se queda callado: anuncios programados, alertas / avisos y, si se pide, los tonos de
   cortesía (rpt.conf + reinicio de Asterisk, que hace el programa con el canal libre). */
const PZ_DIAS = () => [LG("Lu", "Mo"), LG("Ma", "Tu"), LG("Mi", "We"), LG("Ju", "Th"), LG("Vi", "Fr"), LG("Sá", "Sa"), LG("Do", "Su")];
const pzQue = (k, larga) => {
  const aslscan = S.pz && S.pz.categorias.includes("sismos");
  return {
    anuncios: larga ? LG("Anuncios programados (enviar uno a mano sí sale)", "Scheduled announcements (sending one by hand still works)") : LG("anuncios", "announcements"),
    alertas: aslscan ? (larga ? LG("Alertas de clima y pronóstico", "Weather and forecast alerts") : LG("clima", "weather"))
      : (larga ? LG("Avisos de la fuente de avisos (salen al terminar la pausa, si no han vencido)", "Alerts from the alerts feed (they go out after the pause, if not expired)") : LG("avisos", "alerts")),
    sismos: larga ? LG("Alertas de sismos", "Earthquake alerts") : LG("sismos", "earthquakes"),
    tonos: larga ? LG("Tonos de cortesía (todos, también el de los enlaces)", "Courtesy tones (all of them, link tone included)") : LG("tonos", "tones"),
  }[k] || k;
};
const pzCuando = (p) => {
  const dias = p.modo === "fecha" ? anFecha(p.fecha) : anDiasTxt(p.dias);
  return `${dias} · ${p.desde}–${p.hasta}${p.hasta < p.desde ? LG(" (del día siguiente)", " (next day)") : ""}${p.zona ? ` · ${LG("hora de", "time in")} <span translate="no">${esc(p.zona.split("/").pop().replace(/_/g, " "))}</span>` : ""}`;
};
let pzUlt = 0;
async function pzCargar(forzar) {
  if (!$("#pzBox")) return;
  if (!forzar && Date.now() - pzUlt < 5000) return pzRender();
  pzUlt = Date.now();
  try { S.pz = await api("api/pausas"); } catch (e) { $("#pzBox").innerHTML = ""; return; }
  pzRender();
}
function pzRender() {
  const d = S.pz, box = $("#pzBox");
  if (!d || !box) return;
  const adm = isAdmin(), cor = d.pausas.filter((p) => p.corriendo), t = d.tonos;
  let h = "";
  if (cor.length) {
    const que = [...new Set(cor.flatMap((p) => d.categorias.filter((k) => p[k])))].map((k) => pzQue(k)).join(", ");
    const fin = cor.map((p) => p.fin).sort().pop();
    h += `<div class="note pz-activa"><div><b>⏸ ${LG("En pausa", "Paused")}: ${cor.map((p) => `«<span translate="no">${esc(p.nombre)}</span>»`).join(", ")}</b> · ${LG("hasta", "until")} ${fin.slice(0, 10) === new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) ? LG("las ", "") + fin.slice(11) : anFecha(fin)}
      <small class="muted">${LG("Callando", "Silencing")}: ${esc(que)}</small></div>
      ${adm ? `<button type="button" class="btn sm" id="pzTerminar">▶ ${LG("Terminar ahora", "End now")}</button>` : ""}</div>`;
  }
  if (t && (t.pausa || t.espera)) {
    const tonosCor = cor.some((p) => p.tonos);
    const txt = t.espera ? esc(t.espera) : t.ya_estaban ? LG("Los tonos ya estaban silenciados; al terminar se quedan así.", "The tones were already silenced; they'll stay that way when it ends.")
      : LG("Tonos de cortesía silenciados por la pausa", "Courtesy tones silenced by the pause") + (t.nombre ? ` «<span translate="no">${esc(t.nombre)}</span>»` : "");
    h += `<div class="note ${t.espera ? "warn" : ""} pz-activa"><div>🔇 ${txt}</div>
      ${adm && t.pausa && !tonosCor && t.espera ? `<button type="button" class="btn sm" id="pzTonosYa" title="${LG("Reinicia Asterisk aunque haya enlaces conectados (se cortan)", "Restarts Asterisk even with links connected (they drop)")}">🔔 ${LG("Regresar ahora", "Bring back now")}</button>` : ""}</div>`;
  }
  const filas = d.pausas.map((p) => `<div class="pz-fila ${p.activo === false ? "pz-off" : ""}">
      <div class="pz-info"><b translate="no">${esc(p.nombre)}</b>${p.corriendo ? ` <span class="chip warn">⏸ ${LG("ahora", "now")}</span>` : p.terminada ? ` <span class="chip">${LG("terminada antes", "ended early")}</span>` : ""}
        <small class="muted">${pzCuando(p)}</small>
        <small>${d.categorias.filter((k) => p[k]).map((k) => `<span class="chip">${esc(pzQue(k))}</span>`).join(" ")}
        ${p.activo === false ? `<span class="muted">${LG("apagada", "off")}</span>` : p.proxima && !p.corriendo ? `<span class="muted">${LG("próxima", "next")}: ${anFecha(p.proxima)}</span>` : ""}</small></div>
      ${adm ? `<div class="row gap pz-acc"><label class="pz-sw" title="${LG("Encendida / apagada", "On / off")}"><input type="checkbox" data-pzon="${p.id}" ${p.activo === false ? "" : "checked"}> ${LG("Activa", "On")}</label>
        <button type="button" class="btn sm" data-pzedit="${p.id}">✎</button><button type="button" class="btn sm danger-soft" data-pzdel="${p.id}" title="${LG("Borrar", "Delete")}">🗑</button></div>` : ""}</div>`).join("");
  const abierto = S.pzAbierto != null ? S.pzAbierto : cor.length > 0;
  h += `<details class="pz-wrap" ${abierto ? "open" : ""}><summary>⏸ ${LG("Pausas", "Pauses")} ${d.pausas.length ? `(${d.pausas.length})` : ""} <small class="muted">· ${LG("horarios en que el nodo se queda callado (boletines, redes)", "times when the node stays quiet (bulletins, nets)")}</small></summary>
    ${filas || `<p class="muted">${LG("No hay pausas.", "No pauses.")}</p>`}
    ${adm ? `<button type="button" class="btn sm" id="pzNueva">＋ ${LG("Nueva pausa", "New pause")}</button>` : ""}</details>`;
  box.innerHTML = h;
  const det = box.querySelector("details");
  det.addEventListener("toggle", () => { S.pzAbierto = det.open; });
}
document.addEventListener("click", async (e) => {
  const x = e.target.closest && e.target.closest("#pzNueva, [data-pzedit], [data-pzdel], #pzTerminar, #pzTonosYa");
  if (!x) return;
  if (x.id === "pzNueva") return pzForm(null);
  if (x.dataset.pzedit) return pzForm(S.pz.pausas.find((p) => p.id === +x.dataset.pzedit));
  try {
    if (x.dataset.pzdel) {
      const p = S.pz.pausas.find((q) => q.id === +x.dataset.pzdel);
      if (!(await confirmBox(LG(`¿Borrar la pausa «${p.nombre}»?`, `Delete the pause «${p.nombre}»?`), LG("Borrar", "Delete")))) return;
      S.pz = await api(`api/pausas/${p.id}`, { method: "DELETE" });
    } else if (x.id === "pzTerminar") {
      const tonos = S.pz.pausas.some((p) => p.corriendo && p.tonos);
      if (!(await confirmBox(LG("¿Terminar la pausa ahora? Vuelve a valer la siguiente vez que toque.", "End the pause now? It applies again next time.")
        + (tonos ? " " + LG("Los tonos se regresan con el canal libre y sin enlaces nuevos conectados (reinicia Asterisk).", "Tones come back when the channel is free and no new links are connected (restarts Asterisk).") : ""), LG("Terminar", "End"), false))) return;
      S.pz = await api("api/pausas/terminar", { method: "POST" });
    } else if (x.id === "pzTonosYa") {
      if (!(await confirmBox(LG("¿Regresar los tonos ya? Reinicia Asterisk aunque haya enlaces conectados: se cortan y los fijos vuelven solos.", "Bring the tones back now? Restarts Asterisk even with links connected: they drop and permanent ones reconnect."), LG("Regresar", "Bring back")))) return;
      S.pz = await api("api/pausas/tonos", { method: "POST" });
    }
  } catch (err) { return toast(err.message, true); }
  pzUlt = Date.now(); pzRender();
});
document.addEventListener("change", async (e) => {
  const c = e.target.closest && e.target.closest("[data-pzon]");
  if (!c) return;
  try { S.pz = await api(`api/pausas/${c.dataset.pzon}/activo`, { method: "POST", json: { on: c.checked } }); } catch (err) { toast(err.message, true); }
  pzUlt = Date.now(); pzRender();
});
function pzForm(p) {
  const d = S.pz, n = !p;
  p = p || { nombre: "", modo: "dias", dias: "6", fecha: "", desde: "08:50", hasta: "11:00", zona: "", activo: true, anuncios: true, alertas: true, sismos: false, tonos: false };
  const zonas = d.zonas.some((z) => z.id === p.zona) ? d.zonas : d.zonas.concat([{ id: p.zona, nombre: p.zona }]);
  openModal(n ? LG("Nueva pausa", "New pause") : LG("Editar pausa", "Edit pause"), `<form id="pzF" class="pz-form" autocomplete="off">
    <label>${LG("Nombre", "Name")}<input name="nombre" maxlength="60" required value="${esc(p.nombre)}" placeholder="${LG("Boletín FMRE", "Sunday bulletin")}"></label>
    <div class="row gap wrap"><label class="pz-r"><input type="radio" name="modo" value="dias" ${p.modo !== "fecha" ? "checked" : ""}> ${LG("Cada semana", "Every week")}</label>
      <label class="pz-r"><input type="radio" name="modo" value="fecha" ${p.modo === "fecha" ? "checked" : ""}> ${LG("Un día", "One day")}</label></div>
    <div class="pz-dias" id="pzDias">${PZ_DIAS().map((t, i) => `<label class="pz-dia"><input type="checkbox" value="${i}" ${p.dias.includes(String(i)) ? "checked" : ""}> ${t}</label>`).join("")}</div>
    <label id="pzFecha">${LG("Fecha", "Date")}<input type="date" name="fecha" value="${esc(p.fecha)}"></label>
    <div class="row gap wrap"><label>${LG("Desde", "From")}<input type="time" name="desde" required value="${esc(p.desde)}"></label>
      <label>${LG("Hasta", "To")}<input type="time" name="hasta" required value="${esc(p.hasta)}"></label></div>
    <small class="muted">${LG("Si «hasta» es antes que «desde», termina al día siguiente (por ejemplo, de 23:00 a 01:00).", "If «to» is before «from», it ends the next day (e.g. 23:00 to 01:00).")}</small>
    <label>${LG("En la hora de", "In the time of")}<select name="zona">${zonas.map((z) => `<option value="${esc(z.id)}" ${z.id === p.zona ? "selected" : ""}>${esc(z.nombre)}</option>`).join("")}</select></label>
    <small class="muted">${LG("Para un boletín de otra ciudad: la pausa se recorre sola cuando allá cambian al horario de verano.", "For a bulletin from another city: the pause shifts by itself when they change to daylight saving time.")}</small>
    <fieldset class="pz-que"><legend>${LG("Qué se calla", "What goes quiet")}</legend>
      ${d.categorias.map((k) => `<label><input type="checkbox" name="${k}" ${p[k] ? "checked" : ""} ${k === "tonos" && !d.tonos_disponible && !p.tonos ? "disabled" : ""}> ${esc(pzQue(k, true))}</label>`).join("")}
      ${d.tonos_disponible ? `<small class="muted pz-nota">🔇 ${LG("Tonos: al empezar hace «Silenciar todos» y al terminar «Regresar los tonos» (Ajustes → Tonos). Cada cambio reinicia Asterisk con el canal libre, y eso corta los enlaces: al empezar no importa (todavía no te conectas al boletín); al terminar espera a que se desconecte el enlace que se conectó durante la pausa.", "Tones: at the start it does «Silence all» and at the end «Bring tones back» (Settings → Tones). Each change restarts Asterisk with the channel free, which drops links: at the start it doesn't matter; at the end it waits until the link connected during the pause disconnects.")}</small>`
        : `<small class="muted pz-nota">${LG("Los tonos solo se pueden callar en nodos AllStar donde esta página puede reiniciar Asterisk.", "Tones can only be silenced on AllStar nodes where this page can restart Asterisk.")}</small>`}</fieldset>
    <label class="pz-r"><input type="checkbox" name="activo" ${p.activo === false ? "" : "checked"}> ${LG("Activa", "On")}</label>
    <div class="modal-actions"><button type="button" class="btn" id="pzCancel">${LG("Cancelar", "Cancel")}</button><button class="btn primary" type="submit">${LG("Guardar", "Save")}</button></div></form>`);
  const f = $("#pzF");
  const modo = () => { const fe = f.modo.value === "fecha"; $("#pzDias").classList.toggle("hidden", fe); $("#pzFecha").classList.toggle("hidden", !fe); };
  f.querySelectorAll("[name=modo]").forEach((r) => (r.onchange = modo)); modo();
  $("#pzCancel").onclick = closeModal;
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const b = { nombre: f.nombre.value, modo: f.modo.value, fecha: f.fecha.value, desde: f.desde.value, hasta: f.hasta.value, zona: f.zona.value, activo: f.activo.checked,
      dias: [...f.querySelectorAll("#pzDias input:checked")].map((c) => c.value).join("") };
    d.categorias.forEach((k) => (b[k] = f[k].checked));
    try { S.pz = await api(n ? "api/pausas" : `api/pausas/${p.id}`, { method: n ? "POST" : "PUT", json: b }); }
    catch (err) { return toast(err.message, true); }
    closeModal(); toast(LG("Pausa guardada", "Pause saved")); S.pzAbierto = true; pzUlt = Date.now(); pzRender();
  };
}
