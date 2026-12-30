#!/usr/bin/env node
import { existsSync as existsSyncM } from "node:fs";
// MOCK_DIE_AT_START=<flag file>: while it exists, print a few lines to stderr and exit 1 before speaking ACP
// (like an agent CLI that fails on this Node version or can't find a module).
if (process.env.MOCK_DIE_AT_START && existsSyncM(process.env.MOCK_DIE_AT_START)) {
  for (let i = 1; i <= 25; i++) process.stderr.write(`trace line ${i}\n`);
  process.stderr.write("Error: The module 'better_sqlite3.node' was compiled against a different Node.js version (NODE_MODULE_VERSION 141)\n");
  process.exit(1);
}
// MOCK_HANG_AT_START=<flag file>: while it exists, start but never answer (like an agent waiting on a sign-in, an
// update, a keychain prompt or the network). MOCK_HANG_SAY: a line it prints to stderr first. MOCK_GRANDCHILD=<file>:
// also start a child process (in the same process group) and write its pid there.
if (process.env.MOCK_HANG_AT_START && existsSyncM(process.env.MOCK_HANG_AT_START)) {
  if (process.env.MOCK_GRANDCHILD) {
    const { spawn } = await import("node:child_process"); const { writeFileSync } = await import("node:fs");
    const g = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
    writeFileSync(process.env.MOCK_GRANDCHILD, String(g.pid));
  }
  if (process.env.MOCK_HANG_SAY) process.stderr.write(`${process.env.MOCK_HANG_SAY}\n`);
  process.on("SIGTERM", () => {}); // a wedged agent ignores SIGTERM: Hearth has to SIGKILL the group
  setInterval(() => {}, 1000);
  await new Promise(() => {});
}
// MOCK_OLD_STDERR=<text>: print it to stderr at start-up (an earlier run's output that must never be shown for a later run).
if (process.env.MOCK_OLD_STDERR && !(process.env.MOCK_HANG_AT_START && existsSyncM(process.env.MOCK_HANG_AT_START))) process.stderr.write(`${process.env.MOCK_OLD_STDERR}\n`);
// Minimal ACP agent used by the e2e tests. Behaviour is driven by the prompt text.
import { Readable, Writable } from "node:stream";
import * as acp from "@agentclientprotocol/sdk/unstable";

import { readFileSync } from "node:fs";
const LOAD = process.env.MOCK_LOAD_SESSION === "1";
const LIST = process.env.MOCK_LIST === "1";
const RESUME = process.env.MOCK_RESUME === "1";
// Pre-existing "CLI" sessions: { [id]: { cwd, title, updatedAt, history: [{ role: "user"|"agent", text }] } }
const STORE = process.env.MOCK_STORE ? JSON.parse(readFileSync(process.env.MOCK_STORE, "utf8")) : {};
const CONFIG = process.env.MOCK_CONFIG === "1";
const sessions = new Map();
// Devin-like quirks: every load/resume on this process attaches another subscriber (updates are emitted once per
// subscriber); MOCK_LOAD_FAIL=1 attaches then fails the load; MOCK_LATE_REPLAY=1 replays history after responding.
const LOAD_FAIL = process.env.MOCK_LOAD_FAIL === "1", LATE = process.env.MOCK_LATE_REPLAY === "1";
const subs = new Map();
const attach = (id) => subs.set(id, (subs.get(id) ?? 0) + 1);
const fanout = (conn, p) => { const n = Math.max(1, subs.get(p.sessionId) ?? 1); return (async () => { for (let i = 0; i < n; i++) await conn.sessionUpdate(p); })(); };
const MODELS = [{ group: "fast", name: "Fast", options: [{ value: "m-small", name: "Small" }] }, { group: "smart", name: "Smart", options: [{ value: "m-large", name: "Large", description: "Best" }] }];
// Option shape (MOCK_SHAPE): "spec" (default, `id` like Claude Code / Grok Build / Devin), "configId" (non-standard key),
// "split" (model/effort as config options, mode only as legacy `modes`), "late" (nothing in session/new; a
// config_option_update right after), "wrapped" (currentValue as { value }).
const SHAPE = process.env.MOCK_SHAPE || "spec";
function cfg(s) {
  const all = cfgAll(s).filter((o) => SHAPE !== "split" || o.id !== "mode");
  if (SHAPE === "configId") return all.map(({ id, ...o }) => ({ configId: id, ...o }));
  if (SHAPE === "wrapped") return all.map((o) => o.type === "select" ? { ...o, currentValue: { value: o.currentValue } } : o);
  return all;
}
function cfgAll(s) {
  return [
    { id: "model", name: "Model", category: "model", type: "select", currentValue: s.model, options: MODELS },
    { id: "mode", name: "Mode", category: "mode", type: "select", currentValue: s.mode, options: [{ value: "code", name: "Code" }, { value: "ask", name: "Ask" }] },
    // reasoning effort depends on model, like real agents
    { id: "effort", name: "Effort", category: "thought_level", type: "select", currentValue: s.effort, options: s.model === "m-large" ? [{ value: "low", name: "Low" }, { value: "high", name: "High" }] : [{ value: "low", name: "Low" }] },
    { id: "web", name: "Web search", type: "boolean", currentValue: s.web },
  ];
}
const fresh = (cwd) => ({ cwd, history: [], model: "m-small", mode: "code", effort: "low", web: false, legacyModel: "lm-a", legacyMode: "code" });
let n = 0;

