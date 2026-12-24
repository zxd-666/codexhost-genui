import { pasteDraft } from "../shared/paste.mjs";

// Web DOM adapter. Uses the native paste channel, never host React internals.
export async function fillDraft(doc, api, sessionId, text, t) {
  const active = api.session.getActive();
  if (!active || active.id !== sessionId) return t("changed");
  if (active.running) return t("busy");
  const region = doc.querySelector('[data-cx-region="conversation"]');
  if (!region) return t("missing");
  const visible = el => el.getClientRects().length && !el.closest('[hidden], [inert], [aria-hidden="true"]');
  const cards = [...region.querySelectorAll("[data-composer-card]")].filter(visible);
  const candidates = cards.map(card => ({ card, input: card.querySelector("[data-composer-input]") })).filter(({ card, input }) => input?.isContentEditable && visible(input) && !card.closest("[data-codex-composer-request]"));
  if (candidates.length !== 1) return t("missing");
  const { card, input } = candidates[0];
  if (input.innerText.trim() || input.querySelector('[contenteditable="false"], img') || [...card.querySelectorAll('[data-composer-annotations], [role="group"][aria-label="待发送附件"], [role="group"][aria-label="Pending attachments"]')].some(visible)) return t("draft");
  return pasteDraft(input, text, t, () => !api.signal.aborted && api.session.getActive()?.id === sessionId);
}
