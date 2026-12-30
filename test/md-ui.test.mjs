// Markdown tables in the real chat UI: live streaming, session history reload, XSS escaping, and wide-table scrolling.
// Headless Chrome via puppeteer-core; skips if no Chrome.
import { strict as assert } from "node:assert";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Hearth, configFromEnv } from "../dist/server.js";

const CHROME = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
const MOCK = new URL("./mock-agent.mjs", import.meta.url).pathname;
let h, base, root, browser;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  root = mkdtempSync(join(tmpdir(), "hearth-mdroot-")); mkdirSync(join(root, "p"));
  const data = mkdtempSync(join(tmpdir(), "hearth-mddata-"));
  writeFileSync(join(data, "agents.json"), JSON.stringify([{ id: "mock", name: "Mock", detect: [process.execPath], command: process.execPath, args: [MOCK] }]));
  const port = 20000 + Math.floor(Math.random() * 20000);
  h = new Hearth(configFromEnv({ HEARTH_PORT: String(port), HEARTH_DATA_DIR: data, HEARTH_ROOTS: root, HEARTH_AGENTS_FILE: join(data, "agents.json"), HEARTH_IDENTITY: "single:me" }));
  await h.listen(); base = `http://127.0.0.1:${port}`;
  if (CHROME) { const { default: puppeteer } = await import("puppeteer-core"); browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] }); }
});
after(async () => { await browser?.close(); await h?.close(); });

async function newSession() {
  const r = await fetch(base + "/api/sessions", { method: "POST", headers: { origin: base, "x-hearth-csrf": "1", "content-type": "application/json" }, body: JSON.stringify({ agentId: "mock", cwd: join(root, "p") }) });
  const id = (await r.json()).id; const l = h.live.get(id); await l.ensureRunning(); return { id, l };
}
const upd = (text) => ({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "x", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } } });

async function tableInfo(page) {
  return page.$eval(".msg.agent .md table, .msg.agent table", (t) => {
    const wrap = t.closest(".tw") || t.parentElement;
    const msg = t.closest(".msg");
    const ths = [...t.querySelectorAll("th")].map((c) => ({ text: c.textContent, align: getComputedStyle(c).textAlign, cls: c.className }));
    const rows = [...t.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));
    const html = t.innerHTML;
    return {
      ths, rows, html,
      wrapOverflow: getComputedStyle(wrap).overflowX,
      wrapW: wrap.getBoundingClientRect().width,
      msgW: msg.getBoundingClientRect().width,
      tableW: t.getBoundingClientRect().width,
      scrollW: wrap.scrollWidth,
      clientW: wrap.clientWidth,
      pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
}

test("live streamed GFM table renders as an HTML table with alignment and inline markup", { skip: !CHROME && "no Chrome" }, async () => {
  const { id } = await newSession();
  const page = await browser.newPage(); await page.setViewport({ width: 390, height: 800, isMobile: true });
  await page.goto(`${base}/#/s/${id}`); await page.waitForSelector(".composer textarea");
  await page.type(".composer textarea", "mdtable"); await page.click(".composer button.primary");
  await page.waitForSelector(".msg.agent table tbody tr:nth-child(2)");
  const info = await tableInfo(page);
  assert.deepEqual(info.ths.map((c) => c.text), ["Name", "Qty", "Note"]);
  assert.equal(info.ths[0].align, "left"); assert.equal(info.ths[1].align, "right"); assert.equal(info.ths[2].align, "center");
  assert.deepEqual(info.rows, [["apples", "3", "fresh"], ["pears", "12", "docs"]]);
  assert.match(info.html, /<strong>apples<\/strong>/);
  assert.match(info.html, /<code>fresh<\/code>/);
  assert.match(await page.$eval(".msg.agent a", (a) => a.getAttribute("href")), /^https:\/\/example\.com\/pears$/);
  assert.equal(await page.$$eval(".msg.agent p", (ps) => ps.some((p) => p.textContent.includes("| Name |"))), false, "pipes are not left as a paragraph");
  await page.close();
});

test("session history reload still renders the table; XSS stays escaped", { skip: !CHROME && "no Chrome" }, async () => {
  const { id, l } = await newSession();
  l.log("out", { jsonrpc: "2.0", id: 1, method: "session/prompt", params: { sessionId: "x", prompt: [{ type: "text", text: "table please" }] } });
  l.log("in", upd("| Col | Val |\n| --- | --- |\n| <img src=x onerror=alert(1)> | **ok** |\n| [bad](javascript:alert(1)) | 2 |"));
  const page = await browser.newPage(); await page.setViewport({ width: 390, height: 800, isMobile: true });
  await page.goto(`${base}/#/s/${id}`); await page.waitForSelector(".msg.agent table");
  const first = await tableInfo(page);
  assert.deepEqual(first.rows[0], ["<img src=x onerror=alert(1)>", "ok"]);
  assert.equal(await page.$$eval(".msg.agent img, .msg.agent script, .msg.agent a[href^='javascript']", (n) => n.length), 0);
  assert.match(await page.$eval(".msg.agent table", (t) => t.innerHTML), /&lt;img src=x onerror=alert\(1\)&gt;/);
  await page.reload(); await page.waitForSelector(".msg.agent table");
  const again = await tableInfo(page);
  assert.deepEqual(again.ths.map((c) => c.text), ["Col", "Val"]);
  assert.deepEqual(again.rows, first.rows);
  await page.close();
});

test("wide tables scroll inside the bubble and do not overflow the chat on a phone", { skip: !CHROME && "no Chrome" }, async () => {
  const { id, l } = await newSession();
  const cols = Array.from({ length: 8 }, (_, i) => `Column${i + 1}`);
  const table = `| ${cols.join(" | ")} |\n| ${cols.map(() => "---").join(" | ")} |\n| ${cols.map((c) => `${c}-value-with-long-text`).join(" | ")} |`;
  l.log("out", { jsonrpc: "2.0", id: 2, method: "session/prompt", params: { sessionId: "x", prompt: [{ type: "text", text: "wide" }] } });
  l.log("in", upd(table));
  const page = await browser.newPage(); await page.setViewport({ width: 390, height: 800, isMobile: true });
  await page.goto(`${base}/#/s/${id}`); await page.waitForSelector(".msg.agent table");
  await sleep(100);
  const info = await tableInfo(page);
  assert.equal(info.ths.length, 8);
  assert.ok(info.wrapOverflow === "auto" || info.wrapOverflow === "scroll", info.wrapOverflow);
  assert.ok(info.wrapW <= info.msgW + 1, `wrapper ${info.wrapW} wider than bubble ${info.msgW}`);
  assert.ok(info.scrollW > info.clientW, `expected horizontal overflow, scroll ${info.scrollW} client ${info.clientW}`);
  assert.equal(info.pageOverflow, false, "page itself should not grow sideways");
  await page.close();
});

test("pipe characters in ordinary agent text stay plain paragraphs", { skip: !CHROME && "no Chrome" }, async () => {
  const { id, l } = await newSession();
  l.log("out", { jsonrpc: "2.0", id: 3, method: "session/prompt", params: { sessionId: "x", prompt: [{ type: "text", text: "pipes" }] } });
  l.log("in", upd("Use a | b when you mean either.\nStill not a table | here."));
  const page = await browser.newPage(); await page.setViewport({ width: 390, height: 800, isMobile: true });
  await page.goto(`${base}/#/s/${id}`); await page.waitForSelector(".msg.agent");
  await page.waitForFunction(() => /either/.test(document.querySelector(".msg.agent")?.textContent || ""));
  assert.equal(await page.$$eval(".msg.agent table", (t) => t.length), 0);
  assert.match(await page.$eval(".msg.agent", (m) => m.textContent), /Use a \| b when you mean either/);
  await page.close();
});
