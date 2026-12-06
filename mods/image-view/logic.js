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
  if (path.startsWith("file://")) path = decodeURIComponent(path.replace(/^file:\/\/[^/]*/, ""));
  if (path.startsWith("/")) return path;
  if (!cwd || !path) return null;
  return `${cwd.replace(/\/$/, "")}/${path}`;
}

// Same machine and path give the same name; the extension stays so the image loader knows the format.
export function cacheName(machine, path) {
  const ext = path.includes(".") ? path.split(".").pop().toLowerCase() : "img";
  return `${hash(`${machine ?? ""}:${path}`)}.${ext}`;
}

// Adds a picture to the end (a repeat moves there) and returns what fell off past `keep`.
export function remember(history, entry, keep = KEEP) {
  const next = history.filter((h) => h.src !== entry.src);
  next.push(entry);
  const dropped = next.splice(0, Math.max(0, next.length - keep));
  return { history: next, dropped };
}

// Compare pairs picture i with the one before it, or with the next one when it is the first; older on the left.
export function comparePair(history, i) {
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
