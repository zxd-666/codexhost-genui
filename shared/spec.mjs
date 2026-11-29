// A small declarative protocol, inspired by dsh-genui. Model text is never code.
export const LIMITS = Object.freeze({ source: 100000, nodes: 150, depth: 8, rows: 200, columns: 12, fields: 40 });
const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const forbidden = new Set(["__proto__", "prototype", "constructor"]);
const types = new Set(["text", "stat", "progress", "table", "chart", "input", "textarea", "select", "checkbox", "radio", "slider", "button", "submit", "row", "col", "card", "form"]);
const fields = new Set(["input", "textarea", "select", "checkbox", "radio", "slider"]);
export function parseSpec(source) {
  if (typeof source !== "string" || source.length > LIMITS.source) throw new Error("size");
  const raw = JSON.parse(source);
  if (!object(raw) || !Array.isArray(raw.items) || raw.items.length === 0) throw new Error("root");
  let count = 0, fieldCount = 0;
  const names = new Set();
  const string = (value, max = 2000, fallback = "") => {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || value.length > max) throw new Error("text");
    return value;
  };
  const scalar = v => {
    if (v === null) return "";
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    if (typeof v === "boolean") return String(v);
    return string(v, 2000);
  };
  const finite = (v, fallback) => { if (v === undefined) return fallback; if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 1e12) throw new Error("number"); return v; };
  function node(v, depth) {
    if (!object(v) || ++count > LIMITS.nodes || depth > LIMITS.depth || !types.has(v.type)) throw new Error("node");
    const n = { type: v.type };
    for (const k of ["title", "label", "description", "action"]) if (v[k] !== undefined) n[k] = string(v[k]);
    if (n.action && !/^[a-zA-Z0-9_.:-]{1,100}$/.test(n.action)) throw new Error("action");
    if (["row", "col", "card", "form"].includes(n.type)) {
      if (!Array.isArray(v.items)) throw new Error("items");
      n.items = v.items.map(c => node(c, depth + 1));
    }
    if (n.type === "text") n.text = string(v.text, 10000);
    if (n.type === "stat") { n.value = scalar(v.value); n.delta = string(v.delta, 100); }
    if (n.type === "progress") { n.value = finite(v.value, 0); if (n.value < 0 || n.value > 100) throw new Error("progress"); }
    if (n.type === "table") {
      if (!Array.isArray(v.columns) || !v.columns.length || v.columns.length > LIMITS.columns || !Array.isArray(v.rows) || v.rows.length > LIMITS.rows) throw new Error("table");
      n.columns = v.columns.map(c => typeof c === "string" ? { key: string(c, 100), label: string(c, 100) } : object(c) ? { key: string(c.key, 100), label: string(c.label, 200, string(c.key, 100)) } : (() => { throw new Error("column"); })());
      if (n.columns.some(c => !c.key || forbidden.has(c.key)) || new Set(n.columns.map(c => c.key)).size !== n.columns.length) throw new Error("column");
      n.rows = v.rows.map(r => { if (!Array.isArray(r) && !object(r)) throw new Error("row"); return n.columns.map((c, i) => scalar(Array.isArray(r) ? r[i] : Object.hasOwn(r, c.key) ? r[c.key] : undefined)); });
    }
    if (n.type === "chart") {
      n.kind = v.kind ?? "bar";
      if (!["bar", "line"].includes(n.kind) || !Array.isArray(v.data) || v.data.length === 0 || v.data.length > 100) throw new Error("chart");
      n.data = v.data.map(d => { if (!object(d) || typeof d.value !== "number") throw new Error("point"); return { label: string(d.label, 100), value: finite(d.value, 0) }; });
    }
    if (fields.has(n.type)) {
      if (++fieldCount > LIMITS.fields) throw new Error("fields");
      n.name = string(v.name, 60);
      if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(n.name) || forbidden.has(n.name) || names.has(n.name)) throw new Error("field");
      names.add(n.name); n.required = v.required === true;
      if (n.type === "checkbox") n.value = v.value === true;
      else if (n.type === "slider") {
        n.min = finite(v.min, 0); n.max = finite(v.max, 100); n.step = finite(v.step, 1); n.value = finite(v.value, n.min);
        if (n.max <= n.min || n.step <= 0 || n.step > n.max - n.min || n.value < n.min || n.value > n.max) throw new Error("slider");
      } else { n.value = string(v.value, 2000); n.placeholder = string(v.placeholder, 200); }
      if (["select", "radio"].includes(n.type)) {
        if (!Array.isArray(v.options) || !v.options.length || v.options.length > 50) throw new Error("options");
        n.options = v.options.map(o => typeof o === "string" ? { label: string(o, 200), value: string(o, 200) } : object(o) ? { label: string(o.label, 200), value: string(o.value, 200) } : (() => { throw new Error("option"); })());
        if (new Set(n.options.map(o => o.value)).size !== n.options.length || n.options.some(o => !o.value)) throw new Error("options");
        if (n.value && !n.options.some(o => o.value === n.value)) throw new Error("value");
      }
    }
    return n;
  }
  return { title: string(raw.title, 200), items: raw.items.map(v => node(v, 0)) };
}

export function numberValue(value) {
  const text = String(value).trim().replace(/[,，\s¥￥$€£]/gu, "");
  const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))([%万亿]?)$/u.exec(text);
  if (!match) return null;
  const number = Number(match[1]) * ({ "%": .01, "万": 1e4, "亿": 1e8 }[match[2]] ?? 1);
  return Number.isFinite(number) ? number : null;
}
export function tableRows(rows, query, column = -1, direction = 0, locale = "zh-CN") {
  const needle = query.trim().toLocaleLowerCase(locale);
  const result = rows.filter(row => row.some(cell => cell.toLocaleLowerCase(locale).includes(needle)));
  if (column >= 0 && direction) result.sort((a, b) => {
    const x = numberValue(a[column]), y = numberValue(b[column]);
    return direction * (x !== null && y !== null ? x - y : a[column].localeCompare(b[column], locale, { numeric: true }));
  });
  return result;
}
