import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { hash, resolvePath, expandHome, cacheName, shellPath, shellsFor, runWith, GIT_SH, psq, psCopy, psSave, winCantCopy, CANT_COPY, fileKey, remember, comparePair, clamp, zoomAt, pan, FIT, KEEP, KEEP_ALL, termKey, title, remove, swap, fromKey, oneToOne, parseList, arrange, drain, SIZES, sizeIndex, windowSpec } from "../mods/image-view/logic.js";

const box = { width: 400, height: 300 };

test("Windows copy: svg and webp are refused up front, other formats and look-alike names are not", () => {
  for (const f of ["a.svg", "/x/B.WEBP", "C:/p q/c.Svg"]) assert.equal(winCantCopy(f), true, f);
  for (const f of ["a.png", "a.svg.png", "webp", "a.webp2", "a.jpeg"]) assert.equal(winCantCopy(f), false, f);
  assert.match(CANT_COPY, /use Save/);
});

test("paths: a remote :line or #L suffix is dropped, a malformed file URI gives null", () => {
  assert.equal(resolvePath({ path: null, raw: "src/a.md:42", line: 42 }, "/w"), "/w/src/a.md");
  assert.equal(resolvePath({ path: null, raw: "/t/a.md:4:2", line: 4, column: 2 }, null), "/t/a.md");
  assert.equal(resolvePath({ path: null, raw: "/t/a.md#L5-L12", line: 5 }, null), "/t/a.md");
  assert.equal(resolvePath({ path: null, raw: "/t/a.md:5-12", line: 5 }, null), "/t/a.md");
  assert.equal(resolvePath({ path: null, raw: "/t/v2:1.png" }, null), "/t/v2:1.png");
  assert.equal(resolvePath({ path: null, raw: "file:///t/%E0%A4%A.png" }, null), null);
});

test("shell paths: a Windows app home maps to the WSL mount, other paths stay", () => {
  assert.equal(shellPath("C:\\Users\\Yun\\.config\\herdr-app"), "/mnt/c/Users/Yun/.config/herdr-app");
  assert.equal(shellPath("D:/x y/z"), "/mnt/d/x y/z");
  assert.equal(shellPath("/home/yun/.config/herdr-app"), "/home/yun/.config/herdr-app");
  // Windows without WSL: drive paths stay, with forward slashes, for Git for Windows' sh.
  assert.equal(shellPath("C:\\Users\\a b\\.config\\herdr-app", true), "C:/Users/a b/.config/herdr-app");
  assert.equal(shellPath("/home/yun/x", true), "/home/yun/x");
  assert.deepEqual(shellsFor(true), [...GIT_SH, "sh"]);
  assert.deepEqual(shellsFor(false), ["sh"]);
});

test("cache names: one prefix per machine and path, a fresh stamp per copy, the extension kept", () => {
  assert.equal(cacheName("wsl", "/a/b.PNG", "s1"), cacheName("wsl", "/a/b.PNG", "s1"));
  assert.notEqual(cacheName("wsl", "/a/b.png", "s1"), cacheName("wsl", "/a/b.png", "s2"));
  assert.notEqual(cacheName("wsl", "/a/b.png", "s1"), cacheName("", "/a/b.png", "s1"));
  assert.match(cacheName("wsl", "/a/b.JPG", "k2"), /^[0-9a-f]{8}-k2\.jpg$/);
  assert.match(cacheName(null, "/a/noext", "k2"), /\.img$/);
  assert.equal(hash(""), "811c9dc5");
});

