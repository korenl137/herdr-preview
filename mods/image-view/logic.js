// Pure helpers for the view and the link handler; tests/logic.test.mjs covers them.

export const MIN_SCALE = 1, MAX_SCALE = 16, KEEP = 30, KEEP_ALL = 200;

// The window's sizes, small to large; w steps through them. The middle one is mod.json's overlay size.
export const SIZES = Object.freeze([[640, 480], [820, 620], [1120, 840]]);
export const DEFAULT_SIZE = 1;
export const sizeIndex = (s) => (Number.isInteger(s) && s >= 0 && s < SIZES.length ? s : DEFAULT_SIZE);

// The overlay spec for full or windowed at size step s. Full and windowed use separate keys: one key
// would remember the full window's top-left spot.
export function windowSpec(full, s) {
  if (full) return { mod: "image-view", kind: "window", key: "image-view-full", width: 1, height: 1, at: { x: 0, y: 0 } };
  const [width, height] = SIZES[sizeIndex(s)];
  return { mod: "image-view", kind: "window", key: "image-view", width, height };
}

// FNV-1a, so the same file always gets the same cache name.
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

// The clicked file as an absolute or "~" path on the terminal's machine, or null when it can't be placed.
// Remote clicks have no link.path, only the raw text or the file: URI.
export function resolvePath(link, cwd) {
  let path = link.path ?? link.raw ?? "";
  // A remote click keeps its :line or #L suffix in raw; link.line carries it apart.
  if (!link.path && link.line) path = path.replace(/(:\d+(-\d+)?(:\d+)?|#L\d+(-L?\d+)?)$/, "");
  if (path.startsWith("file://")) {
    try { path = decodeURIComponent(path.replace(/^file:\/\/[^/]*/, "")); } catch { return null; }
  }
  // "~" is the home of the terminal's machine, which only that machine knows: kept for link.js to ask.
  if (path.startsWith("/") || path === "~" || path.startsWith("~/")) return path;
  if (!cwd || !path) return null;
  return `${cwd.replace(/\/$/, "")}/${path}`;
}

// A "~" path under the home its machine reported, or null when that report is not an absolute path.
export function expandHome(path, home) {
  if (path !== "~" && !path.startsWith("~/")) return path;
  const h = home.trim();
  if (!h.startsWith("/")) return null;
  return (h.replace(/\/+$/, "") + path.slice(1)) || "/";
}

// Which file a click means, across clicks.
export const fileKey = (machine, path) => `${machine ?? ""}:${path}`;

// With WSL, appHome() is a Windows path while exec runs in the distro: C:\x becomes /mnt/c/x.
// Windows without WSL (`native`) has no distro: its sh is Git for Windows', which takes C:/x.
// shortcut: assumes WSL's default /mnt automount root; ask `wslpath -u` if that ever changes.
export function shellPath(p, native = false) {
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(p);
  if (native) return p.replace(/\\/g, "/");
  return m ? `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, "/")}` : p;
}

// Windows without WSL has no `sh` on PATH; Git for Windows installs one in its bin folder.
// shortcut: the two default install folders, then a `sh` on PATH; a per-user Git elsewhere needs its bin folder on PATH.
export const GIT_SH = ["C:\\Program Files\\Git\\bin\\sh.exe", "C:\\Program Files (x86)\\Git\\bin\\sh.exe"];
export const shellsFor = (native) => (native ? [...GIT_SH, "sh"] : ["sh"]);

// Runs with the first shell that can start (run reports a start failure as code -1); a script that ran and
// failed is the answer, not a reason to try the next shell.
export async function runWith(shells, run, args, opts) {
  let r = { code: -1, stdout: "", stderr: "no shell found" };
  for (const s of shells) {
    r = await run(s, args, opts);
    if (r.code !== -1) return r;
  }
  return r;
}

// PowerShell single-quoted string: only the quote itself needs doubling.
export const psq = (s) => "'" + String(s).replace(/'/g, "''") + "'";

// Windows without WSL: copy a picture to the clipboard, and save pictures under their names in Downloads (-1, -2 ...
// instead of overwriting; the saved paths are printed one per line). Both run in a Windows PowerShell.
// shortcut: System.Drawing can't load svg or webp; WPF's BitmapDecoder could do webp where the codec exists, but is untested here.
export const winCantCopy = (src) => /\.(svg|webp)$/i.test(src);
export const CANT_COPY = "svg and webp can't be copied; use Save";
export const psCopy = (file) => `Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $i = [System.Drawing.Image]::FromFile(${psq(file)}); [System.Windows.Forms.Clipboard]::SetImage($i); $i.Dispose()`;
export const psSave = (pairs) => `$ErrorActionPreference = 'Stop'; $d = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path; New-Item -ItemType Directory -Force $d | Out-Null; $src = @(${pairs.map(([s]) => psq(s)).join(", ")}); $names = @(${pairs.map(([, n]) => psq(n)).join(", ")}); for ($k = 0; $k -lt $src.Count; $k++) { $n = $names[$k]; $b = [IO.Path]::GetFileNameWithoutExtension($n); $e = [IO.Path]::GetExtension($n); $t = Join-Path $d $n; $i = 1; while (Test-Path -LiteralPath $t) { $t = Join-Path $d ($b + '-' + $i + $e); $i++ }; Copy-Item -LiteralPath $src[$k] -Destination $t; $t }`;

// Every copy gets a fresh name (the stamp): the app caches a picture by path, so an overwrite in place
// would keep showing the old one. The extension stays so the image loader knows the format.
export function cacheName(machine, path, stamp) {
  const ext = path.includes(".") ? path.split(".").pop().toLowerCase() : "img";
  return `${hash(fileKey(machine, path))}-${stamp}.${ext}`;
}

// A history belongs to one terminal; ids repeat across machines.
export const termKey = (source) => `${source.machine ?? ""}:${source.terminal}`;

// The file name first, so a long path is cut at its folders.
export function title(label) {
  const name = label.slice(label.lastIndexOf("/") + 1);
  return name === label ? label : `${name}  —  ${label.slice(0, -name.length)}`;
}

// Adds a picture to the end. One list holds every terminal's pictures: `keep` per terminal, KEEP_ALL in all
// (ended terminals are never pruned otherwise). An earlier copy and anything past a limit come back as dropped.
export function remember(history, entry, keep = KEEP) {
  const same = (h) => h.term === entry.term;
  const dropped = history.filter((h) => same(h) && h.key === entry.key);
  const next = history.filter((h) => !dropped.includes(h));
  next.push(entry);
  let over = next.filter(same).length - keep;
  for (let i = 0; over > 0; i++) if (same(next[i])) { dropped.push(...next.splice(i--, 1)); over--; }
  dropped.push(...next.splice(0, Math.max(0, next.length - KEEP_ALL)));
  return { history: next, dropped };
}

// The panel's list file (claude-mods image-view writes ~/.cache/claude-image-view/<session>.list, one path a line, oldest
// first): its pictures, or none unless it names the clicked one.
export function parseList(text, clicked) {
  const paths = String(text).split("\n").filter((p) => p.startsWith("/") && /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(p));
  const kept = paths.slice(-KEEP);
  return kept.includes(clicked) ? kept : [];
}

// remember, then the terminal's pictures in the list's order; ones the list doesn't name go first, so they drop first.
export function arrange(history, entry, keys) {
  const next = remember(history, entry).history;
  const mine = next.filter((h) => h.term === entry.term).sort((a, b) => keys.indexOf(a.key) - keys.indexOf(b.key));
  return [...next.filter((h) => h.term !== entry.term), ...mine];
}

// Copies the queued pictures one by one, newest first, into the history. The queue is read again before each copy,
// so a newer click replaces it and the loop follows. A copy that fails is skipped.
export async function drain({ queue, setQueue, history, setHistory, fetch }) {
  for (let q; (q = queue())?.todo.length;) {
    const todo = q.todo.slice(0, -1), path = q.todo[todo.length];
    setQueue({ ...q, todo });
    const got = await fetch(q.machine, path);
    if (got.src) setHistory(arrange(history(), { key: fileKey(q.machine, path), term: q.term, ...got }, q.keys));
  }
}

// Drops the pictures in srcs. When the shown one goes, the one before it in its terminal shows, else the next.
export function remove(history, srcs, shown) {
  const next = history.filter((h) => !srcs.has(h.src));
  if (!srcs.has(shown)) return { history: next, src: shown };
  const at = history.findIndex((h) => h.src === shown);
  const left = (h) => h.term === history[at]?.term && !srcs.has(h.src);
  return { history: next, src: (history.slice(0, at).reverse().find(left) ?? history.slice(at).find(left))?.src ?? null };
}

// A fresh copy takes its entry's place.
export const swap = (history, old, fresh) => history.map((h) => {
  if (h.src !== old) return h;
  const { w, h: height, ...kept } = h;
  return { ...kept, ...fresh };
});

// fileKey backwards; machine names have no colon.
export const fromKey = (key) => ({ machine: key.slice(0, key.indexOf(":")), path: key.slice(key.indexOf(":") + 1) });

// Compare pairs picture i with the picked one (left) when there is a pick, else with the one before it,
// or with the next one when it is the first; then older on the left.
export function comparePair(history, i, pick) {
  const picked = pick && pick !== history[i]?.src ? history.find((h) => h.src === pick) : null;
  if (i >= 0 && history[i] && picked) return { left: picked, right: history[i] };
  const j = i > 0 ? i - 1 : i + 1;
  const other = history[j];
  if (i < 0 || !history[i] || !other) return null;
  return j < i ? { left: other, right: history[i] } : { left: history[i], right: other };
}

// A view is { scale, x, y }: the picture box is box * scale, placed at (x, y) in the viewport.
export const FIT = Object.freeze({ scale: MIN_SCALE, x: 0, y: 0 });

// The scaled box never leaves a gap at the viewport's edge; one smaller than the viewport (1:1) sits centred.
export function clamp(view, box) {
  const at = (side, v) => (view.scale < 1 ? (side - side * view.scale) / 2 : Math.min(0, Math.max(side - side * view.scale, v)));
  return { scale: view.scale, x: at(box.width, view.x), y: at(box.height, view.y) };
}

// The picture is drawn contained in the box times the scale; this scale makes its pixels window pixels.
export function oneToOne(box, size, zoom) {
  const scale = Math.min(MAX_SCALE, Math.max(size.w / box.width, size.h / box.height) / zoom);
  return clamp({ scale, x: (box.width - box.width * scale) / 2, y: (box.height - box.height * scale) / 2 }, box);
}

// Scales by `factor` keeping the viewport point (px, py) still.
export function zoomAt(view, factor, px, py, box) {
  // Below fit only after 1:1 of a small picture; there it may shrink further.
  const floor = view.scale < MIN_SCALE ? MIN_SCALE / MAX_SCALE : MIN_SCALE;
  const scale = Math.min(MAX_SCALE, Math.max(floor, view.scale * factor));
  if (scale === MIN_SCALE) return { ...FIT };
  const k = scale / view.scale;
  return clamp({ scale, x: px - (px - view.x) * k, y: py - (py - view.y) * k }, box);
}

export function pan(view, dx, dy, box) {
  return clamp({ scale: view.scale, x: view.x + dx, y: view.y + dy }, box);
}