// Serve an old-style agent object (initialize/newSession/... methods) through the SDK's agent app API, with a
// `conn` that has the old outbound helpers (sessionUpdate, requestPermission, fs, createTerminal).
function serve(make, stream) {
  const A = acp.methods.agent, C = acp.methods.client; let cx;
  const conn = {
    sessionUpdate: (p) => cx.notify(C.session.update, p),
    requestPermission: (p) => cx.request(C.session.requestPermission, p),
    readTextFile: (p) => cx.request(C.fs.readTextFile, p),
    writeTextFile: (p) => cx.request(C.fs.writeTextFile, p),
    createTerminal: (p) => cx.createTerminal(p),
  };
  const impl = make(conn), app = acp.agent({ name: "mock-agent" });
  const reqs = { initialize: A.initialize, authenticate: A.authenticate, newSession: A.session.new, loadSession: A.session.load, listSessions: A.session.list,
    resumeSession: A.session.resume, setSessionMode: A.session.setMode, setSessionConfigOption: A.session.setConfigOption, prompt: A.session.prompt };
  for (const [k, m] of Object.entries(reqs)) if (impl[k]) app.onRequest(m, ({ params }) => impl[k](params));
  if (impl.cancel) app.onNotification(A.session.cancel, ({ params }) => impl.cancel(params));
  if (impl.extMethod) app.onRequest("*", ({ method, params }) => impl.extMethod(method, params));
  cx = app.connect(stream).client;
}

