// Pure helpers for md-view; tests/md-view.test.mjs covers them. No imports, so the mod needs no other mod.

// Same as mod.json's link rule, which can't import it.
export const MARKDOWN = /\.(md|markdown)$/i;

// The clicked file as an absolute path on the terminal's machine, or null. Remote clicks have no link.path.
// A copy of image-view's resolvePath, so this mod installs alone.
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

// The source as one fenced code block, so the same TextView shows it unrendered. The fence is longer than
// any backtick run inside, so no line of the file can close it.
export function asSource(text) {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((r) => r.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}\n${text}${text.endsWith("\n") ? "" : "\n"}${fence}\n`;
}
