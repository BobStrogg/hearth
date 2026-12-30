// Chat attachments: validation, ACP content-block mapping, capability fallbacks, upload/serve, history rendering.
import { strict as assert } from "node:assert";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { deflateSync } from "node:zlib";
import WebSocket from "ws";
import { Hearth, configFromEnv } from "../dist/server.js";
import { AttachError, MAX_ATTACHMENTS, MAX_IMAGE_BYTES, checkPrompt, clientPromptBlocks, deletePendingAttachment, loadAttachmentMeta, materializePrompt, saveAttachment } from "../dist/attachments.js";

const CHROME = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
const MOCK = new URL("./mock-agent.mjs", import.meta.url).pathname;

function crc32(b) { let c, crc = ~0; for (const x of b) { c = (crc ^ x) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function png(w, h, rgb = [200, 80, 40]) {
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => rgb).flat())]);
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk("IEND", Buffer.alloc(0))]);
}

test("saveAttachment classifies images, text and pdf; rejects empty and oversized files", () => {
  const dir = mkdtempSync(join(tmpdir(), "att-"));
  const img = saveAttachment(dir, "shot.png", png(8, 8), "image/png");
  assert.equal(img.kind, "image"); assert.equal(img.mimeType, "image/png");
  const txt = saveAttachment(dir, "notes.md", Buffer.from("# hello\n"), "text/markdown");
  assert.equal(txt.kind, "text");
  const pdf = saveAttachment(dir, "doc.pdf", Buffer.from("%PDF-1.4\n%EOF\n"), "application/pdf");
  assert.equal(pdf.kind, "file"); assert.equal(pdf.mimeType, "application/pdf");
  assert.throws(() => saveAttachment(dir, "empty.txt", Buffer.alloc(0)), (e) => e instanceof AttachError && e.status === 400);
  assert.throws(() => saveAttachment(dir, "huge.png", Buffer.concat([png(2, 2), Buffer.alloc(MAX_IMAGE_BYTES)]), "image/png"), (e) => e instanceof AttachError && e.status === 413);
  assert.equal(saveAttachment(dir, "../../etc/passwd", Buffer.from("x"), "text/plain").name.includes(".."), false);
});

test("materializePrompt maps attachments to the agent's advertised prompt capabilities", () => {
  const dir = mkdtempSync(join(tmpdir(), "map-"));
  const img = saveAttachment(dir, "a.png", png(4, 4));
  const txt = saveAttachment(dir, "a.ts", Buffer.from("const x = 1;\n"));
  const pdf = saveAttachment(dir, "a.pdf", Buffer.from("%PDF-1.4 test"));
  const refs = (xs) => xs.map((m) => ({ type: "_hearth_attachment", ...m }));

  const full = materializePrompt([{ type: "text", text: "look" }, ...refs([img, txt, pdf])], { image: true, embeddedContext: true }, dir);
  assert.deepEqual(full.map((c) => c.type), ["text", "image", "resource", "resource"]);
  assert.equal(full[1].mimeType, "image/png"); assert.ok(full[1].data);
  assert.equal(full[2].resource.text, "const x = 1;\n");
  assert.equal(full[3].resource.mimeType, "application/pdf"); assert.ok(full[3].resource.blob);
  assert.equal(full[1]._meta.hearth.attachmentId, img.id);

  const embedOnly = materializePrompt(refs([img, txt]), { embeddedContext: true }, dir);
  assert.deepEqual(embedOnly.map((c) => c.type), ["resource", "resource"]);
  assert.equal(embedOnly[0]._meta.hearth.fallback, "image");
  assert.ok(embedOnly[0].resource.blob);

  const baseline = materializePrompt(refs([img, txt, pdf]), {}, dir);
  assert.deepEqual(baseline.map((c) => c.type), ["resource_link", "resource_link", "resource_link"]);
  assert.equal(baseline[0].name, "a.png"); assert.match(baseline[0].uri, /^file:/);
  assert.equal(baseline[0]._meta.hearth.fallback, "image");
});

