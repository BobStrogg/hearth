// Markdown renderer (web/md.js): GFM tables, inline formatting in cells, XSS escaping, and pipe-text false positives.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL("../web/md.js", import.meta.url), "utf8"), ctx);
const md = (src, opts) => ctx.window.renderMarkdown(src, opts);

test("GFM pipe table renders header, body, and a scroll wrapper", () => {
  const html = md("| Name | Qty |\n| --- | --- |\n| apples | 3 |\n| pears | 12 |");
  assert.match(html, /^<div class="tw"><table>/);
  assert.match(html, /<thead><tr><th>Name<\/th><th>Qty<\/th><\/tr><\/thead>/);
  assert.match(html, /<tbody><tr><td>apples<\/td><td>3<\/td><\/tr><tr><td>pears<\/td><td>12<\/td><\/tr><\/tbody>/);
  assert.match(html, /<\/table><\/div>$/);
  assert.doesNotMatch(html, /\|/);
});

test("tables work without leading or trailing pipes", () => {
  const html = md("Name | Qty\n--- | ---\napples | 3");
  assert.match(html, /<th>Name<\/th><th>Qty<\/th>/);
  assert.match(html, /<td>apples<\/td><td>3<\/td>/);
});

test("delimiter alignment: left, center, right", () => {
  const html = md("| L | C | R | D |\n| :--- | :---: | ---: | --- |\n| a | b | c | d |");
  assert.match(html, /<th>L<\/th>/);
  assert.match(html, /<th class="ta-c">C<\/th>/);
  assert.match(html, /<th class="ta-r">R<\/th>/);
  assert.match(html, /<th>D<\/th>/);
  assert.match(html, /<td>a<\/td><td class="ta-c">b<\/td><td class="ta-r">c<\/td><td>d<\/td>/);
});

test("inline markdown inside cells: code, bold, italic, links", () => {
  const html = md("| Item | Link |\n| --- | --- |\n| **bold** and *italic* `code` | [docs](https://example.com/x) |");
  assert.match(html, /<td><strong>bold<\/strong> and <em>italic<\/em> <code>code<\/code><\/td>/);
  assert.match(html, /<td><a href="https:\/\/example.com\/x" target="_blank" rel="noopener noreferrer">docs<\/a><\/td>/);
});

test("escaped pipes stay inside a cell", () => {
  const html = md("| Expr | Val |\n| --- | --- |\n| a \\| b | 1 |");
  assert.match(html, /<td>a \| b<\/td><td>1<\/td>/);
  assert.equal((html.match(/<td>/g) || []).length, 2);
});

test("short and long body rows are padded or trimmed to the header width", () => {
  const html = md("| A | B |\n| --- | --- |\n| only |\n| x | y | extra |");
  assert.match(html, /<tr><td>only<\/td><td><\/td><\/tr>/);
  assert.match(html, /<tr><td>x<\/td><td>y<\/td><\/tr>/);
  assert.doesNotMatch(html, /extra/);
});

test("header-only table (delimiter, no body) still renders", () => {
  const html = md("| A | B |\n| --- | --- |");
  assert.match(html, /<thead><tr><th>A<\/th><th>B<\/th><\/tr><\/thead>/);
  assert.doesNotMatch(html, /<tbody>/);
});

test("ordinary pipe text is not a table", () => {
  assert.equal(md("use a | b for alternatives"), "<p>use a | b for alternatives</p>");
  assert.equal(md("a | b | c\nd | e | f"), "<p>a | b | c</p><p>d | e | f</p>");
  assert.equal(md("| not | a | table"), "<p>| not | a | table</p>");
  assert.equal(md("Name | Qty\napples | 3"), "<p>Name | Qty</p><p>apples | 3</p>");
});

test("mismatched delimiter cell count is not a table", () => {
  const html = md("| A | B | C |\n| --- | --- |\n| 1 | 2 | 3 |");
  assert.doesNotMatch(html, /<table>/);
  assert.match(html, /<p>\| A \| B \| C \|<\/p>/);
});

test("incomplete streaming table stays paragraphs until the delimiter arrives", () => {
  const header = "| Name | Qty |";
  assert.equal(md(header), "<p>| Name | Qty |</p>");
  assert.equal(md(header + "\n| --"), "<p>| Name | Qty |</p><p>| --</p>");
  const ready = md(header + "\n| --- | --- |");
  assert.match(ready, /<table>/);
  const withRow = md(header + "\n| --- | --- |\n| apples | 3 |");
  assert.match(withRow, /<td>apples<\/td><td>3<\/td>/);
});

