import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unwrap, opener } from "../mods/link-it-open/unwrap.js";

const wrap = (a) => "https://link-it.invalid/open?u=" + encodeURIComponent(a);

test("a wrapped zotero, obsidian or vscode address comes back whole", () => {
  for (const a of ["zotero://select/library/items/ABCD1234", "obsidian://open?vault=V&file=Note%20one", "vscode://file/home/u/x.txt:3"]) assert.equal(unwrap(wrap(a)), a);
});

test("anything else is refused", () => {
  for (const raw of [
    wrap("https://example.com/"), wrap("file:///etc/passwd"), wrap("javascript:alert(1)"), wrap("zotero:select"),
    wrap("zotero://a b"), wrap("zotero://a\nb"), wrap("zotero://" + "a".repeat(2001)), wrap("zotero://" + String.fromCharCode(233)),
    "https://link-it.invalid/open?u=zotero%3A%2F%2Fa&u=obsidian%3A%2F%2Fb", "https://link-it.invalid/open?u=zotero%3A%2F%2Fa&x=1",
    "https://link-it.invalid/open?u=%E0%A4%A", "https://link-it.invalid/open?u=", "https://link-it.invalid/other?u=zotero%3A%2F%2Fa",
    "https://link-it.invalid.example.com/open?u=zotero%3A%2F%2Fa", "http://link-it.invalid/open?u=zotero%3A%2F%2Fa",
    "https://link-it.invalid/open?u=zotero%3A%2F%2Fa b", "zotero://select/x", "", null, undefined,
  ]) assert.equal(unwrap(raw), null, String(raw));
});

test("the address is one argument of a program, never part of a shell line", () => {
  const a = "obsidian://open?vault=V&file=N";
  assert.deepEqual(opener("linux", null, a), ["xdg-open", [a]]);
  assert.deepEqual(opener("macos", null, a), ["open", [a]]);
  assert.deepEqual(opener("windows", null, a), ["rundll32", ["url.dll,FileProtocolHandler", a]]);
  assert.deepEqual(opener("windows", "Ubuntu", a), ["/mnt/c/Windows/System32/rundll32.exe", ["url.dll,FileProtocolHandler", a]]);
  assert.deepEqual(opener(undefined, undefined, a), ["xdg-open", [a]]);
});

test("mod.json's rule takes wrapped links and no other https link", () => {
  const rule = JSON.parse(readFileSync(new URL("../mods/link-it-open/mod.json", import.meta.url))).link_handlers[0];
  assert.equal(rule.kind, "url");
  const re = new RegExp(rule.pattern);
  assert.ok(re.test(wrap("zotero://select/x")));
  for (const u of ["https://example.com/open?u=x", "https://link-it.invalid/", "http://link-it.invalid/open?u=x"]) assert.ok(!re.test(u), u);
});
