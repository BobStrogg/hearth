import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { pathToFileURL } from "node:url";

/** Per-prompt limits. HTTP upload keeps these off the WebSocket (whose frames stay small). */
export const MAX_ATTACHMENTS = 10;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_FILE_BYTES = 16 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 24 * 1024 * 1024;
/** Stored files for one session (history keeps them so resource links still open). */
export const MAX_STORED_FILES = 80;
export const MAX_STORED_BYTES = 80 * 1024 * 1024;
/** Unsent uploads older than this are dropped so discarded drafts don't fill the quota. */
export const PENDING_TTL_MS = 60 * 60 * 1000;

export class AttachError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export type AttachKind = "image" | "audio" | "text" | "file";
export interface StoredAttachment { id: string; name: string; mimeType: string; size: number; kind: AttachKind; pending?: boolean; at?: string }
export interface AttachRef extends StoredAttachment { type: "_hearth_attachment" }
export interface PromptCaps { image?: boolean; audio?: boolean; embeddedContext?: boolean }

const IMAGE_MIME: Record<string, true> = { "image/png": true, "image/jpeg": true, "image/gif": true, "image/webp": true, "image/avif": true, "image/svg+xml": true };
const AUDIO_MIME: Record<string, true> = { "audio/wav": true, "audio/x-wav": true, "audio/wave": true, "audio/mpeg": true, "audio/mp3": true, "audio/ogg": true, "audio/webm": true, "audio/mp4": true, "audio/aac": true, "audio/flac": true };
const TEXT_EXT: Record<string, string> = {
  ".txt": "text/plain", ".md": "text/markdown", ".markdown": "text/markdown", ".csv": "text/csv", ".tsv": "text/tab-separated-values",
  ".json": "application/json", ".jsonc": "application/json", ".xml": "application/xml", ".yml": "text/yaml", ".yaml": "text/yaml",
  ".toml": "application/toml", ".ini": "text/plain", ".cfg": "text/plain", ".log": "text/plain",
  ".js": "text/javascript", ".mjs": "text/javascript", ".cjs": "text/javascript", ".ts": "text/typescript", ".tsx": "text/tsx", ".jsx": "text/jsx",
  ".css": "text/css", ".html": "text/html", ".htm": "text/html", ".svg": "image/svg+xml",
  ".py": "text/x-python", ".rb": "text/x-ruby", ".go": "text/x-go", ".rs": "text/x-rust", ".java": "text/x-java",
  ".c": "text/x-c", ".h": "text/x-c", ".cc": "text/x-c++", ".cpp": "text/x-c++", ".hpp": "text/x-c++",
  ".sh": "text/x-shellscript", ".bash": "text/x-shellscript", ".zsh": "text/x-shellscript",
  ".sql": "application/sql", ".php": "application/x-php", ".kt": "text/x-kotlin", ".swift": "text/x-swift",
};
const ID_RE = /^[a-f0-9-]{36}$/;

export function attachmentsDir(sessionDir: string) { return join(sessionDir, "attachments"); }

/** Image types the session-file endpoint will serve (by extension, confirmed by magic bytes). */
export function sniffImage(b: Buffer, type: string): boolean {
  const at = (off: number, s: string) => b.subarray(off, off + s.length).toString("latin1") === s;
  switch (type) {
    case "image/png": return at(0, "\x89PNG\r\n\x1a\n");
    case "image/jpeg": return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/gif": return at(0, "GIF87a") || at(0, "GIF89a");
    case "image/webp": return at(0, "RIFF") && at(8, "WEBP");
    case "image/avif": return at(4, "ftyp") && ["avif", "avis", "mif1", "msf1"].some((x) => at(8, x));
    case "image/svg+xml": { const head = b.subarray(0, 4096).toString("utf8"); return !head.includes("\0") && /<svg[\s>]/i.test(head); }
    default: return false;
  }
}

function sniffImageMime(b: Buffer): string | null {
  for (const t of Object.keys(IMAGE_MIME)) if (sniffImage(b, t)) return t;
  return null;
}