test("paths: remote raw, file URIs, relative to cwd, and unplaceable", () => {
  assert.equal(resolvePath({ path: null, raw: "/tmp/x.png" }, "/home"), "/tmp/x.png");
  assert.equal(resolvePath({ path: "/local/y.png", raw: "y.png" }, null), "/local/y.png");
  assert.equal(resolvePath({ path: null, raw: "file:///tmp/a%20b.png" }, null), "/tmp/a b.png");
  assert.equal(resolvePath({ path: null, raw: "file://host/tmp/c.png" }, null), "/tmp/c.png");
  assert.equal(resolvePath({ path: null, raw: "out/d.png" }, "/work/"), "/work/out/d.png");
  assert.equal(resolvePath({ path: null, raw: "d.png" }, null), null);
  assert.equal(resolvePath({ path: null, raw: "" }, "/work"), null);
  // "~" belongs to the terminal's machine, so it is kept for link.js rather than joined to the cwd.
  assert.equal(resolvePath({ path: null, raw: "~/pics/a.png" }, "/work"), "~/pics/a.png");
  assert.equal(resolvePath({ path: null, raw: "~/pics/a.png:3", line: 3 }, null), "~/pics/a.png");
  assert.equal(resolvePath({ path: null, raw: "~x/a.png" }, "/work"), "/work/~x/a.png");
});

test("expandHome puts a ~ path under the home its machine reported, and refuses a report that is not a path", () => {
  assert.equal(expandHome("~/pics/a.png", "/home/u\n"), "/home/u/pics/a.png");
  assert.equal(expandHome("~/a.png", "/home/u/"), "/home/u/a.png");
  assert.equal(expandHome("~", "/home/u"), "/home/u");
  assert.equal(expandHome("~/a.png", "/"), "/a.png");
  assert.equal(expandHome("/t/a.png", ""), "/t/a.png");
  assert.equal(expandHome("~/a.png", ""), null);
  assert.equal(expandHome("~/a.png", "sh: hc: not found"), null);
});

test("history: a new copy of a file replaces its old one at the end; past the limit the oldest drop", () => {
  const e = (n, v = "") => ({ key: fileKey("m", `/p${n}`), src: `s${n}${v}`, label: `l${n}` });
  const h = [e(1), e(2), e(3)];
  const again = remember(h, e(1, "b"));
  assert.deepEqual(again.history.map((x) => x.src), ["s2", "s3", "s1b"]);
  assert.deepEqual(again.dropped.map((x) => x.src), ["s1"]);
  const many = Array.from({ length: KEEP }, (_, n) => e(n));
  const r = remember(many, e("new"));
  assert.equal(r.history.length, KEEP);
  assert.deepEqual(r.dropped.map((x) => x.src), ["s0"]);
  assert.deepEqual(remember([], e(1)), { history: [e(1)], dropped: [] });
});

test("compare pairs with the previous picture, the first with the second, older on the left", () => {
  const h = ["a", "b", "c"].map((src) => ({ src }));
  assert.deepEqual(comparePair(h, 2), { left: h[1], right: h[2] });
  assert.deepEqual(comparePair(h, 0), { left: h[0], right: h[1] });
  assert.equal(comparePair([h[0]], 0), null);
  assert.equal(comparePair(h, -1), null);
});

test("a picked picture becomes compare's left one; a pick equal to the shown one or gone falls back", () => {
  const h = ["a", "b", "c", "d"].map((src) => ({ src }));
  assert.deepEqual(comparePair(h, 3, "a"), { left: h[0], right: h[3] });
  assert.deepEqual(comparePair(h, 0, "c"), { left: h[2], right: h[0] });
  assert.deepEqual(comparePair(h, 2, "c"), { left: h[1], right: h[2] });
  assert.deepEqual(comparePair(h, 2, "gone"), { left: h[1], right: h[2] });
  assert.equal(comparePair([h[0]], 0, "a"), null);
});

test("zoom keeps the pointer's point still, stops at the limits and never leaves a gap", () => {
  const v = zoomAt(FIT, 2, 100, 50, box);
  assert.deepEqual(v, { scale: 2, x: -100, y: -50 });
  // the point under the pointer maps to the same picture spot before and after
  assert.equal((100 - v.x) / v.scale, (100 - FIT.x) / FIT.scale);
  assert.equal(zoomAt(v, 1000, 0, 0, box).scale, 16);
  assert.deepEqual(zoomAt(v, 0.1, 0, 0, box), FIT);
  assert.deepEqual(pan(v, 10000, -10000, box), { scale: 2, x: 0, y: -300 });
  assert.deepEqual(clamp({ scale: 1, x: 5, y: -5 }, box), { scale: 1, x: 0, y: 0 });
});

