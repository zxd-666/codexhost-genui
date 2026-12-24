import { LANGUAGES, MARKER, mountComponent } from "../shared/component.mjs";
import { fillDraft } from "./composer.mjs";

const ASSISTANT = '[data-chat-flow-kind="assistant-step"]';

export function activate(api) {
  const doc = document, win = doc.defaultView;
  const records = new Map();
  const expanded = new Set();
  let scheduled = false, disposed = false;
  const language = () => api.locale || doc.documentElement.lang || win.navigator.language;
  let locale = language();
  function remove(block, record) {
    record.cleanup();
    record.mount.dispose();
    records.delete(block);
  }
  function scan() {
    scheduled = false;
    if (disposed || api.signal.aborted) return;
    const current = api.session.getActive();
    const region = doc.querySelector('[data-cx-region="conversation"]');
    const sessionId = current?.id;
    for (const block of expanded) if (!block.isConnected) expanded.delete(block);
    for (const [block, record] of records) {
      if (!region?.contains(block) || record.sessionId !== sessionId || record.mount.container.parentElement !== block) remove(block, record);
    }
    if (!region || !sessionId) return;
    for (const block of region.querySelectorAll(`${ASSISTANT} .md-code-block`)) {
      if (block.closest('[data-chat-group-part="reasoning"], [data-turn-process-inline], [data-cx-web-ext-mount]')) continue;
      const content = block.querySelector(":scope > [data-code-block-content]");
      const source = content?.querySelector("pre code")?.textContent;
      if (source === undefined) continue;
      const banner = block.querySelector("[data-code-block-banner]");
      const hasLanguage = banner && [...banner.querySelectorAll("span, div")].some(n => n.childElementCount === 0 && LANGUAGES.has(n.textContent.trim()));
      if (!hasLanguage && !MARKER.test(source.slice(0, 2048))) continue;
      // Historical fences can contain only an eight-line preview. Ask the native
      // code block to expose its source before parsing, and restore it on unload.
      if (block.dataset.codeFolded === "true") {
        const toggle = block.querySelector("[data-code-fold-toggle]");
        if (toggle) { expanded.add(block); toggle.click(); }
        continue;
      }
      // Render complete replies only: editing a partial JSON
      // object must not replace a user's active form while tokens arrive.
      if (block.closest("[data-streaming]")) continue;
      const record = records.get(block);
      if (record?.source === source && record.locale === locale) continue;
      if (record) remove(block, record);
      const mount = api.dom.mount(block, "prepend");
      if (!mount) continue;
      const cleanup = mountComponent(api, block, mount.container, source, locale,
        (message, t) => fillDraft(doc, api, sessionId, message, t));
      records.set(block, { source, locale, mount, cleanup, sessionId });
    }
  }
  function schedule() {
    if (!scheduled && !disposed) { scheduled = true; win.queueMicrotask(scan); }
  }
  const observer = new win.MutationObserver(mutations => {
    const nextLocale = language();
    if (nextLocale !== locale) { locale = nextLocale; schedule(); return; }
    // Do not rescan the entire conversation when a local table/filter changes.
    if (mutations.some(m => !(m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest('[data-cx-web-ext-mount="genui"]') && !(m.type === "childList" && m.removedNodes.length === 0 && [...m.addedNodes].every(n => n.nodeType === 1 && n.matches('[data-cx-web-ext-mount="genui"]'))))) schedule();
  });
  observer.observe(doc.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["lang", "data-streaming", "data-code-folded"] });
  const stopLocale = api.onLocaleChange?.(value => { locale = value; schedule(); });
  const unsubscribe = api.session.onChange(schedule);
  function dispose() {
    if (disposed) return; disposed = true; observer.disconnect(); unsubscribe(); stopLocale?.();
    for (const [block, record] of records) remove(block, record);
    for (const block of expanded) if (block.isConnected && block.dataset.codeFolded === "false") block.querySelector("[data-code-fold-toggle]")?.click();
    expanded.clear();
  }
  api.signal.addEventListener("abort", dispose, { once: true });
  scan();
  return dispose;
}