function sniffAudioMime(b: Buffer): string | null {
  const at = (off: number, s: string) => b.subarray(off, off + s.length).toString("latin1") === s;
  if (at(0, "RIFF") && at(8, "WAVE")) return "audio/wav";
  if (at(0, "ID3") || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return "audio/mpeg";
  if (at(0, "OggS")) return "audio/ogg";
  if (at(0, "fLaC")) return "audio/flac";
  if (at(4, "ftyp") && ["M4A ", "M4B ", "mp42", "isom"].some((x) => at(8, x))) return "audio/mp4";
  return null;
}

function looksLikeText(b: Buffer): boolean {
  if (!b.length || b.includes(0)) return false;
  const s = b.toString("utf8");
  let bad = 0;
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 0xfffd) bad++;
  return bad / s.length < 0.01;
}

export function safeName(raw: string): string {
  const base = basename(String(raw || "file").replace(/\\/g, "/")).replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const cleaned = base.replace(/[^\w.\- ()[\]]+/g, "_").replace(/^\.+/, "").slice(0, 180);
  return cleaned || "file";
}

function classify(name: string, buf: Buffer, hinted?: string): { mimeType: string; kind: AttachKind } {
  const img = sniffImageMime(buf);
  if (img) return { mimeType: img, kind: "image" };
  const audio = sniffAudioMime(buf);
  if (audio) return { mimeType: audio, kind: "audio" };
  const ext = extname(name).toLowerCase();
  const hint = String(hinted ?? "").split(";")[0].trim().toLowerCase();
  if (ext === ".pdf" || hint === "application/pdf" || buf.subarray(0, 5).toString("latin1") === "%PDF-") return { mimeType: "application/pdf", kind: "file" };
  if (TEXT_EXT[ext] && TEXT_EXT[ext] !== "image/svg+xml" && looksLikeText(buf)) return { mimeType: TEXT_EXT[ext], kind: "text" };
  if ((hint.startsWith("text/") || hint === "application/json" || hint === "application/xml" || hint === "application/javascript") && looksLikeText(buf))
    return { mimeType: hint || "text/plain", kind: "text" };
  if (looksLikeText(buf) && buf.length <= MAX_FILE_BYTES) return { mimeType: hint.startsWith("text/") ? hint : "text/plain", kind: "text" };
  if (hint && /^[\w.+-]+\/[\w.+-]+$/.test(hint) && hint !== "application/octet-stream") return { mimeType: hint, kind: AUDIO_MIME[hint] ? "audio" : "file" };
  return { mimeType: "application/octet-stream", kind: "file" };
}

function metaPath(dir: string, id: string) { return join(dir, `${id}.json`); }
function dataPath(dir: string, id: string) { return join(dir, id); }

function readMeta(dir: string, id: string): StoredAttachment {
  const mp = metaPath(dir, id);
  if (!existsSync(mp)) throw new AttachError(404, "that attachment is gone");
  let meta: StoredAttachment;
  try { meta = JSON.parse(readFileSync(mp, "utf8")) as StoredAttachment; } catch { throw new AttachError(404, "that attachment is gone"); }
  if (meta.id !== id) throw new AttachError(404, "that attachment is gone");
  return meta;
}

function writeMeta(dir: string, meta: StoredAttachment) {
  writeFileSync(metaPath(dir, meta.id) + ".tmp", JSON.stringify(meta), { mode: 0o600 });
  renameSync(metaPath(dir, meta.id) + ".tmp", metaPath(dir, meta.id));
}

function dropAttachment(dir: string, id: string) {
  rmSync(dataPath(dir, id), { force: true });
  rmSync(metaPath(dir, id), { force: true });
}

/** Drop unsent uploads that were discarded or left past PENDING_TTL_MS. */
export function reclaimPending(sessionDir: string, now = Date.now()) {
  const dir = attachmentsDir(sessionDir);
  if (!existsSync(dir)) return;
  for (const n of readdirSync(dir)) {
    if (!n.endsWith(".json")) continue;
    try {
      const meta = JSON.parse(readFileSync(join(dir, n), "utf8")) as StoredAttachment;
      if (!meta.pending || !meta.id) continue;
      const at = Date.parse(meta.at ?? "") || 0;
      if (now - at >= PENDING_TTL_MS) dropAttachment(dir, meta.id);
    } catch { /* skip */ }
  }
}

function storedUsage(dir: string): { files: number; bytes: number } {
  if (!existsSync(dir)) return { files: 0, bytes: 0 };
  let files = 0, bytes = 0;
  for (const n of readdirSync(dir)) {
    if (!n.endsWith(".json")) continue;
    files++;
    try { bytes += (JSON.parse(readFileSync(join(dir, n), "utf8")) as StoredAttachment).size || 0; } catch { /* skip */ }
  }
  return { files, bytes };
}

