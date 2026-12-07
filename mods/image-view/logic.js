// Pure helpers for the view and the link handler; tests/logic.test.mjs covers them.

export const MIN_SCALE = 1, MAX_SCALE = 16, KEEP = 20;

// FNV-1a, so the same file always gets the same cache name.
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

// The clicked file as an absolute path on the terminal's machine, or null when it can't be placed.
// Remote clicks have no link.path, only the raw text or the file: URI.
export function resolvePath(link, cwd) {
  let path = link.path ?? link.raw ?? "";
  // A remote click keeps its :line or #L suffix in raw; link.line carries it apart.
  if (!link.path && link.line) path = path.replace(/(:\d+(-\d+)?(:\d+)?|#L\d+(-L?\d+)?)$/, "");
  if (path.startsWith("file://")) {
    try { path = decodeURIComponent(path.replace(/^file:\/\/[^/]*/, "")); } catch { return null; }
  }
  if (path.startsWith("/")) return path;
  if (!cwd || !path) return null;
  return `${cwd.replace(/\/$/, "")}/${path}`;
}

// Which file a click means, across clicks.
export const fileKey = (machine, path) => `${machine ?? ""}:${path}`;

// With WSL, appHome() is a Windows path while exec runs in the distro: C:\x becomes /mnt/c/x.
// shortcut: assumes WSL's default /mnt automount root; ask `wslpath -u` if that ever changes.
export function shellPath(p) {
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(p);
  return m ? `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, "/")}` : p;
}

// Every copy gets a fresh name (the stamp): the app caches a picture by path, so an overwrite in place
// would keep showing the old one. The extension stays so the image loader knows the format.
export function cacheName(machine, path, stamp) {
  const ext = path.includes(".") ? path.split(".").pop().toLowerCase() : "img";
  return `${hash(fileKey(machine, path))}-${stamp}.${ext}`;
}

// Adds a picture to the end; an earlier copy of the same file and anything past `keep` come back as dropped.
export function remember(history, entry, keep = KEEP) {
  const dropped = history.filter((h) => h.key === entry.key);
  const next = history.filter((h) => h.key !== entry.key);
  next.push(entry);
  dropped.push(...next.splice(0, Math.max(0, next.length - keep)));
  return { history: next, dropped };
}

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

// The scaled box never leaves a gap at the viewport's edge.
export function clamp(view, box) {
  return {
    scale: view.scale,
    x: Math.min(0, Math.max(box.width - box.width * view.scale, view.x)),
    y: Math.min(0, Math.max(box.height - box.height * view.scale, view.y)),
  };
}

// Scales by `factor` keeping the viewport point (px, py) still.
export function zoomAt(view, factor, px, py, box) {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
  if (scale === MIN_SCALE) return { ...FIT };
  const k = scale / view.scale;
  return clamp({ scale, x: px - (px - view.x) * k, y: py - (py - view.y) * k }, box);
}

export function pan(view, dx, dy, box) {
  return clamp({ scale: view.scale, x: view.x + dx, y: view.y + dy }, box);
}
