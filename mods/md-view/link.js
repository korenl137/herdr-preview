import { run } from "herdr";
import { resolvePath } from "./logic.js";

// Opens a clicked Markdown file rendered, in a tab, from any terminal, local or on another machine.
export async function handleLink({ link, source }) {
  const path = resolvePath(link, source.cwd);
  if (!path) return "pass";
  run("tab.new", { name: path.split("/").pop(), mod: "md-view", props: { file: path, on: source.machine ?? null } });
  return "handled";
}
