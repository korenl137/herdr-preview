import { openOverlay, setShared, shared } from "herdr";
import { resolvePath, windowSpec } from "./logic.js";

// Opens a clicked Markdown file rendered, in md-view's window, from any terminal, local or on another machine.
// The window shows the last one clicked; its Tab button moves a file to a tab of its own.
export async function handleLink({ link, source }) {
  const path = resolvePath(link, source.cwd);
  if (!path) return "pass";
  setShared("md-view.doc", { file: path, on: source.machine ?? null });
  openOverlay(windowSpec(shared("md-view.size")));
  return "handled";
}
