import test from "node:test";
import assert from "node:assert/strict";
import { fillDraft } from "../web/composer.mjs";
const api = snapshot => ({ signal: new AbortController().signal, session: { getActive: () => snapshot } });
test("actions cannot fill a different conversation or a generating conversation", async () => {
  const doc = { querySelector() { throw Error("must not touch composer"); } };
  assert.equal(await fillDraft(doc, api(null), "original", "text", x => x), "changed");
  assert.equal(await fillDraft(doc, api({ id: "other" }), "original", "text", x => x), "changed");
  assert.equal(await fillDraft(doc, api({ id: "original", running: true }), "original", "text", x => x), "busy");
});
test("a missing conversation never falls back to an unrelated composer", async () => {
  const selectors = [];
  const doc = { querySelector(s) { selectors.push(s); return null; } };
  assert.equal(await fillDraft(doc, api({ id: "original", running: false }), "original", "text", x => x), "missing");
  assert.deepEqual(selectors, ['[data-cx-region="conversation"]']);
});
