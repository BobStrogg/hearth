"use strict";
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "html") e.innerHTML = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};
// Inline SVG icons: some browsers (the Tesla one in particular) ship few fonts, so emoji and symbol glyphs can show
// as boxes or the wrong shape. Every UI icon is drawn here instead, in the current text colour.
const ICONS = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  clip: '<path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  check: '<path d="M5 12l5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  pending: '<circle cx="12" cy="12" r="7"/>',
  progress: '<circle cx="12" cy="12" r="7"/><path d="M12 5a7 7 0 0 1 0 14z" fill="currentColor"/>',
  dot: '<circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
  next: '<path d="M10 7l5 5-5 5"/>',
  grip: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M9 7V4h6v3"/><path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>',
  volume: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  volumeOff: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
};
const ico = (name, cls = "") => {
  const w = document.createElement("span");
  w.innerHTML = `<svg class="ico ${cls}" data-icon="${name}" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ""}</svg>`;
  return w.firstChild;
};
for (const [sel, name] of [["#back", "back"], ["#menu", "more"], ["#kbm", "keyboard"], ["#kbdm", "minus"], ["#kbdp", "plus"]]) { const b = document.querySelector(sel); if (b) b.replaceChildren(ico(name)); }
async function api(method, path, body) {
  const r = await fetch(path, { method, headers: { "content-type": "application/json", "x-hearth-csrf": "1" }, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
  const j = await r.json().catch(() => ({}));
  if (r.status === 423) { showLock(); throw new Error("locked"); }
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText || `HTTP ${r.status}`), { status: r.status });
  return j;
}
const ago = (iso) => { const s = (Date.now() - new Date(iso)) / 1000; return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : new Date(iso).toLocaleDateString(); };
const short = (p) => p.replace(/^\/(Users|home)\/[^/]+/, "~");
let agents = [];
let chat = null;

function setHeader(title, { back = false, menu = false, status = "" } = {}) {
  $("#title").textContent = title; $("#back").hidden = !back; $("#menu").hidden = !menu;
  const st = $("#status"); st.textContent = status; st.className = `pill ${status}`; st.hidden = !status;
}
$("#back").onclick = () => { location.hash = "#/"; };

// ---------- lock ----------
function showLock() {
  leaveViews();
  setHeader("Unlock");
  const input = h("input", { type: "password", autocomplete: "current-password", placeholder: "Password", "aria-label": "Password" });
  const err = h("p", { class: "err" });
  const form = h("form", { class: "card lock", onsubmit: async (e) => { e.preventDefault(); err.textContent = "";
    try { await api("POST", "/api/unlock", { password: input.value }); route(); } catch (x) { err.textContent = x.message === "locked" ? "" : x.message; } } },
    h("p", {}, "This computer requires its password before agents can be used."), input, h("button", { class: "primary", type: "submit" }, "Unlock"), err);
  $("#view").replaceChildren(form); input.focus();
}

// ---------- session list ----------
async function showList() {
  leaveViews();
  setHeader("Hearth");
  const me = await api("GET", "/api/me");
  if (me.needsPassword && !me.unlocked) return showLock();
  Voice.enabled = !!me.voice;
  const [list, ag, terms] = await Promise.all([api("GET", "/api/sessions"), api("GET", "/api/agents"), me.terminals ? api("GET", "/api/terminals").catch(() => []) : null]);
  agents = ag;
  const name = (id) => agents.find((a) => a.id === id)?.name ?? id;
  const items = list.map((s) => h("li", { class: "card session", onclick: () => { location.hash = `#/s/${s.id}`; } },
    h("div", { class: "row" }, h("strong", {}, s.title), h("span", { class: `pill ${s.state}` }, s.pendingPermissions ? "needs you" : s.state)),
    h("div", { class: "meta" }, `${name(s.agentId)} · ${short(s.cwd)} · ${ago(s.lastActivity)}`)));
  $("#view").replaceChildren(
    h("div", { class: "toolbar" }, h("span", { class: "muted" }, me.user), h("div", { class: "row" },
      me.files ? h("button", { onclick: () => { location.hash = "#/files"; }, title: "Browse, download and upload files on this computer" }, ico("folder"), " Files") : null,
      terms ? h("button", { onclick: showTerminals, title: "Shells kept open on this computer (+ New terminal)" }, "⌨ Terminals") : null,
      me.push ? h("button", { onclick: notifySheet, title: "Notifications on this device", "aria-label": "Notifications" }, ico("bell")) : null,
      h("button", { onclick: importSessions }, "Import existing"), h("button", { class: "primary", onclick: newSession }, "+ New session"))),
    items.length ? h("ul", { class: "list" }, items) : h("p", { class: "muted center" }, "No sessions yet."),
    terms ? terminalsSection(terms) : null, versionBar());
  if (location.hash === "#/terminals") showTerminals();
}
// #/terminals (e.g. a "Terminals" link from elsewhere) opens the home screen at its Terminals section
function showTerminals() {
  if (location.hash !== "#/terminals") { location.hash = "#/terminals"; return; }
  $("#view section.terms")?.scrollIntoView({ block: "start" });
}

// ---------- version / update ----------
function versionBar() {
  const bar = h("div", { class: "verbar muted small" });
  const show = (v) => {
    const kids = [`Hearth ${v.version}`];
    if (v.managed) kids.push(" · ", h("a", { href: v.managed, target: "_blank", rel: "noopener" }, "updates are managed here ↗"));
    else if (v.updating) kids.push(" · updating…");
    else if (v.updateAvailable) {
      kids.push(" · ", h("strong", {}, `${v.latest} available`));
      if (v.canApply) kids.push(" ", h("button", { class: "pillbtn", onclick: async (e) => {
        e.target.disabled = true; e.target.textContent = "Updating…";
        try { await api("POST", "/api/update"); waitForVersion(v.version, bar); } catch (x) { e.target.textContent = x.message; }
      } }, "Update now"));
      else kids.push(h("div", {}, `Update with: ${v.how}`));
    }
    bar.replaceChildren(...kids);
  };
  api("GET", "/api/version?check=1").then(show).catch(() => {});
  return bar;
}
/** After "Update now", the daemon restarts: poll until a different version answers, then reload. */
function waitForVersion(old, bar) {
  let n = 0;
  const tick = async () => {
    n++;
    try { const r = await fetch("/healthz", { cache: "no-store" }); const j = await r.json(); if (j.version && j.version !== old) { location.reload(); return; } } catch { /* restarting */ }
    if (n < 90) setTimeout(tick, 2000); else bar.textContent = "The update didn't finish; see `hearth service logs` on the computer.";
  };
  setTimeout(tick, 3000);
}

// ---------- new session sheet ----------
async function newSession() {
  // Derived entries ("Goose · Cloudflare Workers AI") are agents of their own; a plain one they already cover is hidden.
  const installed = agents.filter((a) => a.installed && !a.hidden);
  const sheet = $("#sheet"); sheet.hidden = false;
  const sel = h("select", { "aria-label": "Agent" }, installed.map((a) => h("option", { value: a.id }, a.name)));
  const title = h("input", { placeholder: "Title (optional)" });
  const pathEl = h("div", { class: "path" }); const dirs = h("ul", { class: "dirs" });
  let cwd = null;
  async function browse(p) {
    const r = await api("GET", "/api/fs" + (p ? `?path=${encodeURIComponent(p)}` : ""));
    cwd = r.path; pathEl.textContent = short(r.path);
    dirs.replaceChildren(
      ...(r.parent ? [h("li", { onclick: () => browse(r.parent) }, ico("back"), " ..")] : []),
      ...r.dirs.map((d) => h("li", { onclick: () => browse(r.path.replace(/\/$/, "") + "/" + d) }, ico("folder"), " " + d)));
  }
  const err = h("p", { class: "err" });
  sheet.replaceChildren(h("div", { class: "sheet-body" },
    h("h2", {}, "New session"),
    installed.length ? sel : h("p", { class: "err" }, "No ACP agents found on this computer."),
    h("label", {}, "Folder"), pathEl, dirs, title, err,
    h("div", { class: "row" }, h("button", { onclick: () => { sheet.hidden = true; } }, "Cancel"),
      h("button", { class: "primary", disabled: !installed.length, onclick: async () => {
        try { const s = await api("POST", "/api/sessions", { agentId: sel.value, cwd, title: title.value || undefined }); sheet.hidden = true; location.hash = `#/s/${s.id}`; }
        catch (e) { err.textContent = e.message; } } }, "Start"))));
  await browse();
}

// ---------- import existing agent sessions ----------
async function importSessions() {
  // One entry per program: Goose's sessions are the same whichever provider started them.
  const installed = agents.filter((a) => a.installed && !a.parent);
  const sheet = $("#sheet"); sheet.hidden = false;
  const sel = h("select", { "aria-label": "Agent" }, installed.map((a) => h("option", { value: a.id }, a.name)));
  const info = h("p", { class: "muted" }); const list = h("ul", { class: "dirs" }); const err = h("p", { class: "err" });
  let token = 0;
  async function load() {
    const my = ++token;
    info.textContent = "Asking the agent for its sessions…"; list.replaceChildren(); err.textContent = "";
    try {
      const r = await api("GET", `/api/agents/${encodeURIComponent(sel.value)}/sessions`);
      if (my !== token) return; // a newer request (agent changed) wins
      if (!r.importable) info.textContent = "This agent can't load or resume its sessions over ACP, so they can't be imported.";
      else if (r.source === "files") info.textContent = "Listed from the agent's own files (it doesn't support session/list).";
      else info.textContent = r.canLoad ? "History will be loaded from the agent." : "The agent resumes sessions without replaying history, so earlier messages won't show.";
      if (r.error && r.source !== "acp") err.textContent = r.error;
      if (!r.sessions.length) list.append(h("li", { class: "muted" }, "No sessions found."));
      for (const x of r.sessions) {
        // Already imported: "Open" also pulls in anything added to the session outside Hearth (e.g. in the agent's CLI).
        const label = x.hearthId ? "Open" : "Import";
        const rowErr = h("p", { class: "err" });
        const btn = h("button", { class: x.hearthId ? "" : "primary", disabled: !r.importable || !x.allowed, onclick: async () => {
              btn.disabled = true; btn.textContent = x.hearthId ? "Syncing…" : "Importing…"; rowErr.textContent = "";
              try { const s = await api("POST", "/api/sessions/import", { agentId: sel.value, agentSessionId: x.sessionId, cwd: x.cwd, title: x.title || undefined }); sheet.hidden = true; location.hash = `#/s/${s.id}`; }
              // The error goes on this row (the sheet's own error line is out of sight when the list is scrolled).
              catch (e) { rowErr.textContent = `Couldn't import: ${e.message}`; rowErr.scrollIntoView?.({ block: "nearest" }); btn.disabled = false; btn.textContent = label; } } }, label);
        list.append(h("li", { class: "ext" }, h("div", { class: "row" }, h("strong", {}, x.title || x.sessionId.slice(0, 12)), btn),
          h("div", { class: "meta" }, `${short(x.cwd || "?")}${x.updatedAt ? " · " + ago(x.updatedAt) : ""}${x.allowed ? "" : " · outside allowed folders"}`), rowErr));
      }
    } catch (e) { info.textContent = ""; err.textContent = e.message; }
  }
  sel.onchange = load;
  sheet.replaceChildren(h("div", { class: "sheet-body" }, h("h2", {}, "Import an existing session"),
    installed.length ? sel : h("p", { class: "err" }, "No ACP agents found on this computer."), info, err, list,
    h("button", { onclick: () => { sheet.hidden = true; } }, "Close")));
  if (installed.length) await load();
}

// ---------- voice ----------
// Mic: the browser's own speech recognition when it has one (words stream into the box so you can edit before
// sending), otherwise (the Tesla browser, Firefox) or by choice: record here and let this computer transcribe it with
// whisper.cpp (private: the audio never leaves your computers). Read aloud: speechSynthesis, otherwise this computer's
// text-to-speech (macOS `say`) played as audio. All of it is opt-in and remembered per device.
const HV = window.HearthVoice || null;
const VP = { // per-device preferences (localStorage)
  get: (k, d) => { try { const v = localStorage.getItem(`hearth.voice.${k}`); return v == null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(`hearth.voice.${k}`, String(v)); } catch { /* private mode */ } },
  on: (k) => VP.get(k, "0") === "1",
};
const Voice = {
  caps: null, capsAt: 0, enabled: false,
  SR: window.SpeechRecognition || window.webkitSpeechRecognition || null,
  canRecord: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext)),
  synth: "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function" ? window.speechSynthesis : null,
  async refresh(force) {
    if (this.enabled && HV && (force || !this.caps || Date.now() - this.capsAt >= 60000)) {
      try { this.caps = await api("GET", "/api/voice"); this.capsAt = Date.now(); } catch { this.caps = null; }
    }
    if (!this.enabled) this.caps = null;
    document.body.classList.toggle("voice-out", this.outputMode() != null);
    return this.caps;
  },
  srUsable() { return !!this.SR && !VP.on("srBroken"); },
  /** "browser" | "computer" | null (no way to dictate here) | "setup" (could, once this computer is set up). */
  inputMode() {
    if (!HV) return null;
    const pref = VP.get("stt", "auto"), comp = !!this.caps?.stt?.available && this.canRecord;
    if (pref === "computer" && comp) return "computer";
    if (pref === "browser" && this.SR) return "browser";
    if (this.srUsable()) return "browser";
    if (comp) return "computer";
    return this.canRecord && this.enabled ? "setup" : null;
  },
  voices() { try { return this.synth ? this.synth.getVoices() : []; } catch { return []; } },
  outputMode() {
    if (!HV) return null;
    const pref = VP.get("tts", "auto"), comp = !!this.caps?.tts?.available, br = !!this.synth && this.voices().length > 0;
    if (pref === "computer" && comp) return "computer";
    if (pref === "browser" && br) return "browser";
    return br ? "browser" : comp ? "computer" : this.synth ? "browser" : null;
  },
};
if (Voice.synth) { try { Voice.synth.addEventListener?.("voiceschanged", () => document.body.classList.toggle("voice-out", Voice.outputMode() != null)); } catch { /* old browsers */ } }

