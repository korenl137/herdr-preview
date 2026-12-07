# herdr-preview

Preview files from [herdr-app](https://herdr.dev) terminals without leaving the app. Plain JavaScript mods, no helper program.

| Mod | What it does |
|---|---|
| `image-view` | Ctrl/Cmd+click a picture path (png, jpg, gif, webp, bmp, svg) in any terminal, local or on another machine, and it opens in a window: zoom, pan, previous/next, compare two pictures, full window |
| `file-link` | Ctrl/Cmd+click a text, code or table file in a terminal on another machine (or any terminal in the Windows app with WSL), and it opens in the viewer already installed for it: Herdr Islands' `file-browser` for text and code, `sheet-viewer` for csv, tsv, xlsx and xlsm. Without that viewer the click goes on to the app |

## image-view

The handler copies the clicked file into `mods/image-view/.cache/` under the app home, because `image()` reads only there.
A file on another machine comes over herdr-core with `hc exec --on <machine> cat` (`hc file read` refuses binary files).
Each copy gets a fresh name, because the app keeps showing a cached picture when its file is overwritten in place; click a changed file again to see the new version.
The folder is hidden so saving into it neither reloads the mod nor counts as a local edit for herdr-mod-manager.

| Input | Action |
|---|---|
| wheel, trackpad pinch | zoom at the pointer (1x to 16x) |
| drag | pan while zoomed |
| double-click, `0` | fit |
| `+` `=` / `-` | zoom in / out |
| `←` `→` | previous / next picture (pan while zoomed) |
| `↑` `↓` | pan while zoomed |
| `[` `]`, PageUp / PageDown | previous / next picture |
| `c` | compare: the picture beside the one before it (the first beside the second), zoomed together |
| strip click / shift+click | show that picture / pick it as compare's left one (A); the shown one is B |
| `t` | hide or show the thumbnail strip |
| strip ctrl+click, `x` | select a thumbnail / the shown picture (Esc clears) |
| `y`, Copy | copy the shown picture to the clipboard (Linux: wl-copy or xclip; Windows with WSL: PowerShell, which can't copy svg or webp) |
| `Y` | copy the original paths of the selected (or shown) pictures as text |
| `s`, Save | save the selected (or shown) pictures to Downloads on the app's machine, under their names |
| `?` | list these keys |
| `f` | full window or back |
| `Esc` | close the key list, else clear the selection, else leave full window, else close |

The last 20 pictures are kept, in the app's shared state (saved across restarts). After each successful copy, cache files that no kept picture names and that are older than a minute are removed.

## file-link

Herdr has no opener for a file clicked in a remote terminal, so there the click did nothing.
Local terminals keep the app's usual opener; `file-link` passes those clicks on.
On Windows with WSL that opener hands the file to a Windows app, so there `file-link` opens local clicks in the viewers too; a table goes to `sheet-viewer` as a copy in `mods/file-link/.cache/`, because that viewer can't read a distro path from there.
`file-link` hands the file and its machine to the viewer (`tab.new` with `{ file, on }`), which reads it there.
Markdown shows as highlighted source, not rendered. A second click on the same file opens a second tab.

## Install

```sh
herdr-mod-manager inspect <path-to-this-checkout>
herdr-mod-manager install <path-to-this-checkout> --accept
```

That installs `image-view`. herdr-mod-manager only finds mods with a `main.js` and installs a whole source at once (it stops if any of its mods is already there), so copy `mods/file-link`, a link handler without a view, by hand: `cp -r mods/file-link ~/.config/herdr-app/mods/`. From a WSL checkout for the Windows app, the target is the Windows app home: `/mnt/c/Users/<you>/.config/herdr-app/mods/`.
Update with `git pull` in the checkout, then `herdr-mod-manager update image-view`, and copy `mods/file-link` again if it changed.
The first time a mod with link rules appears on a personal layout, herdr-app adds it to that layout's `link_handlers`.
Install it on the machine that runs the app window, not the one that runs the core.

On Windows with WSL, mods run their programs inside the distro while the app home stays on Windows, so `image-view` maps `C:\...` to `/mnt/c/...` and copies and saves through Windows PowerShell.
To install from a checkout inside WSL, run the Windows `herdr-mod-manager` with the paths spelled out, because started from WSL it gets no HOME and installs under the current folder:

```powershell
herdr-mod-manager --app-home "$env:USERPROFILE\.config\herdr-app" --state "$env:USERPROFILE\.config\herdr-mod-manager" install file:////wsl.localhost/<distro>/<path-to-this-checkout> --accept
```

The manager clones the source with git, so a `\\wsl.localhost\...` path fails; the `file:////wsl.localhost/...` form works.

## Check

```sh
node --test tests/
herdr-app check mods/image-view
herdr-app check mods/file-link
```
