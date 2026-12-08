import { exec, appHome, setShared, shared, openOverlay, notify, checking } from "herdr";
import { resolvePath, cacheName, fileKey, remember, shellPath, termKey } from "./logic.js";

// exec rejects when a program can't start or times out; report that like a failed run.
const run = (cmd, args, opts) => exec(cmd, args, opts).catch((e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }));

// Copies a clicked picture into the app home (image() reads only there) and shows it.
export async function handleLink(click) {
  if (checking()) return "pass";
  const { link, source } = click;
  // Hidden folder: a visible file saved in the mod folder reloads the mod, and herdr-mod-manager
  // would count it as a local edit.
  const dir = `${shellPath(appHome())}/mods/image-view/.cache`;

  const path = resolvePath(link, source.cwd);
  if (!path) return "pass";
  const machine = source.machine ?? "";
  const name = cacheName(machine, path, Date.now().toString(36));
  const label = machine ? `${machine}:${path}` : path;
  // Pictures are binary: hc file read refuses them (not_text), hc exec cat passes them byte for byte.
  const r = await run("sh", ["-c",
    'set -e; mkdir -p "$3"; t=$(mktemp); trap \'rm -f "$t"\' EXIT; if [ -n "$1" ]; then hc exec --on "$1" cat "$2" > "$t"; else cat "$2" > "$t"; fi; mv "$t" "$3/$4"',
    "sh", machine, path, dir, name], { timeout: 25000 });
  if (r.code !== 0) {
    notify({ title: "image-view: can't copy the picture", body: `${label}\n${r.stderr.trim() || r.stdout.trim()}`.slice(0, 400), level: "error" });
    return "handled";
  }

  const src = `mods/image-view/.cache/${name}`;
  // Read after the copy, so a click that finished meanwhile keeps its entry. Entries without a term come
  // from an older version, which mixed all terminals; they are dropped.
  const before = shared("image-view.history")?.filter((h) => h.term) ?? [];
  const { history } = remember(before, { key: fileKey(machine, path), term: termKey(source), src, label });
  setShared("image-view.history", history);
  setShared("image-view.src", src);
  // Same sizes as openWindow in main.js; kept here so the handler doesn't load the view module.
  openOverlay(shared("image-view.full")
    ? { mod: "image-view", kind: "window", key: "image-view-full", width: 1, height: 1, at: { x: 0, y: 0 } }
    : { mod: "image-view", kind: "window", key: "image-view", width: 820, height: 620 });
  // Files no entry names are dropped or orphaned (history is saved in shared.json, the cache may outlive it).
  // A minute's grace spares a copy another click is about to record. Not awaited: the window is open, and the
  // handler has 30 s in all.
  void run("sh", ["-c", 'd=$1; shift; for f in "$d"/*; do [ -f "$f" ] || continue; n=${f##*/}; k=0; for s; do [ "$n" = "$s" ] && k=1; done; [ $k = 1 ] || find "$f" -maxdepth 0 -type f -mmin +1 -delete; done',
    "sh", dir, ...history.map((h) => h.src.split("/").pop())]);
  return "handled";
}