export function loadAttachmentMeta(sessionDir: string, id: string): StoredAttachment {
  if (!ID_RE.test(id)) throw new AttachError(400, "bad attachment id");
  return readMeta(attachmentsDir(sessionDir), id);
}

export function loadAttachment(sessionDir: string, id: string): { meta: StoredAttachment; data: Buffer; path: string } {
  const meta = loadAttachmentMeta(sessionDir, id);
  const dp = dataPath(attachmentsDir(sessionDir), id);
  if (!existsSync(dp)) throw new AttachError(404, "that attachment is gone");
  return { meta, data: readFileSync(dp), path: dp };
}

export function markAttachmentUsed(sessionDir: string, id: string) {
  const dir = attachmentsDir(sessionDir);
  const meta = readMeta(dir, id);
  if (!meta.pending) return meta;
  meta.pending = false;
  writeMeta(dir, meta);
  return meta;
}

export function deletePendingAttachment(sessionDir: string, id: string) {
  const meta = loadAttachmentMeta(sessionDir, id);
  if (!meta.pending) throw new AttachError(409, "that attachment was already sent");
  dropAttachment(attachmentsDir(sessionDir), id);
}

export function saveAttachment(sessionDir: string, name: string, buf: Buffer, hintedMime?: string): StoredAttachment {
  if (!buf.length) throw new AttachError(400, "that file is empty");
  const safe = safeName(name);
  const { mimeType, kind } = classify(safe, buf, hintedMime);
  const max = kind === "image" ? MAX_IMAGE_BYTES : MAX_FILE_BYTES;
  if (buf.length > max) throw new AttachError(413, kind === "image" ? `images can be at most ${mb(MAX_IMAGE_BYTES)}` : `files can be at most ${mb(MAX_FILE_BYTES)}`);
  reclaimPending(sessionDir);
  const dir = attachmentsDir(sessionDir);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const used = storedUsage(dir);
  if (used.files >= MAX_STORED_FILES) throw new AttachError(413, `this session already has ${MAX_STORED_FILES} attachments`);
  if (used.bytes + buf.length > MAX_STORED_BYTES) throw new AttachError(413, `this session's attachments would exceed ${mb(MAX_STORED_BYTES)}`);
  const id = randomUUID();
  const meta: StoredAttachment = { id, name: safe, mimeType, size: buf.length, kind, pending: true, at: new Date().toISOString() };
  writeFileSync(dataPath(dir, id) + ".tmp", buf, { mode: 0o600 });
  renameSync(dataPath(dir, id) + ".tmp", dataPath(dir, id));
  writeMeta(dir, meta);
  return meta;
}

const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;

function asObj(v: unknown): Record<string, unknown> | null { return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null; }

function decodeB64(s: unknown, what: string): Buffer {
  if (typeof s !== "string" || !s) throw new AttachError(400, `${what} is missing`);
  if (!/^[A-Za-z0-9+/=\s]+$/.test(s) || s.length > Math.ceil(MAX_FILE_BYTES * 4 / 3) + 16) throw new AttachError(400, `${what} is not valid base64`);
  const buf = Buffer.from(s.replace(/\s/g, ""), "base64");
  if (!buf.length) throw new AttachError(400, `${what} is empty`);
  return buf;
}

/** Turn a browser prompt into queue/store blocks: text plus stored attachment refs (never raw file bytes on the socket). */
export function clientPromptBlocks(msg: { text?: unknown; content?: unknown; attachments?: unknown }, sessionDir: string): unknown[] {
  const blocks: unknown[] = [];
  if (Array.isArray(msg.content)) {
    for (const raw of msg.content) {
      const c = asObj(raw);
      if (!c || typeof c.type !== "string") throw new AttachError(400, "bad prompt content");
      if (c.type === "text") {
        const text = String(c.text ?? "");
        if (text) blocks.push({ type: "text", text });
      } else if (c.type === "image" || c.type === "audio" || c.type === "resource" || c.type === "resource_link") {
        blocks.push(inlineToRef(c, sessionDir));
      } else throw new AttachError(400, `unsupported prompt block type: ${c.type}`);
    }
  } else if (typeof msg.text === "string" && msg.text) {
    blocks.push({ type: "text", text: msg.text });
  }
  const ids = msg.attachments == null ? [] : msg.attachments;
  if (!Array.isArray(ids)) throw new AttachError(400, "attachments must be a list of ids");
  const inline = blocks.filter((c) => asObj(c)?.type !== "text").length;
  if (ids.length + inline > MAX_ATTACHMENTS) throw new AttachError(400, `at most ${MAX_ATTACHMENTS} attachments per message`);
  for (const id of ids) {
    const meta = loadAttachmentMeta(sessionDir, String(id));
    blocks.push({ type: "_hearth_attachment", ...meta } satisfies AttachRef);
  }
  return checkPrompt(blocks);
}