/** Reads text aloud; one thing at a time. `done(natural)` runs when it finishes (natural=false when stopped). */
const Speech = {
  audio: null, speakingEl: null, token: 0, onDone: null,
  el() { if (!this.audio) { this.audio = new Audio(); this.audio.preload = "auto"; } return this.audio; },
  /** Call from a tap: iOS and some car browsers only allow speech and audio that a tap started first. */
  unlock() {
    if (this.unlocked || !HV) return; this.unlocked = true;
    try { if (Voice.synth) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; Voice.synth.speak(u); } } catch { /* ignore */ }
    try { const a = this.el(); a.src = URL.createObjectURL(new Blob([HV.encodeWav(new Float32Array(800))], { type: "audio/wav" })); a.play().catch(() => {}); } catch { /* ignore */ }
  },
  stop() {
    const was = this.active; this.active = false; this.token++;
    try { Voice.synth?.cancel(); } catch { /* ignore */ }
    if (this.audio) { try { this.audio.pause(); } catch { /* ignore */ } }
    this.mark(null);
    const d = this.onDone; this.onDone = null; if (was && d) d(false);
  },
  mark(el) { this.speakingEl?.querySelector(":scope > .say")?.classList.remove("on"); this.speakingEl = el; el?.querySelector(":scope > .say")?.classList.add("on"); },
  finish(tok) { if (tok !== this.token) return; this.active = false; this.mark(null); const d = this.onDone; this.onDone = null; d?.(true); },
  async speak(md, { el = null, done = null } = {}) {
    this.stop();
    const text = HV ? HV.speakable(md) : ""; if (!text) { done?.(true); return; }
    const mode = Voice.outputMode(); if (!mode) { done?.(true); return; }
    const tok = ++this.token; this.active = true; this.onDone = done; this.mark(el);
    if (mode === "browser") {
      const parts = HV.splitSentences(text), voice = HV.pickVoice(Voice.voices(), navigator.language || "en-US", VP.get("voiceURI", ""));
      const rate = Math.min(2, Math.max(0.5, Number(VP.get("rate", "1")) || 1));
      try { Voice.synth.cancel(); } catch { /* ignore */ }
      parts.forEach((p, i) => {
        const u = new SpeechSynthesisUtterance(p); if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = navigator.language || "en-US";
        u.rate = rate;
        if (i === parts.length - 1) { u.onend = () => this.finish(tok); }
        u.onerror = (e) => { if (e.error !== "interrupted" && e.error !== "canceled") this.finish(tok); };
        Voice.synth.speak(u);
      });
      return;
    }
    try {
      const r = await fetch("/api/voice/speak", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-hearth-csrf": "1" }, body: JSON.stringify({ text }) });
      if (tok !== this.token) return;
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
      const url = URL.createObjectURL(await r.blob()); if (tok !== this.token) { URL.revokeObjectURL(url); return; }
      const a = this.el(); const old = a.src; a.src = url; if (old.startsWith("blob:")) URL.revokeObjectURL(old);
      a.onended = () => this.finish(tok); a.onerror = () => this.finish(tok);
      await a.play();
    } catch (x) { if (tok === this.token) { this.active = false; this.mark(null); this.onDone = null; chat?.note(`Couldn't read it aloud: ${x.message}`, "err"); } }
  },
};

/** Dictation into a chat's message box. `auto`: stop after a pause and send (hands-free / "send when I stop talking"). */
const Dictation = {
  on: false, chat: null, rec: null, mic: null,
  setBtn(state) { const b = this.chat?.micBtn; if (!b) return; b.classList.toggle("rec", state === "rec"); b.classList.toggle("busy", state === "busy"); b.setAttribute("aria-pressed", String(state === "rec")); b.title = state === "rec" ? "Stop listening" : state === "busy" ? "Transcribing…" : "Talk (dictate a message)"; },
  async toggle(chat, opts = {}) {
    if (this.on) return this.stop(true);
    Speech.stop();
    await Voice.refresh();
    const mode = Voice.inputMode();
    if (mode === "setup") return voiceSheet("This browser can record but has no speech recognition of its own. Set up private speech recognition on this computer to use the mic here.");
    if (!mode) return chat.note("Voice input isn't available in this browser.", "err");
    this.chat = chat; this.auto = opts.auto ?? VP.on("autosend");
    return mode === "browser" ? this.startBrowser() : this.startRecorder();
  },
  stop(byUser) {
    if (!this.on) return;
    this.byUser = !!byUser;
    if (this.rec) { try { this.rec.stop(); } catch { /* ended */ } }
    if (this.mic) this.mic.finish(true);
  },
  cancel() { if (!this.on) return; this.cancelled = true; this.stop(false); },
  ended(text) {
    const c = this.chat; this.on = false; this.rec = null; this.mic = null; this.setBtn("");
    const cancelled = this.cancelled; this.cancelled = false;
    if (!c || c.closed || cancelled) return;
    if ((this.auto || (this.byUser && VP.on("autosend"))) && text && text.trim() && c.input.value.trim()) c.send();
  },
  startBrowser() {
    const c = this.chat, r = new Voice.SR(); this.rec = r; this.on = true; this.byUser = false; this.cancelled = false;
    r.lang = navigator.language || "en-US"; r.interimResults = true; r.continuous = !this.auto; r.maxAlternatives = 1;
    const base = c.input.value; let said = "", failed = null;
    r.onresult = (e) => {
      let fin = "", interim = "";
      for (let i = 0; i < e.results.length; i++) { const t = e.results[i][0]?.transcript || ""; if (e.results[i].isFinal) fin += t; else interim += t; }
      said = (fin + interim).trim(); c.input.value = HV.joinDictation(base, said); c.grow();
    };
    r.onerror = (e) => { failed = e.error; };
    r.onend = () => {
      if (failed && /^(network|service-not-allowed|language-not-supported|audio-capture)$/.test(failed) && failed !== "audio-capture") {
        VP.set("srBroken", "1"); // this browser has the API but no working service (e.g. Chromium builds without Google's)
        this.on = false; this.rec = null; this.setBtn("");
        if (Voice.caps?.stt?.available && Voice.canRecord) { c.note("This browser's speech recognition isn't working here; using this computer instead (private)."); this.startRecorder(); return; }
        this.ended(""); return void voiceSheet("This browser's built-in speech recognition isn't working here. Set up private speech recognition on this computer to use the mic.");
      }
      if (failed === "not-allowed") c.note("Microphone access is blocked for this site: allow it in the browser's site settings (or tap the mic again).", "err");
      else if (failed === "audio-capture") c.note("No microphone was found.", "err");
      this.ended(said);
    };
    try { r.start(); this.setBtn("rec"); } catch (x) { this.on = false; this.rec = null; c.note(`Couldn't start listening: ${x.message}`, "err"); }
  },
  async startRecorder() {
    const c = this.chat; this.on = true; this.byUser = false; this.cancelled = false; this.setBtn("rec");
    const lim = Voice.caps?.limits?.maxSeconds ?? 120;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (x) { this.on = false; this.setBtn(""); return c.note(x.name === "NotAllowedError" ? "Microphone access is blocked for this site: allow it in the browser's settings, then tap the mic again." : `Couldn't use the microphone: ${x.message}`, "err"); }
    const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC();
    try { await ctx.resume(); } catch { /* already running */ }
    const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1);
    const chunks = []; let total = 0, heard = false, quietSince = 0, floor = null, t0 = Date.now(), done = false;
    const finish = async (keep) => {
      if (done) return; done = true;
      try { proc.disconnect(); src.disconnect(); } catch { /* ignore */ }
      stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {});
      if (!keep || this.cancelled || !chunks.length || (this.auto && !heard)) return this.ended("");
      this.setBtn("busy");
      const base = c.input.value, ph = base ? " …" : "…";
      try {
        const wav = HV.encodeWav(HV.downsample(HV.concat(chunks), ctx.sampleRate, 16000), 16000);
        c.input.placeholder = "Transcribing…"; if (!base) c.input.value = ""; c.input.value += "";
        const r = await fetch(`/api/voice/transcribe?lang=${encodeURIComponent((navigator.language || "en").slice(0, 2))}`, { method: "POST", credentials: "same-origin", headers: { "content-type": "audio/wav", "x-hearth-csrf": "1" }, body: wav });
        const j = await r.json().catch(() => ({}));
        if (r.status === 423) { showLock(); return this.ended(""); }
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
        if (!c.closed) { c.input.value = HV.joinDictation(c.input.value, j.text); c.grow(); if (!j.text) c.note("Didn't catch that: nothing was recognised."); }
        this.ended(j.text || "");
      } catch (x) { c.note(`Couldn't transcribe: ${x.message}`, "err"); this.ended(""); }
      finally { c.input.placeholder = "Message the agent…"; void ph; }
    };
    this.mic = { finish };
    proc.onaudioprocess = (e) => {
      if (done) return;
      const d = new Float32Array(e.inputBuffer.getChannelData(0)); chunks.push(d); total += d.length;
      const level = HV.rms(d), secs = total / ctx.sampleRate;
      if (secs < 0.35) { floor = floor == null ? level : Math.min(floor, level); return; }
      const thr = Math.max(0.012, (floor ?? 0.004) * 3);
      if (level > thr) { heard = true; quietSince = 0; } else if (!quietSince) quietSince = Date.now();
      if (secs >= lim - 1) finish(true);
      else if (this.auto && heard && quietSince && Date.now() - quietSince > 1500) finish(true);
      else if (this.auto && !heard && Date.now() - t0 > 8000) finish(false);
    };
    src.connect(proc); proc.connect(ctx.destination); // a ScriptProcessor only runs while connected (it outputs silence)
  },
};

/** Voice settings for this device. */
async function voiceSheet(why) {
  const sheet = $("#sheet"); sheet.hidden = false; if (chat) chat.settingsOpen = false;
  await Voice.refresh(true);
  const c = Voice.caps, err = h("p", { class: "err" });
  const toggle = (k, label, meta, onchange) => {
    const box = h("input", { type: "checkbox", class: "toggle", checked: VP.on(k), "aria-label": label, onchange: () => { VP.set(k, box.checked ? "1" : "0"); onchange?.(box.checked); } });
    return h("div", { class: "opt" }, h("div", { class: "opt-l" }, h("div", {}, label), meta ? h("div", { class: "meta" }, meta) : null), box);
  };
  const select = (k, label, meta, choices, def) => {
    const sel = h("select", { "aria-label": label, onchange: () => { VP.set(k, sel.value); if (k === "stt") VP.set("srBroken", "0"); voiceSheet(); } }, choices.map(([v, n]) => h("option", { value: v }, n)));
    sel.value = VP.get(k, def); return h("div", { class: "opt" }, h("div", { class: "opt-l" }, h("div", {}, label), meta ? h("div", { class: "meta" }, meta) : null), sel);
  };
  const im = Voice.inputMode(), om = Voice.outputMode();
  const sttLine = c?.stt?.available ? `This computer: ready (whisper.cpp, ${c.stt.model}).` : c?.stt?.install?.running ? `This computer: setting up (${c.stt.install.step || "working"})…` : `This computer: not set up${c?.stt?.missing?.length ? ` (needs ${c.stt.missing.join(" and ")})` : ""}.`;
  const body = [h("h2", {}, "Voice"), why ? h("p", {}, why) : null];
  body.push(h("p", { class: "muted small" }, `Mic here: ${im === "browser" ? "this browser's speech recognition" : im === "computer" ? "recorded here, transcribed on this computer (private)" : im === "setup" ? "needs this computer set up" : "not available in this browser"}. ${sttLine}`));
  if (Voice.enabled && c && !c.stt.available) {
    if (c.stt.install?.error) err.textContent = `Setup failed: ${c.stt.install.error}`;
    const btn = h("button", { class: "primary", disabled: !!c.stt.install?.running || !c.stt.canInstall, onclick: async () => {
      btn.disabled = true; err.textContent = "";
      try { await api("POST", "/api/voice/install"); const poll = async () => { const v = await Voice.refresh(true); if (v?.stt?.install?.running) { setTimeout(poll, 3000); } if (!$("#sheet").hidden && $("#sheet .sheet-body.voice")) voiceSheet(); }; setTimeout(poll, 1500); }
      catch (x) { err.textContent = x.message; btn.disabled = false; }
    } }, c.stt.install?.running ? "Setting up…" : "Set up private speech recognition on this computer");
    body.push(btn, h("p", { class: "muted small" }, c.stt.canInstall ? "Installs whisper.cpp with Homebrew if needed and downloads a 60 MB English speech model. Recordings are transcribed on this computer and deleted straight away." : "Needs Homebrew (macOS) or whisper.cpp (Linux) on this computer first; then this downloads the speech model. Or run `hearth voice install` there."));
  }
  body.push(err,
    select("stt", "Speech recognition", "In-browser recognition may send your voice to Apple (Safari) or Google (Chrome). “This computer” keeps it on your own machine.",
      [["auto", "Automatic"], ["browser", "This browser"], ["computer", "This computer (private)"]], "auto"),
    toggle("autosend", "Send when I stop talking", "Otherwise the words stay in the box for you to edit, and you tap Send."),
    toggle("read", "Read replies aloud", "Reads each finished reply on this device (code and tool output are skipped).", () => chat?.renderCtl()),
    toggle("handsfree", "Hands-free", "After a reply is read, listen again and send when you stop talking. Tap the mic or Stop to end."));
  const vs = Voice.voices().filter((v) => String(v.lang || "").slice(0, 2) === String(navigator.language || "en").slice(0, 2));
  if (vs.length) {
    const best = HV?.pickVoice(vs, navigator.language || "en-US");
    const sel = h("select", { "aria-label": "Voice", onchange: () => VP.set("voiceURI", sel.value) },
      h("option", { value: "" }, `Best available${best ? ` (${best.name})` : ""}`),
      vs.map((v) => h("option", { value: v.voiceURI }, `${v.name}${v.localService === false ? " · online" : ""}`)));
    sel.value = VP.get("voiceURI", "");
    body.push(h("div", { class: "opt" }, h("div", { class: "opt-l" }, h("div", {}, "Voice"), h("div", { class: "meta" }, "Premium or Enhanced voices sound best (on Apple devices: Settings → Accessibility → Spoken Content → Voices).")), sel));
  }
  body.push(select("tts", "Read aloud with", om ? `Now: ${om === "browser" ? "this browser's voices" : `this computer (${c?.tts?.engine})`}.` : "Not available in this browser.",
    [["auto", "Automatic"], ["browser", "This browser"], ["computer", "This computer"]], "auto"));
  body.push(h("div", { class: "row wrap" }, h("button", { onclick: () => { Speech.unlock(); Speech.speak("This is how replies will sound."); } }, ico("volume"), " Test voice"),
    h("button", { onclick: () => { sheet.hidden = true; } }, "Done")));
  sheet.replaceChildren(h("div", { class: "sheet-body voice" }, ...body.filter(Boolean)));
}

