import { exec, appHome, setShared, shared, openOverlay, notify, checking } from "herdr";
import { resolvePath, cacheName, fileKey, remember, shellPath } from "./logic.js";

// Copies a clicked picture into the app home (image() reads only there) and shows it.
export async function handleLink(click) {
  if (checking()) return "pass";
  const { link, source } = click;
  // Hidden folder: a visible file saved in the mod folder reloads the mod, and herdr-mod-manager
  // would count it as a local edit.
  const home = shellPath(appHome());
  const dir = `${home}/mods/image-view/.cache`;
  await exec("sh", ["-c", 'mkdir -p "$1" && printf %s "$2" > "$1/last-click.json"', "sh", dir, JSON.stringify(click, null, 2)]);

  const path = resolvePath(link, source.cwd);
  if (!path) return "pass";
  const machine = source.machine ?? "";
  const name = cacheName(machine, path, Date.now().toString(36));
  const label = machine ? `${machine}:${path}` : path;
  // Entries without a key come from an older version whose cache folder is gone.
  const before = shared("image-view.history")?.filter((h) => h.key);

  // Pictures are binary: hc file read refuses them (not_text), hc exec cat passes them byte for byte.
  // With no history yet (first click since the app started), older cache files are orphans: clear them.
  const r = await exec("sh", ["-c",
    'set -e; t=$(mktemp); trap \'rm -f "$t"\' EXIT; if [ -n "$1" ]; then hc exec --on "$1" cat "$2" > "$t"; else cat "$2" > "$t"; fi; if [ "$5" = 1 ]; then find "$3" -maxdepth 1 -type f ! -name last-click.json ! -name "$4" -delete; fi; mv "$t" "$3/$4"',
    "sh", machine, path, dir, name, before?.length ? "0" : "1"], { timeout: 25000 });
  if (r.code !== 0) {
    notify({ title: "image-view: can't copy the picture", body: `${label}\n${r.stderr.trim() || r.stdout.trim()}`.slice(0, 400), level: "error" });
    return "handled";
  }

  const src = `mods/image-view/.cache/${name}`;
  const { history, dropped } = remember(before?.length ? before : [], { key: fileKey(machine, path), src, label });
  // shortcut: history lives in shared state, so it is gone after an app restart; the next click clears the orphaned files.
  if (dropped.length) await exec("rm", ["-f", ...dropped.map((h) => `${home}/${h.src}`)]);
  setShared("image-view.history", history);
  setShared("image-view.src", src);
  // Same sizes as openWindow in main.js; kept here so the handler doesn't load the view module.
  openOverlay(shared("image-view.full")
    ? { mod: "image-view", kind: "window", key: "image-view-full", width: 1, height: 1, at: { x: 0, y: 0 } }
    : { mod: "image-view", kind: "window", key: "image-view", width: 820, height: 620 });
  return "handled";
}