test("clientPromptBlocks accepts text, attachment ids and inline images; rejects empty and too many", () => {
  const dir = mkdtempSync(join(tmpdir(), "cli-"));
  const img = saveAttachment(dir, "p.png", png(3, 3));
  const a = clientPromptBlocks({ text: "hi", attachments: [img.id] }, dir);
  assert.equal(a[0].text, "hi"); assert.equal(a[1].type, "_hearth_attachment"); assert.equal(a[1].id, img.id);
  const only = clientPromptBlocks({ content: [], attachments: [img.id] }, dir);
  assert.equal(only.length, 1);
  const inline = clientPromptBlocks({ content: [{ type: "image", mimeType: "image/png", data: png(2, 2).toString("base64") }] }, dir);
  assert.equal(inline[0].type, "_hearth_attachment"); assert.equal(inline[0].kind, "image");
  assert.throws(() => clientPromptBlocks({ text: "  " }, dir), /message or an attachment/);
  assert.throws(() => checkPrompt(Array.from({ length: MAX_ATTACHMENTS + 1 }, (_, i) => ({ type: "_hearth_attachment", id: String(i), size: 1 }))), /at most/);
  assert.throws(() => clientPromptBlocks({ attachments: Array.from({ length: MAX_ATTACHMENTS + 1 }, () => img.id) }, dir), /at most/);
  const pending = saveAttachment(dir, "draft.txt", Buffer.from("draft"));
  assert.equal(loadAttachmentMeta(dir, pending.id).pending, true);
  deletePendingAttachment(dir, pending.id);
  assert.throws(() => loadAttachmentMeta(dir, pending.id), /gone/);
});

let h, base, root, cwd, browser;
before(async () => {
  root = mkdtempSync(join(tmpdir(), "hearth-aroot-")); cwd = join(root, "p"); mkdirSync(cwd);
  const data = mkdtempSync(join(tmpdir(), "hearth-adata-"));
  writeFileSync(join(data, "agents.json"), JSON.stringify([
    { id: "plain", name: "Plain", detect: [process.execPath], command: process.execPath, args: [MOCK] },
    { id: "img", name: "Images", detect: [process.execPath], command: process.execPath, args: [MOCK], env: { MOCK_IMAGE: "1", MOCK_EMBED: "1" } },
    { id: "embed", name: "Embed", detect: [process.execPath], command: process.execPath, args: [MOCK], env: { MOCK_EMBED: "1" } },
  ]));
  const port = 20000 + Math.floor(Math.random() * 20000);
  h = new Hearth(configFromEnv({ HEARTH_PORT: String(port), HEARTH_DATA_DIR: data, HEARTH_ROOTS: root, HEARTH_AGENTS_FILE: join(data, "agents.json"), HEARTH_IDENTITY: "single:me", HEARTH_PASSWORD: "off" }));
  await h.listen(); base = `http://127.0.0.1:${port}`;
  if (CHROME) { const { default: puppeteer } = await import("puppeteer-core"); browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] }); }
});
after(async () => { await browser?.close(); await h?.close(); });

async function api(method, path, body, headers = {}) {
  const r = await fetch(base + path, { method, headers: { origin: base, "x-hearth-csrf": "1", ...headers }, body });
  return { status: r.status, json: await r.json().catch(() => null), headers: r.headers, buf: r.headers.get("content-type")?.includes("json") ? null : Buffer.from(await r.arrayBuffer()) };
}
async function newSession(agentId) {
  const r = await fetch(base + "/api/sessions", { method: "POST", headers: { origin: base, "x-hearth-csrf": "1", "content-type": "application/json" }, body: JSON.stringify({ agentId, cwd }) });
  const id = (await r.json()).id; await h.live.get(id).ensureRunning(); return id;
}
function ws(id) {
  const sock = new WebSocket(`${base.replace("http", "ws")}/ws?session=${id}`, { headers: { origin: base } });
  const msgs = []; const waiters = [];
  sock.on("message", (d) => { const m = JSON.parse(String(d)); msgs.push(m); for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.res(m); } });
  sock.until = (pred, ms = 8000) => { const f = msgs.find(pred); if (f) return Promise.resolve(f); return new Promise((res, rej) => { waiters.push({ pred, res }); setTimeout(() => rej(new Error("timeout " + JSON.stringify(msgs.map((m) => m.type)))), ms).unref(); }); };
  sock.msgs = msgs;
  return new Promise((res, rej) => { sock.on("open", () => res(sock)); sock.on("error", rej); });
}
async function upload(sid, name, buf, type) {
  const r = await fetch(`${base}/api/sessions/${sid}/attachments?name=${encodeURIComponent(name)}`, { method: "POST", headers: { origin: base, "x-hearth-csrf": "1", "content-type": type }, body: buf });
  return { status: r.status, json: await r.json() };
}
const reply = (items) => items.filter((e) => e.msg?.method === "session/update" && e.msg.params.update.sessionUpdate === "agent_message_chunk").map((e) => e.msg.params.update.content.text).join("");
const promptOf = (items) => items.find((e) => e.dir === "out" && e.msg?.method === "session/prompt")?.msg.params.prompt;