export function markPromptAttachmentsUsed(content: unknown[], sessionDir: string) {
  for (const c of content) {
    const o = asObj(c);
    if (o?.type === "_hearth_attachment" && typeof o.id === "string") markAttachmentUsed(sessionDir, o.id);
  }
}

function inlineToRef(c: Record<string, unknown>, sessionDir: string): AttachRef {
  if (c.type === "image") {
    const buf = decodeB64(c.data, "image data");
    const mime = String(c.mimeType ?? "image/png");
    if (!IMAGE_MIME[mime] && mime !== "image/jpg") throw new AttachError(400, "unsupported image type");
    const meta = saveAttachment(sessionDir, typeof c.uri === "string" ? basename(c.uri) : "image", buf, mime === "image/jpg" ? "image/jpeg" : mime);
    if (meta.kind !== "image") throw new AttachError(400, "that image data isn't a recognised image");
    return { type: "_hearth_attachment", ...meta };
  }
  if (c.type === "audio") {
    const buf = decodeB64(c.data, "audio data");
    const meta = saveAttachment(sessionDir, "audio", buf, String(c.mimeType ?? "audio/wav"));
    return { type: "_hearth_attachment", ...meta };
  }
  if (c.type === "resource") {
    const r = asObj(c.resource);
    if (!r || typeof r.uri !== "string") throw new AttachError(400, "bad embedded resource");
    const name = safeName(basename(r.uri) || "file");
    if (typeof r.text === "string") {
      const meta = saveAttachment(sessionDir, name, Buffer.from(r.text, "utf8"), typeof r.mimeType === "string" ? r.mimeType : "text/plain");
      return { type: "_hearth_attachment", ...meta };
    }
    const buf = decodeB64(r.blob, "resource data");
    const meta = saveAttachment(sessionDir, name, buf, typeof r.mimeType === "string" ? r.mimeType : undefined);
    return { type: "_hearth_attachment", ...meta };
  }
  throw new AttachError(400, "resource links in a prompt must be uploaded as attachments");
}

export function checkPrompt(blocks: unknown[]): unknown[] {
  const text = blocks.filter((c) => asObj(c)?.type === "text").map((c) => String(asObj(c)!.text ?? "")).join("\n").trim();
  const atts = blocks.filter((c) => asObj(c)?.type !== "text");
  if (!text && !atts.length) throw new AttachError(400, "Add a message or an attachment.");
  if (atts.length > MAX_ATTACHMENTS) throw new AttachError(400, `at most ${MAX_ATTACHMENTS} attachments per message`);
  let total = 0;
  for (const a of atts) {
    const o = asObj(a);
    const size = typeof o?.size === "number" ? o.size : typeof o?.data === "string" ? Math.floor(String(o.data).length * 3 / 4) : 0;
    total += size;
  }
  if (total > MAX_TOTAL_BYTES) throw new AttachError(413, `attachments can total at most ${mb(MAX_TOTAL_BYTES)} per message`);
  return blocks;
}

function hearthMeta(meta: StoredAttachment, extra: Record<string, unknown> = {}) {
  return { hearth: { attachmentId: meta.id, name: meta.name, size: meta.size, kind: meta.kind, ...extra } };
}

function fileUri(path: string) { return pathToFileURL(path).href; }

