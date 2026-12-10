import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARKDOWN, resolvePath, asSource } from "../mods/md-view/logic.js";
import { resolvePath as imageResolvePath } from "../mods/image-view/logic.js";

test("its resolvePath copy agrees with image-view's", () => {
  const cases = [[{ path: null, raw: "a.md:3", line: 3 }, "/w"], [{ path: null, raw: "file:///%E0%A4%A" }, null], [{ path: "/t/a.md", raw: "a.md" }, "/w"], [{ path: null, raw: "file:///t/a%20b.md" }, null], [{ path: null, raw: "r.md" }, "/w/"], [{ path: null, raw: "r.md" }, null]];
  for (const [l, c] of cases) assert.equal(resolvePath(l, c), imageResolvePath(l, c));
});

test("mod.json's link rule matches exactly what MARKDOWN names", () => {
  const rule = JSON.parse(readFileSync(new URL("../mods/md-view/mod.json", import.meta.url))).link_handlers[0].pattern;
  const re = new RegExp(rule.replace(/^\(\?i\)/, ""), "i");
  for (const p of ["a.md", "b.MD", "c.markdown", "d.mdx", "e.md.bak", "f.txt", "md"]) assert.equal(re.test(p), MARKDOWN.test(p), p);
  assert.ok(MARKDOWN.test("R.Md") && !MARKDOWN.test("x.mdx"));
});

test("source view: a fence no line of the file can close", () => {
  assert.equal(asSource("# Hi"), "```\n# Hi\n```\n");
  assert.equal(asSource(""), "```\n\n```\n");
  const text = "a\n````js\nx\n````\n";
  const out = asSource(text);
  assert.ok(out.startsWith("`````\n") && out.endsWith("\n`````\n"));
  assert.equal(out.slice(6, -6), text);
});