test("upload, capability mapping, history replay, and serving attachments", async () => {
  const imgSid = await newSession("img");
  const up = await upload(imgSid, "shot.png", png(12, 10), "image/png");
  assert.equal(up.status, 201); assert.equal(up.json.kind, "image");
  const txt = await upload(imgSid, "readme.md", Buffer.from("# Title\n"), "text/markdown");
  assert.equal(txt.json.kind, "text");
  const s = await ws(imgSid);
  await s.until((m) => m.type === "replay");
  s.send(JSON.stringify({ type: "prompt", content: [{ type: "text", text: "see these" }], attachments: [up.json.id, txt.json.id] }));
  await s.until((m) => m.type === "prompt_done");
  const replay = await (await ws(imgSid)).until((m) => m.type === "replay");
  const blocks = promptOf(replay.items);
  assert.deepEqual(blocks.map((c) => c.type), ["text", "image", "resource"]);
  assert.match(reply(replay.items), /got image:image\/png,resource:text\/markdown/);
  const got = await fetch(`${base}/api/sessions/${imgSid}/attachments/${up.json.id}`);
  assert.equal(got.status, 200); assert.equal(got.headers.get("content-type"), "image/png");
  s.close();

  const plainSid = await newSession("plain");
  const up2 = await upload(plainSid, "shot.png", png(6, 6), "image/png");
  const code = await upload(plainSid, "app.ts", Buffer.from("export {}\n"), "text/plain");
  const s2 = await ws(plainSid);
  s2.send(JSON.stringify({ type: "prompt", attachments: [up2.json.id, code.json.id] }));
  await s2.until((m) => m.type === "prompt_done");
  const rp2 = (await (await ws(plainSid)).until((m) => m.type === "replay"));
  const b2 = promptOf(rp2.items);
  assert.deepEqual(b2.map((c) => c.type), ["resource_link", "resource_link"]);
  assert.equal(b2[0]._meta.hearth.fallback, "image");
  assert.match(reply(rp2.items), /got link:shot\.png,link:app\.ts/);
  s2.close();

  const embedSid = await newSession("embed");
  const up3 = await upload(embedSid, "shot.png", png(5, 5), "image/png");
  const s3 = await ws(embedSid);
  s3.send(JSON.stringify({ type: "prompt", content: [{ type: "text", text: "pic" }], attachments: [up3.json.id] }));
  await s3.until((m) => m.type === "prompt_done");
  const b3 = promptOf((await (await ws(embedSid)).until((m) => m.type === "replay")).items);
  assert.deepEqual(b3.map((c) => c.type), ["text", "resource"]);
  assert.equal(b3[1]._meta.hearth.fallback, "image");
  s3.close();
});

test("upload validation: csrf, empty, oversized, bad ids, other session", async () => {
  const sid = await newSession("plain");
  const noCsrf = await fetch(`${base}/api/sessions/${sid}/attachments?name=a.png`, { method: "POST", headers: { origin: base, "content-type": "image/png" }, body: png(2, 2) });
  assert.equal(noCsrf.status, 403);
  assert.equal((await upload(sid, "empty.txt", Buffer.alloc(0), "text/plain")).status, 400);
  const huge = Buffer.alloc(MAX_IMAGE_BYTES + 20, 1); png(2, 2).copy(huge);
  assert.equal((await upload(sid, "huge.png", huge, "image/png")).status, 413);
  assert.equal((await fetch(`${base}/api/sessions/${sid}/attachments/not-a-uuid`)).status, 404);
  const other = await newSession("plain");
  const up = await upload(sid, "a.png", png(2, 2), "image/png");
  assert.equal((await fetch(`${base}/api/sessions/${other}/attachments/${up.json.id}`)).status, 404);
  const s = await ws(sid);
  s.send(JSON.stringify({ type: "prompt", attachments: ["aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"] }));
  const err = await s.until((m) => m.type === "error");
  assert.match(err.message, /gone|attachment/i);
  s.send(JSON.stringify({ type: "prompt", text: "" }));
  const err2 = await s.until((m) => m.type === "error" && m !== err);
  assert.match(err2.message, /message or an attachment/);
  s.close();

  const del = await fetch(`${base}/api/sessions/${sid}/attachments/${up.json.id}`, { method: "DELETE", headers: { origin: base, "x-hearth-csrf": "1" } });
  assert.equal(del.status, 200);
  assert.equal((await fetch(`${base}/api/sessions/${sid}/attachments/${up.json.id}`)).status, 404);

  const keepSid = await newSession("plain");
  const keep = await upload(keepSid, "keep.png", png(2, 2), "image/png");
  const ks = await ws(keepSid);
  ks.send(JSON.stringify({ type: "prompt", attachments: [keep.json.id] }));
  await ks.until((m) => m.type === "prompt_done");
  const noDel = await fetch(`${base}/api/sessions/${keepSid}/attachments/${keep.json.id}`, { method: "DELETE", headers: { origin: base, "x-hearth-csrf": "1" } });
  assert.equal(noDel.status, 409);
  ks.close();

  const many = await ws(sid);
  many.send(JSON.stringify({ type: "prompt", attachments: Array.from({ length: MAX_ATTACHMENTS + 1 }, () => "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee") }));
  const manyErr = await many.until((m) => m.type === "error");
  assert.match(manyErr.message, /at most/);
  many.close();
});

