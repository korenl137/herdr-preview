import { exec, openOverlay, setShared, shared } from "herdr";
import { expandHome, resolvePath, windowSpec } from "./logic.js";

// A clicked "~" path under the home of the terminal's machine, which only that machine knows; null when it can't be asked.
// A copy of image-view's withHome, so this mod installs alone.
async function withHome(machine, path) {
  if (path !== "~" && !path.startsWith("~/")) return path;
  const r = await exec("sh", ["-c",
    'if [ -n "$1" ]; then hc exec --on "$1" sh -c \'printf %s "$HOME"\'; else printf %s "$HOME"; fi',
    "sh", machine ?? ""], { timeout: 4000 }).catch(() => null);
  return r?.code === 0 ? expandHome(path, r.stdout) : null;
}

// Opens a clicked Markdown file rendered, in md-view's window, from any terminal, local or on another machine.
// The window shows the last one clicked; its Tab button moves a file to a tab of its own.
export async function handleLink({ link, source }) {
  const path = await withHome(source.machine, resolvePath(link, source.cwd) ?? "");
  if (!path) return "pass";
  setShared("md-view.doc", { file: path, on: source.machine ?? null });
  openOverlay(windowSpec(shared("md-view.size")));
  return "handled";
}
