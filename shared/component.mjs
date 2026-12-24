import { parseSpec } from "./spec.mjs";
import { renderSpec } from "./render.mjs";
import { translator } from "./i18n.mjs";

export const LANGUAGES = new Set(["codex-ui", "dsh-ui"]);
export const MARKER = /"\$schema"\s*:\s*"codex-ui"/u;

export function mountComponent(api, block, container, source, locale, fill) {
  const doc = block.ownerDocument;
  const controller = new doc.defaultView.AbortController();
  const { signal } = controller;
  const t = translator(locale);
  const root = doc.createElement("section");
  root.className = "gui-root";
  const body = doc.createElement("div");
  root.append(body);
  container.append(root);
  const unmark = name => { if (!api.signal.aborted) api.dom.unmark(block, name); };
  try {
    renderSpec(body, parseSpec(source), { t, locale, signal, onAction(action, values) {
      if (api.signal.aborted || signal.aborted || !root.isConnected) return t("changed");
      return fill(`${t("result")}\n${JSON.stringify({ action, values }, null, 2)}`, t);
    } });
    api.dom.mark(block, "source");
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "gui-source-button";
    button.textContent = t("source");
    button.setAttribute("aria-expanded", "false");
    root.append(button);
    button.addEventListener("click", () => {
      const show = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded", String(show));
      button.textContent = t(show ? "hide" : "source");
      if (show) api.dom.mark(block, "show-source"); else unmark("show-source");
    }, { signal });
  } catch {
    const error = doc.createElement("p");
    error.className = "gui-error";
    error.textContent = t("invalid");
    body.replaceChildren(error);
  }
  return () => {
    controller.abort();
    unmark("source");
    unmark("show-source");
    root.remove();
  };
}
