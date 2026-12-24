export async function pasteDraft(input, text, t, isCurrent) {
  const doc = input.ownerDocument;
  input.focus({ preventScroll: true });
  if (!isCurrent() || doc.activeElement !== input) return t("changed");
  const range = doc.createRange(); range.selectNodeContents(input); range.collapse(false);
  const selection = doc.getSelection(); if (!selection) return t("failed"); selection.removeAllRanges(); selection.addRange(range);
  const win = doc.defaultView, clipboardData = new win.DataTransfer(); clipboardData.setData("text/plain", text);
  const handled = !input.dispatchEvent(new win.ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true, composed: true }));
  if (!handled && !doc.execCommand("insertText", false, text)) return t("failed");
  // Native editors may commit the draft DOM after handling paste.
  await new Promise(resolve => win.requestAnimationFrame(resolve));
  if (!input.isConnected || !isCurrent()) return t("changed");
  // ProseMirror may render one paragraph per line and collapse indentation.
  // Values are JSON-escaped, so only whitespace outside the values is ignored.
  const normalize = value => value.split(/\r?\n/u).map(line => line.trim()).filter(Boolean).join("\n");
  return normalize(input.innerText) === normalize(text) ? t("filled") : t("failed");
}
