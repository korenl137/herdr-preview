import { appHome, run } from "herdr";
import * as fs from "fs/promises";
import { viewerFor, resolvePath } from "./route.js";

// Opens a clicked text, code or table file in the viewer already installed for it, local or remote.
// Herdr has no opener for a file in a remote terminal, so without this the click does nothing there.
// Local terminals keep the app's usual opener.
export async function handleLink({ link, source }) {
  if (!source.machine) return "pass";
  const path = resolvePath(link, source.cwd);
  const mod = path && viewerFor(path);
  if (!mod) return "pass";
  // A missing viewer passes the click on, so the app's own opener still gets local files.
  if (!(await fs.exists(`${appHome()}/mods/${mod}/main.js`).catch(() => false))) return "pass";
  // shortcut: a second click opens a second tab; file-browser's own panel goes back to the open tab instead.
  run("tab.new", { name: path.split("/").pop(), mod, props: { file: path, on: source.machine ?? null } });
  return "handled";
}
