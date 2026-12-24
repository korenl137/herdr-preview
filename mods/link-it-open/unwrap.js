// What a wrapped link may open, and with which program; tests/link-it-open.test.mjs covers both.
// The same allow list as link-it's own click handler (claude-mods, link-it/herdr-plugin/client/link-it-click.py):
// a reply can carry text from the web or a file, and a click hands the address to the operating system.
export const ALLOWED = /^(zotero|obsidian|vscode):\/\/[\x21-\x7e]{1,2000}$/;

// The real address inside https://link-it.invalid/open?u=<address>, or null when it is not exactly that form
// or the address is not allowed. Checked raw first: a space or control character anywhere refuses the link.
export function unwrap(raw) {
  if (typeof raw !== "string" || !/^[\x21-\x7e]+$/.test(raw)) return null;
  const m = /^https:\/\/link-it\.invalid\/open\?u=([^&#]*)$/.exec(raw);
  if (!m) return null;
  let address;
  try { address = decodeURIComponent(m[1]); } catch { return null; }
  return ALLOWED.test(address) ? address : null;
}

// The program that opens an address on the machine of the app window, as [command, args]. The address is always
// one argument and never part of a command line a shell reads: an obsidian address carries "&".
// Windows with WSL runs a mod's programs inside the distro, so the Windows opener is called by its full path;
// a double quote would end the argument on the Windows command line, so it goes as %22.
// Linux: xdg-open can stay in the foreground until the app it started exits, so it is detached (as link-it's
// click handler does) and its exit code is not seen.
export function opener(platform, wsl, address) {
  if (platform === "windows") return [wsl ? "/mnt/c/Windows/System32/rundll32.exe" : "rundll32", ["url.dll,FileProtocolHandler", address.replaceAll('"', "%22")]];
  if (platform === "macos") return ["open", [address]];
  return ["sh", ["-c", 'setsid -f xdg-open "$1" >/dev/null 2>&1', "sh", address]];
}

// The whole click: "handled" also for a refused link and a failed open, because "pass" would hand the wrapped
// link to the browser, which finds no such site. The app's functions come in as arguments so a test can stand in.
export async function openWrapped(raw, { platform, wsl, exec, notify }) {
  const address = unwrap(raw);
  if (!address) {
    notify({ title: "link-it-open: link refused", body: String(raw).slice(0, 200), level: "warning" });
    return "handled";
  }
  const [command, args] = opener(platform, wsl, address);
  const r = await exec(command, args, { timeout: 10000 }).catch((e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }));
  if (r.code !== 0) notify({ title: "link-it-open: can't open the link", body: (address + "\n" + (r.stderr || r.stdout).trim()).slice(0, 300), level: "error" });
  return "handled";
}
