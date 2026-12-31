import { esc } from "../helpers.js";

/* Explanation behind an "i" button: a title attribute only shows on hover,
 * which a phone does not have. */

const INFO_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v6M12 7.5v.5"></path></svg>';

export const INFO_CSS = `
  .top { display: flex; align-items: flex-start; }
  .top .card-header { flex: 1; min-width: 0; }
  .info { flex: none; width: 44px; height: 44px; margin: 10px 6px 0 0; padding: 0; border: 0; border-radius: 50%;
    background: transparent; color: var(--secondary-text-color); cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; }
  .info:hover, .info[aria-expanded="true"] { color: var(--primary-text-color); }
  .info:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }
  .help { margin: 0 0 10px; padding: 10px 12px; border-radius: var(--ha-border-radius-md, 8px);
    background: var(--secondary-background-color, rgba(127,127,127,0.12)); }
  .help dt { font-weight: var(--ha-font-weight-medium, 500); }
  .help dd { margin: 0 0 8px; color: var(--secondary-text-color); }
  .help dd:last-child { margin-bottom: 0; }
  .summary { margin: 0 0 10px; color: var(--secondary-text-color); }`;

/** Card header with the title and, when there is something to explain, the "i" button. */
export function cardTop(title, label, open, hasHelp) {
  const button = hasHelp
    ? `<button class="info" type="button" aria-label="${esc(label || "Explanation")}" aria-expanded="${open ? "true" : "false"}">${INFO_ICON}</button>`
    : "";
  if (!title && !button) return "";
  return `<div class="top"><div class="card-header">${esc(title || "")}</div>${button}</div>`;
}

/** The explanation: [[term, text], ...]; entries without a text are left out. */
export function helpPanel(items) {
  const rows = items.filter(([, text]) => text).map(([term, text]) => `<dt>${esc(term)}</dt><dd>${esc(text)}</dd>`);
  return rows.length ? `<dl class="help">${rows.join("")}</dl>` : "";
}

/** Open and close the explanation of a card with its "i" button. */
export function wireInfo(card) {
  const button = card.shadowRoot?.querySelector(".info");
  if (!button) return;
  button.addEventListener("click", () => {
    card._helpOpen = !card._helpOpen;
    card._render();
    card.shadowRoot.querySelector(".info")?.focus();
  });
}

/**
 * One sentence on how a price compares with the market: `better` and `worse`
 * are sentences with {p} for the percentage. Empty without a clear difference.
 */
export function compareSentence(you, market, higherIsBetter, better, worse, format) {
  if (you == null || market == null || !market || !better || !worse) return "";
  const rel = (you - market) / Math.abs(market);
  if (!Number.isFinite(rel) || Math.abs(rel) < 0.0005) return "";
  const good = higherIsBetter ? rel > 0 : rel < 0;
  return (good ? better : worse).replace("{p}", format(Math.abs(rel)));
}
