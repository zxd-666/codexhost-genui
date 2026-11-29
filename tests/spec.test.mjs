import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseSpec, tableRows, numberValue, LIMITS } from "../shared/spec.mjs";
const spec = items => JSON.stringify({ items });
test("demo and both table row forms parse", async () => {
  const demo = parseSpec(await readFile(new URL("../examples/demo.json", import.meta.url), "utf8"));
  assert.equal(demo.items.find(n => n.type === "table").rows[0][1], "1,024");
  assert.deepEqual(parseSpec(spec([{ type: "table", columns: ["name"], rows: [["A"], { name: "B" }] }])).items[0].rows, [["A"], ["B"]]);
});
test("numeric filtering and stable three-state sorting leave original data unchanged", () => {
  const rows = [["A", "1,024"], ["B", "256"], ["C", "768"]];
  assert.deepEqual(tableRows(rows, "", 1, 1).map(r => r[0]), ["B", "C", "A"]);
  assert.deepEqual(tableRows(rows, "", 1, -1).map(r => r[0]), ["A", "C", "B"]);
  assert.deepEqual(tableRows(rows, "", 1, 0), rows);
  assert.deepEqual(tableRows(rows, "b"), [["B", "256"]]);
  assert.equal(numberValue("¥1.2万"), 12000); assert.equal(numberValue("20%"), .2); assert.equal(numberValue("unknown"), null);
});
test("untrusted specs cannot select executable components or dangerous identifiers", () => {
  for (const n of [{ type: "script", text: "alert(1)" }, { type: "input", name: "__proto__" }, { type: "input", name: "constructor" }, { type: "button", action: "javascript:alert(1)" }, { type: "slider", name: "x", min: 10, max: 0 }, { type: "chart", data: [{ label: "A", value: "NaN" }] }]) assert.throws(() => parseSpec(spec([n])));
  assert.throws(() => parseSpec(spec([{ type: "input", name: "same" }, { type: "checkbox", name: "same" }])));
  assert.throws(() => parseSpec(spec([{ type: "table", columns: ["constructor"], rows: [{}] }])));
  assert.throws(() => parseSpec(spec([{ type: "table", columns: [{ label: "missing key" }], rows: [{}] }])));
  assert.throws(() => parseSpec(spec([{ type: "table", columns: ["x".repeat(101)], rows: [{}] }])));
  assert.throws(() => parseSpec(spec([{ type: "chart", data: [{ label: "missing value" }] }])));
});
test("resource budgets reject oversized source, nodes and tables", () => {
  assert.throws(() => parseSpec(" ".repeat(LIMITS.source + 1)));
  assert.throws(() => parseSpec(spec(Array.from({ length: LIMITS.nodes + 1 }, () => ({ type: "text", text: "x" })))));
  assert.throws(() => parseSpec(spec([{ type: "table", columns: ["a"], rows: Array(201).fill(["x"]) }])));
  let n = { type: "text", text: "x" }; for (let i = 0; i < 10; i++) n = { type: "row", items: [n] }; assert.throws(() => parseSpec(spec([n])));
});
test("HTML remains plain text and unknown properties are not carried into the renderer", () => {
  assert.deepEqual(parseSpec(spec([{ type: "text", text: '<img src=x onerror="alert(1)">', onclick: "alert(1)" }])).items[0], { type: "text", text: '<img src=x onerror="alert(1)">' });
});
