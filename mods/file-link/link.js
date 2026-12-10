import { appHome, run, settings, exec, notify } from "herdr";
import * as herdr from "herdr";
import * as fs from "fs/promises";
import { viewersFor, handlesMarkdown, resolvePath, shellPath } from "./route.js";

// No other link handler reads layout(), so it is reached through the namespace: if a link handler lacks it,
// the click opens md-view's tab instead of the whole module failing to load.
function currentLayout() {
  try { return herdr.layout?.() ?? null; } catch { return null; }
}

// Opens a clicked text, code or table file in the viewer already installed for it, local or remote.
// Herdr has no opener for a file in a remote terminal, so without this the click does nothing there.
// Local terminals keep the app's usual opener, except on Windows with WSL, where that opener
// leaves Herdr for a Windows app.
export async function handleLink({ link, source }) {
  if (!source.machine && !settings().wsl) return "pass";
  const path = resolvePath(link, source.cwd);
  let mod = null;
  for (const m of path ? viewersFor(path) : []) {
    if (await fs.exists(`${appHome()}/mods/${m}/main.js`).catch(() => false)) { mod = m; break; }
  }
  // No viewer installed passes the click on, so the app's own opener still gets local files. md-view
  // gets it the same way when the layout lists its handler, which opens the file in its window; otherwise
  // nothing would, so it opens in md-view's tab below.
  if (!mod || (mod === "md-view" && handlesMarkdown(currentLayout()))) return "pass";
  const name = path.split("/").pop();
  let file = path;
  if (!source.machine && mod === "sheet-viewer") {
    // Under WSL, sheet-viewer can read a local file only in the Windows home (its copy fallback calls
    // powershell, which mods can't run from the distro), so it gets a copy in the app home.
    // shortcut: copies older than a day are cleared on the next table click, so a tab reopened after that
    // shows an error; click the file again.
    const copy = `${Date.now().toString(36)}-${name}`;
    const r = await exec("sh", ["-c", 'mkdir -p "$1" && find "$1" -type f -mmin +1440 -delete && cp "$2" "$1/$3"',
      "sh", `${shellPath(appHome())}/mods/file-link/.cache`, path, copy]).catch((e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }));
    if (r.code !== 0) {
      notify({ title: "file-link: can't copy the table", body: `${path}\n${(r.stderr || r.stdout).trim()}`.slice(0, 400), level: "error" });
      return "handled";
    }
    file = `${appHome()}/mods/file-link/.cache/${copy}`;
  }
  // shortcut: a second click opens a second tab; file-browser's own panel goes back to the open tab instead.
  run("tab.new", { name, mod, props: { file, on: source.machine ?? null } });
  return "handled";
}