function asImage(meta: StoredAttachment, data: Buffer, path: string, fallback?: string) {
  return { type: "image" as const, mimeType: meta.mimeType, data: data.toString("base64"), uri: fileUri(path), _meta: hearthMeta(meta, fallback ? { fallback } : {}) };
}
function asAudio(meta: StoredAttachment, data: Buffer, fallback?: string) {
  return { type: "audio" as const, mimeType: meta.mimeType === "audio/x-wav" || meta.mimeType === "audio/wave" ? "audio/wav" : meta.mimeType, data: data.toString("base64"), _meta: hearthMeta(meta, fallback ? { fallback } : {}) };
}
function asResource(meta: StoredAttachment, data: Buffer, path: string, fallback?: string) {
  const uri = fileUri(path);
  const resource = meta.kind === "text"
    ? { uri, mimeType: meta.mimeType, text: data.toString("utf8") }
    : { uri, mimeType: meta.mimeType, blob: data.toString("base64") };
  return { type: "resource" as const, resource, _meta: hearthMeta(meta, fallback ? { fallback } : {}) };
}
function asLink(meta: StoredAttachment, path: string, fallback?: string) {
  return { type: "resource_link" as const, uri: fileUri(path), name: meta.name, mimeType: meta.mimeType, size: meta.size, title: meta.name, _meta: hearthMeta(meta, fallback ? { fallback } : {}) };
}

function mapStored(meta: StoredAttachment, data: Buffer, path: string, caps: PromptCaps): unknown {
  if (meta.kind === "image") {
    if (caps.image) return asImage(meta, data, path);
    if (caps.embeddedContext) return asResource(meta, data, path, "image");
    return asLink(meta, path, "image");
  }
  if (meta.kind === "audio") {
    if (caps.audio) return asAudio(meta, data);
    if (caps.embeddedContext) return asResource(meta, data, path, "audio");
    return asLink(meta, path, "audio");
  }
  if (caps.embeddedContext) return asResource(meta, data, path);
  return asLink(meta, path);
}

function refOf(c: Record<string, unknown>): string | null {
  if (c.type === "_hearth_attachment" && typeof c.id === "string") return c.id;
  const meta = asObj(c._meta)?.hearth;
  const id = asObj(meta)?.attachmentId;
  return typeof id === "string" ? id : null;
}

/**
 * Map stored attachments (and any leftover inline blocks) to ACP content the connected agent advertised.
 * Baseline agents get text + resource_link; image / audio / embedded resource need the matching prompt capability.
 */
export function materializePrompt(content: unknown[], caps: PromptCaps | undefined, sessionDir: string): unknown[] {
  const pc: PromptCaps = { image: !!caps?.image, audio: !!caps?.audio, embeddedContext: !!caps?.embeddedContext };
  const out: unknown[] = [];
  for (const raw of content) {
    const c = asObj(raw);
    if (!c || typeof c.type !== "string") throw new AttachError(400, "bad prompt content");
    if (c.type === "text") { out.push({ type: "text", text: String(c.text ?? "") }); continue; }
    const id = refOf(c);
    if (id) {
      const { meta, data, path } = loadAttachment(sessionDir, id);
      out.push(mapStored(meta, data, path, pc));
      continue;
    }
    // Inline ACP blocks already in the queue (older clients): persist, then map by capability.
    if (c.type === "image" || c.type === "audio" || c.type === "resource") {
      const ref = inlineToRef(c, sessionDir);
      const { meta, data, path } = loadAttachment(sessionDir, ref.id);
      out.push(mapStored(meta, data, path, pc));
      continue;
    }
    if (c.type === "resource_link") { out.push(c); continue; }
    throw new AttachError(400, `unsupported prompt block type: ${c.type}`);
  }
  if (!out.length) throw new AttachError(400, "Add a message or an attachment.");
  return out;
}

export function promptTitle(content: unknown[]): string | null {
  for (const raw of content) {
    const c = asObj(raw);
    if (c?.type === "text" && String(c.text ?? "").trim()) return String(c.text).trim().slice(0, 60);
  }
  for (const raw of content) {
    const c = asObj(raw);
    if (!c) continue;
    if (c.type === "_hearth_attachment" && typeof c.name === "string") return c.name.slice(0, 60);
    const name = asObj(asObj(c._meta)?.hearth)?.name;
    if (typeof name === "string" && name) return name.slice(0, 60);
    if (c.type === "resource_link" && typeof c.name === "string") return c.name.slice(0, 60);
  }
  return null;
}

export function isImageMime(m: string) { return !!IMAGE_MIME[m] || m === "image/jpg"; }

export function attachmentStat(sessionDir: string, id: string) {
  const { meta, path } = loadAttachment(sessionDir, id);
  const st = statSync(path, { throwIfNoEntry: false });
  if (!st?.isFile()) throw new AttachError(404, "that attachment is gone");
  return { meta, path, size: st.size };
}
