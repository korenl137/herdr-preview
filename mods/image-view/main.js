import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, theme, shared, setShared, settings, openOverlay, closeOverlay, checking } from "herdr";

import { FIT, clamp, zoomAt, pan, comparePair } from "./logic.js";

// link.js keeps these: SRC is the shown picture's app-home path, HISTORY the clicked ones, oldest first.
const SRC = "image-view.src", HISTORY = "image-view.history", FULL = "image-view.full";

// Full and windowed use separate keys: one key would remember the full window's top-left spot.
function openWindow(full, current) {
  setShared(FULL, full);
  openOverlay(full
    ? { mod: "image-view", kind: "window", key: "image-view-full", width: 1, height: 1, at: { x: 0, y: 0 } }
    : { mod: "image-view", kind: "window", key: "image-view", width: 820, height: 620 });
  if (current) closeOverlay(current);
}

export default class ImageView extends View {
  init(_props, cx) {
    this.box = { width: 0, height: 0 };
    this.compare = false;
    this.pick = null; // src shift+clicked in the strip: compare's left picture
    this.strip = true;
    this.reset();
    // A window doesn't take the keyboard when it opens; take it once it is drawn.
    this.keys = cx.focus_handle();
    if (!checking()) cx.timer.after(50, () => this.keys.focus());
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
      .when(this.compare, (el) => el.child(div().truncate().text_color(t.dim).child(label)))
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
    const history = p.src ? [{ src: p.src, label: p.src }] : (shared(HISTORY) ?? []);
    const src = p.src ?? shared(SRC);
    const i = history.findIndex((h) => h.src === src);
    const cur = history[i] ?? { src, label: src ?? "No picture" };
    if (this.pick && !history.some((h) => h.src === this.pick)) this.pick = null;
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
      c: () => { if (other) { this.compare = !this.compare; this.reset(); } },
      t: () => { this.strip = !this.strip; },
      f: () => p.overlay && openWindow(!full, p.overlay),
      escape: () => p.overlay && (full ? openWindow(false, p.overlay) : (setShared(FULL, false), closeOverlay(p.overlay))),
    };

    return v_flex().id("root").track_focus(this.keys)
      .on_key_down((e, cx) => {
        const act = keys[e.key_char === "+" ? "+" : e.key];
        if (!act || e.modifiers.control || e.modifiers.alt || e.modifiers.platform) return;
        act();
        cx.stop_propagation();
        cx.notify();
      })
      .on_mouse_down("left", () => this.keys.focus()).size_full().bg(t.surface).border(1).border_color(t.border).p(8).gap(6).text_size(12)
      .child(h_flex().gap(4).items_center()
        .child(div().flex_1().truncate().text_color(t.muted).child(this.compare ? `${left.label}  ↔  ${right.label}` : cur.label))
        .when(history.length > 1, (el) => el
          .child(button("prev", "‹", () => go(i - 1), i > 0))
          .child(div().text_color(t.dim).child(`${i + 1}/${history.length}`))
          .child(button("next", "›", () => go(i + 1), i >= 0 && i < history.length - 1))
          .child(button("compare", this.compare ? "Single" : "Compare", () => { this.compare = !this.compare; this.reset(); }, Boolean(other))))
        .child(div().pl(6).text_color(t.dim).child(`${Math.round(this.view.scale * 100)}%`))
        .child(button("out", "−", () => { const c = centre(); this.zoomAt(1 / 1.5, c.x, c.y); }))
        .child(button("fit", "Fit", () => this.reset()))
        .child(button("in", "+", () => { const c = centre(); this.zoomAt(1.5, c.x, c.y); }))
        .when(Boolean(p.overlay), (el) => el
          .child(button("full", full ? "Window" : "Full", () => openWindow(!full, p.overlay)))
          .child(button("close", "×", () => { setShared(FULL, false); closeOverlay(p.overlay); }))))
      // h_flex centres its children vertically; stretch them or the panes get no height.
      .child(h_flex().items_stretch().flex_1().min_h(0).gap(8)
        .when(this.compare, (el) => el.child(this.viewport("left", left.src, left.label, t, z)))
        .child(this.compare ? this.viewport("right", right.src, right.label, t, z) : this.viewport("right", cur.src, cur.label, t, z)))
      .when(this.strip && history.length > 1, (el) => el.child(this.thumbnails(history, i, left, t)));
  }

  // Click shows a picture; shift+click picks it as compare's left one and turns compare on.
  thumbnails(history, i, left, t) {
    return h_flex().id("strip").h(64).flex_none().gap(6).overflow_x_scrollbar()
      .children(history.map((h, j) => {
        const shown = j === i, picked = this.compare && left?.src === h.src;
        return div().id(`thumb-${j}`).relative().flex_none().w(84).h(56).rounded(4).overflow_hidden()
          .bg(t.background).border(2).border_color(shown ? t.accent : picked ? t.muted : t.border)
          .hover((s) => s.border_color(shown ? t.accent : t.foreground))
          .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); this.keys.focus(); })
          .on_click((e, cx) => {
            if (e.modifiers.shift) {
              if (!shown) { this.pick = h.src; this.compare = true; this.reset(); }
            } else setShared(SRC, h.src);
            cx.notify();
          })
          .child(image(h.src).size_full())
          .when(shown || picked, (el) => el.child(div().absolute().top(2).left(2).px(4).rounded(3)
            .bg(shown ? t.accent : t.muted).text_color(shown ? t.accent_foreground : t.background).text_size(10)
            .child(shown ? (this.compare ? "B" : "●") : "A")));
      }));
  }
}
