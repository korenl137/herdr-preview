import { exec, appHome, notify } from "herdr";

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml" };
const baseName = (label) => label.split("/").pop();
const fail = (title, r) => notify({ title, body: (r.stderr || r.stdout).trim().slice(0, 300), level: "error" });

// The app's clipboard API takes text only, so a picture goes through the desktop's clipboard tool.
// shortcut: Linux only (wl-copy, else xclip); add pbcopy/PowerShell when the app runs on macOS or Windows.
export async function copyImage(entry) {
  const mime = MIME[entry.src.split(".").pop().toLowerCase()] ?? "image/png";
  const r = await exec("sh", ["-c",
    'if command -v wl-copy >/dev/null; then wl-copy --type "$2" < "$1"; elif command -v xclip >/dev/null; then xclip -selection clipboard -t "$2" -i "$1"; else echo "no wl-copy or xclip" >&2; exit 1; fi',
    "sh", `${appHome()}/${entry.src}`, mime]);
  if (r.code !== 0) return fail("image-view: copy failed", r);
  notify({ title: "Picture copied", body: baseName(entry.label), level: "success", timeout: 2500 });
}

// Saves copies under their original names in the Downloads folder of the machine running the app,
// adding -1, -2 … instead of overwriting.
export async function save(entries) {
  const args = entries.flatMap((e) => [`${appHome()}/${e.src}`, baseName(e.label)]);
  const r = await exec("sh", ["-c",
    'd=$(xdg-user-dir DOWNLOAD 2>/dev/null); { [ -n "$d" ] && [ "$d" != "$HOME" ]; } || d="$HOME/Downloads"; mkdir -p "$d" || exit 1; while [ $# -gt 1 ]; do s=$1; n=$2; shift 2; b=${n%.*}; e=${n##*.}; t="$d/$n"; i=1; while [ -e "$t" ]; do t="$d/$b-$i.$e"; i=$((i+1)); done; cp "$s" "$t" || exit 1; echo "$t"; done',
    "sh", ...args]);
  if (r.code !== 0) return fail("image-view: save failed", r);
  const saved = r.stdout.trim().split("\n");
  notify({ title: `Saved ${saved.length} picture${saved.length > 1 ? "s" : ""}`, body: saved.join("\n").slice(0, 300), level: "success", timeout: 4000 });
}
