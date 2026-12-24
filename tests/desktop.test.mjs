import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { desktopScript } from "../scripts/desktop.mjs";

test("Desktop v1 entry is current and registers exactly once without starting the UI", async () => {
  const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url)));
  assert.equal(manifest.desktop.apiVersion, 1);
  const script = await readFile(new URL("../" + manifest.desktop.script, import.meta.url), "utf8");
  assert.equal(script, await desktopScript());
  const definitions = [];
  runInNewContext(script, { define: value => definitions.push(value) });
  assert.equal(definitions.length, 1);
  assert.equal(typeof definitions[0].activate, "function");
});
