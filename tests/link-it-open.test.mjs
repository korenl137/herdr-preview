import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unwrap, opener, openWrapped } from "../mods/link-it-open/unwrap.js";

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
  assert.deepEqual(opener("linux", null, a), ["sh", ["-c", 'setsid -f xdg-open "$1" >/dev/null 2>&1', "sh", a]]);
  assert.deepEqual(opener("macos", null, a), ["open", [a]]);
  assert.deepEqual(opener("windows", null, a), ["rundll32", ["url.dll,FileProtocolHandler", a]]);
  assert.deepEqual(opener("windows", "Ubuntu", a), ["/mnt/c/Windows/System32/rundll32.exe", ["url.dll,FileProtocolHandler", a]]);
  assert.equal(opener(undefined, undefined, a)[1].at(-1), a);
  assert.deepEqual(opener("windows", null, 'zotero://a"b')[1], ["url.dll,FileProtocolHandler", "zotero://a%22b"]);
});

test("a click runs the opener once and is always handled", async () => {
  const run = async (raw, exec) => {
    const calls = [], notes = [];
    const r = await openWrapped(raw, { platform: "windows", wsl: "Ubuntu", notify: (n) => notes.push(n.level), exec: (...a) => { calls.push(a); return exec(); } });
    return { r, calls, notes };
  };
  const ok = await run(wrap("zotero://select/x"), async () => ({ code: 0, stdout: "", stderr: "" }));
  assert.deepEqual(ok, { r: "handled", calls: [["/mnt/c/Windows/System32/rundll32.exe", ["url.dll,FileProtocolHandler", "zotero://select/x"], { timeout: 10000 }]], notes: [] });
  const refused = await run(wrap("https://example.com/"), async () => ({ code: 0 }));
  assert.deepEqual(refused, { r: "handled", calls: [], notes: ["warning"] });
  const failed = await run(wrap("zotero://select/x"), async () => ({ code: 1, stdout: "", stderr: "no handler" }));
  assert.deepEqual([failed.r, failed.calls.length, failed.notes], ["handled", 1, ["error"]]);
  const rejected = await run(wrap("zotero://select/x"), async () => { throw new Error("can't start"); });
  assert.deepEqual([rejected.r, rejected.notes], ["handled", ["error"]]);
});

test("mod.json's rule takes wrapped links and no other https link", () => {
  const rule = JSON.parse(readFileSync(new URL("../mods/link-it-open/mod.json", import.meta.url))).link_handlers[0];
  assert.equal(rule.kind, "url");
  const re = new RegExp(rule.pattern);
  assert.ok(re.test(wrap("zotero://select/x")));
  for (const u of ["https://example.com/open?u=x", "https://link-it.invalid/", "http://link-it.invalid/open?u=x"]) assert.ok(!re.test(u), u);
});