test("history: each terminal keeps its own; the same id on two machines is two terminals", () => {
  const here = termKey({ machine: null, terminal: "t2" }), there = termKey({ machine: "box", terminal: "t2" });
  assert.notEqual(here, there);
  const e = (term, n) => ({ key: "k" + n, term, src: term + n });
  let h = remember([e(there, 0)], e(here, 0)).history;
  assert.equal(h.length, 2); // the same file in another terminal does not replace this one
  for (let n = 1; n <= KEEP; n++) h = remember(h, e(here, n)).history;
  assert.equal(h.filter((x) => x.term === here).length, KEEP);
  assert.deepEqual(h.filter((x) => x.term === there), [e(there, 0)]); // a busy terminal pushes out only its own
});

test("history: past the total limit the oldest of any terminal drops", () => {
  const many = Array.from({ length: KEEP_ALL }, (_, n) => ({ key: "k", term: "t" + n, src: "s" + n }));
  const r = remember(many, { key: "k", term: "new", src: "new" });
  assert.equal(r.history.length, KEEP_ALL);
  assert.deepEqual(r.dropped.map((x) => x.src), ["s0"]);
});

test("title: the file name comes first, then where it is", () => {
  assert.equal(title("box:/a/long/dir/chart.png"), "chart.png  —  box:/a/long/dir/");
  assert.equal(title("No picture"), "No picture");
});

test("delete: the shown picture gives way to its neighbour in the same terminal, never another one's", () => {
  const h = [["a", 1], ["b", 2], ["a", 3], ["a", 4]].map(([term, src]) => ({ term, src }));
  assert.deepEqual(remove(h, new Set([3]), 3), { history: [h[0], h[1], h[3]], src: 1 });
  assert.equal(remove(h, new Set([1]), 1).src, 3); // the first has no previous one, so the next
  assert.equal(remove(h, new Set([4]), 1).src, 1); // the shown one stays
  assert.equal(remove(h, new Set([1, 3, 4]), 3).src, null);
});

test("refresh: the entry keeps its place under the new copy; a key gives back machine and path", () => {
  const h = [{ src: "s1", key: "k" }, { src: "s2" }];
  assert.deepEqual(swap(h, "s1", { src: "s9", w: 2 }), [{ src: "s9", key: "k", w: 2 }, { src: "s2" }]);
  assert.deepEqual(fromKey(fileKey("box", "/a:b.png")), { machine: "box", path: "/a:b.png" });
  assert.deepEqual(fromKey(fileKey(null, "/a.png")), { machine: "", path: "/a.png" });
});

test("1:1: one picture pixel per window pixel, centred when it is the smaller side, capped, and stays so", () => {
  assert.deepEqual(oneToOne(box, { w: 800, h: 300 }, 1), { scale: 2, x: -200, y: -150 });
  assert.deepEqual(oneToOne(box, { w: 800, h: 300 }, 2), { scale: 1, x: 0, y: 0 });
  const small = oneToOne(box, { w: 100, h: 150 }, 1);
  assert.deepEqual(small, { scale: 0.5, x: 100, y: 75 });
  assert.deepEqual(clamp(small, box), small); // a resize or redraw keeps it centred
  assert.equal(oneToOne(box, { w: 100000, h: 10 }, 1).scale, 16);
});

test("below fit (1:1 of a small picture): zooming out never enlarges it", () => {
  const small = oneToOne(box, { w: 200, h: 150 }, 1);
  assert.equal(zoomAt(small, 1 / 1.5, 0, 0, box).scale, 0.5 / 1.5);
  assert.equal(zoomAt(small, 1.5, 0, 0, box).scale, 0.75);
  assert.deepEqual(zoomAt(small, 4, 0, 0, box).scale, 2);
});

test("refresh: a copy whose size was not read does not keep the old one", () => {
  assert.deepEqual(swap([{ src: "a", w: 1, h: 2 }], "a", { src: "b" }), [{ src: "b" }]);
});

