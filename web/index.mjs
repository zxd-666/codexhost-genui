import { parseSpec, LIMITS } from "../shared/spec.mjs";
import { renderSpec } from "../shared/render.mjs";
import { translator } from "../shared/i18n.mjs";
import { fillDraft } from "./composer.mjs";

const LANGUAGES = new Set(["codex-ui", "dsh-ui"]);
const MARKER = /"\$schema"\s*:\s*"codex-ui"/u;
const ASSISTANT = '[data-chat-flow-kind="assistant-step"]';

export function activate(api) {
  const doc = document, win = doc.defaultView;
  const records = new Map();
  const expanded = new Set();
  let scheduled = false, disposed = false;
  const language = () => doc.documentElement.lang || win.navigator.language;
  let locale = language();
  let t = translator(locale);
  const unmark = (block, name) => { if (!api.signal.aborted) api.dom.unmark(block, name); };
  function remove(block, record) {
    record.controller.abort(); record.mount.dispose();
    unmark(block, "source"); unmark(block, "show-source");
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
      // First release renders complete replies only: editing a partial JSON
      // object must not replace a user's active form while tokens arrive.
      if (block.closest("[data-streaming]")) continue;
      let record = records.get(block);
      if (record?.source === source && record.locale === locale) continue;
      if (record) remove(block, record);
      const mount = api.dom.mount(block, "prepend");
      if (!mount) continue;
      const controller = new win.AbortController();
      const root = doc.createElement("section"); root.className = "gui-root";
      const body = doc.createElement("div"); root.append(body); mount.container.append(root);
      record = { source, locale, mount, controller, sessionId }; records.set(block, record);
      try {
        if (source.length > LIMITS.source) throw new Error("size");
        const spec = parseSpec(source);
        renderSpec(body, spec, { t, locale, signal: controller.signal, onAction: (action, values) => {
          if (disposed || controller.signal.aborted || !block.isConnected) return t("changed");
          const message = `${t("result")}\n${JSON.stringify({ action, values }, null, 2)}`;
          return fillDraft(doc, api, sessionId, message, t);
        } });
        api.dom.mark(block, "source");
        const button = doc.createElement("button"); button.type = "button"; button.className = "gui-source-button"; button.textContent = t("source"); button.setAttribute("aria-expanded", "false"); root.append(button);
        button.addEventListener("click", () => {
          const show = button.getAttribute("aria-expanded") !== "true";
          button.setAttribute("aria-expanded", String(show)); button.textContent = t(show ? "hide" : "source");
          if (show) api.dom.mark(block, "show-source"); else unmark(block, "show-source");
        }, { signal: controller.signal });
      } catch {
        const error = doc.createElement("p"); error.className = "gui-error"; error.textContent = t("invalid"); body.replaceChildren(error);
      }
    }
  }
  function schedule() {
    if (!scheduled && !disposed) { scheduled = true; win.queueMicrotask(scan); }
  }
  const observer = new win.MutationObserver(mutations => {
    const nextLocale = language();
    if (nextLocale !== locale) { locale = nextLocale; t = translator(locale); schedule(); return; }
    // Do not rescan the entire conversation when a local table/filter changes.
    if (mutations.some(m => !(m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest('[data-cx-web-ext-mount="genui"]') && !(m.type === "childList" && m.removedNodes.length === 0 && [...m.addedNodes].every(n => n.nodeType === 1 && n.matches('[data-cx-web-ext-mount="genui"]'))))) schedule();
  });
  observer.observe(doc.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["lang", "data-streaming", "data-code-folded"] });
  const unsubscribe = api.session.onChange(schedule);
  function dispose() {
    if (disposed) return; disposed = true; observer.disconnect(); unsubscribe();
    for (const [block, record] of records) remove(block, record);
    for (const block of expanded) if (block.isConnected && block.dataset.codeFolded === "false") block.querySelector("[data-code-fold-toggle]")?.click();
    expanded.clear();
  }
  api.signal.addEventListener("abort", dispose, { once: true });
  scan();
  return dispose;
}
