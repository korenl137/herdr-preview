import { exec, notify, settings, window } from "herdr";
import { unwrap, opener } from "./unwrap.js";

// Opens the zotero, obsidian or vscode address that the Claude mod link-it wrapped as an https link.
// Without this the app hands the wrapped link to the browser, which finds no such site.
// A refused link is "handled" too, for the same reason.
export async function handleLink({ link }) {
  const address = unwrap(link.raw);
  if (!address) {
    notify({ title: "link-it-open: link refused", body: String(link.raw).slice(0, 200), level: "warning" });
    return "handled";
  }
  const [command, args] = opener(window()?.platform, settings().wsl, address);
  const r = await exec(command, args, { timeout: 10000 }).catch((e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }));
  if (r.code !== 0) notify({ title: "link-it-open: can't open the link", body: (address + "\n" + (r.stderr || r.stdout).trim()).slice(0, 300), level: "error" });
  return "handled";
}
