// Which installed viewer opens a clicked file; tests/route.test.mjs covers it.
// Same list as mod.json's link rule, which can't import it.
export const SHEETS = /\.(csv|tsv|xlsx|xlsm)$/i;
export const TEXT = /\.(md|markdown|txt|log|json|jsonc|ya?ml|toml|ini|cfg|conf|xml|html?|css|s[ac]ss|m?[jt]sx?|cjs|py|rs|go|java|kt|c|h|cc|cpp|hpp|cs|rb|php|sh|bash|zsh|fish|ps1|lua|sql|r|jl|tex|bib|diff|patch)$/i;

// The clicked file as an absolute or "~" path on the terminal's machine, or null. Remote clicks have no link.path.
// A copy of image-view's resolvePath, so either mod installs alone.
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

// A copy of image-view's expandHome, so either mod installs alone.
// A "~" path under the home its machine reported, or null when that report is not an absolute path.
export function expandHome(path, home) {
  if (path !== "~" && !path.startsWith("~/")) return path;
  const h = home.trim();
  if (!h.startsWith("/")) return null;
  return (h.replace(/\/+$/, "") + path.slice(1)) || "/";
}

// With WSL, appHome() is a Windows path while exec runs in the distro: C:\x becomes /mnt/c/x.
// A copy of image-view's shellPath, so either mod installs alone.
export function shellPath(p) {
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(p);
  return m ? `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, "/")}` : p;
}

// The viewers that can open a clicked file, preferred first; link.js takes the first installed one.
// sheet-viewer and file-browser are Herdr Islands mods, md-view is this repository's; all take { file, on } props.
// md-view comes first for Markdown: link.js passes the click on to md-view's own handler, which opens its window.
export function viewersFor(path) {
  if (SHEETS.test(path)) return ["sheet-viewer"];
  if (/\.(md|markdown)$/i.test(path)) return ["md-view", "file-browser"];
  if (TEXT.test(path)) return ["file-browser"];
  return [];
}
