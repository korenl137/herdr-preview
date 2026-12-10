import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, theme, shared, setShared, settings, openOverlay, closeOverlay, checking } from "herdr";
import { fetchPicture } from "./link.js";

import { windowSpec, sizeIndex, SIZES, FIT, clamp, zoomAt, pan, comparePair, title, remove, swap, fromKey, oneToOne, drain } from "./logic.js";
import { copyImage, save } from "./actions.js";

const HELP = [
  ["wheel, pinch / drag", "zoom at pointer / pan"],
  ["+ - / 0, double-click", "zoom / fit"],
  ["1", "actual size"],
  ["← → [ ] PgUp PgDn", "previous / next (← → pan when zoomed)"],
  ["↑ ↓", "pan when zoomed"],
  ["c / f / t", "compare / full window / thumbnails"],
  ["w", "window size: small, medium, large"],
  ["click, shift+click, ctrl+click", "thumbnail: show, compare as A, select"],
  ["x / Esc", "select shown / clear selection, leave full, close"],
  ["y / Y", "copy picture / copy original paths"],
  ["s", "save selected (or shown) to Downloads"],
  ["d, Delete", "drop selected (or shown) from the history"],
  ["r", "copy the shown file again"],
  ["?", "this list"],
];

// link.js keeps these: SRC is the shown picture's app-home path, HISTORY the clicked ones of every terminal,
// oldest first. The window shows those of the shown picture's terminal.
const SRC = "image-view.src", HISTORY = "image-view.history", FULL = "image-view.full", SIZE = "image-view.size";
// The panel pictures not copied yet: { term, machine, keys (the list's order), todo (paths) }.
const QUEUE = "image-view.queue";

function openWindow(full, current) {
  setShared(FULL, full);
  openOverlay(windowSpec(full, shared(SIZE)));
  if (current) closeOverlay(current);
}

// The next size step, remembered for later windows. Windowed, the same key reopens it in place at that size,
// replacing this one, so nothing is closed here; in full window it applies when leaving it.
function stepSize(full) {
  const next = (sizeIndex(shared(SIZE)) + 1) % SIZES.length;
  setShared(SIZE, next);
  if (!full) openOverlay(windowSpec(false, next));
}

export default class ImageView extends View {
  init(_props, cx) {
    this.box = { width: 0, height: 0 };
    this.compare = false;
    this.pick = null; // src shift+clicked in the strip: compare's left picture
    this.strip = true;
    this.selected = new Set(); // srcs ctrl+clicked in the strip or marked with x, for save and Y
    this.help = false;
    this.reset();
    // A window doesn't take the keyboard when it opens; take it once it is drawn.
    this.keys = cx.focus_handle();
    if (!checking()) cx.timer.after(50, () => this.keys.focus());
  }

  // One drain of the queue at a time (see logic.js).
  async pump() {
    if (this.pumping) return;
    this.pumping = true;
    try {
      await null; // leave render before writing shared state
      await drain({
        queue: () => shared(QUEUE), setQueue: (q) => setShared(QUEUE, q),
        history: () => shared(HISTORY) ?? [], setHistory: (h) => setShared(HISTORY, h),
        fetch: (machine, path) => fetchPicture(machine, path, true),
      });
    } finally {
      this.pumping = false;
    }
  }

  pan(dx, dy) { this.view = pan(this.view, dx, dy, this.box); }

  reset() { this.view = { ...FIT }; }
  zoomAt(factor, px, py) { this.view = zoomAt(this.view, factor, px, py, this.box); }
  clamp() { this.view = clamp(this.view, this.box); }