test("windows without WSL: PowerShell strings double their quotes, so an odd file name stays one argument", () => {
  assert.equal(psq("a'b"), "'a''b'");
  assert.ok(psCopy("C:/Users/o'brien/x.png").includes("FromFile('C:/Users/o''brien/x.png')"));
  const s = psSave([["C:/a/1.png", "it's.png"], ["C:/a/2.png", "b.png"]]);
  assert.ok(s.includes("$src = @('C:/a/1.png', 'C:/a/2.png'); $names = @('it''s.png', 'b.png')"));
  assert.ok(s.includes("-1") === false && s.includes("'-' + $i"));
});

test("runWith skips shells that cannot start, and keeps a script failure as the answer", async () => {
  const seen = [];
  const started = async (s) => { seen.push(s); return s === "b" ? { code: 0, stdout: "ok", stderr: "" } : { code: -1, stdout: "", stderr: "no" }; };
  assert.equal((await runWith(["a", "b", "c"], started, [], {})).stdout, "ok");
  assert.deepEqual(seen, ["a", "b"]);
  const failed = async () => ({ code: 3, stdout: "", stderr: "boom" });
  assert.equal((await runWith(["a", "b"], failed, [], {})).code, 3);
  assert.equal((await runWith([], failed, [], {})).stderr, "no shell found");
});

test("panel list: pictures only, and nothing unless it names the clicked one", () => {
  const text = "/a/1.png\n/a/doc.md\nrel.png\n/a/2.JPG\n";
  assert.deepEqual(parseList(text, "/a/2.JPG"), ["/a/1.png", "/a/2.JPG"]);
  assert.deepEqual(parseList(text, "/a/other.png"), []);
  assert.deepEqual(parseList("", "/a/1.png"), []);
});

test("panel list: the terminal's history follows the list order, pictures outside it first, other terminals untouched", () => {
  const e = (key, term = "t") => ({ key, term, src: key + term });
  const keys = ["a", "b", "c"];
  const h = [e("c"), e("x"), e("z", "u")];
  const out = arrange(arrange(h, e("a"), keys), e("b"), keys);
  assert.deepEqual(out.map((h) => h.src), ["zu", "xt", "at", "bt", "ct"]);
});

test("queue: newest first, a failed copy is skipped, a newer click's queue takes over", async () => {
  let queue = { term: "t", machine: "m", keys: ["m:/a", "m:/b", "m:/c"], todo: ["/a", "/b", "/c"] };
  let history = [];
  const asked = [];
  await drain({
    queue: () => queue, setQueue: (q) => { queue = q; },
    history: () => history, setHistory: (h) => { history = h; },
    fetch: async (machine, path) => {
      asked.push(machine + path);
      if (path === "/b") queue = { term: "u", machine: "n", keys: ["n:/d"], todo: ["/d"] };
      return { src: path === "/b" ? null : "src" + path };
    },
  });
  assert.deepEqual(asked, ["m/c", "m/b", "n/d"]);
  assert.deepEqual(history.map((h) => [h.src, h.term]), [["src/c", "t"], ["src/d", "u"]]);
});

test("window size: w steps small to large, an unknown stored value falls back to mod.json's size", () => {
  const overlay = JSON.parse(readFileSync(new URL("../mods/image-view/mod.json", import.meta.url))).overlay;
  const def = windowSpec(false, undefined);
  assert.deepEqual([def.width, def.height], [overlay.width, overlay.height]);
  for (const bad of [null, -1, SIZES.length, 1.5, "2"]) assert.deepEqual(windowSpec(false, bad), def);
  const widths = SIZES.map((_, s) => windowSpec(false, s).width);
  assert.deepEqual(widths, [...widths].sort((a, b) => a - b));
  assert.equal(new Set(SIZES.map((_, s) => windowSpec(false, s).key)).size, 1); // one key: a step replaces the window in place
  assert.deepEqual(windowSpec(true, 0), { mod: "image-view", kind: "window", key: "image-view-full", width: 1, height: 1, at: { x: 0, y: 0 } });
  assert.equal(sizeIndex(0), 0);
});
