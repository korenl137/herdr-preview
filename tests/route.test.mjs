import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { viewersFor, handlesMarkdown, SHEETS, TEXT, resolvePath, shellPath } from "../mods/file-link/route.js";
import { resolvePath as imageResolvePath, shellPath as imageShellPath } from "../mods/image-view/logic.js";

test("tables go to sheet-viewer, Markdown to md-view then file-browser, text and code to file-browser, the rest pass", () => {
  assert.deepEqual(viewersFor("/d/book.XLSX"), ["sheet-viewer"]);
  assert.deepEqual(viewersFor("/d/a.csv"), ["sheet-viewer"]);
  assert.deepEqual(viewersFor("/d/README.md"), ["md-view", "file-browser"]);
  assert.deepEqual(viewersFor("/d/notes.MARKDOWN"), ["md-view", "file-browser"]);
  assert.deepEqual(viewersFor("/d/main.tsx"), ["file-browser"]);
  assert.deepEqual(viewersFor("/d/x.yml"), ["file-browser"]);
  assert.deepEqual(viewersFor("/d/chart.png"), []);
  assert.deepEqual(viewersFor("/d/archive.xls"), []);
  assert.deepEqual(viewersFor("/d/Makefile"), []);
  assert.deepEqual(viewersFor("/d/notes.md.bak"), []);
});

test("its resolvePath copy agrees with image-view's", () => {
  const cases = [[{ path: null, raw: "a.md:3", line: 3 }, "/w"], [{ path: null, raw: "file:///%E0%A4%A" }, null], [{ path: null, raw: "/t/a.md" }, "/w"], [{ path: null, raw: "file:///t/a%20b.md" }, null], [{ path: null, raw: "r.md" }, "/w/"], [{ path: null, raw: "r.md" }, null]];
  for (const [l, c] of cases) assert.equal(resolvePath(l, c), imageResolvePath(l, c));
  for (const p of ["C:\\Users\\a b\\x", "/home/a"]) assert.equal(shellPath(p), imageShellPath(p));
});

test("mod.json's link rule matches exactly what route.js routes", () => {
  const rule = JSON.parse(readFileSync(new URL("../mods/file-link/mod.json", import.meta.url))).link_handlers[0].pattern;
  const re = new RegExp(rule.replace(/^\(\?i\)/, ""), "i");
  for (const p of ["a.md", "b.CSV", "c.rs", "d.png", "e.xls", "f.tsx", "g.bash", "h"]) {
    assert.equal(re.test(p), SHEETS.test(p) || TEXT.test(p), p);
  }
});

test("Markdown is passed on to md-view only when the layout lists its handler", () => {
  assert.equal(handlesMarkdown({ link_handlers: ["image-view", "file-link", "md-view"] }), true);
  assert.equal(handlesMarkdown({ link_handlers: ["image-view", "file-link"] }), false);
  assert.equal(handlesMarkdown({}), false);
  assert.equal(handlesMarkdown(null), false);
  assert.equal(handlesMarkdown({ link_handlers: "md-view" }), false);
});
