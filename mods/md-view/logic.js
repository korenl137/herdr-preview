// Pure helpers for md-view; tests/md-view.test.mjs covers them. No imports, so the mod needs no other mod.

// The window's sizes, small to large; w steps through them. The middle one is the first size and mod.json's.
// Copied from image-view's steps, so this mod installs alone.
export const SIZES = Object.freeze([[640, 480], [820, 620], [1120, 840]]);
export const DEFAULT_SIZE = 1;
export const sizeIndex = (s) => (Number.isInteger(s) && s >= 0 && s < SIZES.length ? s : DEFAULT_SIZE);

// One window, under one key: it remembers where it was dropped, and opening it again replaces it in place.
export function windowSpec(s) {
  const [width, height] = SIZES[sizeIndex(s)];
  return { mod: "md-view", kind: "window", key: "md-view", width, height };
}

// Same as mod.json's link rule, which can't import it.
export const MARKDOWN = /\.(md|markdown)$/i;

// The clicked file as an absolute or "~" path on the terminal's machine, or null. Remote clicks have no link.path.
// A copy of image-view's resolvePath, so this mod installs alone.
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

// A copy of image-view's expandHome, so this mod installs alone.
// A "~" path under the home its machine reported, or null when that report is not an absolute path.
export function expandHome(path, home) {
  if (path !== "~" && !path.startsWith("~/")) return path;
  const h = home.trim();
  if (!h.startsWith("/")) return null;
  return (h.replace(/\/+$/, "") + path.slice(1)) || "/";
}

// The source as one fenced code block, so the same TextView shows it unrendered. The fence is longer than
// any backtick run inside, so no line of the file can close it.
export function asSource(text) {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((r) => r.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}\n${text}${text.endsWith("\n") ? "" : "\n"}${fence}\n`;
}
