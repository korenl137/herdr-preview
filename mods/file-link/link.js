import { appHome, run, settings, exec, notify } from "herdr";
import * as fs from "fs/promises";
import { viewersFor, resolvePath, shellPath, expandHome } from "./route.js";

// A clicked "~" path under the home of the terminal's machine, which only that machine knows; null when it can't be asked.
// A copy of image-view's withHome, so this mod installs alone.
async function withHome(machine, path) {
  if (path !== "~" && !path.startsWith("~/")) return path;
  const r = await exec("sh", ["-c",
    'if [ -n "$1" ]; then hc exec --on "$1" sh -c \'printf %s "$HOME"\'; else printf %s "$HOME"; fi',
    "sh", machine ?? ""], { timeout: 4000 }).catch(() => null);
  return r?.code === 0 ? expandHome(path, r.stdout) : null;
}

// Opens a clicked text, code or table file in the viewer already installed for it, local or remote.
// Herdr has no opener for a file in a remote terminal, so without this the click does nothing there.
// Local terminals keep the app's usual opener, except on Windows with WSL, where that opener
// leaves Herdr for a Windows app.
export async function handleLink({ link, source }) {
  if (!source.machine && !settings().wsl) return "pass";
  const path = await withHome(source.machine, resolvePath(link, source.cwd) ?? "");
  let mod = null;
  for (const m of path ? viewersFor(path) : []) {
    if (await fs.exists(`${appHome()}/mods/${m}/main.js`).catch(() => false)) { mod = m; break; }
  }
  // No viewer installed passes the click on, so the app's own opener still gets local files. md-view
  // gets it the same way: its own link handler opens the file in its window. Checking layout() for that
  // handler first didn't work: from a link handler it never reported md-view, so every click opened a tab.
  if (!mod || mod === "md-view") return "pass";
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