// ---------- chat ----------
class Chat {
  constructor(id) {
    this.id = id; this.lastSeq = 0; this.tools = new Map(); this.cur = null; this.perms = new Map(); this.retry = 0; this.closed = false;
    this.log = h("div", { class: "log", role: "log", "aria-live": "polite", onscroll: () => this.onScroll(),
      onclick: (e) => { if (e.target.matches?.("img.inl")) lightbox(e.target); } });
    this.log.addEventListener("error", (e) => { if (e.target.matches?.("img.inl")) brokenImage(e.target); }, true);
    this.atEnd = true; this.mdOpts = { img: (u) => imageSrc(this.id, u) };
    // Images load (and get their real height) after they're laid out: keep the view still while that happens.
    this.ro = typeof ResizeObserver === "function" ? new ResizeObserver((ents) => this.imgResized(ents)) : null;
    this.top = h("div", { class: "histtop", hidden: true }); this.firstSeq = null; this.hasMore = false; this.loadingOlder = false;
    this.permBox = h("div", { class: "perms" });
    this.input = h("textarea", { rows: 1, placeholder: "Message the agent…", "aria-label": "Message", oninput: () => this.grow(),
      onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) { e.preventDefault(); this.send(); } },
      onpaste: (e) => this.onPaste(e) });
    this.sendBtn = h("button", { class: "primary", onclick: () => { Speech.unlock(); this.send(); } }, "Send");
    this.stopBtn = h("button", { class: "danger", hidden: true, onclick: () => { Speech.stop(); Dictation.cancel(); this.ws?.send(JSON.stringify({ type: "cancel" })); } }, "Stop");
    this.micBtn = h("button", { class: "mic", type: "button", hidden: true, "aria-label": "Talk", title: "Talk (dictate a message)", "aria-pressed": "false",
      onclick: () => { Speech.unlock(); Dictation.toggle(this); } }, ico("mic"));
    this.fileIn = h("input", { type: "file", multiple: true, hidden: true, onchange: () => { const files = [...this.fileIn.files]; this.fileIn.value = ""; this.addFiles(files); } });
    this.attachBtn = h("button", { class: "attach", type: "button", "aria-label": "Attach files", title: "Attach images or files",
      onclick: () => this.fileIn.click() }, ico("clip"));
    this.attBox = h("div", { class: "atts", hidden: true }); this.atts = [];
    this.ctl = h("div", { class: "ctl", hidden: true }); this.options = [];
    this.qBox = h("div", { class: "queue", hidden: true }); this.queue = { items: [], paused: false, reason: null, max: 10 }; this.qEdit = null; this.busy = false;
    const wrap = h("div", { class: "composer-wrap" }, this.qBox, this.ctl, this.attBox, h("div", { class: "composer" }, this.attachBtn, this.input, this.micBtn, this.stopBtn, this.sendBtn, this.fileIn));
    const chatEl = h("div", { class: "chat" }, this.log, this.permBox, wrap);
    this.bindDrop(chatEl);
    $("#view").replaceChildren(chatEl);
    Voice.refresh().then(() => { if (!this.closed) { this.micBtn.hidden = !Voice.inputMode(); this.renderCtl(); } });
    this.onVis = () => { if (document.visibilityState === "visible" && (!this.ws || this.ws.readyState > 1)) this.connect(); this.sendVis(); };
    document.addEventListener("visibilitychange", this.onVis);
    addEventListener("focus", this.onVis); addEventListener("blur", this.onVis);
    this.connect();
  }
  /** "Following the end" only changes when you scroll: content growing (images loading) doesn't turn it off. */
  onScroll() {
    const t = this.log.scrollTop, gap = this.endGap();
    if (gap < 40) this.atEnd = true; else if (t < (this.lastTop ?? 0) - 2) this.atEnd = false;
    this.lastTop = t; this.maybeOlder();
  }
  endGap() { return this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight; }
  toEnd() { this.log.scrollTop = this.log.scrollHeight; this.atEnd = true; this.lastTop = this.log.scrollTop; }
  /** Start tracking the height of not-yet-tracked inline images under `root` (only once they're in the live log). */
  watch(root) {
    if (!this.ro || !root?.isConnected || !this.log.isConnected) return;
    for (const img of root.querySelectorAll("img.inl:not([data-w])")) { img.dataset.w = "1"; img._h = img.offsetHeight; this.ro.observe(img); }
  }
  imgResized(ents) {
    const lt = this.log.getBoundingClientRect().top;
    for (const en of ents) {
      const img = en.target;
      if (!img.isConnected) { this.ro.unobserve(img); continue; }
      const nh = img.offsetHeight, d = nh - (img._h ?? nh); img._h = nh;
      if (!d) continue;
      if (this.atEnd) this.toEnd();                                   // following the conversation: stay at the end
      else if (img.getBoundingClientRect().top < lt) this.log.scrollTop += d; // grew above what you're reading: compensate
    }
  }
  grow() { this.input.style.height = "auto"; this.input.style.height = Math.min(this.input.scrollHeight, 160) + "px"; }
  /** Exactly one socket per chat: a dropped-connection retry and a tab-refocus reconnect used to race and leave
   *  2-3 sockets open, each rendering the same stream (interleaved duplicate text). */
  connect() {
    if (this.closed) return;
    clearTimeout(this.retryTimer); this.retryTimer = null;
    if (this.ws && this.ws.readyState <= 1) return; // already connecting/open
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}/ws?session=${this.id}&since=${this.lastSeq}`);
    this.ws = ws;
    ws.onopen = () => { if (this.ws === ws) { this.retry = 0; this.sendVis(true); } };
    ws.onmessage = (ev) => { if (this.ws === ws && !this.closed) this.onMsg(JSON.parse(ev.data)); };
    ws.onclose = (ev) => {
      if (this.closed || this.ws !== ws) return; // a stale socket closing must not schedule another one
      this.status("offline");
      if (ev.code === 1006 && this.retry > 3) fetch("/api/me").then((r) => r.status === 423 && showLock());
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.connect(), Math.min(1000 * 2 ** this.retry++, 15000));
    };
  }
  close() { if (Dictation.chat === this) Dictation.cancel(); Speech.stop(); this.clearAtts(); this.closed = true; clearTimeout(this.retryTimer); document.removeEventListener("visibilitychange", this.onVis); removeEventListener("focus", this.onVis); removeEventListener("blur", this.onVis); this.ws?.close(); }
  /** Tell the server whether you're looking at this session (it skips notifications for it while you are). */
  sendVis(force) {
    const v = document.visibilityState === "visible" && (typeof document.hasFocus !== "function" || document.hasFocus());
    if ((force || v !== this.visSent) && this.ws?.readyState === 1) { this.ws.send(JSON.stringify({ type: "visibility", visible: v })); this.visSent = v; }
  }
  status(s) {
    setHeader($("#title").textContent, { back: true, menu: true, status: s }); this.stopBtn.hidden = s !== "running";
    this.state = s; if (s === "running" || s === "idle") this.starting(false);
    this.busy = s === "running"; this.sendBtn.textContent = this.busy ? "Queue" : "Send";
    this.sendBtn.title = this.busy ? "The agent is busy: this prompt waits in the queue and runs next" : "";
    this.renderQueue();
  }
  send() {
    const text = this.input.value.trim();
    const ready = this.atts.filter((a) => a.status === "ready" && a.id);
    if (!text && !ready.length) return;
    if (this.atts.some((a) => a.status === "uploading")) return this.note("Wait for the attachments to finish uploading.", "err");
    if (this.atts.some((a) => a.status === "error")) return this.note("Remove the attachments that failed to upload, then send again.", "err");
    if (this.ws?.readyState !== 1) {
      // Not connected (Hearth restarting after an update, network drop): never drop the message silently. It stays
      // in the box and goes as soon as the connection is back.
      this.pendingSend = true;
      if (!this.waitNote?.isConnected) { this.waitNote = h("div", { class: "note" }, "Not connected to this computer. Reconnecting… your message will be sent as soon as it's back."); this.log.append(this.waitNote); this.toEnd?.(); }
      this.retry = 0; this.connect();
      return;
    }
    Speech.stop(); if (Dictation.on && Dictation.chat === this) Dictation.cancel();
    if (this.busy && this.queue.items.length >= this.queue.max) return this.note(`The queue is full (${this.queue.max} prompts). Wait for the agent, or remove a queued prompt.`, "err");
    const total = ready.reduce((n, a) => n + (a.size || 0), 0);
    if (total > ATT_TOTAL) return this.note(`Attachments can total at most ${Math.round(ATT_TOTAL / (1024 * 1024))} MB per message.`, "err");
    const content = text ? [{ type: "text", text }] : [];
    this.ws.send(JSON.stringify({ type: "prompt", content, attachments: ready.map((a) => a.id) }));
    this.lastSent = { text, atts: ready.map((a) => ({ ...a })) }; // restored if the server rejects the prompt
    if (this.state === "stopped" || this.state === "offline") this.starting(true); // immediate feedback; the server confirms
    this.input.value = ""; this.grow(); this.clearAtts();
  }
  bindDrop(el) {
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    el.addEventListener("dragenter", (e) => { if (![...e.dataTransfer?.types || []].includes("Files")) return; stop(e); el.classList.add("dropping"); });
    el.addEventListener("dragover", (e) => { if (![...e.dataTransfer?.types || []].includes("Files")) return; stop(e); e.dataTransfer.dropEffect = "copy"; el.classList.add("dropping"); });
    el.addEventListener("dragleave", (e) => { if (e.target === el) el.classList.remove("dropping"); });
    el.addEventListener("drop", (e) => { stop(e); el.classList.remove("dropping"); this.addFiles([...(e.dataTransfer?.files || [])]); });
  }
  onPaste(e) {
    const files = [...(e.clipboardData?.files || [])];
    if (!files.length) {
      for (const it of e.clipboardData?.items || []) if (it.kind === "file") { const f = it.getAsFile(); if (f) files.push(f); }
    }
    if (!files.length) return;
    e.preventDefault(); this.addFiles(files);
  }
  async addFiles(files) {
    for (const file of files) {
      if (this.atts.length >= ATT_MAX) { this.note(`At most ${ATT_MAX} attachments per message.`, "err"); break; }
      const image = /^image\//i.test(file.type) || /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(file.name);
      const max = image ? ATT_IMG : ATT_FILE;
      if (file.size > max) { this.note(`${file.name || "file"} is too large (max ${Math.round(max / (1024 * 1024))} MB).`, "err"); continue; }
      if (!file.size) { this.note(`${file.name || "file"} is empty.`, "err"); continue; }
      const item = { local: Math.random().toString(36).slice(2), name: file.name || (image ? "image.png" : "file"), size: file.size, mime: file.type, status: "uploading",
        preview: image ? URL.createObjectURL(file) : null };
      this.atts.push(item); this.renderAtts();
      try {
        const r = await fetch(`/api/sessions/${this.id}/attachments?name=${encodeURIComponent(item.name)}`, { method: "POST", credentials: "same-origin",
          headers: { "x-hearth-csrf": "1", "content-type": file.type || "application/octet-stream" }, body: file });
        const j = await r.json().catch(() => ({}));
        if (r.status === 423) { showLock(); throw new Error("locked"); }
        if (!r.ok) throw new Error(j.error || r.statusText || `HTTP ${r.status}`);
        item.id = j.id; item.status = "ready"; item.kind = j.kind; item.mime = j.mimeType || item.mime; item.name = j.name || item.name;
      } catch (e) { item.status = "error"; item.error = e.message; this.note(e.message, "err"); }
      this.renderAtts();
    }
  }
  renderAtts() {
    this.attBox.hidden = !this.atts.length;
    this.attBox.replaceChildren(...this.atts.map((a) => h("div", { class: `att ${a.status}` },
      a.preview ? h("img", { src: a.preview, alt: a.name }) : h("span", { class: "att-ico" }, ico(a.kind === "image" ? "image" : "file")),
      h("span", { class: "att-name" }, a.name), h("span", { class: "att-size muted" }, a.status === "uploading" ? "Uploading…" : a.status === "error" ? (a.error || "Failed") : fmtSize(a.size)),
      h("button", { type: "button", class: "att-x", "aria-label": `Remove ${a.name}`, onclick: () => this.removeAtt(a.local) }, ico("x")))));
  }
  removeAtt(local) {
    const i = this.atts.findIndex((a) => a.local === local); if (i < 0) return;
    const [a] = this.atts.splice(i, 1); if (a.preview?.startsWith("blob:")) URL.revokeObjectURL(a.preview); this.renderAtts();
    if (a.id) fetch(`/api/sessions/${this.id}/attachments/${a.id}`, { method: "DELETE", credentials: "same-origin", headers: { "x-hearth-csrf": "1" } }).catch(() => {});
  }
  clearAtts() { for (const a of this.atts) if (a.preview?.startsWith("blob:")) URL.revokeObjectURL(a.preview); this.atts = []; this.renderAtts(); }
  /** "Starting the agent…" while it is spawned and its session reloaded (can take a while), so a send never looks ignored. */
  starting(on) {
    if (on) {
      if (!this.startNote?.isConnected) { this.startNote = h("div", { class: "note starting" }, "Starting the agent… your message goes as soon as it's ready."); this.log.append(this.startNote); this.toEnd?.(); }
      setHeader($("#title").textContent, { back: true, menu: true, status: "starting" });
    } else if (this.startNote) { this.startNote.remove(); this.startNote = null; }
  }
  qsend(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  /**
   * Queued prompts: a compact list above the composer. Tap/click a prompt's text to edit it in place (Enter or leaving
   * the field saves, Esc cancels); drag the handle to reorder (pointer events: mouse, touch, the Tesla screen; arrow
   * keys on the focused handle do the same); ▶ sends it now; the trash can deletes it.
   */
  renderQueue() {
    if (this.qDrag) { this.qDirty = true; return; } // don't pull the list out from under a drag; redraw on drop
    const q = this.queue, n = q.items.length;
    // keep an edit in progress (its text and caret) across redraws caused by other devices or the queue draining
    const ed = this.qBox.querySelector("textarea.qedit");
    if (ed) { ed.dataset.gone = "1"; if (this.qEdit) this.qDraft = { id: this.qEdit, text: ed.value, a: ed.selectionStart, b: ed.selectionEnd, focused: document.activeElement === ed }; }
    const focusGrip = this.qFocusGrip; this.qFocusGrip = null;
    this.qBox.hidden = !n; if (!n) { this.qBox.replaceChildren(); this.qEdit = null; this.qDraft = null; this.qSig = null; return; }
    if (this.qEdit && !q.items.some((i) => i.id === this.qEdit)) { this.qEdit = null; this.qDraft = null; }
    // Nothing visible changed (e.g. the server echoing a move or edit we already show): keep the nodes, so a tap that
    // is in progress on them still lands.
    const sig = JSON.stringify([q.items.map((i) => [i.id, i.text, i.attachments]), q.paused, q.reason, q.max, !!this.busy, this.qEdit]);
    if (sig === this.qSig && !ed && !focusGrip && this.qBox.firstChild) return;
    this.qSig = sig;
    const head = h("div", { class: "qhead" }, h("span", {}, `Queued ${n}/${q.max}`),
      h("span", { class: "qwhy" }, q.paused ? `· Paused${q.reason ? `: ${q.reason}` : ""}` : this.busy ? "· runs after the current prompt" : "· starting…"),
      q.paused ? h("button", { class: "qbtn qresume", title: "Run the next queued prompt and continue", onclick: () => this.qsend({ type: "queue_resume" }) }, "Resume") : null);
    const list = h("ol", { class: "qlist" });
    let focusEd = null;
    const startEdit = (id) => { this.qNext = null; if (this.qEdit === id) return; this.qEdit = id; this.qDraft = null; this.renderQueue(); };
    q.items.forEach((it, i) => {
      const li = h("li", { class: "qitem" }); li.dataset.id = it.id;
      const grip = h("button", { class: "qgrip", type: "button", title: "Drag to reorder (or use the arrow keys)", "aria-label": `Reorder: position ${i + 1} of ${n}. Drag, or press up/down arrow keys`,
        onkeydown: (e) => {
          const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
          if (to == null) return; e.preventDefault();
          if (to >= 0 && to < n && to !== i) { this.qFocusGrip = it.id; this.qsend({ type: "queue_move", id: it.id, to }); }
        } }, ico("grip"));
      grip.addEventListener("pointerdown", (e) => this.qDragStart(e, li, it.id, i));
      li.append(grip);
      if (this.qEdit === it.id) {
        const ta = h("textarea", { class: "qedit", rows: 2, "aria-label": "Edit queued prompt. Enter saves, Escape cancels" });
        const d = this.qDraft?.id === it.id ? this.qDraft : null;
        ta.value = d ? d.text : it.text;
        let done = false;
        const finish = (save) => {
          if (done || ta.dataset.gone) return; done = true;
          const t = ta.value.trim();
          // tapping another prompt's text while editing: that tap blurs this field first, so open that one next
          this.qEdit = save ? this.qNext || null : null; this.qNext = null; this.qDraft = null;
          if (save && t !== it.text.trim() && (t || it.attachments)) this.qsend({ type: "queue_edit", id: it.id, text: ta.value });
          this.renderQueue();
          const tx = this.qBox.querySelector(`li[data-id="${it.id}"] .qtext`); if (tx && !save) tx.focus();
        };
        ta.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); finish(true); }
          else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
        });
        ta.addEventListener("blur", () => finish(true));
        const cancel = h("button", { class: "qbtn qcancel", type: "button", title: "Cancel the edit (Esc)", "aria-label": "Cancel edit", onclick: () => finish(false) }, ico("x"));
        cancel.addEventListener("pointerdown", (e) => e.preventDefault()); // keep the field focused so blur doesn't save first
        cancel.addEventListener("mousedown", (e) => e.preventDefault());
        li.classList.add("editing"); li.append(ta, h("div", { class: "qacts" }, cancel));
        if (!d || d.focused) focusEd = () => { ta.focus(); const a = d ? d.a : ta.value.length, b = d ? d.b : ta.value.length; try { ta.setSelectionRange(a, b); } catch { /* ignore */ } };
      } else {
        const tx = h("span", { class: "qtext", role: "button", tabindex: "0", title: "Tap to edit", "aria-label": `Edit queued prompt: ${it.text || "attachment"}`,
          onclick: () => startEdit(it.id),
          onpointerdown: () => { if (this.qEdit && this.qEdit !== it.id) this.qNext = it.id; },
          onkeydown: (e) => { if (e.key === "Enter" || e.key === " " || e.key === "F2") { e.preventDefault(); startEdit(it.id); } } },
          it.text || "(attachment)", it.attachments ? h("span", { class: "muted" }, ` +${it.attachments} `, ico("clip")) : null);
        li.append(tx, h("div", { class: "qacts" },
          h("button", { class: "qbtn", type: "button", title: this.busy ? "Stop the current prompt and send this now" : "Send this now", "aria-label": "Send now", onclick: () => this.qsend({ type: "queue_send_now", id: it.id }) }, ico("play")),
          h("button", { class: "qbtn qdel", type: "button", title: "Delete", "aria-label": "Delete", onclick: () => this.qsend({ type: "queue_delete", id: it.id }) }, ico("trash"))));
      }
      list.append(li);
    });
    this.qBox.replaceChildren(head, list);
    if (focusEd) focusEd();
    if (focusGrip) this.qBox.querySelector(`li[data-id="${focusGrip}"] .qgrip`)?.focus();
  }
  /** Reorder by dragging a queued prompt's handle; the new position is sent to the server when it is dropped. */
  qDragStart(e, li, id, from) {
    if (e.button > 0 || this.qDrag) return;
    e.preventDefault();
    const grip = e.currentTarget, list = li.parentElement;
    try { grip.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const d = this.qDrag = { id, from, li, list, y0: e.clientY, top0: li.offsetTop, moved: false, pid: e.pointerId };
    const place = (y) => {
      d.y = y;
      const want = d.top0 + (y - d.y0); // where the item's top should be, in list coordinates
      const mid = want + li.offsetHeight / 2;
      const others = [...list.children].filter((x) => x !== li);
      let before = null; for (const o of others) { if (mid < o.offsetTop + o.offsetHeight / 2) { before = o; break; } }
      if (before !== li.nextSibling) { list.insertBefore(li, before); try { grip.setPointerCapture(d.pid); } catch { /* ignore */ } } // moving the node drops the capture
      li.style.transform = `translateY(${want - li.offsetTop}px)`;
    };
    const auto = () => { // scroll the list while the finger is near its top or bottom edge
      if (this.qDrag !== d) return;
      const r = list.getBoundingClientRect(), y = d.y ?? d.y0, edge = 28;
      const dy = y < r.top + edge ? -8 : y > r.bottom - edge ? 8 : 0;
      if (dy && d.moved) { const st = list.scrollTop; list.scrollTop += dy; if (list.scrollTop !== st) { d.y0 -= list.scrollTop - st; place(y); } }
      d.raf = requestAnimationFrame(auto);
    };
    const move = (ev) => {
      if (ev.pointerId !== d.pid) return;
      if (!d.moved && Math.abs(ev.clientY - d.y0) < 4) return;
      if (!d.moved) { d.moved = true; li.classList.add("drag"); list.classList.add("dragging"); }
      ev.preventDefault(); place(ev.clientY);
    };
    const end = (ev) => {
      if (ev.pointerId !== d.pid) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", end, true); removeEventListener("pointercancel", end, true);
      cancelAnimationFrame(d.raf);
      li.classList.remove("drag"); list.classList.remove("dragging"); li.style.transform = "";
      const to = [...list.children].indexOf(li);
      this.qDrag = null;
      if (d.moved && ev.type === "pointerup" && to >= 0 && to !== from) {
        this.qsend({ type: "queue_move", id, to });
        const items = this.queue.items, k = items.findIndex((x) => x.id === id); // show the new order straight away
        if (k >= 0) { const [x] = items.splice(k, 1); items.splice(Math.min(to, items.length), 0, x); }
      }
      if (this.qDirty || (d.moved && to !== from)) { this.qDirty = false; this.qSig = null; this.renderQueue(); } // the server's update redraws it again in order
    };
    // listen on the window: the handle moves around in the list while dragging, so events may not target it
    addEventListener("pointermove", move, true); addEventListener("pointerup", end, true); addEventListener("pointercancel", end, true);
    d.raf = requestAnimationFrame(auto);
  }
  onMsg(m) {
    const atBottom = this.atEnd || this.endGap() < 80;
    this.stick = atBottom;
    const initial = m.type === "replay" && this.lastSeq === 0;
    if (m.type === "replay") {
      this.replaying = true;
      if (this.lastSeq === 0) { this.log.replaceChildren(this.top); this.tools.clear(); this.cur = null; this.firstSeq = m.firstSeq ?? m.items[0]?.seq ?? null; this.hasMore = !!m.hasMore; this.loadingOlder = false; this.showTop(); }
      m.items.forEach((e) => this.entry(e)); this.replaying = false;
    }
    else if (m.type === "history") return this.prependOlder(m);
    else if (m.type === "entry") { this.entry(m.entry); if (m.entry?.dir === "out" && m.entry?.msg?.method === "session/prompt") this.lastSent = null; }
    else if (m.type === "state") { setHeader(m.title, { back: true, menu: true, status: m.state }); this.status(m.state); this.title = m.title; }
    else if (m.type === "settings") { this.options = m.options || []; this.renderCtl(); if (!$("#sheet").hidden && this.settingsOpen) this.openSettings(); }
    else if (m.type === "permission") this.addPerm(m);
    else if (m.type === "queue") {
      this.queue = { items: m.items || [], paused: !!m.paused, reason: m.reason ?? null, max: m.max || 10 }; this.renderQueue();
      // the first queue update comes after the replay and state on (re)connect: send what was typed while offline
      if (this.pendingSend && this.ws?.readyState === 1) { this.pendingSend = null; this.waitNote?.remove(); this.waitNote = null; if (this.input.value.trim() || this.atts.some((a) => a.status === "ready")) this.send(); }
    }
    else if (m.type === "queued") { this.lastSent = null; /* shown by the queue update */ }
    else if (m.type === "agent_starting") this.starting(true);
    else if (m.type === "agent_ready") this.starting(false);
    else if (m.type === "permission_resolved") { this.perms.get(m.id)?.remove(); this.perms.delete(m.id); }
    else if (m.type === "prompt_done") {
      this.cur = null; if (m.stopReason !== "end_turn") this.note(`Stopped: ${m.stopReason}`);
      else this.readAloud();
    }
    else if (m.type === "error" && !/^couldn't start the agent/.test(m.message) && /setting|config|mode|model/i.test(m.message) && this.options.length) { this.renderCtl(); this.note(m.message, "err"); }
    else if (m.type === "error") {
      this.starting(false);
      // the agent couldn't start, so that message never reached it: put it back in the box instead of losing it
      if (this.lastSent && !this.input.value.trim() && !this.atts.length) {
        this.input.value = this.lastSent.text || ""; this.grow();
        if (this.lastSent.atts?.length) {
          this.atts = this.lastSent.atts.map((a) => ({ ...a, preview: a.kind === "image" && a.id ? `/api/sessions/${this.id}/attachments/${a.id}` : null }));
          this.renderAtts();
        }
        m = { ...m, message: `${m.message} (your message is back in the box)` };
      }
      this.lastSent = null;
      this.note(/auth/i.test(m.message) ? `${m.message}. Sign in to this agent once on the computer itself (for example run "claude" then /login, or "grok login").` : m.message, "err"); }
    if (atBottom || initial) this.toEnd();
    if (initial) { this.watch(this.log); this.fillScreen(); }
  }
  // ---- lazy history: older pages load when you scroll near the top, keeping your place ----
  showTop() {
    this.top.hidden = this.firstSeq == null;
    this.top.textContent = this.loadingOlder ? "Loading earlier…" : this.hasMore ? "" : "Beginning of conversation";
    this.top.className = `histtop${this.loadingOlder ? " loading" : ""}`;
  }
  maybeOlder() {
    if (!this.hasMore || this.loadingOlder || this.firstSeq == null || this.ws?.readyState !== 1) return;
    if (this.log.scrollTop > Math.max(600, this.log.clientHeight)) return; // start early so momentum scrolling rarely hits the top
    this.loadingOlder = true; this.showTop();
    this.ws.send(JSON.stringify({ type: "history", before: this.firstSeq }));
  }
  fillScreen() { if (this.hasMore && this.log.scrollHeight <= this.log.clientHeight + 200) this.maybeOlder(); }
  prependOlder(m) {
    this.loadingOlder = false;
    if (m.before !== this.firstSeq) { this.showTop(); return; } // stale answer (e.g. after a full reload)
    const items = (m.items || []).filter((e) => e.seq < this.firstSeq);
    // Render the older page into a detached container with its own streaming state, then prepend it.
    const saved = { log: this.log, cur: this.cur, tools: this.tools, planEl: this.planEl, stick: this.stick };
    const frag = h("div");
    this.log = frag; this.cur = null; this.tools = new Map(); this.planEl = null; this.replaying = true; this.stick = false;
    try { for (const e of items) this.render(e); }
    finally { Object.assign(this, saved); this.replaying = false; }
    const log = this.log, beforeH = log.scrollHeight, beforeTop = log.scrollTop;
    this.top.after(...frag.childNodes);
    log.scrollTop = beforeTop + (log.scrollHeight - beforeH); // anchor: what you were looking at stays put
    this.watch(log); // images in the new page: later height changes are compensated in imgResized
    if (items.length) this.firstSeq = items[0].seq;
    this.hasMore = !!m.hasMore && items.length > 0; this.showTop();
    requestAnimationFrame(() => this.fillScreen());
  }
  /**
   * The agent stopped (or couldn't start): what it said on stderr and how it exited, in one card. Repeated failures with
   * nothing but notes in between (a respawn that died again) update that card instead of stacking "Agent stopped" lines.
   */
  agentDown(m, ts) {
    const failed = m.event === "agent_start_failed" || (!m.intended && (m.fails || (m.code != null && m.code !== 0) || (m.signal && m.signal !== "SIGTERM")));
    const how = m.event === "agent_start_failed" ? "" : m.signal ? ` (signal ${m.signal})` : m.code != null ? ` (exit code ${m.code})` : "";
    const when = m.phase === "starting" ? " while starting" : m.phase === "prompt" ? " while answering" : "";
    let card = this.downCard;
    const onlyNotesAfter = (el) => { for (let n = el.nextElementSibling; n; n = n.nextElementSibling) if (!n.classList.contains("note")) return false; return true; };
    const kind = [m.event, m.code, m.signal, m.phase, m.error].join("|"); // only the same failure collapses
    if (card?.isConnected && card.parentElement === this.log && card.kind === kind && onlyNotesAfter(card)) {
      while (card.nextElementSibling) card.nextElementSibling.remove(); // "restarted…", "starting…" between two failures
      card.count = (card.count || 1) + 1;
    } else { card = h("div", { class: "note agentdown" }); card.count = 1; this.log.append(card); this.downCard = card; }
    card.kind = kind;
    card.classList.toggle("err", !!failed);
    const title = m.event === "agent_start_failed" ? `Couldn't start the agent: ${m.error}` : `Agent stopped${when}${how}.`;
    const at = localTime(ts);
    const kids = [h("div", { class: "adtitle" }, title, card.count > 1 ? h("span", { class: "adcount", title: "times in a row" }, ` ×${card.count}`) : null,
      at ? h("span", { class: "adwhen", title: ts }, ` · ${at}`) : null)];
    // Only this run's output: an exit carries its own process's stderr, a timeout carries what the new process printed
    // while Hearth waited (or says it printed nothing). Timestamps in the agent's log lines are shown in local time.
    if (m.stderrTail) kids.push(h("pre", { class: "adtail", "aria-label": "The agent's last output", title: "This run's output (times in your local time)" }, localizeStamps(m.stderrTail)));
    else if (m.noOutput) kids.push(h("div", { class: "adtail adnone" }, `No output from the agent${m.startedAt ? ` since it started at ${localTime(m.startedAt)}` : ""}${m.pid ? ` (pid ${m.pid})` : ""}.`));
    kids.push(h("div", { class: "adhint" }, m.gaveUp
      ? `It failed right after starting ${m.fails} times in a row, so Hearth stopped restarting it by itself (queued prompts wait). The output above usually says why: a login, a missing command, or a Node version problem. Fix it on the computer, then send again or press Resume.`
      : m.folderBlocked ? "The agent wasn't started, so nothing is stuck. Once the folder opens, send again."
      : m.timeout ? `Hearth stopped it after waiting. ${m.noOutput ? "An agent that starts but says nothing is usually waiting for something on the computer: a sign-in, an update, a macOS permission or keychain prompt, or the network. Running its command in Terminal shows what it is waiting for." : "Its output above may say what it is waiting for."} Send a message to try again.`
      : failed ? "Send a message to try again." : "Send a message to restart it."));
    card.replaceChildren(...kids);
    const pre = card.querySelector(".adtail"); if (pre) pre.scrollTop = pre.scrollHeight; // the last lines matter most
  }
  note(t, cls = "") { this.log.append(h("div", { class: `note ${cls}` }, t)); }
  entry(e) {
    if (e.seq <= this.lastSeq) return; // idempotent: an entry delivered twice (replay overlap, stray socket) is applied once
    this.lastSeq = e.seq;
    if (this.firstSeq == null) { this.firstSeq = e.seq; this.showTop(); }
    this.render(e);
  }
  render(e) {
    const msg = e.msg || {};
    if (e.dir === "out" && msg.method === "session/prompt") {
      this.cur = null; this.turnEls = [];
      const blocks = msg.params.prompt || [];
      const el = h("div", { class: "msg user" }, blocks.map((c) => c.type === "text" || c.text ? (c.text ?? "") : "").join(""));
      for (const c of blocks) {
        const im = imageOf(c);
        if (im) el.append(this.figure(im) ?? h("div", {}, `[image: ${im.alt}]`));
        else { const f = fileOf(c); if (f) el.append(fileChip(this.id, f)); }
        const fb = hearthAtt(c)?.fallback;
        if (fb === "image") el.append(h("div", { class: "muted small" }, "Sent as a file (this agent doesn't accept images)."));
        else if (fb === "audio") el.append(h("div", { class: "muted small" }, "Sent as a file (this agent doesn't accept audio)."));
      }
      this.log.append(el); this.watch(el);
    } else if (e.dir === "in" && msg.method === "session/update") this.update(msg.params.update);
    else if (e.dir === "sys") {
      const ev = msg.event;
      if (ev === "agent_exit" || ev === "agent_start_failed") this.agentDown(msg, e.ts);
      else if (ev === "context_reset") this.note("Agent restarted without its memory of the earlier conversation (it doesn't support session/load).");
      else if (ev === "session_loaded") this.note("Agent restarted and reloaded the conversation.");
      else if (ev === "session_resumed") this.note("Agent restarted and resumed the conversation.");
      else if (ev === "import_replay_start") this.note("Imported from the agent's own history:");
      else if (ev === "session_imported") this.note(msg.note ? `Imported. ${msg.note}.` : "Imported. New messages continue the same agent session.");
      else if (ev === "session_load_failed") this.note("Couldn't reload the conversation; started fresh.", "err");
      else if (ev === "permission_answer") this.note(msg.optionId ? `Permission answered: ${msg.optionId}` : "Permission cancelled");
    } else if (e.dir === "in" && msg.error) this.note(`Agent error: ${msg.error.message}`, "err");
  }
  update(u) {
    switch (u.sessionUpdate) {
      case "agent_message_chunk": case "user_message_chunk": {
        const role = u.sessionUpdate === "user_message_chunk" ? "user" : "agent";
        if (!this.cur || this.cur.role !== role) {
          this.cur = { role, seg: null, el: h("div", { class: `msg ${role} md` }) }; this.log.append(this.cur.el);
          if (role === "agent") { this.cur.el._md = ""; this.cur.el.append(this.sayBtn(this.cur.el)); (this.turnEls ||= []).push(this.cur.el); }
        }
        if (role === "agent" && u.content?.type === "text") this.cur.el._md += u.content.text ?? "";
        const c = u.content || {}; const im = imageOf(c);
        if (im) {
          const f = this.figure(im);
          if (f) { this.cur.seg = null; this.cur.el.append(f); this.watch(f); if (this.stick) this.toEnd(); }
          else this.addText(`\n[image: ${im.alt}]\n`);
        } else if (c.type === "text") this.addText(c.text ?? "");
        else if (c.type === "resource_link" || c.type === "resource" || c.type === "audio") {
          const f = fileOf(c); if (f) { this.cur.seg = null; this.cur.el.append(fileChip(this.id, f)); }
          else if (c.type === "resource_link") this.addText(` [${c.name || c.uri}]`);
        }
        break;
      }
      case "agent_thought_chunk": {
        if (!this.cur || this.cur.role !== "thought") { const d = h("details", { class: "thought" }, h("summary", {}, "Thinking…"), h("div", { class: "md" })); this.cur = { role: "thought", text: "", el: d }; this.log.append(d); }
        this.cur.text += u.content?.text ?? ""; this.paint(this.cur.el.lastChild, this.cur);
        break;
      }
      case "tool_call": case "tool_call_update": {
        this.cur = null;
        let t = this.tools.get(u.toolCallId);
        if (!t) { t = { data: {}, el: h("details", { class: "tool" }) }; this.tools.set(u.toolCallId, t); this.log.append(t.el); }
        for (const [k, v] of Object.entries(u)) if (v != null) t.data[k] = v;
        this.renderTool(t);
        break;
      }
      case "plan": {
        this.cur = null;
        const el = h("div", { class: "card plan" }, h("strong", {}, "Plan"), h("ul", {}, (u.entries || []).map((p) => h("li", { class: p.status }, ico(p.status === "completed" ? "check" : p.status === "in_progress" ? "next" : "pending"), ` ${p.content}`))));
        if (this.planEl && this.planEl === this.log.lastChild) this.planEl.replaceWith(el); else this.log.append(el);
        this.planEl = el; break;
      }
      case "current_mode_update": this.note(`Mode: ${u.currentModeId}`); break;
      default: break;
    }
  }
  /** Speaker button on an agent reply: read it aloud (tap again to stop). */
  sayBtn(el) {
    const b = h("button", { class: "say", type: "button", title: "Read aloud", "aria-label": "Read this reply aloud", onclick: (e) => {
      e.stopPropagation(); Speech.unlock();
      if (Speech.speakingEl === el && Speech.active) return Speech.stop();
      Dictation.cancel(); Speech.speak(el._md || el.textContent, { el });
    } }, ico("volume"));
    b.addEventListener("pointerdown", (e) => e.preventDefault()); // keep the keyboard / text focus where it is
    return b;
  }
  /** A turn finished: read its reply (all of its text, tool calls left out) when "Read replies aloud" is on; hands-free
   *  listens again afterwards. */
  readAloud() {
    const els = (this.turnEls || []).filter((e) => e.isConnected && e._md?.trim()), el = els.at(-1);
    if (!VP.on("read") || !el || document.visibilityState !== "visible") return;
    if (Dictation.on) return; // you're already talking
    Speech.speak(els.map((e) => e._md).join("\n\n"), { el, done: (natural) => {
      if (natural && VP.on("handsfree") && !this.closed && chat === this && !this.busy && !Dictation.on && Voice.inputMode() && Voice.inputMode() !== "setup") Dictation.toggle(this, { auto: true });
    } });
  }
  /** Text goes into the message's current text segment (an image block ends the segment, so text after it follows it). */
  addText(t) {
    const cur = this.cur;
    if (!cur.seg) { cur.seg = { text: "", el: h("div", { class: "seg" }) }; cur.el.append(cur.seg.el); }
    cur.seg.text += t; this.paint(cur.seg.el, cur.seg);
  }
  /** Inline image with a caption link (Open / Save); null if the block isn't a displayable image. */
  figure(im) {
    const src = blockSrc(this.id, im); if (!src) return null;
    return h("figure", { class: "img" }, h("img", { class: "inl", loading: "lazy", decoding: "async", alt: im.alt || "image",
      ...(im.width && im.height ? { width: im.width, height: im.height } : {}), src }), h("figcaption", {}, imageAction(src, im.alt)));
  }
  // Progressive rendering: every chunk is appended immediately; markdown is re-rendered at most once per frame.
  paint(el, cur) {
    el._cur = cur;
    if (el._raf) return;
    const draw = () => { el._raf = 0; el.innerHTML = renderMarkdown(el._cur.text, this.mdOpts); this.watch(el); if (this.stick) this.toEnd(); };
    if (document.visibilityState !== "visible" || this.replaying) return draw();
    el._raf = requestAnimationFrame(draw);
  }
  renderTool(t) {
    const d = t.data; const open = t.el.open;
    const icon = { pending: "pending", in_progress: "progress", completed: "check", failed: "x" }[d.status] || "dot";
    const body = h("div", { class: "tool-body" });
    // Image figures are reused across updates (same source -> same node), so re-rendering doesn't reload/re-measure them.
    const figs = new Map(); const seen = new Set();
    const fig = (im) => {
      const k = imgKey(im); if (seen.has(k)) return null; seen.add(k);
      const f = t.figs?.get(k) ?? this.figure(im); if (f) figs.set(k, f); return f;
    };
    for (const c of d.content || []) {
      const im = c.type === "content" ? imageOf(c.content) : null;
      if (c.type === "diff") body.append(h("div", { class: "path" }, short(c.path)), diffView(c.oldText ?? "", c.newText ?? ""));
      else if (im) body.append(fig(im) ?? h("div", { class: "muted" }, `[image: ${im.alt}]`));
      else if (c.type === "content" && c.content?.type === "text") body.append(h("pre", {}, c.content.text));
      else if (c.type === "terminal") body.append(h("div", { class: "muted" }, `terminal ${c.terminalId}`));
    }
    if (d.rawInput && !(d.content || []).length) body.append(h("pre", {}, JSON.stringify(d.rawInput, squash, 2).slice(0, 4000)));
    if (d.rawOutput) {
      for (const im of findImages(d.rawOutput)) { const f = fig(im); if (f) body.append(f); }
      body.append(h("pre", {}, (typeof d.rawOutput === "string" ? d.rawOutput : JSON.stringify(d.rawOutput, squash, 2)).slice(0, 4000)));
    }
    t.figs = figs;
    t.el.replaceChildren(h("summary", { class: d.status || "" }, ico(icon), ` ${d.title || d.kind || "Tool"}`), body);
    t.el.open = open || (d.content || []).some((c) => c.type === "diff") || figs.size > 0;
    this.watch(t.el);
  }
  setOpt(o, value) { this.ws?.readyState === 1 && this.ws.send(JSON.stringify({ type: "setOption", configId: o.id, value })); }
  /** Model and mode as compact pills by the composer; everything else behind the gear. */
  renderCtl() {
    const opts = this.options;
    const pill = (o) => {
      const sel = h("select", { class: "pillsel", "aria-label": o.name, title: o.description || o.name, onchange: () => this.setOpt(o, sel.value) },
        selectChoices(o));
      sel.value = o.value; return sel;
    };
    const main = ["model", "mode"].map((c) => opts.find((o) => o.category === c && o.type === "select")).filter(Boolean);
    const rest = opts.filter((o) => !main.includes(o));
    const out = Voice.outputMode() != null, on = VP.on("read");
    const read = out ? h("button", { class: `pillbtn readtg${on ? " on" : ""}`, "aria-pressed": String(on), "aria-label": "Read replies aloud",
      title: on ? "Reading replies aloud (tap to stop)" : "Read replies aloud", onclick: () => {
        const v = !VP.on("read"); VP.set("read", v ? "1" : "0"); Speech.unlock(); if (!v) Speech.stop(); this.renderCtl();
      } }, ico(on ? "volume" : "volumeOff")) : null;
    this.ctl.replaceChildren(...(read ? [read] : []), ...main.map(pill),
      ...(rest.length ? [h("button", { class: "pillbtn", "aria-label": "More settings", title: "More settings", onclick: () => this.openSettings() }, ico("sliders"), ` ${rest.length}`)] : []));
    this.ctl.hidden = !opts.length && !read;
  }
  openSettings() {
    this.settingsOpen = true;
    const sheet = $("#sheet"); sheet.hidden = false;
    const groups = new Map();
    const label = { model: "Model", mode: "Mode", thought_level: "Reasoning", model_config: "Model settings" };
    for (const o of this.options) { const k = o.category ? (label[o.category] ?? o.category.replace(/^_/, "").replace(/_/g, " ")) : "Other"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); }
    const row = (o) => {
      let ctl;
      if (o.type === "boolean") { ctl = h("input", { type: "checkbox", class: "toggle", checked: !!o.value, "aria-label": o.name, onchange: () => this.setOpt(o, ctl.checked) }); }
      else { ctl = h("select", { "aria-label": o.name, onchange: () => this.setOpt(o, ctl.value) }, selectChoices(o)); ctl.value = o.value; }
      const cur = o.type === "select" ? o.choices?.find((c) => c.value === o.value) : null;
      return h("div", { class: "opt" }, h("div", { class: "opt-l" }, h("div", {}, o.name), (o.description || cur?.description) ? h("div", { class: "meta" }, cur?.description || o.description) : null), ctl);
    };
    sheet.replaceChildren(h("div", { class: "sheet-body" }, h("h2", {}, "Agent settings"),
      ...[...groups].map(([k, os]) => h("section", { class: "optgroup" }, h("h3", {}, k), os.map(row))),
      h("p", { class: "muted small" }, "Changes apply to this session and become the default for new sessions with this agent."),
      h("button", { onclick: () => { sheet.hidden = true; this.settingsOpen = false; } }, "Done")));
  }
  addPerm(m) {
    if (this.perms.has(m.id)) return;
    const p = m.params;
    const el = h("div", { class: "card perm" }, h("div", {}, h("strong", {}, "Permission: "), p.toolCall?.title || p.toolCall?.toolCallId || "action"),
      h("div", { class: "row wrap" }, (p.options || []).map((o) => h("button", { class: o.kind?.startsWith("allow") ? "primary" : "danger",
        onclick: () => this.ws.send(JSON.stringify({ type: "permission", id: m.id, optionId: o.optionId })) }, o.name))));
    this.perms.set(m.id, el); this.permBox.append(el);
  }
}

