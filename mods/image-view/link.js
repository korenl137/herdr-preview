import { exec, appHome, setShared, shared, openOverlay, notify, checking } from "herdr";
import { windowSpec, resolvePath, expandHome, cacheName, fileKey, remember, shellPath, shellsFor, runWith, termKey, parseList, arrange } from "./logic.js";
import { native } from "./env.js";

// exec rejects when a program can't start or times out; report that like a failed run.
const run = (cmd, args, opts) => exec(cmd, args, opts).catch((e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }));

// Hidden folder: a visible file saved in the mod folder reloads the mod, and herdr-mod-manager
// would count it as a local edit.
// Windows without WSL runs the copy through Git for Windows' sh (see shellsFor).
const cacheDir = () => `${shellPath(appHome(), native())}/mods/image-view/.cache`;

// Prints the newest panel list on that machine that names the clicked picture.
const FIND_LIST = 'd="$HOME/.cache/claude-image-view"; ls -t "$d" 2>/dev/null | while IFS= read -r f; do if grep -qxF -- "$1" "$d/$f"; then cat "$d/$f"; break; fi; done';

async function panelList(machine, path) {
  const r = await runWith(shellsFor(native()), run, ["-c",
    'export MSYS_NO_PATHCONV=1; if [ -n "$1" ]; then hc exec --on "$1" sh -c "$3" sh "$2"; else sh -c "$3" sh "$2"; fi',
    "sh", machine, path, FIND_LIST], { timeout: 8000 });
  return r.code === 0 ? parseList(r.stdout, path) : [];
}

// Copies a picture into the app home (image() reads only there): { src, label, w, h }, or { src: null } after saying why.
// w and h are for 1:1 and are left out without ffprobe.
// shortcut: a JPEG rotated by EXIF reports its stored sides; read the orientation if that matters.
export async function fetchPicture(machine, path, quiet = false) {
  const name = cacheName(machine, path, Date.now().toString(36));
  const label = machine ? `${machine}:${path}` : path;
  if (machine && !quiet) notify({ title: `image-view: fetching from ${machine}…`, body: path, timeout: 2500 });
  // Pictures are binary: hc file read refuses them (not_text), hc exec cat passes them byte for byte.
  // MSYS_NO_PATHCONV: Git's sh would otherwise rewrite the remote /path handed to hc.exe into a Windows one.
  const r = await runWith(shellsFor(native()), run, ["-c",
    'export MSYS_NO_PATHCONV=1; set -e; mkdir -p "$3"; t=$(mktemp); trap \'rm -f "$t"\' EXIT; if [ -n "$1" ]; then hc exec --on "$1" cat "$2" > "$t"; else cat "$2" > "$t"; fi; mv "$t" "$3/$4"; ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$3/$4" 2>/dev/null || true',
    "sh", machine, path, cacheDir(), name], { timeout: 25000 });
  if (r.code !== 0) {
    if (!quiet) notify({ title: "image-view: can't fetch the picture", body: `${label}\n${r.stderr.trim() || r.stdout.trim()}`.slice(0, 400), level: "error" });
    return { src: null };
  }
  const [w, h] = r.stdout.trim().split(",").map(Number);
  return { src: `mods/image-view/.cache/${name}`, label, ...(w > 0 && h > 0 ? { w, h } : {}) };
}

// A clicked "~" path under the home of the terminal's machine, which only that machine knows; null when it can't be asked.
async function withHome(machine, path) {
  if (path !== "~" && !path.startsWith("~/")) return path;
  const r = await runWith(shellsFor(native()), run, ["-c",
    'export MSYS_NO_PATHCONV=1; if [ -n "$1" ]; then hc exec --on "$1" sh -c \'printf %s "$HOME"\'; else printf %s "$HOME"; fi',
    // 4 s: with fetchPicture's 25 s it stays inside the handler's 30 s.
    "sh", machine], { timeout: 4000 });
  return r.code === 0 ? expandHome(path, r.stdout) : null;
}

// Shows a clicked picture.
export async function handleLink(click) {
  if (checking()) return "pass";
  const { link, source } = click;
  const machine = source.machine ?? "";
  const path = await withHome(machine, resolvePath(link, source.cwd) ?? "");
  if (!path) return "pass";
  // Looked up beside the copy: one after the other could pass the handler's 30 s.
  const listing = panelList(machine, path);
  const got = await fetchPicture(machine, path);
  const { src } = got;
  if (!src) return "handled";

  // Read after the copy, so a click that finished meanwhile keeps its entry. Entries without a term come
  // from an older version, which mixed all terminals; they are dropped.
  const before = shared("image-view.history")?.filter((h) => h.term) ?? [];
  const term = termKey(source);
  const { history } = remember(before, { key: fileKey(machine, path), term, ...got });
  setShared("image-view.history", history);
  setShared("image-view.src", src);
  openOverlay(windowSpec(shared("image-view.full"), shared("image-view.size")));
  // Files no entry names are dropped or orphaned (history is saved in shared.json, the cache may outlive it).
  // A minute's grace spares a copy another click is about to record. Not awaited: the window is open, and the
  // handler has 30 s in all.
  void runWith(shellsFor(native()), run, ["-c", 'd=$1; shift; for f in "$d"/*; do [ -f "$f" ] || continue; n=${f##*/}; k=0; for s; do [ "$n" = "$s" ] && k=1; done; [ $k = 1 ] || find "$f" -maxdepth 0 -type f -mmin +1 -delete; done',
    "sh", cacheDir(), ...history.map((h) => h.src.split("/").pop())]);
  // The rest of the panel's list: the window copies what the terminal's history lacks, one at a time.
  const paths = await listing;
  const keys = paths.map((p) => fileKey(machine, p));
  const now = shared("image-view.history") ?? [];
  const have = new Set(now.filter((h) => h.term === term).map((h) => h.key));
  const clicked = now.find((h) => h.term === term && h.key === fileKey(machine, path)); // gone if deleted meanwhile
  if (paths.length && clicked) setShared("image-view.history", arrange(now, clicked, keys));
  // Without a list, leave another terminal's copies running.
  if (paths.length) setShared("image-view.queue", { term, machine, keys, todo: paths.filter((p) => !have.has(fileKey(machine, p))) });
  return "handled";
}
