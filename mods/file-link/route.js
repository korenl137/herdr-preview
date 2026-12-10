// Which installed viewer opens a clicked file; tests/route.test.mjs covers it.
// Same list as mod.json's link rule, which can't import it.
export const SHEETS = /\.(csv|tsv|xlsx|xlsm)$/i;
export const TEXT = /\.(md|markdown|txt|log|json|jsonc|ya?ml|toml|ini|cfg|conf|xml|html?|css|s[ac]ss|m?[jt]sx?|cjs|py|rs|go|java|kt|c|h|cc|cpp|hpp|cs|rb|php|sh|bash|zsh|fish|ps1|lua|sql|r|jl|tex|bib|diff|patch)$/i;

// The clicked file as an absolute path on the terminal's machine, or null. Remote clicks have no link.path.
// A copy of image-view's resolvePath, so either mod installs alone.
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

// With WSL, appHome() is a Windows path while exec runs in the distro: C:\x becomes /mnt/c/x.
// A copy of image-view's shellPath, so either mod installs alone.
export function shellPath(p) {
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(p);
  return m ? `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, "/")}` : p;
}

// The viewers that can open a clicked file, preferred first; link.js takes the first installed one.
// Whether the layout's link_handlers list md-view, so a passed click reaches md-view's own handler.
export const handlesMarkdown = (layout) => Array.isArray(layout?.link_handlers) && layout.link_handlers.includes("md-view");

// sheet-viewer and file-browser are Herdr Islands mods, md-view is this repository's; all take { file, on } props.
// md-view comes first for Markdown: link.js passes the click on to its window, or opens it in a tab when the layout
// doesn't list md-view's handler.
export function viewersFor(path) {
  if (SHEETS.test(path)) return ["sheet-viewer"];
  if (/\.(md|markdown)$/i.test(path)) return ["md-view", "file-browser"];
  if (TEXT.test(path)) return ["file-browser"];
  return [];
}
