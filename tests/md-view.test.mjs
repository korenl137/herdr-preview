import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARKDOWN, resolvePath, expandHome, asSource, SIZES, windowSpec } from "../mods/md-view/logic.js";
import { resolvePath as imageResolvePath, expandHome as imageExpandHome } from "../mods/image-view/logic.js";

test("its resolvePath copy agrees with image-view's", () => {
  const cases = [[{ path: null, raw: "a.md:3", line: 3 }, "/w"], [{ path: null, raw: "file:///%E0%A4%A" }, null], [{ path: "/t/a.md", raw: "a.md" }, "/w"], [{ path: null, raw: "file:///t/a%20b.md" }, null], [{ path: null, raw: "r.md" }, "/w/"], [{ path: null, raw: "r.md" }, null], [{ path: null, raw: "~/n/a.md" }, "/w"]];
  for (const [l, c] of cases) assert.equal(resolvePath(l, c), imageResolvePath(l, c));
  for (const [p, h] of [["~/a.md", "/home/u\n"], ["~", "/"], ["~/a.md", "oops"], ["/t/a.md", ""]]) assert.equal(expandHome(p, h), imageExpandHome(p, h));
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

test("window: three sizes under one key, an unknown stored value falls back to mod.json's size", () => {
  const overlay = JSON.parse(readFileSync(new URL("../mods/md-view/mod.json", import.meta.url))).overlay;
  const def = windowSpec(undefined);
  assert.deepEqual([def.width, def.height], [overlay.width, overlay.height]);
  for (const bad of [null, -1, SIZES.length, 0.5, "0"]) assert.deepEqual(windowSpec(bad), def);
  assert.deepEqual(SIZES.map((_, s) => windowSpec(s).key), ["md-view", "md-view", "md-view"]);
  assert.equal(windowSpec(0).kind, "window");
  assert.ok(windowSpec(0).width < windowSpec(2).width);
});
