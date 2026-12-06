import { exec, appHome, setShared, shared, openOverlay, notify, checking } from "herdr";
import { resolvePath, cacheName, remember } from "./logic.js";

// Copies a clicked picture into the app home (image() reads only there) and shows it.
export async function handleLink(click) {
  if (checking()) return "pass";
  const { link, source } = click;
  const dir = `${appHome()}/mods/image-view/cache`;
  // Hidden name: saving a visible file in the mod folder reloads the mod.
  await exec("sh", ["-c", 'mkdir -p "$1" && printf %s "$2" > "$1/.last-click.json"', "sh", dir, JSON.stringify(click, null, 2)]);

  const path = resolvePath(link, source.cwd);
  if (!path) return "pass";
  const machine = source.machine ?? "";
  const name = cacheName(machine, path);
  const label = machine ? `${machine}:${path}` : path;
  const before = shared("image-view.history");

  // Pictures are binary: hc file read refuses them (not_text), hc exec cat passes them byte for byte.
  // The temp file is outside the mod folder so only the final rename touches it; a same-path rename shows live.
  // With no history yet (first click since the app started), older cache files are orphans: clear them.
  const r = await exec("sh", ["-c",
    'set -e; t=$(mktemp); trap \'rm -f "$t"\' EXIT; if [ -n "$1" ]; then hc exec --on "$1" cat "$2" > "$t"; else cat "$2" > "$t"; fi; if [ "$5" = 1 ]; then find "$3" -maxdepth 1 -type f ! -name ".*" ! -name "$4" -delete; fi; mv "$t" "$3/$4"',
    "sh", machine, path, dir, name, before ? "0" : "1"], { timeout: 25000 });
  if (r.code !== 0) {
    notify({ title: "image-view: can't copy the picture", body: `${label}\n${r.stderr.trim() || r.stdout.trim()}`.slice(0, 400), level: "error" });
    return "handled";
  }

  const src = `mods/image-view/cache/${name}`;
  const { history, dropped } = remember(before ?? [], { src, label });
  // shortcut: history lives in shared state, so it is gone after an app restart; the next click clears the orphaned files.
  if (dropped.length) await exec("rm", ["-f", ...dropped.map((h) => `${appHome()}/${h.src}`)]);
  setShared("image-view.history", history);
  setShared("image-view.src", src);
  // Same sizes as openWindow in main.js; kept here so the handler doesn't load the view module.
  openOverlay(shared("image-view.full")
    ? { mod: "image-view", kind: "window", key: "image-view-full", width: 1, height: 1, at: { x: 0, y: 0 } }
    : { mod: "image-view", kind: "window", key: "image-view", width: 820, height: 620 });
  return "handled";
}
