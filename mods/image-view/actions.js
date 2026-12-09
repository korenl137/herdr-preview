import { exec, appHome, notify } from "herdr";
import { shellPath, psCopy, psSave, winCantCopy, CANT_COPY } from "./logic.js";
import { native } from "./env.js";

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml" };
const baseName = (label) => label.split("/").pop();
// exec rejects when a program can't start; report that like a failed run.
const run = (cmd, args) => exec(cmd, args).catch((e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }));
const fail = (title, r) => notify({ title, body: (r.stderr || r.stdout).trim().slice(0, 300), level: "error" });

// Under WSL the app runs on Windows, so pictures and Downloads go through Windows PowerShell;
// WSLENV=.../p hands it the file as a Windows path.
const PS = "/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe";

// The app's clipboard API takes text only, so a picture goes through the desktop's clipboard tool.
// shortcut: Linux (wl-copy, xclip) and WSL (PowerShell, which can't load svg or webp: Copy says so, Save works); add pbcopy for macOS.
// Windows without WSL calls powershell directly.
export async function copyImage(entry) {
  if (native()) {
    if (winCantCopy(entry.src)) return notify({ title: "image-view: " + CANT_COPY, body: baseName(entry.label), level: "warning" });
    const r = await run("powershell", ["-NoProfile", "-NonInteractive", "-STA", "-Command", psCopy(`${appHome()}/${entry.src}`)]);
    if (r.code !== 0) return fail("image-view: copy failed", r);
    return notify({ title: "Picture copied", body: baseName(entry.label), level: "success", timeout: 2500 });
  }
  const mime = MIME[entry.src.split(".").pop().toLowerCase()] ?? "image/png";
  const r = await run("sh", ["-c",
    'if [ -x "$3" ]; then case "$1" in *.[sS][vV][gG]|*.[wW][eE][bB][pP]) exit 3;; esac; IV_FILE="$1" WSLENV=IV_FILE/p "$3" -NoProfile -STA -Command \'Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $i = [System.Drawing.Image]::FromFile($env:IV_FILE); [System.Windows.Forms.Clipboard]::SetImage($i); $i.Dispose()\'; elif command -v wl-copy >/dev/null; then wl-copy --type "$2" < "$1"; elif command -v xclip >/dev/null; then xclip -selection clipboard -t "$2" -i "$1"; else echo "no wl-copy, xclip or powershell.exe" >&2; exit 1; fi',
    "sh", `${shellPath(appHome())}/${entry.src}`, mime, PS]);
  if (r.code === 3) return notify({ title: "image-view: " + CANT_COPY, body: baseName(entry.label), level: "warning" });
  if (r.code !== 0) return fail("image-view: copy failed", r);
  notify({ title: "Picture copied", body: baseName(entry.label), level: "success", timeout: 2500 });
}

// Saves copies under their original names in the Downloads folder of the machine running the app,
// adding -1, -2 … instead of overwriting.
export async function save(entries) {
  if (native()) {
    const r = await run("powershell", ["-NoProfile", "-NonInteractive", "-Command", psSave(entries.map((e) => [`${appHome()}/${e.src}`, baseName(e.label)]))]);
    if (r.code !== 0) return fail("image-view: save failed", r);
    const saved = r.stdout.trim().split(/\r?\n/);
    return notify({ title: `Saved ${saved.length} picture${saved.length > 1 ? "s" : ""}`, body: saved.join("\n").slice(0, 300), level: "success", timeout: 4000 });
  }
  const args = entries.flatMap((e) => [`${shellPath(appHome())}/${e.src}`, baseName(e.label)]);
  const r = await run("sh", ["-c",
    'p=$1; shift; if [ -x "$p" ]; then d=$(wslpath -u "$("$p" -NoProfile -Command "(New-Object -ComObject Shell.Application).NameSpace(\\"shell:Downloads\\").Self.Path" | tr -d "\\r")"); else d=$(xdg-user-dir DOWNLOAD 2>/dev/null); { [ -n "$d" ] && [ "$d" != "$HOME" ]; } || d="$HOME/Downloads"; fi; mkdir -p "$d" || exit 1; while [ $# -gt 1 ]; do s=$1; n=$2; shift 2; b=${n%.*}; e=${n##*.}; t="$d/$n"; i=1; while [ -e "$t" ]; do t="$d/$b-$i.$e"; i=$((i+1)); done; cp "$s" "$t" || exit 1; echo "$t"; done',
    "sh", PS, ...args]);
  if (r.code !== 0) return fail("image-view: save failed", r);
  const saved = r.stdout.trim().split("\n");
  notify({ title: `Saved ${saved.length} picture${saved.length > 1 ? "s" : ""}`, body: saved.join("\n").slice(0, 300), level: "success", timeout: 4000 });
}
