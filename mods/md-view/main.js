import { View, div } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import { props, theme, readTextFile, shared, setShared, openOverlay, closeOverlay, run, checking } from "herdr";
import { asSource, windowSpec, sizeIndex, SIZES } from "./logic.js";

const DOC = "md-view.doc", SIZE = "md-view.size";

// A Markdown file rendered, read where it lives. In the window (props().overlay) it shows the file link.js
// put in DOC; in a tab it shows the { file, on } props the Tab button gave it.
export default class MdView extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.overlay = p.overlay ?? null;
    this.source = false;
    if (!this.overlay) this.open(p, cx);
    // A window doesn't take the keyboard when it opens; take it once it is drawn.
    this.keys = cx.focus_handle();
    if (this.overlay && !checking()) cx.timer.after(50, () => this.keys.focus());
  }

  open(doc, cx) {
    this.doc = doc ?? null;
    this.source = false; // a new file starts rendered
    this.file = doc?.file ? String(doc.file) : null;
    this.on = doc?.on ?? null;
    this.load(cx);
  }

  load(cx) {
    this.text = null;
    if (!this.file) { this.error = "No file to show."; return; }
    this.error = null;
    const file = this.file, on = this.on;
    cx.spawn(async (cx) => {
      // readTextFile reads up to 1 MiB, here or on another machine; past that, or when gone, it fails.
      const text = await readTextFile(file, { on }).catch(() => null);
      if (file !== this.file || on !== this.on) return; // another click came in meanwhile
      this.text = text;
      this.error = text === null ? "Can't read this file: it's gone, over 1 MiB, or not text." : null;
      cx.notify();
    });
  }

  render(cx) {
    // A click while the window is open changes DOC; the window follows it.
    // Compared by value: shared() may hand back a fresh copy each time.
    if (this.overlay) { const doc = shared(DOC) ?? null; if (JSON.stringify(doc) !== JSON.stringify(this.doc)) this.open(doc, cx); }
    const t = theme(), name = this.file?.split("/").pop() ?? "";
    const size = sizeIndex(shared(SIZE));
    const close = () => closeOverlay(this.overlay);
    // The same key reopens the window in place at the new size, replacing this one.
    const step = () => { const next = (size + 1) % SIZES.length; setShared(SIZE, next); openOverlay(windowSpec(next)); };
    const toTab = () => { if (this.file) { run("tab.new", { name, mod: "md-view", props: { file: this.file, on: this.on } }); close(); } };
    const button = (id, label, act) => div().id(id).px(8).py(2).rounded(4).cursor_pointer().text_color(t.muted)
      .border(1).border_color(t.border).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
      .on_click((_e, cx2) => { act(cx2); cx2.notify(); }).child(label);
    const bar = h_flex().h(36).flex_none().px(12).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().flex_none().font_semibold().child(name))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(this.on ? `${this.on}: ${this.file ?? ""}` : this.file ?? ""))
      .child(button("md-source", this.source ? "Rendered" : "Source", () => { this.source = !this.source; }))
      .child(button("md-reload", "Reload", (cx2) => this.load(cx2)))
      .child(button("md-copy", "Copy path", (cx2) => this.file && cx2.write_to_clipboard(this.file)))
      .when(Boolean(this.overlay), (el) => el
        .child(button("md-tab", "Tab", toTab))
        .child(button("md-size", ["S", "M", "L"][size], step))
        .child(button("md-close", "×", close)));
    // The TextView keeps the pointer for selecting, so the window is dragged by its bar.
    const body = typeof this.text === "string"
      ? div().flex_1().min_h(0).p(16).on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
        .child(TextView.markdown(this.source ? "md-src" : "md-doc", this.source ? asSource(this.text) : this.text)
          .scrollable(true).selectable(true).size_full())
      : v_flex().flex_1().items_center().justify_center().text_color(this.error ? t.blocked : t.dim).child(this.error ?? "Opening…");
    return v_flex().id("md-view").track_focus(this.keys).size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(13)
      .when(Boolean(this.overlay), (el) => el.border(1).border_color(t.border)
        .on_key_down((e, cx2) => {
          if (e.modifiers.control || e.modifiers.alt || e.modifiers.platform) return;
          const act = { escape: close, w: step }[e.key];
          if (!act) return;
          act();
          cx2.stop_propagation();
          cx2.notify();
        }))
      .child(bar).child(body);
  }
}
