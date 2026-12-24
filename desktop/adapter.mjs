import { LANGUAGES, MARKER, mountComponent } from "../shared/component.mjs";
import { pasteDraft } from "../shared/paste.mjs";

// Desktop v1 exposes DOM ownership but no Web session API. Only inspect
// final answers in the active Codex transcript, never user or tool output.
const ANSWER = '[data-local-conversation-final-assistant]:not([data-local-conversation-final-assistant="false"]), [data-turn-response="answer"]';
const INACTIVE = '[hidden], [inert], [aria-hidden="true"], [data-codex-inactive-chat-pane]';
const STREAM = '[data-streaming]:not([data-streaming="false"]), [data-content-streaming="true"], [data-turn-finishing]:not([data-turn-finishing="false"])';
const EXCLUDE = '[data-user-message-bubble], [data-markdown-user-message], [data-codex-composer-root], [data-codex-composer-request], .gui-desktop';
const CARD = "[data-codex-composer-root]";
const visible = node => !node.closest(INACTIVE) && node.getClientRects().length && getComputedStyle(node).visibility === "visible";

function conversationKey() {
  const portals = document.querySelectorAll("[data-above-composer-conversation-id]");
  const ids = new Set([...portals].filter(n => !n.closest(INACTIVE)).map(n => n.dataset.aboveComposerConversationId).filter(Boolean));
  if (ids.size > 1) return null;
  return JSON.stringify([location.pathname, location.search, location.hash, ...ids]);
}

function composer() {
  const editors = [...document.querySelectorAll(`${CARD} :is([data-codex-composer], .ProseMirror[role="textbox"])`)]
    .filter(input => input.isContentEditable && visible(input) &&
      !input.closest('[data-codex-composer-request], [data-comment-reply-composer], [data-composer-placement="home"]'));
  if (editors.length !== 1) return;
  const input = editors[0], card = input.closest(CARD);
  if (card.querySelector("[data-codex-composer-request], [data-codex-composer-request-navigation]")) return;
  return input;
}

function busy(card) {
  return [...card.querySelectorAll('button[aria-label], [data-composer-navigation-target="stop"]')]
    .some(n => (n.dataset.composerNavigationTarget === "stop" || /^(?:停止(?:生成|回复|响应|运行)?|stop(?: generating| response| turn| streaming)?)$/iu.test(n.ariaLabel?.trim())) && visible(n));
}

function fillDesktop(api, block, answer, key, text, t) {
  const current = () => !api.signal.aborted && key && key === conversationKey() &&
    block.closest(ANSWER) === answer && visible(block) && !block.closest(STREAM);
  if (!current()) return t("changed");
  const input = composer();
  if (!input) return t("missing");
  const card = input.closest(CARD);
  if (busy(card)) return t("busy");
  const extras = '[data-composer-attachment-pill], [data-composer-attachments]:not([data-visible-attachments="false"]) > *, [data-composer-attachments][data-visible-attachments="true"], [data-attachment-id], [data-appshot-attachment-card], [data-composer-annotations]';
  if (input.innerText.trim() || input.querySelector('[contenteditable="false"], img') ||
      [...card.querySelectorAll(extras)].some(visible)) return t("draft");
  return pasteDraft(input, text, t, () => current() && composer() === input && !busy(card));
}

function sourceOf(block) {
  const code = block.querySelector("[data-code-block-source] code, pre code, :scope > code");
  const source = code?.dataset.markdownCopyText || code?.textContent || block.dataset.markdownCopyText;
  if (!source) return;
  const language = block.dataset.language || code?.dataset.language || code?.className.match(/(?:^|\s)language-([^\s]+)/u)?.[1];
  if (LANGUAGES.has(language) || MARKER.test(source.slice(0, 2048))) return source;
}

export function activate(api) {
  const records = new Map();
  let frame, disposed = false;
  let locale = api.locale || document.documentElement.lang || navigator.language;
  function remove(block) {
    const record = records.get(block);
    record.cleanup();
    record.container.remove();
    records.delete(block);
  }
  function scan() {
    frame = undefined;
    if (disposed || api.signal.aborted) return;
    const seen = new Set();
    for (const node of document.querySelectorAll(`:is(${ANSWER}) :is([data-code-block], pre)`)) {
      const block = node.closest("[data-code-block]") || node;
      if (seen.has(block) || block.closest(`${INACTIVE}, ${STREAM}, ${EXCLUDE}`)) continue;
      const answer = block.closest(ANSWER);
      if (!answer || block.querySelector("[data-code-block-pending]")) continue;
      const source = sourceOf(block);
      if (!source) continue;
      seen.add(block);
      const old = records.get(block);
      if (old?.source === source && old.answer === answer && old.locale === locale &&
          old.container.parentNode === block && old.container.firstElementChild) continue;
      if (old) remove(block);
      const container = document.createElement("div");
      container.className = "gui-desktop";
      api.dom.mount(container, block, "prepend");
      // Re-rendering the same reply (for example on a locale change) must
      // never rebind its actions to a newly active conversation.
      const key = old?.answer === answer ? old.key : conversationKey();
      const cleanup = mountComponent(api, block, container, source, locale,
        (text, t) => fillDesktop(api, block, answer, key, text, t));
      records.set(block, { source, answer, key, locale, container, cleanup });
    }
    for (const block of records.keys()) if (!seen.has(block)) remove(block);
  }
  function schedule() {
    if (!disposed && frame === undefined) frame = requestAnimationFrame(scan);
  }
  const observer = new MutationObserver(changes => {
    if (!api.onLocaleChange) locale = document.documentElement.lang || navigator.language;
    if (changes.some(({ target }) => !(target.nodeType === 1 ? target : target.parentElement)?.closest(".gui-desktop"))) schedule();
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ["lang", "data-local-conversation-final-assistant", "data-turn-response",
      "data-streaming", "data-content-streaming", "data-turn-finishing", "data-code-block-pending",
      "data-codex-inactive-chat-pane", "inert", "hidden", "aria-hidden", "data-markdown-copy-text", "data-language"] });
  const stopLocale = api.onLocaleChange?.(next => { locale = next; schedule(); });
  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
    stopLocale?.();
    for (const block of records.keys()) remove(block);
  }
  api.signal.addEventListener("abort", dispose, { once: true });
  scan();
  return dispose;
}
