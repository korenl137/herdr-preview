import { test } from "node:test";
import assert from "node:assert/strict";
import { hash, resolvePath, cacheName, remember, comparePair, clamp, zoomAt, pan, FIT, KEEP } from "../mods/image-view/logic.js";

const box = { width: 400, height: 300 };

test("cache names are stable per machine and path and keep the extension", () => {
  assert.equal(cacheName("wsl", "/a/b.PNG"), cacheName("wsl", "/a/b.PNG"));
  assert.notEqual(cacheName("wsl", "/a/b.png"), cacheName("", "/a/b.png"));
  assert.match(cacheName("wsl", "/a/b.JPG"), /^[0-9a-f]{8}\.jpg$/);
  assert.match(cacheName(null, "/a/noext"), /\.img$/);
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
});

test("history moves a repeat to the end and drops past the limit", () => {
  const e = (n) => ({ src: `s${n}`, label: `l${n}` });
  let h = [e(1), e(2), e(3)];
  assert.deepEqual(remember(h, e(1)).history.map((x) => x.src), ["s2", "s3", "s1"]);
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