test("pipe tables inside fenced code stay literal", () => {
  const html = md("```\n| A | B |\n| --- | --- |\n| 1 | 2 |\n```");
  assert.match(html, /<pre><code>\| A \| B \|\n\| --- \| --- \|\n\| 1 \| 2 \|<\/code><\/pre>/);
  assert.doesNotMatch(html, /<table>/);
});

test("table HTML in cells is escaped; javascript: links are not anchors", () => {
  const html = md("| X |\n| --- |\n| <img src=x onerror=alert(1)> |\n| <script>alert(1)</script> |\n| [xss](javascript:alert(1)) |");
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /\[xss\]\(javascript:alert\(1\)\)/);
  assert.doesNotMatch(html, /<img /);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<a /);
});

test("table ends at a blank line; following text is a paragraph", () => {
  const html = md("| A |\n| --- |\n| 1 |\n\nAfter.");
  assert.match(html, /<td>1<\/td>/);
  assert.match(html, /<p>After\.<\/p>/);
});

test("existing markdown still renders around a table", () => {
  const html = md("# Title\n\nIntro **here**.\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n- item");
  assert.match(html, /<h3>Title<\/h3>/);
  assert.match(html, /<p>Intro <strong>here<\/strong>\.<\/p>/);
  assert.match(html, /<table>/);
  assert.match(html, /<ul><li>item<\/li><\/ul>/);
});

test("UNC path inside a table code span keeps both leading backslashes", () => {
  const html = md("| Path |\n| --- |\n| `\\\\server\\share` |");
  assert.match(html, /<td><code>\\\\server\\share<\/code><\/td>/);
  assert.doesNotMatch(html, /<code>\\server\\share<\/code>/);
});

test("backslash pairs stay in cell text; only \\| is unescaped as a pipe", () => {
  const html = md("| Expr | Val |\n| --- | --- |\n| a \\\\| 1 |\n| c \\| d | 2 |");
  assert.match(html, /<td>a \\\\|<\/td><td>1<\/td>/);
  assert.match(html, /<td>c \| d<\/td><td>2<\/td>/);
});

test("tilde-fenced table examples stay literal", () => {
  const html = md("~~~markdown\n| A | B |\n| --- | --- |\n| 1 | 2 |\n~~~");
  assert.match(html, /<pre><code>\| A \| B \|\n\| --- \| --- \|\n\| 1 \| 2 \|<\/code><\/pre>/);
  assert.doesNotMatch(html, /<table>/);
});

test("indented backtick-fenced table examples stay literal", () => {
  const html = md("   ```\n| A | B |\n| --- | --- |\n| 1 | 2 |\n   ```");
  assert.match(html, /<pre><code>\| A \| B \|\n\| --- \| --- \|\n\| 1 \| 2 \|<\/code><\/pre>/);
  assert.doesNotMatch(html, /<table>/);
});

test("a fence immediately after a table ends the table", () => {
  const html = md("| A | B |\n| --- | --- |\n| 1 | 2 |\n~~~\n| x | y |\n~~~");
  assert.match(html, /<td>1<\/td><td>2<\/td>/);
  assert.match(html, /<pre><code>\| x \| y \|<\/code><\/pre>/);
  assert.equal((html.match(/<table>/g) || []).length, 1);
});

test("a rule and following pipe text after a table are not swallowed", () => {
  const html = md("| A | B |\n| --- | --- |\n| 1 | 2 |\n---\nNext steps: build | test | deploy");
  assert.match(html, /<td>1<\/td><td>2<\/td>/);
  assert.match(html, /<p>---<\/p>/);
  assert.match(html, /<p>Next steps: build \| test \| deploy<\/p>/);
  assert.doesNotMatch(html, /<td>Next steps:/);
});

test("a + list item immediately after a table is not swallowed", () => {
  const html = md("| A | B |\n| --- | --- |\n| 1 | 2 |\n+ keep | this | text");
  assert.match(html, /<td>1<\/td><td>2<\/td>/);
  assert.match(html, /<ul><li>keep \| this \| text<\/li><\/ul>/);
});
