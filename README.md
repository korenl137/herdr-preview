# herdr-preview

Preview files from [herdr-app](https://herdr.dev) terminals without leaving the app. Plain JavaScript mods, no helper program.

| Mod | What it does |
|---|---|
| `image-view` | Ctrl/Cmd+click a picture path (png, jpg, gif, webp, bmp, svg) in any terminal, local or on another machine, and it opens in a window: zoom, pan, previous/next, compare two pictures, full window |
| `md-view` | Ctrl/Cmd+click a Markdown file (md, markdown) in any terminal, local or on another machine, and it opens rendered in a window, with its source a click away; Tab moves it to a tab for long reading. Needs no other mod |
| `link-it-open` | Ctrl/Cmd+click a Zotero or Obsidian link in a Claude Code reply, and it opens in that app on the machine of the app window, on Linux, Windows and macOS. Needs the Claude mod `link-it`, which writes such a link as `https://link-it.invalid/open?u=<address>` |
| `file-link` | Ctrl/Cmd+click a text, code or table file in a terminal on another machine (or any terminal in the Windows app with WSL), and it opens in the viewer already installed for it: Herdr Islands' `file-browser` for text and code, `sheet-viewer` for csv, tsv, xlsx and xlsm. Without that viewer the click goes on to the app |

A clicked path that starts with `~/` means the home folder on the terminal's machine, which only that machine knows: each mod asks it for `$HOME` (through `hc exec --on <machine>` for a remote terminal) and passes the click on when it can't (in the Windows app without WSL, md-view and file-link find no `sh` for this and pass such a click on).
## image-view

The handler copies the clicked file into `mods/image-view/.cache/` under the app home, because `image()` reads only there.
A file on another machine comes over herdr-core with `hc exec --on <machine> cat` (`hc file read` refuses binary files).
Each copy gets a fresh name, because the app keeps showing a cached picture when its file is overwritten in place; click a changed file again, or press `r`, to see the new version.
The folder is hidden so saving into it neither reloads the mod nor counts as a local edit for herdr-mod-manager.

| Input | Action |
|---|---|
| wheel, trackpad pinch | zoom at the pointer (1x to 16x) |
| drag | pan while zoomed |
| double-click, `0` | fit |
| `+` `=` / `-` | zoom in / out |
| `1`, 1:1 | actual size: one picture pixel per window pixel (needs `ffprobe` where the app runs its programs); in compare it fits the shown picture only, and a resized window needs it again |
| `←` `→` | previous / next picture (pan while zoomed) |
| `↑` `↓` | pan while zoomed |
| `[` `]`, PageUp / PageDown | previous / next picture |
| `c` | compare: the picture beside the one before it (the first beside the second), zoomed together |
| strip click / shift+click | show that picture / pick it as compare's left one (A); the shown one is B |
| `t` | hide or show the thumbnail strip |
| strip ctrl+click, `x` | select a thumbnail / the shown picture (Esc clears) |
| `y`, Copy | copy the shown picture to the clipboard (Linux: wl-copy or xclip, svg and webp with their MIME type; Windows, with or without WSL: PowerShell, where svg and webp show the warning "svg and webp can't be copied; use Save" and Save works) |
| `Y` | copy the original paths of the selected (or shown) pictures as text |
| `s`, Save | save the selected (or shown) pictures to Downloads on the app's machine, under their names |
| `d`, Delete | drop the selected (or shown) pictures from the history |
| `r` | copy the shown file again, to see its new version |
| `?` | list these keys |
| `w`, S/M/L | window size: small (640×480), medium (820×620, the first size), large (1120×840); kept for the next window. The window is opened again at the new size, so zoom, selection and compare start over. In full window it only stores the size, used on leaving it |
| `f` | full window or back |
| `Esc` | close the key list, else clear the selection, else leave full window, else close |

Each terminal has its own pictures: the window shows those clicked in the terminal of the shown one, so previous/next and the strip never mix sessions running side by side.
A click on a picture that the `/preview` list (old name `/img`) of the Claude mod `image-view` names also copies that list's other pictures, newest first, so `←` `→` walk the whole list (oldest on the left). The mod writes the list to `~/.cache/claude-image-view/<session>.list` on the terminal's machine, one path a line, and the newest file naming the clicked picture is used; without one, only clicked pictures show. Sessions on one machine that list the same file can't be told apart: the one that wrote its list last wins. A picture already in the history is not copied again (`r` does).

A terminal's last 30 are kept (200 in all) in the app's shared state (saved across restarts).
The history belongs to the terminal, not to the agent session in it. A click in another terminal switches the window to that terminal's pictures and clears the thumbnail selection. After each successful copy, cache files that no kept picture names and that are older than a minute are removed.

## file-link

Herdr has no opener for a file clicked in a remote terminal, so there the click did nothing.
Local terminals keep the app's usual opener; `file-link` passes those clicks on.
On Windows with WSL that opener hands the file to a Windows app, so there `file-link` opens local clicks in the viewers too; a table goes to `sheet-viewer` as a copy in `mods/file-link/.cache/`, because that viewer can't read a distro path from there.
`file-link` hands the file and its machine to the viewer (`tab.new` with `{ file, on }`), which reads it there.
Markdown is passed on to `md-view` when it is installed, else goes to `file-browser` as highlighted source. `md-view` must then be in the layout's `link_handlers` (Herdr adds it to a personal layout the first time it sees it); if it was removed from that list, a Markdown click opens nothing. A second click on the same file opens a second tab.

## md-view

A click on a `.md` or `.markdown` path opens it rendered in a window, from local and remote terminals alike, so it also takes local clicks from the app's usual opener.
There is one window: a click while it is open shows the new file in it. It is dragged by its top bar (the text keeps the pointer for selecting) and stays where dropped.
The file is read where it lives with `readTextFile` (up to 1 MiB); a bigger or missing file shows an error.

| Input | Action |
|---|---|
| Source / Rendered | the text unrendered, or back |
| Reload | read the file again |
| Copy path | copy the file's path |
| Tab | open the file in a tab of its own and close the window; a second Tab opens a second tab |
| `w`, S/M/L | window size: small (640×480), medium (820×620, the first size), large (1120×840); kept for the next window. The window is opened again at the new size, so it shows the rendered text again |
| `Esc`, × | close |

It imports nothing from the other mods. With `file-link` installed too, either order in `link_handlers` works: `file-link` passes Markdown on to `md-view`.
Links open through the app's default handling: web links in the browser; a link to another file, or a relative picture, is not followed.

## link-it-open

Claude Code 2.1.358 draws a reply's `zotero://` and `obsidian://` links as links itself, but mods that redraw a reply show them as plain text (seen with reply-tools and prismantis on 2026-12-24).
So the Claude mod `link-it` (in claude-mods) writes them as `https://link-it.invalid/open?u=<address>`, which stays a link.
Without a handler the app gives that link to the browser, which finds no such site.
This mod takes exactly that form, turns it back and opens the address with the system opener of the window's machine: `xdg-open` on Linux (detached, so a failure there is not reported), `open` on macOS and `rundll32 url.dll,FileProtocolHandler` on Windows, with or without WSL.
It works on a personal layout that lists `link-it-open` in `link_handlers`; the app adds it there on install, and a shipped layout takes no link handlers.

Only `zotero://`, `obsidian://` and `vscode://` addresses of up to 2000 printable ASCII characters without spaces are opened, the same list as link-it's own click handler, and the address is passed as one argument, never as part of a line a shell reads.
Any other wrapped link is refused with a notification and does not reach the browser.
With this mod on the layout in use, link-it's desktop-wide https click handler (`install-click-handler.sh`) is no longer needed on that machine; remove it with its own `uninstall-click-handler.sh`, never by deleting its files.

## Install

```sh
herdr-mod-manager inspect <path-to-this-checkout>
herdr-mod-manager install <path-to-this-checkout> --accept
```

That installs every mod (herdr-mod-manager 2026-12-07 or later; an older one finds only `image-view`, so copy `mods/file-link` and `mods/md-view` into `~/.config/herdr-app/mods/` by hand).
With some already installed, add another with `--mod <name>`, for example `--mod md-view`.
Update with `git pull` in the checkout, then `herdr-mod-manager update <name>` for each installed mod.
The first time a mod with link rules appears on a personal layout, herdr-app adds it to that layout's `link_handlers`.
Install it on the machine that runs the app window, not the one that runs the core.

On Windows with WSL, mods run their programs inside the distro while the app home stays on Windows, so `image-view` maps `C:\...` to `/mnt/c/...` and copies and saves through Windows PowerShell.
To install from a checkout inside WSL, run the Windows `herdr-mod-manager` with a `file://` source; it clones with git, so a `\\wsl.localhost\...` path fails:

On Windows without WSL, `image-view` copies a picture through the `sh` that Git for Windows installs (tried in `C:\Program Files\Git\bin`, then `C:\Program Files (x86)\Git\bin`, then PATH; a per-user Git elsewhere needs its `bin` folder on PATH) and `hc.exe` must be on the PATH. Viewing a picture from another machine, Copy and Save work there too (Copy and Save call Windows PowerShell directly; Copy of svg or webp shows the warning "svg and webp can't be copied; use Save", and Save works, as under WSL). `ffprobe` is optional: without it the 1:1 button is unavailable.

```powershell
herdr-mod-manager install file:////wsl.localhost/<distro>/<path-to-this-checkout> --accept
```

An older manager started from WSL gets no HOME and installs under the current folder; there, add `--app-home "$env:USERPROFILE\.config\herdr-app" --state "$env:USERPROFILE\.config\herdr-mod-manager"`.

## Check

```sh
node --test tests/
herdr-app check mods/image-view
herdr-app check mods/file-link
herdr-app check mods/md-view
herdr-app check mods/link-it-open
```