test("a purged session does not keep an upload that finishes afterwards", async () => {
  const sid = await newSession("plain");
  const body = png(8, 8);
  const port = Number(new URL(base).port);
  const done = new Promise((resolve, reject) => {
    const req = request({ hostname: "127.0.0.1", port, path: `/api/sessions/${sid}/attachments?name=late.png`, method: "POST",
      headers: { origin: base, "x-hearth-csrf": "1", "content-type": "image/png", "content-length": String(body.length) } }, (res) => {
      const chunks = []; res.on("data", (c) => chunks.push(c)); res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString() }));
    });
    req.on("error", reject);
    req.write(body.subarray(0, 8));
    setTimeout(async () => {
      await fetch(`${base}/api/sessions/${sid}?purge=1`, { method: "DELETE", headers: { origin: base, "x-hearth-csrf": "1" } });
      req.end(body.subarray(8));
    }, 80);
  });
  const r = await done;
  assert.equal(r.status, 404);
  const sessionDir = h.store.dir("me", sid);
  assert.equal(existsSync(sessionDir), false);
});

test("queued attachment prompts keep their files and map when they run", async () => {
  const sid = await newSession("img");
  const up = await upload(sid, "later.png", png(4, 4), "image/png");
  const s = await ws(sid);
  s.send(JSON.stringify({ type: "prompt", text: "slow" }));
  await s.until((m) => m.type === "state" && m.state === "running");
  s.send(JSON.stringify({ type: "prompt", content: [{ type: "text", text: "after" }], attachments: [up.json.id] }));
  await s.until((m) => m.type === "queued");
  const q = await s.until((m) => m.type === "queue" && m.items?.length === 1);
  assert.equal(q.items[0].attachments, 1);
  await s.until((m) => m.type === "prompt_done" && s.msgs.filter((x) => x.type === "prompt_done").length === 2, 15000);
  const prompts = h.store.read(h.live.get(sid).meta).filter((e) => e.dir === "out" && e.msg?.method === "session/prompt");
  assert.equal(prompts.at(-1).msg.params.prompt[1].type, "image");
  s.close();
});

test("composer attach, preview, send, history reload, mobile layout", { skip: !CHROME && "no Chrome" }, async () => {
  const sid = await newSession("img");
  const pngPath = join(cwd, "ui.png"); writeFileSync(pngPath, png(40, 30, [20, 140, 80]));
  const txtPath = join(cwd, "ui.txt"); writeFileSync(txtPath, "hello file\n");
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 800 });
  const logs = []; page.on("pageerror", (e) => logs.push(String(e)));
  await page.goto(`${base}/#/s/${sid}`);
  await page.waitForSelector(".composer .attach", { timeout: 15000 }).catch(() => { throw new Error(logs.join(" | ")); });
  const input = await page.$(".composer input[type=file]");
  await input.uploadFile(pngPath, txtPath);
  await page.waitForFunction(() => document.querySelectorAll(".atts .att").length === 2 && [...document.querySelectorAll(".atts .att")].every((a) => !a.classList.contains("uploading")), { timeout: 8000 });
  assert.equal(await page.$eval(".atts .att img", (i) => i.naturalWidth > 0), true);
  await page.click(".atts .att:nth-child(2) .att-x");
  await page.waitForFunction(() => document.querySelectorAll(".atts .att").length === 1);
  await page.type(".composer textarea", "look at this");
  await page.click(".composer button.primary");
  await page.waitForFunction(() => document.querySelector(".msg.user img.inl") && /Hello/.test(document.querySelector(".log").textContent), { timeout: 10000 });
  assert.equal(await page.$eval(".composer textarea", (t) => t.value), "");
  assert.equal(await page.$$eval(".atts .att", (n) => n.length), 0);
  await page.reload();
  await page.waitForSelector(".msg.user img.inl", { timeout: 10000 });
  const pasted = await page.evaluate(async () => {
    const buf = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    const file = new File([buf], "paste.png", { type: "image/png" });
    const dt = new DataTransfer(); dt.items.add(file);
    document.querySelector(".composer textarea").dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    return true;
  });
  assert.equal(pasted, true);
  await page.waitForFunction(() => [...document.querySelectorAll(".atts .att-name")].some((n) => n.textContent === "paste.png"), { timeout: 8000 });
  await page.click(".atts .att-x");
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const box = await page.$eval(".composer .attach", (b) => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, bottom: r.bottom }; });
  assert.ok(box.w >= 40 && box.h >= 40, "attach button stays tappable on a phone");
  const imgBox = await page.$eval(".msg.user img.inl", (i) => i.getBoundingClientRect().width);
  assert.ok(imgBox > 20 && imgBox <= 390, "history image fits the phone width");
  await page.close();
});