  // One picture pane; in compare mode both panes share the box, scale and offset, so they zoom and pan together.
  viewport(id, src, label, t, z) {
    const at = (e) => e.local_position ? { x: e.local_position.x / z, y: e.local_position.y / z } : { x: this.box.width / 2, y: this.box.height / 2 };
    const { width: w, height: h } = this.box;
    return v_flex().flex_1().min_w(0).min_h(0).gap(4)
      .when(this.compare, (el) => el.child(div().truncate().text_color(t.dim).child(title(label))))
      .child(div().id(id).flex_1().min_h(0).relative().overflow_hidden().bg(t.background).rounded(4)
        .on_size_change((size, cx) => { this.box = size; this.clamp(); cx.notify(); })
        .on_scroll_wheel((e, cx) => {
          const dy = e.delta_lines ? e.delta_lines.y * 40 : e.delta.y;
          const c = at(e);
          this.zoomAt(Math.exp(dy * 0.0025), c.x, c.y);
          cx.notify();
        })
        .on_pinch((e, cx) => { const c = at(e); this.zoomAt(1 + e.delta, c.x, c.y); cx.notify(); })
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation(); // a press would otherwise drag the whole window
          this.keys.focus();
          if (e.click_count === 2) { this.reset(); this.drag = null; cx.notify(); return; }
          this.drag = { x: e.position.x, y: e.position.y, from: this.view };
        })
        .on_window_mouse_move((e, cx) => {
          const d = this.drag;
          if (!d) return;
          if (e.pressed_button !== "left") { this.drag = null; return; }
          this.view = pan(d.from, (e.position.x - d.x) / z, (e.position.y - d.y) / z, this.box);
          cx.notify();
        })
        .on_window_mouse_up("left", () => { this.drag = null; })
        .child(src
          ? image(src).absolute().left(this.view.x).top(this.view.y).w(w * this.view.scale).h(h * this.view.scale)
          : div().p(12).text_color(t.dim).child("Ctrl+click a picture path in a terminal.")));
  }

  render(cx) {
    const t = theme();
    const p = props() ?? {};
    const src = p.src ?? shared(SRC);
    if (!checking() && shared(QUEUE)?.todo.length) this.pump();
    const all = p.src ? [{ src: p.src, label: p.src }] : (shared(HISTORY) ?? []);
    const term = all.find((h) => h.src === src)?.term;
    const history = all.filter((h) => h.term === term);
    const i = history.findIndex((h) => h.src === src);
    const cur = history[i] ?? { src, label: src ?? "No picture" };
    if (this.pick && !history.some((h) => h.src === this.pick)) this.pick = null;
    for (const s of this.selected) if (!history.some((h) => h.src === s)) this.selected.delete(s);
    // Save and Y act on the selection, else on the shown picture.
    const targets = () => this.selected.size ? history.filter((h) => this.selected.has(h.src)) : (cur.src ? [cur] : []);
    const toggle = (s) => { if (this.selected.has(s)) this.selected.delete(s); else this.selected.add(s); };
    const pair = comparePair(history, i, this.pick);
    const other = pair ? (pair.left === cur ? pair.right : pair.left) : null;
    const { left, right } = pair ?? {};
    if (src !== this.src) { this.src = src; this.reset(); }
    if (this.compare && !other) this.compare = false;
    const full = Boolean(shared(FULL));
    // Event positions are window px; layout values are px at zoom 1.
    const z = Number(settings().zoom) || 1;
    const centre = () => ({ x: this.box.width / 2, y: this.box.height / 2 });
    const go = (j) => { if (history[j]) setShared(SRC, history[j].src); };
    const drop = () => {
      const srcs = new Set(targets().filter((h) => h.term).map((h) => h.src));
      if (!srcs.size) return;
      // The shown one as it is now: a key can arrive before the redraw after a delete or a reload.
      const next = remove(shared(HISTORY) ?? [], srcs, shared(SRC));
      setShared(HISTORY, next.history);
      setShared(SRC, next.src);
    };
    // The app caches a picture by path, so a changed file needs a new copy; the old one goes at the next click.
    const refresh = async () => {
      if (!cur.key) return;
      const { machine, path } = fromKey(cur.key);
      const got = await fetchPicture(machine, path);
      if (!got.src) return;
      setShared(HISTORY, swap(shared(HISTORY) ?? [], cur.src, got));
      if (shared(SRC) !== cur.src) return;
      this.src = got.src; // the same picture, so keep the zoom and place
      setShared(SRC, got.src);
    };
    // Entries copied before sizes were read have none; r copies again.
    const actual = () => { if (cur.w && this.box.width) this.view = oneToOne(this.box, cur, z); };
    const button = (id, label, act, on = true) => div().id(id).px(6).rounded(4)
      .text_color(on ? t.foreground : t.dim)
      .when(on, (el) => el.hover((s) => s.bg(t.hover)).on_click((_e, cx) => { act(); cx.notify(); }))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .child(label);

    const zoomed = this.view.scale > 1, step = 80;
    const keys = {
      left: () => zoomed ? this.pan(step, 0) : go(i - 1),
      right: () => zoomed ? this.pan(-step, 0) : go(i + 1),
      up: () => this.pan(0, step),
      down: () => this.pan(0, -step),
      "[": () => go(i - 1), pageup: () => go(i - 1),
      "]": () => go(i + 1), pagedown: () => go(i + 1),
      "+": () => { const c = centre(); this.zoomAt(1.5, c.x, c.y); },
      "=": () => { const c = centre(); this.zoomAt(1.5, c.x, c.y); },
      "-": () => { const c = centre(); this.zoomAt(1 / 1.5, c.x, c.y); },
      "0": () => this.reset(),
      "1": actual,
      c: () => { if (other) { this.compare = !this.compare; this.reset(); } },
      t: () => { this.strip = !this.strip; },
      x: () => cur.src && toggle(cur.src),
      y: () => cur.src && copyImage(cur),
      Y: (cx) => { const ts = targets(); if (ts.length) cx.write_to_clipboard(ts.map((h) => h.label).join("\n")); },
      s: () => { const ts = targets(); if (ts.length) save(ts); },
      d: drop, delete: drop,
      r: () => { refresh(); },
      "?": () => { this.help = !this.help; },
      f: () => p.overlay && openWindow(!full, p.overlay),
      w: () => p.overlay && stepSize(full),
      escape: () => this.help ? (this.help = false) : this.selected.size ? this.selected.clear() : p.overlay && (full ? openWindow(false, p.overlay) : (setShared(FULL, false), closeOverlay(p.overlay))),
    };

    return v_flex().id("root").relative().track_focus(this.keys)
      .on_key_down((e, cx) => {
        const act = keys[["+", "Y", "?"].includes(e.key_char) ? e.key_char : e.key];
        if (!act || e.modifiers.control || e.modifiers.alt || e.modifiers.platform) return;
        act(cx);
        cx.stop_propagation();
        cx.notify();
      })
      .on_mouse_down("left", () => this.keys.focus()).size_full().bg(t.surface).border(1).border_color(t.border).p(8).gap(6).text_size(12)
      .child(h_flex().gap(4).items_center()
        .child(div().flex_1().truncate().text_color(t.muted).child(this.compare ? `${left.label.split("/").pop()}  ↔  ${right.label.split("/").pop()}` : title(cur.label)))
        .when(history.length > 1, (el) => el
          .child(button("prev", "‹", () => go(i - 1), i > 0))
          .child(div().text_color(t.dim).child(`${i + 1}/${history.length}`))
          .child(button("next", "›", () => go(i + 1), i >= 0 && i < history.length - 1))
          .child(button("compare", this.compare ? "Single" : "Compare", () => { this.compare = !this.compare; this.reset(); }, Boolean(other))))
        .child(div().pl(6).text_color(t.dim).child(Math.abs(this.view.scale - 1) < 0.05 ? "fit" : `fit ×${this.view.scale.toFixed(1)}`))
        .child(button("out", "−", () => { const c = centre(); this.zoomAt(1 / 1.5, c.x, c.y); }))
        .child(button("fit", "Fit", () => this.reset()))
        .child(button("actual", "1:1", actual, Boolean(cur.w)))
        .child(button("in", "+", () => { const c = centre(); this.zoomAt(1.5, c.x, c.y); }))
        .when(this.selected.size > 0, (el) => el.child(div().pl(6).text_color(t.accent).child(`${this.selected.size} selected`)))
        .child(button("copy", "Copy", () => cur.src && copyImage(cur), Boolean(cur.src)))
        .child(button("save", "Save", () => { const ts = targets(); if (ts.length) save(ts); }, Boolean(cur.src)))
        .child(button("help", "?", () => { this.help = !this.help; }))
        .when(Boolean(p.overlay), (el) => el
          .child(button("size", ["S", "M", "L"][sizeIndex(shared(SIZE))], () => stepSize(full)))
          .child(button("full", full ? "Window" : "Full", () => openWindow(!full, p.overlay)))
          .child(button("close", "×", () => { setShared(FULL, false); closeOverlay(p.overlay); }))))
      // h_flex centres its children vertically; stretch them or the panes get no height.
      .child(h_flex().items_stretch().flex_1().min_h(0).gap(8)
        .when(this.compare, (el) => el.child(this.viewport("left", left.src, left.label, t, z)))
        .child(this.compare ? this.viewport("right", right.src, right.label, t, z) : this.viewport("right", cur.src, cur.label, t, z)))
      .when(this.strip && history.length > 1, (el) => el.child(this.thumbnails(history, i, left, t)))
      .when(this.help, (el) => el.child(v_flex().absolute().top(36).right(12).p(10).gap(3).rounded(6)
        .bg(t.popover).border(1).border_color(t.border).text_size(11.5)
        .children(HELP.map(([k, what]) => h_flex().gap(10)
          .child(div().w(190).text_color(t.foreground).child(k))
          .child(div().text_color(t.muted).child(what))))));
  }

  // Click shows a picture; shift+click picks it as compare's left one and turns compare on; ctrl+click selects.
  thumbnails(history, i, left, t) {
    return h_flex().id("strip").h(64).flex_none().gap(6).overflow_x_scrollbar()
      .children(history.map((h, j) => {
        const shown = j === i, picked = this.compare && left?.src === h.src, sel = this.selected.has(h.src);
        return div().id(`thumb-${j}`).tooltip(title(h.label)).relative().flex_none().w(84).h(56).rounded(4).overflow_hidden()
          .bg(t.background).border(2).border_color(shown ? t.accent : picked ? t.muted : t.border)
          .hover((s) => s.border_color(shown ? t.accent : t.foreground))
          .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); this.keys.focus(); })
          .on_click((e, cx) => {
            if (e.modifiers.control || e.modifiers.platform) {
              if (this.selected.has(h.src)) this.selected.delete(h.src); else this.selected.add(h.src);
            } else if (e.modifiers.shift) {
              if (!shown) { this.pick = h.src; this.compare = true; this.reset(); }
            } else setShared(SRC, h.src);
            cx.notify();
          })
          .child(image(h.src).size_full())
          .when(sel, (el) => el.child(div().absolute().bottom(2).right(2).px(4).rounded(3)
            .bg(t.accent).text_color(t.accent_foreground).text_size(10).child("✓")))
          .when(shown || picked, (el) => el.child(div().absolute().top(2).left(2).px(4).rounded(3)
            .bg(shown ? t.accent : t.muted).text_color(shown ? t.accent_foreground : t.background).text_size(10)
            .child(shown ? (this.compare ? "B" : "●") : "A")));
      }));
  }
}
