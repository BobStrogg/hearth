// Tiny, safe markdown renderer: escapes all HTML first, then applies a small subset.
// Images: renderMarkdown(src, { img(url) -> safe src | null }) turns ![alt](url) (and links to image files) into <img>.
// Tables: GitHub-Flavored Markdown pipe tables (header + delimiter row, optional :--- / :---: / ---: alignment).
(function () {
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const unesc = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, n) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" }[n]));
  const IMG_EXT = /\.(png|jpe?g|gif|webp|avif|svg)(?:[?#].*)?$/i;
  const imgTag = (src, alt) => `<img class="inl" src="${esc(src)}" alt="${alt}" loading="lazy" decoding="async">`;
  function inline(s, opts) {
    const keep = []; const put = (html) => `\u0001${keep.push(html) - 1}\u0001`;
    const resolve = (u) => (opts && opts.img ? opts.img(unesc(u)) : null);
    s = s
      .replace(/`([^`]+)`/g, (_, c) => put(`<code>${c}</code>`))
      // ![alt](url "title")
      .replace(/!\[([^\]]*)\]\(\s*([^\s)]+)(?:\s+&quot;[^]*?&quot;)?\s*\)/g, (m, alt, u) => { const src = resolve(u); return src ? put(imgTag(src, alt)) : m; })
      // [text](url): http(s) links; links to image files also show the image
      .replace(/\[([^\]]+)\]\(\s*([^\s)]+)\s*\)/g, (m, text, u) => {
        const isHttp = /^https?:\/\//i.test(unesc(u));
        const src = IMG_EXT.test(unesc(u)) || /^data:image\//i.test(unesc(u)) ? resolve(u) : null;
        if (!isHttp && !src) return m;
        const a = isHttp ? `<a href="${u}" target="_blank" rel="noopener noreferrer">${text}</a>` : text;
        return put(src ? `${a}<br>${imgTag(src, text)}` : a);
      });
    s = s
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    for (let n = 0; n < 4 && s.includes("\u0001"); n++) s = s.replace(/\u0001(\d+)\u0001/g, (_, i) => keep[+i]);
    return s;
  }
  // Unescaped | present? \\ pairs and \| stay out of the separator scan.
  const hasPipe = (line) => {
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "\\") { i++; continue; }
      if (line[i] === "|") return true;
    }
    return false;
  };
  function splitRow(line) {
    let s = String(line).trim();
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|")) {
      let bs = 0; for (let i = s.length - 2; i >= 0 && s[i] === "\\"; i--) bs++;
      if (bs % 2 === 0) s = s.slice(0, -1);
    }
    const cells = []; let cur = "";
    for (let i = 0; i < s.length; i++) {
      // Keep \\ pairs in cell text so code spans such as `\\server\share` stay intact; unescape only \|.
      if (s[i] === "\\" && i + 1 < s.length && s[i + 1] === "\\") { cur += "\\\\"; i++; continue; }
      if (s[i] === "\\" && i + 1 < s.length && s[i + 1] === "|") { cur += "|"; i++; continue; }
      if (s[i] === "|") { cells.push(cur.trim()); cur = ""; continue; }
      cur += s[i];
    }
    cells.push(cur.trim());
    return cells;
  }
  const isDelimCell = (c) => /^:?-+:?$/.test(c);
  const alignOf = (c) => { const l = c.startsWith(":"), r = c.endsWith(":"); return l && r ? "c" : r ? "r" : ""; };
  const isDelimRow = (line) => { if (!hasPipe(line)) return false; const cells = splitRow(line); return cells.length > 0 && cells.every(isDelimCell); };
  const isTableStart = (lines, i) => i + 1 < lines.length && hasPipe(lines[i]) && isDelimRow(lines[i + 1]) && splitRow(lines[i]).length === splitRow(lines[i + 1]).length;
  // CommonMark fences: ``` or ~~~, up to 3 leading spaces; closer uses the same marker and is at least as long.
  function fenceOpen(line) {
    const m = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
    if (!m) return null;
    if (m[2][0] === "`" && m[3].includes("`")) return null;
    return { marker: m[2][0], len: m[2].length };
  }
  const fenceClose = (line, open) => {
    const m = /^( {0,3})(`{3,}|~{3,})[ \t]*$/.exec(line);
    return !!(m && m[2][0] === open.marker && m[2].length >= open.len);
  };
  const isThematicBreak = (line) => /^( {0,3})([-*_])(?:[ \t]*\2){2,}[ \t]*$/.test(line);
  const interrupts = (line) => !!fenceOpen(line) || isThematicBreak(line) || /^(#{1,4})\s+/.test(line) || /^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line) || /^>\s?/.test(line);
  window.renderMarkdown = function (src, opts) {
    const out = []; const lines = src.replace(/\u0001/g, "").split("\n"); let i = 0; let list = null;
    const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    const il = (x) => inline(x, opts);
    const cell = (raw, tag, align) => `<${tag}${align ? ` class="ta-${align}"` : ""}>${il(esc(raw))}</${tag}>`;
    while (i < lines.length) {
      const l = lines[i];
      const fence = fenceOpen(l);
      if (fence) {
        closeList(); const buf = []; i++;
        while (i < lines.length && !fenceClose(lines[i], fence)) buf.push(lines[i++]);
        i++; out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`); continue;
      }
      if (isTableStart(lines, i)) {
        closeList();
        const heads = splitRow(l), aligns = splitRow(lines[i + 1]).map(alignOf); i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && !interrupts(lines[i])) {
          const cells = splitRow(lines[i++]);
          while (cells.length < heads.length) cells.push("");
          rows.push(cells.slice(0, heads.length));
        }
        const thead = `<thead><tr>${heads.map((h, n) => cell(h, "th", aligns[n])).join("")}</tr></thead>`;
        const tbody = rows.length ? `<tbody>${rows.map((r) => `<tr>${r.map((c, n) => cell(c, "td", aligns[n])).join("")}</tr>`).join("")}</tbody>` : "";
        out.push(`<div class="tw"><table>${thead}${tbody}</table></div>`);
        continue;
      }
      const e = esc(l);
      let m;
      if ((m = /^(#{1,4})\s+(.*)/.exec(e))) { closeList(); out.push(`<h${m[1].length + 2}>${il(m[2])}</h${m[1].length + 2}>`); }
      else if ((m = /^\s*[-*+]\s+(.*)/.exec(e))) { if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; } out.push(`<li>${il(m[1])}</li>`); }
      else if ((m = /^\s*\d+\.\s+(.*)/.exec(e))) { if (list !== "ol") { closeList(); out.push("<ol>"); list = "ol"; } out.push(`<li>${il(m[1])}</li>`); }
      else if (/^&gt;\s?/.test(e)) { closeList(); out.push(`<blockquote>${il(e.replace(/^&gt;\s?/, ""))}</blockquote>`); }
      else if (!e.trim()) { closeList(); }
      else { closeList(); out.push(`<p>${il(e)}</p>`); }
      i++;
    }
    closeList();
    return out.join("");
  };
  window.escapeHtml = esc;
})();