serve((conn) => ({
  async initialize() {
    if (process.env.MOCK_SLOW_START) await new Promise((r) => setTimeout(r, Number(process.env.MOCK_SLOW_START)));
    if (process.env.MOCK_HANG_INIT && existsSyncM(process.env.MOCK_HANG_INIT)) await new Promise(() => {}); // never answers
    // MOCK_INIT_GATE=<file>: while it exists, say "<file>.waiting" and hold the initialize answer until "<file>.go"
    // appears (a test sets Hearth's start timeout for the NEXT step while this one waits, so a slow runner can't trip it).
    const gate = process.env.MOCK_INIT_GATE;
    if (gate && existsSyncM(gate)) {
      const { writeFileSync, rmSync } = await import("node:fs");
      writeFileSync(`${gate}.waiting`, String(process.pid));
      while (!existsSyncM(`${gate}.go`)) await new Promise((r) => setTimeout(r, 20));
      rmSync(`${gate}.waiting`, { force: true }); rmSync(`${gate}.go`, { force: true });
    }
    const promptCapabilities = { image: process.env.MOCK_IMAGE === "1", audio: process.env.MOCK_AUDIO === "1", embeddedContext: process.env.MOCK_EMBED === "1" };
    return { protocolVersion: acp.PROTOCOL_VERSION, agentCapabilities: { loadSession: LOAD, promptCapabilities, sessionCapabilities: { ...(LIST ? { list: {} } : {}), ...(RESUME ? { resume: {} } : {}) } }, authMethods: [], agentInfo: { name: "mock-agent", version: "1" } };
  },
  async newSession({ cwd }) { const id = `mock-${++n}-${process.pid}`; const st = fresh(cwd); sessions.set(id, st);
    const legacy = { modes: { currentModeId: "code", availableModes: [{ id: "code", name: "Code" }, { id: "ask", name: "Ask" }] }, models: { currentModelId: "lm-a", availableModels: [{ modelId: "lm-a", name: "Alpha" }, { modelId: "lm-b", name: "Beta" }] } };
    if (CONFIG && SHAPE === "late") setTimeout(() => conn.sessionUpdate({ sessionId: id, update: { sessionUpdate: "config_option_update", configOptions: cfg(st) } }), 20);
    return { sessionId: id, ...legacy, ...(CONFIG && SHAPE !== "late" ? { configOptions: cfg(st) } : {}) }; },
  async setSessionConfigOption({ sessionId, configId, value }) {
    const s = sessions.get(sessionId);
    if (!["model", "mode", "effort", "web"].includes(configId)) throw acp.RequestError.invalidParams({ configId });
    s[configId] = value;
    if (configId === "model" && value !== "m-large") s.effort = "low";
    return { configOptions: cfg(s) };
  },
  async extMethod(method, params) {
    if (method === "session/set_model") { sessions.get(params.sessionId).legacyModel = params.modelId; return {}; }
    throw acp.RequestError.methodNotFound(method);
  },
  async listSessions({ cwd }) {
    return { sessions: Object.entries(STORE).filter(([, v]) => !cwd || v.cwd === cwd).map(([id, v]) => ({ sessionId: id, cwd: v.cwd, title: v.title, updatedAt: v.updatedAt })) };
  },
  async resumeSession({ sessionId, cwd }) {
    if (!STORE[sessionId] && !sessions.has(sessionId)) throw acp.RequestError.resourceNotFound(sessionId);
    sessions.set(sessionId, fresh(cwd)); attach(sessionId); return {};
  },
  async loadSession({ sessionId, cwd }) {
    if (process.env.MOCK_HANG_LOAD && existsSyncM(process.env.MOCK_HANG_LOAD)) { // a wedged session/load (says so in "<file>.got")
      (await import("node:fs")).writeFileSync(`${process.env.MOCK_HANG_LOAD}.got`, String(process.pid)); await new Promise(() => {});
    }
    sessions.set(sessionId, fresh(cwd)); attach(sessionId);
    if (LOAD_FAIL) throw acp.RequestError.internalError({}, "load exploded after attaching");
    if (LATE && STORE[sessionId]) {
      setTimeout(async () => { for (const h of STORE[sessionId].history) await conn.sessionUpdate({ sessionId, update: { sessionUpdate: h.role === "user" ? "user_message_chunk" : "agent_message_chunk", content: { type: "text", text: h.text } } }); }, 30);
      return {};
    }
    if (STORE[sessionId]) {
      for (const h of STORE[sessionId].history) await conn.sessionUpdate({ sessionId, update: { sessionUpdate: h.role === "user" ? "user_message_chunk" : "agent_message_chunk", content: { type: "text", text: h.text } } });
      return {};
    }
    await conn.sessionUpdate({ sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "(replayed history)" } } });
    return {};
  },
  async authenticate() { return {}; },
  async setSessionMode({ sessionId, modeId }) { const st = sessions.get(sessionId); st.legacyMode = modeId; if (SHAPE === "split") st.mode = modeId; return {}; },
  async cancel({ sessionId }) { const s = sessions.get(sessionId); if (s) s.cancelled = true; },
  async prompt({ sessionId, prompt }) {
    const s = sessions.get(sessionId); s.cancelled = false;
    const text = prompt.map((c) => c.text ?? "").join(" ");
    const say = (t) => fanout(conn, { sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: t } } });
    const extra = prompt.filter((c) => c.type !== "text").map((c) => c.type === "resource" ? `resource:${c.resource?.mimeType || "?"}` : c.type === "resource_link" ? `link:${c.name || "?"}` : `${c.type}:${c.mimeType || "?"}`);
    if (extra.length) await say(`got ${extra.join(",")} `);
    if (text.includes("whoami")) await say(`model=${CONFIG ? s.model : s.legacyModel} mode=${CONFIG ? s.mode : s.legacyMode} effort=${s.effort} web=${s.web} `);
    if (text.includes("pushcfg")) { s.mode = "ask"; await conn.sessionUpdate({ sessionId, update: { sessionUpdate: "config_option_update", configOptions: cfg(s) } }); }
    if (text.includes("pushmode")) { s.legacyMode = "ask"; await conn.sessionUpdate({ sessionId, update: { sessionUpdate: "current_mode_update", currentModeId: "ask" } }); }
    if (text.includes("plan")) {
      await conn.sessionUpdate({ sessionId, update: { sessionUpdate: "plan", entries: [{ content: "Step one", priority: "high", status: "completed" }, { content: "Step two", priority: "medium", status: "in_progress" }] } });
    }
    if (text.includes("write")) {
      await conn.sessionUpdate({ sessionId, update: { sessionUpdate: "tool_call", toolCallId: "tc1", title: "Write hello.txt", kind: "edit", status: "pending",
        content: [{ type: "diff", path: `${s.cwd}/hello.txt`, oldText: null, newText: "hello\n" }] } });
      const r = await conn.requestPermission({ sessionId, toolCall: { toolCallId: "tc1", title: "Write hello.txt", kind: "edit" },
        options: [{ optionId: "allow", name: "Allow", kind: "allow_once" }, { optionId: "deny", name: "Deny", kind: "reject_once" }] });
      if (r.outcome.outcome === "selected" && r.outcome.optionId === "allow") {
        await conn.writeTextFile({ sessionId, path: `${s.cwd}/hello.txt`, content: "hello\n" });
        await conn.sessionUpdate({ sessionId, update: { sessionUpdate: "tool_call_update", toolCallId: "tc1", status: "completed" } });
      } else {
        await conn.sessionUpdate({ sessionId, update: { sessionUpdate: "tool_call_update", toolCallId: "tc1", status: "failed" } });
        await say("permission denied");
        return { stopReason: r.outcome.outcome === "cancelled" ? "cancelled" : "end_turn" };
      }
    }
    if (text.includes("escape")) {
      try { await conn.readTextFile({ sessionId, path: "/etc/passwd" }); await say("ESCAPED"); } catch (e) { await say("blocked: " + e.message); }
    }
    if (text.includes("terminal")) {
      const t = await conn.createTerminal({ sessionId, command: "echo", args: ["term-ok"] });
      const exit = await t.waitForExit(); const out = await t.currentOutput(); await t.release();
      await say(`terminal said ${out.output.trim()} (exit ${exit.exitCode})`);
    }
    if (text.includes("codeblock")) await say("Here is the fix:\n\n```js\nconst a = 1;\n```\n\nAll done. ");
    if (text.includes("mdtable")) {
      const chunks = [
        "Results:\n\n| Name | Qty | Note |\n",
        "| :--- | ---: | :---: |\n",
        "| **apples** | 3 | `fresh` |\n",
        "| pears | 12 | [docs](https://example.com/pears) |\n",
      ];
      for (const c of chunks) { await say(c); await new Promise((r) => setTimeout(r, 40)); }
      return { stopReason: "end_turn" };
    }
    if (text.includes("stream")) {
      for (const w of ["one ", "two ", "three ", "four "]) { await conn.sessionUpdate({ sessionId, update: { sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "t" } } }); await say(w); await new Promise((r) => setTimeout(r, 150)); }
    }
    if (text.includes("shellcmd")) {
      // Devin-style: a whole shell line as `command`, no args, relative cwd; plus an args-style call and a missing binary.
      const a = await conn.createTerminal({ sessionId, command: "echo $((6*7)) | tr 4 X && pwd", cwd: ".", outputByteLimit: 4096 });
      const ea = await a.waitForExit(); const oa = await a.currentOutput(); await a.release();
      const b = await conn.createTerminal({ sessionId, command: "printf", args: ["%s-%s", "a b", "c"] });
      await b.waitForExit(); const ob = await b.currentOutput(); await b.release();
      const c = await conn.createTerminal({ sessionId, command: "definitely-not-a-binary-xyz" });
      const ec = await c.waitForExit(); await c.release();
      const d = await conn.createTerminal({ sessionId, command: "yes | head -c 5000", outputByteLimit: 100 });
      await d.waitForExit(); const od = await d.currentOutput(); await d.release();
      await say(`A=${JSON.stringify(oa.output.trim())} exit=${ea.exitCode} status=${JSON.stringify(oa.exitStatus)} B=${ob.output} C=${ec.exitCode} D=${od.output.length},${od.truncated}`);
    }
    if (text.includes("crashlater")) { await new Promise((r) => setTimeout(r, 300)); process.exit(3); } // the agent dies mid-turn
    if (text.includes("explode")) throw acp.RequestError.internalError({}, "mock agent exploded");
    if (text.includes("slow")) { for (let i = 0, n = text.includes("slowest") ? 300 : 50; i < n && !s.cancelled; i++) await new Promise((r) => setTimeout(r, 100)); if (s.cancelled) return { stopReason: "cancelled" }; }
    for (const w of ["Hello ", "**world**", "!"]) await say(w);
    // MOCK_PERSIST=1: record the turn in MOCK_STORE, like an agent CLI writing its session history to disk.
    if (process.env.MOCK_PERSIST === "1" && STORE[sessionId]) {
      const { writeFileSync } = await import("node:fs");
      const cur = JSON.parse(readFileSync(process.env.MOCK_STORE, "utf8"));
      cur[sessionId].history.push({ role: "user", text }, { role: "agent", text: "Hello **world**!" });
      writeFileSync(process.env.MOCK_STORE, JSON.stringify(cur));
    }
    return { stopReason: "end_turn" };
  },
}), acp.ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin)));