// ---------- images ----------
// Only raster formats plus SVG, and SVG only ever as an <img> (never inline markup, where it could run script).
const IMG_MIME = { "image/png": 1, "image/jpeg": 1, "image/jpg": 1, "image/gif": 1, "image/webp": 1, "image/avif": 1, "image/svg+xml": 1 };
const IMG_EXT = /\.(png|jpe?g|gif|webp|avif|svg)$/i;
const DATA_IMG = /^data:image\/(png|jpeg|gif|webp|avif|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/i;
const baseName = (u) => String(u || "").split(/[?#]/)[0].split("/").pop() || "image";
/** An ISO time as the viewer's local time with its zone ("9:09 AM CDT"; with the date when it isn't today). */
function localTime(iso) {
  const d = new Date(iso); if (!iso || isNaN(d)) return "";
  const today = d.toDateString() === new Date().toDateString();
  return d.toLocaleString([], { ...(today ? {} : { month: "short", day: "numeric" }), hour: "numeric", minute: "2-digit", timeZoneName: "short" });
}
/** UTC timestamps in agent log lines (2026-10-22T14:09:54.080463Z) shown as local time (9:09:54 AM). */
function localizeStamps(text) {
  return String(text).replace(/\b(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(\.\d+)?Z\b/g, (all, base) => {
    const d = new Date(`${base}Z`); if (isNaN(d)) return all;
    const today = d.toDateString() === new Date().toDateString();
    return d.toLocaleString([], { ...(today ? {} : { month: "short", day: "numeric" }), hour: "numeric", minute: "2-digit", second: "2-digit" });
  });
}
const ATT_MAX = 10, ATT_IMG = 10 * 1024 * 1024, ATT_FILE = 16 * 1024 * 1024, ATT_TOTAL = 24 * 1024 * 1024;
function hearthAtt(c) {
  const h0 = c?._meta?.hearth || c?.resource?._meta?.hearth;
  return h0 && typeof h0 === "object" && h0.attachmentId ? h0 : null;
}
/** An ACP content block as an image: `image` (base64 data and/or uri), `resource_link` / embedded `resource` with an image mimeType. */
function imageOf(c) {
  if (!c || typeof c !== "object") return null;
  const ha = hearthAtt(c);
  if (c.type === "image" && (c.data || c.uri || ha)) return { mime: c.mimeType, data: c.data, uri: c.uri, attachId: ha?.attachmentId, alt: ha?.name || (c.uri ? baseName(c.uri) : "image"), width: c.width, height: c.height };
  if (c.type === "resource_link" && (c.uri || ha) && (/^image\//i.test(c.mimeType || "") || (!c.mimeType && IMG_EXT.test(String(c.uri || "").split(/[?#]/)[0]))))
    return { mime: c.mimeType, uri: c.uri, attachId: ha?.attachmentId, alt: c.title || c.name || ha?.name || baseName(c.uri) };
  const r = c.type === "resource" ? c.resource : null;
  if (r && /^image\//i.test(r.mimeType || "") && (r.blob || r.uri || ha)) return { mime: r.mimeType, data: r.blob, uri: r.blob ? undefined : r.uri, attachId: ha?.attachmentId, alt: ha?.name || baseName(r.uri) };
  return null;
}
/** Non-image attachment in a prompt or agent message: a named file the user can open or save. */
function fileOf(c) {
  if (!c || typeof c !== "object" || imageOf(c)) return null;
  const ha = hearthAtt(c);
  if (c.type === "resource_link" && (c.uri || ha)) return { name: c.title || c.name || ha?.name || baseName(c.uri), size: c.size ?? ha?.size, mime: c.mimeType, uri: c.uri, attachId: ha?.attachmentId };
  if (c.type === "resource" && c.resource) return { name: ha?.name || baseName(c.resource.uri), size: ha?.size, mime: c.resource.mimeType, uri: c.resource.uri, attachId: ha?.attachmentId, data: c.resource.blob, text: c.resource.text };
  if (c.type === "audio") return { name: ha?.name || "audio", size: ha?.size, mime: c.mimeType, attachId: ha?.attachmentId, data: c.data };
  return null;
}
function fileHref(id, f) {
  if (f.attachId) return `/api/sessions/${id}/attachments/${f.attachId}`;
  if (f.uri) return imageSrc(id, f.uri);
  return null;
}
function fileChip(id, f) {
  const href = fileHref(id, f);
  const label = [f.name || "file", f.size != null ? fmtSize(f.size) : ""].filter(Boolean).join(" · ");
  const kids = [ico("file"), " ", label];
  if (href) return h("a", { class: "filechip", href, download: f.name || "file", target: "_blank", rel: "noopener noreferrer" }, ...kids);
  if (f.data) return h("button", { type: "button", class: "filechip", onclick: () => {
    const mime = f.mime || "application/octet-stream"; const bin = atob(String(f.data).replace(/\s/g, ""));
    const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([a], { type: mime })); const el = h("a", { href: url, download: f.name || "file" }); document.body.append(el); el.click(); el.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } }, ...kids);
  return h("span", { class: "filechip" }, ...kids);
}
const imgKey = (im) => im.data ? `d:${im.data.length}:${im.data.slice(0, 64)}:${im.data.slice(-64)}` : `u:${im.uri}`;
/** Image-looking objects inside a tool's rawOutput (e.g. MCP results: { content: [{ type: "image", data, mimeType }] }). */
function findImages(v, depth = 0, out = []) {
  if (!v || typeof v !== "object" || depth > 5 || out.length >= 12) return out;
  const im = imageOf(v); if (im && im.data) { out.push(im); return out; }
  for (const x of Array.isArray(v) ? v : Object.values(v)) findImages(x, depth + 1, out);
  return out;
}
/** JSON.stringify replacer: don't dump base64 blobs into tool cards. */
function squash(k, v) { return typeof v === "string" && v.length > 300 && /^[A-Za-z0-9+/=\r\n]+$/.test(v.slice(0, 300)) ? `<${v.length} chars of base64>` : v; }
function blockSrc(id, im) {
  if (im.attachId) return `/api/sessions/${id}/attachments/${im.attachId}`;
  if (im.data) {
    const mime = String(im.mime || "").toLowerCase().replace("image/jpg", "image/jpeg");
    if (!IMG_MIME[mime] || typeof im.data !== "string") return null;
    const src = `data:${mime};base64,${im.data}`;
    return DATA_IMG.test(src) ? src : null;
  }
  return imageSrc(id, im.uri);
}
/** Safe src for an image reference: base64 image data: URLs, http(s), or a file on this computer (file://, absolute or
 *  relative to the session folder) via Hearth's authenticated endpoint, which only serves images inside that folder. */
function imageSrc(id, u) {
  u = String(u || "").trim(); if (!u) return null;
  if (/^data:/i.test(u)) return DATA_IMG.test(u) ? u : null;
  if (/^https?:\/\//i.test(u)) return u;
  let path = null;
  if (/^file:\/\//i.test(u)) { try { const x = new URL(u); if (!x.host || x.host === "localhost") path = decodeURIComponent(x.pathname); } catch { /* bad uri */ } }
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) path = u;
  if (!path || path.startsWith("~")) return null; // ~ isn't expanded: keep it a plain link
  return `/api/sessions/${id}/file?path=${encodeURIComponent(path)}`;
}
function dataToBlob(src) {
  const [head, b64] = src.split(","); const bin = atob(b64.replace(/\s/g, ""));
  const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: head.slice(5).split(";")[0] });
}
/** "Open" (served/remote images, new tab) or "Save" (inline data: images, downloaded, never navigated to). */
function imageAction(src, alt) {
  if (!src.startsWith("data:")) return h("a", { href: src, target: "_blank", rel: "noopener noreferrer", class: "imgact" }, "Open");
  return h("button", { class: "imgact", type: "button", onclick: (e) => {
    e.stopPropagation();
    const blob = dataToBlob(src); const url = URL.createObjectURL(blob);
    const ext = blob.type.split("/")[1].replace("svg+xml", "svg").replace("jpeg", "jpg");
    const name = /\.[a-z0-9]+$/i.test(alt || "") ? alt : `image.${ext}`;
    const a = h("a", { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } }, "Save");
}
function lightbox(img) {
  const close = () => { box.remove(); removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  const src = img.currentSrc || img.src;
  const box = h("div", { class: "lightbox", role: "dialog", "aria-modal": "true", "aria-label": img.alt || "Image",
    onclick: (e) => { if (!e.target.closest(".lb-actions a, .lb-actions .imgact")) close(); } },
    h("img", { src, alt: img.alt }), h("div", { class: "lb-actions" }, imageAction(src, img.alt), h("button", { type: "button", class: "imgact" }, "Close")));
  document.body.append(box); addEventListener("keydown", onKey);
}
function brokenImage(img) {
  if (img.dataset.broken) return; img.dataset.broken = "1";
  img.replaceWith(h("span", { class: "muted imgbroken" }, ico("image"), ` ${img.alt || "image"} (couldn't be shown${img.src.includes("/file?") ? ": not an image inside the session folder" : ""})`));
}

function selectChoices(o) {
  const grouped = new Map();
  for (const c of o.choices || []) { const g = c.group || ""; if (!grouped.has(g)) grouped.set(g, []); grouped.get(g).push(c); }
  const opt = (c) => h("option", { value: c.value, title: c.description || "" }, c.name);
  return [...grouped].flatMap(([g, cs]) => g ? [h("optgroup", { label: g }, cs.map(opt))] : cs.map(opt));
}

function diffView(a, b) {
  const A = a.split("\n"), B = b.split("\n");
  const rows = [];
  if (A.length * B.length > 250000) { A.forEach((l) => rows.push(["-", l])); B.forEach((l) => rows.push(["+", l])); }
  else {
    const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && A[i] === B[j]) { rows.push([" ", A[i]]); i++; j++; }
      else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) rows.push(["+", B[j++]]);
      else rows.push(["-", A[i++]]);
    }
  }
  // collapse long unchanged runs
  const out = []; let run = [];
  const flush = () => { if (run.length > 6) { out.push(...run.slice(0, 2), ["…", `${run.length - 4} unchanged lines`], ...run.slice(-2)); } else out.push(...run); run = []; };
  for (const r of rows) { if (r[0] === " ") run.push(r); else { flush(); out.push(r); } }
  flush();
  return h("pre", { class: "diff" }, out.map(([k, l]) => h("span", { class: k === "+" ? "add" : k === "-" ? "del" : k === "…" ? "skip" : "" }, `${k} ${l}\n`)));
}

// ---------- session menu ----------
$("#menu").onclick = () => {
  if (termv) return terminalMenu();
  if (!chat) return; chat.settingsOpen = false;
  const sheet = $("#sheet"); sheet.hidden = false; const id = chat.id;
  const name = h("input", { value: chat.title || "" });
  sheet.replaceChildren(h("div", { class: "sheet-body" }, h("h2", {}, "Session"),
    h("label", {}, "Name"), name,
    h("button", { onclick: async () => { await api("PATCH", `/api/sessions/${id}`, { title: name.value }); sheet.hidden = true; } }, "Rename"),
    HV ? h("button", { onclick: () => voiceSheet() }, ico("mic"), " Voice settings") : null,
    h("button", { class: "danger", onclick: async () => { if (confirm("Stop this agent? History is kept.")) { await api("DELETE", `/api/sessions/${id}`); sheet.hidden = true; } } }, "Terminate"),
    h("button", { class: "danger", onclick: async () => { if (confirm("Stop the agent and delete all history for this session?")) { await api("DELETE", `/api/sessions/${id}?purge=1`); sheet.hidden = true; location.hash = "#/"; } } }, "Terminate & delete history"),
    h("button", { onclick: () => { sheet.hidden = true; } }, "Close")));
};
$("#sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") { e.target.hidden = true; if (chat) chat.settingsOpen = false; } });

// ---------- files ----------
const fmtSize = (n) => n == null ? "" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB` : `${(n / 1073741824).toFixed(1)} GB`;
const filesHash = (p) => p ? `#/files?p=${encodeURIComponent(p)}` : "#/files";
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
const UPLOAD_CHUNK = 8 * 1024 * 1024;
/**
 * One file row. Clicking checks with the server first (same request path and cookies as the listing), so a file this
 * computer can't read shows the reason here instead of a broken entry in the browser's download list; then it hands
 * the real download to the browser (streamed to disk, resumable).
 */
function fileItem(path, e) {
  const href = `/api/files/download?path=${encodeURIComponent(path)}`;
  const meta = h("span", { class: "meta" }, `${fmtSize(e.size)} · ${ago(e.mtime)}`);
  const err = h("span", { class: "err", hidden: true });
  const a = h("a", { class: "fname", href, download: e.name, title: "Download", onclick: async (ev) => {
    if (a.dataset.ok === "1") { delete a.dataset.ok; return; } // the checked, real click below
    ev.preventDefault(); if (a.dataset.busy) return;
    a.dataset.busy = "1"; err.hidden = true; meta.textContent = "Checking…";
    try {
      const r = await fetch(href + "&check=1", { credentials: "same-origin", cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (r.status === 423) return showLock();
      if (!r.ok || !j.ok) throw new Error(j.error || (r.status >= 500 ? `this computer didn't answer (HTTP ${r.status}); try again` : `HTTP ${r.status}`));
      a.dataset.ok = "1"; a.click();
    } catch (x) { err.textContent = `Can't download: ${x.message === "Failed to fetch" ? "no connection to this computer" : x.message}`; err.hidden = false; }
    finally { delete a.dataset.busy; meta.textContent = `${fmtSize(e.size)} · ${ago(e.mtime)}`; }
  } }, ico("file"), ` ${e.name}`);
  return h("li", { class: "card file" }, a, meta, err);
}
async function showFiles(rel) {
  leaveViews();
  setHeader("Files", { back: true });
  $("#view").replaceChildren(h("p", { class: "muted center" }, "Loading…"));
  const me = await api("GET", "/api/me"); if (me.needsPassword && !me.unlocked) return showLock();
  const hidden = localStorage.getItem("hearth.hidden") === "1";
  const r = await api("GET", `/api/files?path=${encodeURIComponent(rel)}${hidden ? "&hidden=1" : ""}`);
  const segs = r.path ? r.path.split("/") : [];
  const crumbs = h("div", { class: "crumbs" }, h("a", { href: filesHash("") }, ico("home"), " Home"),
    ...segs.flatMap((sg, i) => [" / ", h("a", { href: filesHash(segs.slice(0, i + 1).join("/")) }, sg)]));
  const join = (n) => (r.path ? r.path + "/" : "") + n;
  const list = h("ul", { class: "list files" },
    ...(r.parent != null ? [h("li", { class: "card file", onclick: () => { location.hash = filesHash(r.parent); } }, h("span", { class: "fname" }, ico("back"), " .."))] : []),
    ...r.entries.map((e) => e.dir
      ? h("li", { class: "card file", onclick: () => { location.hash = filesHash(join(e.name)); } }, h("span", { class: "fname" }, ico("folder"), ` ${e.name}`), h("span", { class: "meta" }, ago(e.mtime)))
      : fileItem(join(e.name), e)));
  if (!r.entries.length) list.append(h("li", { class: "muted center" }, "Empty folder."));
  const prog = h("div", { class: "uploads" });
  const input = h("input", { type: "file", multiple: true, hidden: true, onchange: async () => {
    const files = [...input.files]; input.value = "";
    const names = new Set(r.entries.map((e) => e.name));
    for (const f of files) {
      let overwrite = false;
      if (names.has(f.name)) { if (!confirm(`Replace "${f.name}"?`)) continue; overwrite = true; }
      const bar = h("progress", { max: 1, value: 0 }), line = h("div", { class: "upl" }, h("span", {}, f.name), bar, h("span", { class: "meta" }, fmtSize(f.size)));
      prog.append(line);
      try { await uploadFile(rel, f, overwrite, (x) => { bar.value = x; }); line.classList.add("ok"); }
      catch (x) { line.classList.add("bad"); line.append(h("span", { class: "err" }, x.message)); }
    }
    if (!prog.querySelector(".bad")) showFiles(rel); else { const keep = prog; showFiles(rel).then(() => $(".uploads")?.replaceWith(keep)); }
  } });
  const bar = h("div", { class: "toolbar" }, crumbs, h("div", { class: "row" },
    h("label", { class: "small muted hid" }, h("input", { type: "checkbox", checked: hidden, onchange: (e) => { localStorage.setItem("hearth.hidden", e.target.checked ? "1" : "0"); showFiles(rel); } }), " hidden"),
    h("button", { onclick: async () => { const n = prompt("New folder name"); if (!n) return; try { await api("POST", "/api/files/mkdir", { path: rel, name: n }); showFiles(rel); } catch (x) { alert(x.message); } } }, "New folder"),
    h("button", { class: "primary", onclick: () => input.click() }, "Upload")));
  $("#view").replaceChildren(bar, input, prog, list, h("p", { class: "muted small center" }, `Files in ${short(r.root)}${r.path ? "/" + r.path : ""} on this computer. Downloads stream; uploads go in ${fmtSize(UPLOAD_CHUNK)} pieces and resume after a dropped connection.`));
}
/** Chunked, resumable upload: the server says how much it has (409 + have) and we continue from there. */
async function uploadFile(dir, file, overwrite, onProgress) {
  const id = rid(); let off = 0, tries = 0;
  for (;;) {
    const end = Math.min(off + UPLOAD_CHUNK, file.size);
    const qs = new URLSearchParams({ path: dir, name: file.name, id, offset: String(off), total: String(file.size), overwrite: overwrite ? "1" : "0" });
    let r, j;
    try {
      r = await fetch("/api/files/upload?" + qs, { method: "POST", credentials: "same-origin", headers: { "x-hearth-csrf": "1", "content-type": "application/octet-stream" }, body: file.slice(off, end) });
      j = await r.json().catch(() => ({}));
    } catch (x) { if (++tries > 5) throw new Error("connection lost"); await new Promise((res) => setTimeout(res, 1000 * tries)); continue; }
    if (r.status === 409 && typeof j.have === "number") { off = j.have; continue; }
    if (r.status === 423) { showLock(); throw new Error("locked"); }
    if (!r.ok) throw new Error(j.error === "exists" ? "a file with that name already exists" : j.error || r.statusText);
    tries = 0; off = j.received; onProgress(file.size ? off / file.size : 1);
    if (j.done) return j;
  }
}

// ---------- notifications ----------
const b64uBytes = (s) => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
function deviceLabel() {
  const u = navigator.userAgent;
  const dev = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? "iPad" : /Android/.test(u) ? "Android" : /Mac OS X|Macintosh/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : /Linux|X11/.test(u) ? "Linux" : "Device";
  const br = /Edg\//.test(u) ? "Edge" : /Firefox\//.test(u) ? "Firefox" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "";
  return br ? `${dev} · ${br}` : dev;
}
async function notifySheet() {
  const sheet = $("#sheet"); sheet.hidden = false;
  const err = h("p", { class: "err" }), info = h("p", { class: "muted" });
  const done = h("input", { type: "checkbox", class: "toggle", checked: true, "aria-label": "When an agent finishes" });
  const perm = h("input", { type: "checkbox", class: "toggle", checked: true, "aria-label": "When an agent needs approval" });
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const srv = await api("GET", "/api/push");
  let sub = null;
  if (supported) { try { const reg = await navigator.serviceWorker.getRegistration(); sub = reg ? await reg.pushManager.getSubscription() : null; } catch { /* no SW yet */ } }
  const mine = sub && srv.devices.find((d) => d.endpoint === sub.endpoint);
  if (mine) { done.checked = mine.prefs.done !== false; perm.checked = mine.prefs.perm !== false; }
  const close = h("button", { onclick: () => { sheet.hidden = true; } }, "Close");
  const body = [h("h2", {}, "Notifications")];
  if (!supported) {
    body.push(h("p", {}, ios && !standalone ? "On iPhone and iPad, notifications work once Hearth is on your Home Screen: tap Share, then “Add to Home Screen”, open Hearth from there and come back here." : "This browser can't receive web notifications."));
  } else {
    info.textContent = mine ? `This device (${mine.label || deviceLabel()}) gets notifications.` : Notification.permission === "denied" ? "Notifications are blocked for this site: allow them in the browser's site settings, then try again." : "Get a notification on this device when an agent finishes or needs your approval, even when Hearth isn't open.";
    const on = h("button", { class: "primary", onclick: async () => {
      err.textContent = ""; on.disabled = true;
      try {
        const p = await Notification.requestPermission(); // first, while the tap still counts as a user gesture
        if (p !== "granted") throw new Error(p === "denied" ? "Notifications are blocked for this site in the browser settings." : "Permission wasn't granted.");
        const reg = await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready;
        const key = b64uBytes(srv.publicKey);
        let s = await reg.pushManager.getSubscription();
        const cur = s?.options?.applicationServerKey ? new Uint8Array(s.options.applicationServerKey) : null;
        if (s && (!cur || cur.length !== key.length || cur.some((x, i) => x !== key[i]))) { await s.unsubscribe(); s = null; }
        s = s || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        await api("POST", "/api/push/subscribe", { subscription: s.toJSON(), prefs: { done: done.checked, perm: perm.checked }, label: deviceLabel() });
        notifySheet();
      } catch (x) { err.textContent = x.message; on.disabled = false; }
    } }, mine ? "Save" : "Turn on for this device");
    const off = mine ? h("button", { class: "danger", onclick: async () => {
      try { await api("POST", "/api/push/unsubscribe", { endpoint: sub.endpoint }); await sub.unsubscribe(); notifySheet(); } catch (x) { err.textContent = x.message; } } }, "Turn off for this device") : null;
    const test = mine ? h("button", { onclick: async () => { err.textContent = ""; try { await api("POST", "/api/push/test", { endpoint: sub.endpoint }); info.textContent = "Test sent. It can take a few seconds to arrive."; } catch (x) { err.textContent = `Test failed: ${x.message}`; } } }, "Send a test") : null;
    body.push(info,
      h("div", { class: "opt" }, h("div", { class: "opt-l" }, h("div", {}, "When an agent finishes"), h("div", { class: "meta" }, "The reply's last lines; skipped while you're looking at that session.")), done),
      h("div", { class: "opt" }, h("div", { class: "opt-l" }, h("div", {}, "When an agent needs approval"), h("div", { class: "meta" }, "A permission request is waiting for you.")), perm),
      err, h("div", { class: "row wrap" }, on, test, off));
    const others = srv.devices.filter((d) => !sub || d.endpoint !== sub.endpoint);
    if (others.length) body.push(h("p", { class: "muted small" }, `Also on: ${others.map((d) => d.label || d.endpointHost).join(", ")}`));
    if (ios && !standalone) body.push(h("p", { class: "muted small" }, "iPhone/iPad: add Hearth to the Home Screen first (Share → Add to Home Screen) and turn this on from there."));
  }
  body.push(close);
  sheet.replaceChildren(h("div", { class: "sheet-body" }, ...body));
}

// ---------- keyboard mode ----------
// Hearth follows the visual viewport (on-screen keyboards on iOS/Android shrink it). Keyboard mode caps the whole app at
// a fraction of the screen for browsers that draw a keyboard over the page without reporting it (e.g. the Tesla
// browser), so the composer, the latest messages and the queue stay above it. ⌨︎ toggles it, −/+ adjust the size
// (30-80 %, kept per device). In the Tesla browser it turns on by itself while a text field has focus.
const KB = (() => {
  const KF = "hearth.kbFrac", TESLA = /Tesla/.test(navigator.userAgent);
  let frac = Math.min(0.8, Math.max(0.3, +localStorage.getItem(KF) || 0.52));
  let manual = false, auto = false, veto = false, tmr = 0, raf = 0, lastField = null, lastSize = "";
  const on = () => manual || (auto && !veto);
  const isField = (el) => !!el && (el.tagName === "TEXTAREA" || el.isContentEditable ||
    (el.tagName === "INPUT" && !/^(checkbox|radio|button|submit|reset|file|range|color|image|hidden)$/i.test(el.type)));
  const b = document.body, root = document.documentElement;
  if (TESLA) root.classList.add("tesla");
  function apply() {
    const v = window.visualViewport, k = on();
    let hgt = v && v.height > 0 ? v.height : window.innerHeight; const top = v && v.height > 0 ? v.offsetTop : 0;
    if (!(hgt > 0)) { b.classList.remove("vp"); return; } // not laid out yet: CSS (100dvh) until the first real size
    if (k) hgt = Math.min(hgt, Math.round(window.innerHeight * frac));
    root.style.setProperty("--apph", `${Math.round(hgt)}px`); root.style.setProperty("--appt", `${Math.round(top)}px`);
    b.classList.add("vp"); b.classList.toggle("kbm", k);
    b.classList.toggle("kb", k || (!!v && window.innerHeight - v.height > 120));
    const t = $("#kbm"); t.classList.toggle("on", k); t.setAttribute("aria-pressed", String(k));
    const sz = `${Math.round(hgt)}:${Math.round(top)}`; if (sz === lastSize) return; lastSize = sz; // only when the size really changed
    cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { // keep the latest message and the field you're typing in visible
      if (chat && chat.atEnd) chat.toEnd(); // only if you were following the end (scrolled-back reading stays put)
      if (chat) chat.fillScreen(); // a taller app may need more history to fill it
      const a = document.activeElement; if (isField(a)) a.scrollIntoView({ block: "nearest" });
    });
  }
  const refocus = () => { if (lastField && lastField.isConnected) lastField.focus({ preventScroll: true }); };
  for (const id of ["kbm", "kbdm", "kbdp"]) $("#" + id).addEventListener("pointerdown", (e) => e.preventDefault()); // don't steal focus (keeps the keyboard up)
  $("#kbm").onclick = () => { if (on()) { manual = false; if (auto) veto = true; } else { manual = true; veto = false; } apply(); refocus(); };
  const step = (d) => { frac = Math.round(Math.min(0.8, Math.max(0.3, frac + d)) * 100) / 100; localStorage.setItem(KF, String(frac)); apply(); refocus(); };
  $("#kbdm").onclick = () => step(-0.05); $("#kbdp").onclick = () => step(0.05);
  const setAuto = (val, ms) => { clearTimeout(tmr); tmr = setTimeout(() => { if (auto !== val) { auto = val; if (!val) veto = false; apply(); } }, ms); };
  document.addEventListener("focusin", (e) => { if (!isField(e.target)) return; lastField = e.target; if (TESLA) setAuto(true, 150); });
  document.addEventListener("focusout", (e) => { if (TESLA && isField(e.target)) setAuto(false, 600); }); // moving to another field refocuses within 600 ms: no flap
  if (window.visualViewport) { visualViewport.addEventListener("resize", apply); visualViewport.addEventListener("scroll", apply); }
  addEventListener("resize", apply); addEventListener("orientationchange", apply);
  apply();
  return { apply, on, get frac() { return frac; } };
})();

// ---------- terminals ----------
// Shells that stay open on this computer: leaving the page, losing the connection or switching devices only detaches
// this view. The list on the home screen shows each one (what's running in it, how long ago it was used) with a close
// button; opening one reattaches and replays its recent output. xterm.js is loaded only when a terminal is opened.
let termv = null;
function leaveViews() { if (chat) { chat.close(); chat = null; } if (termv) { termv.close(); termv = null; } }
const loadOnce = {};
function loadAsset(src) {
  return loadOnce[src] ||= new Promise((res, rej) => {
    const el = src.endsWith(".css") ? h("link", { rel: "stylesheet", href: src }) : h("script", { src });
    el.onload = res; el.onerror = () => { delete loadOnce[src]; rej(new Error(`couldn't load ${src}`)); };
    document.head.append(el);
  });
}
/**
 * xterm.js sizes and colours its cells with <style> elements it writes at run time, which Hearth's Content-Security-
 * Policy (style-src 'self') refuses to apply. While terminals are in use, a <style> made with createElement becomes an
 * inert <hearth-style> (hidden by style.css; nothing else in Hearth makes <style> elements, the policy forbids them),
 * and its text is mirrored into constructed style sheets, which the policy allows.
 */
let styleShim = false;
function mirrorStyles(roots) {
  if (!("adoptedStyleSheets" in document) || typeof CSSStyleSheet !== "function") return () => {};
  if (!styleShim) {
    styleShim = true;
    const make = Document.prototype.createElement;
    document.createElement = function (tag, opts) { return make.call(this, String(tag).toLowerCase() === "style" ? "hearth-style" : tag, opts); };
  }
  const sheets = new Map();
  const sync = () => {
    for (const r of roots) for (const el of r.querySelectorAll("hearth-style")) {
      let s = sheets.get(el); if (!s) { s = { sheet: new CSSStyleSheet(), text: null }; sheets.set(el, s); }
      if (s.text !== el.textContent) { s.text = el.textContent; try { s.sheet.replaceSync(s.text); } catch { /* bad css */ } }
    }
    for (const [el, s] of sheets) if (!el.isConnected) { sheets.delete(el); document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== s.sheet); }
    const want = [...sheets.values()].map((s) => s.sheet), cur = document.adoptedStyleSheets;
    if (want.some((x) => !cur.includes(x))) document.adoptedStyleSheets = [...cur.filter((x) => !want.includes(x)), ...want];
  };
  const mo = new MutationObserver(sync);
  for (const r of roots) mo.observe(r, { subtree: true, childList: true, characterData: true });
  sync();
  return () => { mo.disconnect(); const mine = new Set([...sheets.values()].map((s) => s.sheet)); document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => !mine.has(x)); };
}
function termStatus(t) {
  if (t.state === "exited") return t.signal ? `ended (${t.signal})` : `ended (exit ${t.exitCode ?? "?"})`;
  return t.running ? `running ${t.running}` : "open";
}
function terminalRow(t, refresh) {
  const closeBtn = h("button", { class: "iconbtn danger", title: t.state === "exited" ? "Remove from the list" : "Close this terminal (stops what's running in it)",
    "aria-label": t.state === "exited" ? `Remove ${t.title}` : `Close ${t.title}`, onclick: async (e) => {
      e.stopPropagation();
      if (t.state !== "exited" && !confirm(`Close “${t.title}”?${t.running ? ` ${t.running} and anything else` : " Anything"} running in it will be stopped.`)) return;
      closeBtn.disabled = true;
      try { await api("DELETE", `/api/terminals/${t.id}${t.state === "exited" ? "" : "?remove=1"}`); } catch (x) { alert(x.message); }
      refresh();
    } }, ico("x"));
  const pill = t.state === "exited" ? "exited" : t.running ? "running" : "open";
  return h("li", { class: "card session term-row", onclick: () => { location.hash = `#/t/${t.id}`; } },
    h("div", { class: "row" }, h("strong", {}, t.title), h("span", { class: "row tight" }, h("span", { class: `pill ${pill}` }, termStatus(t)), closeBtn)),
    h("div", { class: "meta" }, `${short(t.cwd)} · ${t.state === "exited" ? "ended " + ago(t.exitedAt) : "used " + ago(t.lastActivity)}${t.viewers ? ` · ${t.viewers} viewing` : ""}`));
}
/** The Terminals section of the home screen; refreshes itself every few seconds while it is on screen. */
function terminalsSection(initial) {
  const list = h("ul", { class: "list" }); const err = h("p", { class: "err center", hidden: true });
  const sec = h("section", { class: "terms" },
    h("div", { class: "toolbar sub" }, h("h2", { class: "sect" }, "Terminals"), h("button", { onclick: newTerminal, title: "A shell on this computer that stays open when you leave" }, "+ New terminal")),
    err, list);
  let timer = 0;
  const render = (ts) => {
    list.replaceChildren(...(ts.length ? ts.map((t) => terminalRow(t, refresh)) : [h("li", { class: "muted center small" }, "No terminals open. They keep running on this computer when you close the page.")]));
  };
  const tick = () => { if (!sec.isConnected) return; if (document.visibilityState === "visible") refresh(); else timer = setTimeout(tick, 5000); };
  async function refresh() {
    clearTimeout(timer);
    try { render(await api("GET", "/api/terminals")); err.hidden = true; } catch (x) { if (x.message !== "locked") { err.textContent = x.message; err.hidden = false; } }
    timer = setTimeout(tick, 5000);
  }
  render(initial || []);
  timer = setTimeout(tick, 5000);
  return sec;
}
async function newTerminal() {
  try {
    const cols = Math.max(20, Math.floor((innerWidth - 16) / 7.8)), rows = Math.max(8, Math.floor((innerHeight - 140) / 17));
    const t = await api("POST", "/api/terminals", { cols, rows });
    location.hash = `#/t/${t.id}`;
  } catch (x) { if (x.message !== "locked") alert(x.message); }
}
const TERM_KEYS = [["Esc", "\x1b"], ["Tab", "\t"], ["Ctrl", null], ["↑", "\x1b[A"], ["↓", "\x1b[B"], ["←", "\x1b[D"], ["→", "\x1b[C"], ["^C", "\x03"], ["^D", "\x04"], ["|", "|"], ["~", "~"], ["/", "/"], ["-", "-"]];
class TermView {
  constructor(info) {
    this.id = info.id; this.info = info; this.closed = false; this.retry = 0; this.ctrl = false; this.ws = null;
    this.host = h("div", { class: "term-host" });
    this.banner = h("div", { class: "term-banner", hidden: true });
    const keys = TERM_KEYS.map(([label, seq]) => {
      const b = h("button", { type: "button", class: seq === null ? "mod" : "", "aria-label": label === "^C" ? "Control C" : label === "^D" ? "Control D" : label }, label);
      b.addEventListener("pointerdown", (e) => e.preventDefault()); // keep the on-screen keyboard up
      b.onclick = () => { if (seq === null) { this.ctrl = !this.ctrl; b.classList.toggle("on", this.ctrl); } else this.send(seq); this.term?.focus(); };
      return b;
    });
    this.ctrlBtn = keys[2];
    this.keybar = h("div", { class: "term-keys", role: "toolbar", "aria-label": "Terminal keys" }, keys);
    $("#view").replaceChildren(h("div", { class: "term-wrap" }, this.banner, this.host, this.keybar));
    this.start().catch((e) => this.show(`Couldn't open the terminal: ${e.message}`));
  }
  async start() {
    await Promise.all([loadAsset("xterm.css"), loadAsset("xterm.js"), loadAsset("xterm-fit.js")]);
    if (this.closed) return;
    const coarse = matchMedia("(pointer: coarse)").matches;
    this.term = new window.Terminal({ fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', fontSize: coarse ? 12 : 13, cursorBlink: true, scrollback: 5000,
      allowProposedApi: false, macOptionIsMeta: true, theme: { background: "#14161a", foreground: "#e7e9ee", cursor: "#f2994a", selectionBackground: "#f2994a55" } });
    this.fit = new window.FitAddon.FitAddon(); this.term.loadAddon(this.fit);
    this.unmirror = mirrorStyles([this.host, document.head]);
    this.term.open(this.host);
    this.term.onData((d) => {
      if (this.ctrl && d.length === 1) { const c = d.toUpperCase().charCodeAt(0); if (c >= 64 && c <= 95) d = String.fromCharCode(c - 64); this.ctrl = false; this.ctrlBtn.classList.remove("on"); }
      this.send(d);
    });
    this.term.onResize(() => this.queueResize());
    this.touchScroll();
    this.term.onTitleChange((t) => { if (t && !this.closed) document.title = `${t} · Hearth`; });
    this.ro = new ResizeObserver(() => this.refit()); this.ro.observe(this.host);
    this.refit();
    this.onVis = () => { if (document.visibilityState === "visible" && (!this.ws || this.ws.readyState > 1) && this.info.state !== "exited") { this.retry = 0; this.connect(); } };
    document.addEventListener("visibilitychange", this.onVis);
    this.connect();
    if (!coarse) this.term.focus();
  }
  /**
   * One-finger drag scrolls the terminal like a mouse wheel would: through the scrollback in a shell, and as wheel or
   * arrow keys for a full-screen program (alternate screen or mouse mode), which xterm.js decides. xterm.js has no touch
   * scrolling of its own, so without this the drag moved the page instead: iOS dragged the whole view, collapsed or
   * expanded Safari's toolbar, and the size change on release made full-screen programs (CLI agents) repaint everything.
   * A tap (no movement) still focuses the terminal and brings up the keyboard.
   */
  touchScroll() {
    const el = this.term.element; if (!el) return;
    let last = null, moved = false, acc = 0, lastT = 0, vel = 0, fling = 0;
    const lineH = () => (this.host.clientHeight / Math.max(1, this.term.rows)) || 17;
    const wheel = (px) => {
      acc += px; const step = lineH(); const lines = Math.trunc(acc / step); if (!lines) return;
      acc -= lines * step;
      const buf = this.term.buffer.active;
      if (buf.type === "normal" && this.term.modes.mouseTrackingMode === "none") return this.term.scrollLines(lines); // the scrollback
      // A full-screen program: a wheel event, which xterm.js turns into wheel reports (mouse mode) or arrow keys
      // (alternate screen). Its wheel handling reads the legacy wheelDeltaY (120 a notch), which a synthetic event lacks.
      const ev = new WheelEvent("wheel", { deltaY: lines * step, deltaMode: 0, bubbles: true, cancelable: true });
      Object.defineProperty(ev, "wheelDeltaY", { value: -lines * 40 }); Object.defineProperty(ev, "wheelDelta", { value: -lines * 40 });
      (el.querySelector(".xterm-screen") || el).dispatchEvent(ev);
    };
    el.addEventListener("touchstart", (e) => {
      cancelAnimationFrame(fling);
      if (e.touches.length !== 1) { last = null; return; }
      last = e.touches[0].clientY; lastT = performance.now(); moved = false; acc = 0; vel = 0;
    }, { passive: true });
    el.addEventListener("touchmove", (e) => {
      if (last === null || e.touches.length !== 1) return;
      const y = e.touches[0].clientY, dy = last - y, now = performance.now();
      if (!moved && Math.abs(dy) < 6) return;
      moved = true; e.preventDefault(); // the page (and Safari's toolbar) stays put
      vel = dy / Math.max(1, now - lastT); last = y; lastT = now;
      wheel(dy); // finger down (dy < 0) = earlier output, like a native scroll view
    }, { passive: false });
    el.addEventListener("touchend", () => {
      if (!moved) { last = null; return; }
      last = null; let v = vel * 16; // gentle momentum, decaying each frame
      const step = () => { if (Math.abs(v) < 0.5 || this.closed) return; wheel(v); v *= 0.92; fling = requestAnimationFrame(step); };
      fling = requestAnimationFrame(step);
    }, { passive: true });
  }
  refit() { if (this.closed || !this.fit || !this.host.clientHeight) return; try { this.fit.fit(); } catch { /* not laid out */ } }
  send(d) { this.sendJson({ type: "input", data: d }); }
  sendJson(m) { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } return false; }
  /**
   * Tell the computer the new size once the layout has settled. A phone keyboard sliding in or out (or a rotation)
   * resizes the page over several frames; every size sent becomes a SIGWINCH, and full-screen programs such as CLI agents
   * repaint everything on each one. So: only the final size, and only if it differs from what the program already has.
   */
  queueResize(ms = 250) {
    clearTimeout(this.resizeTimer);
    this.resizeTimer = setTimeout(() => {
      if (this.closed || !this.term) return;
      const { cols, rows } = this.term;
      if (this.sentSize === `${cols}x${rows}`) return;
      if (this.sendJson({ type: "resize", cols, rows })) this.sentSize = `${cols}x${rows}`;
    }, ms);
  }
  show(text, buttons = []) { this.banner.replaceChildren(h("span", {}, text), ...buttons); this.banner.hidden = !text; }
  connect() {
    if (this.closed) return;
    const ws = this.ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${location.pathname.replace(/[^/]*$/, "")}ws/term?id=${this.id}`);
    ws.binaryType = "arraybuffer";
    let hello = false;
    ws.onmessage = (e) => {
      if (typeof e.data !== "string") { this.term.write(new Uint8Array(e.data)); return; }
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === "hello") {
        hello = true; this.retry = 0; this.term.reset(); this.info = m.terminal; this.show("");
        setHeader(m.terminal.title, { back: true, menu: true, status: m.terminal.state === "exited" ? "exited" : "open" });
        this.refit(); clearTimeout(this.resizeTimer);
        // (Re)attached: send the size, and ask for one redraw so a full-screen program repaints over the replay.
        if (this.sendJson({ type: "resize", cols: this.term.cols, rows: this.term.rows, redraw: true })) this.sentSize = `${this.term.cols}x${this.term.rows}`;
      } else if (m.type === "info") { this.info = m.terminal; $("#title").textContent = m.terminal.title; }
      else if (m.type === "exit") { this.info = m.terminal; this.ended(); }
    };
    ws.onclose = () => {
      if (this.closed || this.info.state === "exited" || ws !== this.ws) return;
      if (!hello) this.retry++;
      if (this.retry > 3) return this.gone();
      this.show("Reconnecting…"); setHeader(this.info.title, { back: true, menu: true, status: "offline" });
      setTimeout(() => { if (!this.closed && document.visibilityState === "visible") this.connect(); }, Math.min(5000, 500 * 2 ** this.retry));
    };
  }
  async gone() {
    clearTimeout(this.offlineTimer);
    if (this.closed) return;
    try { const t = await api("GET", `/api/terminals/${this.id}`); this.info = t; if (t.state === "exited") return this.ended(); this.retry = 0; this.connect(); }
    catch (x) {
      if (x.message === "locked" || this.closed) return;
      if (x.status === 404) return this.show("This terminal is gone (closed, or Hearth restarted).", [h("button", { onclick: newTerminal }, "New terminal")]);
      // Not a "no such terminal": the computer is asleep or offline, the tunnel is down, or the sign-in expired. The
      // shell is still running on the computer, so keep trying instead of declaring it gone.
      this.show("Can't reach this computer right now (asleep, offline, or your sign-in expired). The terminal keeps running there; retrying…",
        [h("button", { onclick: () => this.gone() }, "Retry now"), h("button", { onclick: () => location.reload() }, "Reload")]);
      setHeader(this.info.title, { back: true, menu: true, status: "offline" });
      this.offlineTimer = setTimeout(() => { if (document.visibilityState === "visible") this.gone(); }, 10_000);
    }
  }
  ended() {
    setHeader(this.info.title, { back: true, menu: true, status: "exited" });
    this.show(`The shell ${termStatus(this.info)}.`, [
      h("button", { onclick: async () => { try { await api("DELETE", `/api/terminals/${this.id}`); } catch { /* already gone */ } location.hash = "#/"; } }, "Remove"),
      h("button", { class: "primary", onclick: newTerminal }, "New terminal")]);
  }
  close() {
    this.closed = true; document.title = "Hearth"; clearTimeout(this.offlineTimer); clearTimeout(this.resizeTimer);
    try { this.ws?.close(); } catch { /* closed */ }
    if (this.onVis) document.removeEventListener("visibilitychange", this.onVis);
    this.ro?.disconnect(); this.term?.dispose(); this.unmirror?.();
  }
}
function terminalMenu() {
  const t = termv; if (!t) return;
  const sheet = $("#sheet"); sheet.hidden = false;
  const name = h("input", { value: t.info.title || "", "aria-label": "Name" }); const err = h("p", { class: "err" });
  const running = t.info.state !== "exited";
  sheet.replaceChildren(h("div", { class: "sheet-body" }, h("h2", {}, "Terminal"),
    h("p", { class: "muted small" }, `${short(t.info.cwd)} · started ${ago(t.info.createdAt)}. It stays open on this computer when you leave this page.`),
    h("label", {}, "Name"), name,
    h("button", { onclick: async () => { try { await api("PATCH", `/api/terminals/${t.id}`, { title: name.value }); sheet.hidden = true; } catch (x) { err.textContent = x.message; } } }, "Rename"),
    h("button", { class: "danger", onclick: async () => {
      if (running && !confirm("Close this terminal? Anything running in it will be stopped.")) return;
      try { await api("DELETE", `/api/terminals/${t.id}?remove=1`); sheet.hidden = true; location.hash = "#/"; } catch (x) { err.textContent = x.message; }
    } }, running ? "Close terminal" : "Remove"),
    err, h("button", { onclick: () => { sheet.hidden = true; } }, "Cancel")));
}

// ---------- routing ----------
async function route() {
  $("#sheet").hidden = true;
  const m = /^#\/s\/([a-f0-9-]{36})$/.exec(location.hash);
  const fm = /^#\/files(?:\?p=(.*))?$/.exec(location.hash);
  const tm = /^#\/t\/([a-f0-9]{16})$/.exec(location.hash);
  try {
    if (tm) {
      const me = await api("GET", "/api/me"); if (me.needsPassword && !me.unlocked) return showLock();
      const t = await api("GET", `/api/terminals/${tm[1]}`);
      leaveViews();
      setHeader(t.title, { back: true, menu: true, status: t.state === "exited" ? "exited" : "open" });
      termv = new TermView(t);
      return;
    }
    if (fm) { let p = ""; try { p = decodeURIComponent(fm[1] || ""); } catch { /* bad escape */ } await showFiles(p); }
    else if (m) {
      const me = await api("GET", "/api/me"); if (me.needsPassword && !me.unlocked) return showLock();
      Voice.enabled = !!me.voice;
      if (!agents.length) agents = await api("GET", "/api/agents");
      const s = await api("GET", `/api/sessions/${m[1]}`);
      leaveViews();
      setHeader(s.title, { back: true, menu: true, status: s.state });
      chat = new Chat(s.id); chat.title = s.title;
    } else await showList();
  } catch (e) {
    if (e.message === "locked") return;
    $("#view").replaceChildren(h("p", { class: "err center" }, e.message), ...(fm ? [h("p", { class: "center" }, h("a", { href: "#/files" }, ico("home"), " Files home"))] : []));
  }
}
addEventListener("hashchange", route);
route();
