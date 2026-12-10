import { View, div } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import { props, theme, readTextFile } from "herdr";
import { asSource } from "./logic.js";

// A Markdown file rendered in a tab, read where it lives ({ file, on } props, as link.js passes them).
export default class MdView extends View {
  init(_props, cx) {
    // A tab's props come through props(), not init's argument.
    const p = props() ?? {};
    this.file = p.file ? String(p.file) : null;
    this.on = p.on ?? null;
    this.source = false;
    this.load(cx);
  }

  load(cx) {
    if (!this.file) { this.text = null; this.error = "No file to show."; return; }
    this.error = null;
    cx.spawn(async (cx) => {
      // readTextFile reads up to 1 MiB, here or on another machine; past that, or when gone, it fails.
      const text = await readTextFile(this.file, { on: this.on }).catch(() => null);
      this.text = text;
      this.error = text === null ? "Can't read this file: it's gone, over 1 MiB, or not text." : null;
      cx.notify();
    });
  }

  render(cx) {
    const t = theme(), name = this.file?.split("/").pop() ?? "";
    const button = (id, label, act) => div().id(id).px(8).py(2).rounded(4).cursor_pointer().text_color(t.muted)
      .border(1).border_color(t.border).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx2) => { act(cx2); cx2.notify(); }).child(label);
    const bar = h_flex().h(36).flex_none().px(12).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().flex_none().font_semibold().child(name))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(this.on ? `${this.on}: ${this.file ?? ""}` : this.file ?? ""))
      .child(button("md-source", this.source ? "Rendered" : "Source", () => { this.source = !this.source; }))
      .child(button("md-reload", "Reload", (cx2) => this.load(cx2)))
      .child(button("md-copy", "Copy path", (cx2) => this.file && cx2.write_to_clipboard(this.file)));
    const body = typeof this.text === "string"
      ? div().flex_1().min_h(0).p(16).child(TextView.markdown(this.source ? "md-src" : "md-doc", this.source ? asSource(this.text) : this.text)
        .scrollable(true).selectable(true).size_full())
      : v_flex().flex_1().items_center().justify_center().text_color(this.error ? t.blocked : t.dim).child(this.error ?? "Opening…");
    return v_flex().id("md-view").size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(13).child(bar).child(body);
  }
}
