import { tableRows } from "./spec.mjs";

export function renderSpec(root, spec, { t, locale, signal, onAction }) {
  const doc = root.ownerDocument;
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const listen = (n, event, fn) => n.addEventListener(event, fn, { signal });
  const form = el("form", "gui-form");
  const inputs = new Map();
  if (spec.title) form.append(el("h3", "gui-title", spec.title));
  const status = el("p", "gui-status"); status.setAttribute("role", "status");
  const svgNS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs) => { const n = doc.createElementNS(svgNS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
  function chart(n, box) {
    const w = Math.max(360, n.data.length * 48), h = 200, pad = 28;
    const values = n.data.map(d => d.value), min = Math.min(0, ...values), max = Math.max(0, ...values);
    const span = max - min || 1;
    const y = v => h - pad - (v - min) / span * (h - pad * 2);
    const x = i => pad + (i + .5) * (w - pad * 2) / n.data.length;
    const graphic = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": n.title || n.label || t("chart"), class: "gui-chart", width: w, height: h });
    const title = svgEl("title", {}); title.textContent = n.data.map(d => `${d.label}: ${d.value}`).join("; "); graphic.append(title);
    graphic.append(svgEl("line", { x1: pad, y1: y(0), x2: w - pad, y2: y(0), class: "gui-axis" }));
    const points = [];
    n.data.forEach((d, i) => {
      if (n.kind === "bar") graphic.append(svgEl("rect", { x: x(i) - (w - pad * 2) / n.data.length * .28, y: Math.min(y(0), y(d.value)), width: (w - pad * 2) / n.data.length * .56, height: Math.abs(y(0) - y(d.value)), rx: 2, class: "gui-bar" }));
      else { points.push(`${x(i)},${y(d.value)}`); graphic.append(svgEl("circle", { cx: x(i), cy: y(d.value), r: 3, class: "gui-bar" })); }
      for (const [value, top, cls] of [[d.value, Math.max(14, y(d.value) - 8), "gui-value"], [d.label.length > 6 ? `${d.label.slice(0, 5)}…` : d.label, h - 8, "gui-tick"]]) {
        const text = svgEl("text", { x: x(i), y: top, "text-anchor": "middle", class: cls }); text.textContent = String(value); graphic.append(text);
      }
    });
    if (n.kind === "line") graphic.prepend(svgEl("polyline", { points: points.join(" "), fill: "none", class: "gui-line" }));
    const scroll = el("div", "gui-scroll"); scroll.tabIndex = 0; scroll.append(graphic); box.append(scroll);
    const details = el("details", "gui-data"); details.append(el("summary", "", t("chart")));
    const list = el("dl", "gui-values"); n.data.forEach(d => list.append(el("dt", "", d.label), el("dd", "", String(d.value)))); details.append(list); box.append(details);
  }
  function table(n, box) {
    const search = el("input", "gui-filter"); search.type = "search"; search.placeholder = t("filter"); search.setAttribute("aria-label", `${n.title || n.label || ""} ${t("filter")}`.trim());
    const scroll = el("div", "gui-scroll"); scroll.tabIndex = 0;
    const table = el("table", "gui-table"), head = el("thead"), header = el("tr"), body = el("tbody");
    const count = el("p", "gui-caption"); count.setAttribute("aria-live", "polite");
    if (n.title || n.label) table.setAttribute("aria-label", n.title || n.label);
    let column = -1, direction = 0;
    const headers = [];
    const draw = () => {
      const rows = tableRows(n.rows, search.value, column, direction, locale);
      body.replaceChildren();
      for (const row of rows) { const tr = el("tr"); for (const value of row) tr.append(el("td", "", value)); body.append(tr); }
      if (!rows.length) { const tr = el("tr"), td = el("td", "gui-caption", t("empty")); td.colSpan = n.columns.length; tr.append(td); body.append(tr); }
      count.textContent = `${rows.length} / ${n.rows.length} ${t("rows")}`;
      headers.forEach(({ th, button }, i) => { th.setAttribute("aria-sort", i === column && direction ? direction === 1 ? "ascending" : "descending" : "none"); button.textContent = `${n.columns[i].label} ${i === column && direction ? direction === 1 ? "↑" : "↓" : "↕"}`; });
    };
    n.columns.forEach((c, i) => {
      const th = el("th"), button = el("button"); button.type = "button"; button.title = t("sort"); th.scope = "col"; th.append(button); header.append(th); headers.push({ th, button });
      listen(button, "click", () => { direction = column === i ? direction === 1 ? -1 : direction === -1 ? 0 : 1 : 1; column = i; draw(); });
    });
    listen(search, "input", draw); head.append(header); table.append(head, body); scroll.append(table); box.append(search, scroll, count); draw();
  }
  function field(n, box) {
    const label = el(n.type === "radio" ? "fieldset" : "label", "gui-field");
    label.append(el(n.type === "radio" ? "legend" : "span", "gui-label", `${n.label || n.name}${n.required ? " *" : ""}`));
    let input;
    if (n.type === "radio") {
      const radios = n.options.map(o => { const item = el("label", "gui-option"), radio = el("input"); radio.type = "radio"; radio.name = n.name; radio.value = o.value; radio.required = n.required; radio.checked = n.value === o.value; item.append(radio, el("span", "", o.label)); label.append(item); return radio; });
      inputs.set(n.name, () => radios.find(r => r.checked)?.value ?? "");
    } else {
      input = el(n.type === "textarea" ? "textarea" : n.type === "select" ? "select" : "input"); input.name = n.name; input.required = n.required;
      if (n.type === "select") {
        const blank = el("option", "", t("choose")); blank.value = ""; input.append(blank);
        n.options.forEach(o => { const option = el("option", "", o.label); option.value = o.value; input.append(option); }); input.value = n.value;
      } else if (n.type === "checkbox") { input.type = "checkbox"; input.checked = n.value; }
      else if (n.type === "slider") { input.type = "range"; input.min = n.min; input.max = n.max; input.step = n.step; input.value = n.value; }
      else { if (n.type === "input") input.type = "text"; input.value = n.value; input.placeholder = n.placeholder; input.maxLength = 2000; input.autocomplete = "off"; if (n.type === "textarea") input.rows = 3; }
      label.append(input);
      if (n.type === "slider") { const output = el("output", "gui-caption", input.value); listen(input, "input", () => { output.value = input.value; }); label.append(output); }
      inputs.set(n.name, () => n.type === "checkbox" ? input.checked : n.type === "slider" ? Number(input.value) : input.value);
    }
    if (n.description) label.append(el("small", "gui-caption", n.description));
    box.append(label);
  }
  function node(n) {
    const box = el("div", `gui-node${["row", "col", "card", "form"].includes(n.type) ? ` gui-${n.type}` : ""}`);
    if (n.title) box.append(el("h4", "gui-heading", n.title));
    if (["row", "col", "card", "form"].includes(n.type)) n.items.forEach(child => box.append(node(child)));
    else if (n.type === "text") box.append(el("p", "gui-text", n.text));
    else if (n.type === "stat") { box.append(el("div", "gui-caption", n.label), el("strong", "gui-stat-value", n.value)); if (n.delta) box.append(el("div", "gui-caption", n.delta)); }
    else if (n.type === "progress") { const meter = el("progress"); meter.max = 100; meter.value = n.value; meter.setAttribute("aria-label", n.label || n.title || `${n.value}%`); box.append(el("div", "gui-caption", `${n.label || ""} ${n.value}%`), meter); }
    else if (n.type === "table") table(n, box);
    else if (n.type === "chart") chart(n, box);
    else if (["button", "submit"].includes(n.type)) {
      const button = el("button", "gui-action", `${n.label || t("action")} · ${t("fill")}`); button.type = "submit"; button.dataset.action = n.action || ""; button.disabled = !n.action; if (!n.action) button.title = t("fallback"); box.append(button);
    } else field(n, box);
    return box;
  }
  spec.items.forEach(n => form.append(node(n)));
  let pending = false;
  listen(form, "submit", async event => {
    event.preventDefault();
    const action = event.submitter?.dataset.action;
    if (!action || pending) return;
    if (!form.reportValidity()) { status.textContent = t("required"); return; }
    const values = Object.fromEntries([...inputs].map(([name, get]) => [name, get()]));
    pending = true;
    const button = event.submitter; button.disabled = true;
    try {
      const message = await onAction(action, values);
      if (!signal.aborted) status.textContent = message;
    } catch { if (!signal.aborted) status.textContent = t("failed"); }
    finally { pending = false; if (!signal.aborted) button.disabled = false; }
  });
  form.append(status); root.replaceChildren(form);
}
