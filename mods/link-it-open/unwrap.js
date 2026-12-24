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

// The program that opens an address on the machine of the app window, as [command, args]. Never a shell:
// an obsidian address carries "&", which cmd would split on.
// Windows with WSL runs a mod's programs inside the distro, so the Windows opener is called by its full path.
export function opener(platform, wsl, address) {
  if (platform === "windows") return [wsl ? "/mnt/c/Windows/System32/rundll32.exe" : "rundll32", ["url.dll,FileProtocolHandler", address]];
  if (platform === "macos") return ["open", [address]];
  return ["xdg-open", [address]];
}
