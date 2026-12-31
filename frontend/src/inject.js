/* Placing the cards in the views of the Energy dashboard. */

import { averageCard, gasCard, hoursCard, priceCard, waterCard } from "./card-configs.js";
import { TAG } from "./constants.js";
import { findPriceEntities } from "./energy-prefs.js";
import { labels } from "./labels.js";
import { loadOptions, OPT } from "./options.js";

/**
 * Electricity tab: average price card directly below Energy distribution,
 * in the sidebar on large screens and in the main column on small screens.
 */
function injectAverage(view, card) {
  // Older frontends: flat card list with a sidebar position.
  if (Array.isArray(view.cards)) {
    const idx = view.cards.findIndex((c) => c.type === "energy-distribution");
    view.cards.splice(idx + 1, 0, { ...card, view_layout: { position: "sidebar" } });
    return;
  }
  const sidebarCards = view.sidebar?.sections?.[0]?.cards;
  if (Array.isArray(sidebarCards)) {
    const idx = sidebarCards.findIndex((c) => c.type === "energy-distribution");
    sidebarCards.splice(idx + 1, 0, card);
    // Small screens: the sidebar is hidden and the strategy repeats its cards
    // as single-column sections; do the same right after Energy distribution.
    const sections = view.sections || [];
    const sIdx = sections.findIndex(
      (s) => s.visibility && (s.cards || []).some((c) => c.type === "energy-distribution")
    );
    const visibility = sIdx !== -1
      ? sections[sIdx].visibility
      : [{ condition: "view_columns", max: 1 }];
    sections.splice(sIdx + 1, 0, { type: "grid", column_span: 1, visibility, cards: [card] });
    return;
  }
  // No sidebar: top of the first section.
  const first = (view.sections || [])[0];
  if (first) first.cards = [card, ...(first.cards || [])];
}

/**
 * Older Home Assistant versions build the Energy views as a flat list of
 * cards (masonry / sidebar view) instead of sections.
 */
function injectIntoCards(view, card) {
  if (!Array.isArray(view.cards)) return false;
  const idx = view.cards.findIndex((c) => c.type === "energy-usage-graph");
  view.cards.splice(idx === -1 ? 0 : idx + 1, 0, card);
  return true;
}

/** Electricity tab: card directly after the energy usage graph. */
function injectElectricity(view, card) {
  if (injectIntoCards(view, card)) return true;
  for (const section of view.sections || []) {
    const cards = section.cards || [];
    const idx = cards.findIndex((c) => c.type === "energy-usage-graph");
    if (idx !== -1) {
      cards.splice(idx + 1, 0, card);
      return true;
    }
  }
  // No usage graph (e.g. hidden): put it at the top of the main section.
  const main = (view.sections || []).find((s) => s.column_span === 3);
  if (main) {
    main.cards = [card, ...(main.cards || [])];
    return true;
  }
  return false;
}

/**
 * Summary tab: own section directly after the section with the energy usage
 * graph. Cards injected later end up above earlier ones.
 */
function injectOverview(view, card) {
  if (injectIntoCards(view, card)) return true;
  const sections = view.sections || (view.sections = []);
  const idx = sections.findIndex((s) =>
    (s.cards || []).some((c) => c.type === "energy-usage-graph")
  );
  const newSection = { type: "grid", cards: [card] };
  if (idx !== -1) sections.splice(idx + 1, 0, newSection);
  else sections.push(newSection);
  return true;
}

/**
 * Gas tab: price graph below the gas consumption graph and its totals table,
 * which share a row (2/3 + 1/3), so that row stays intact.
 */
function injectGas(view, card) {
  const after = (cards) => {
    let idx = -1;
    cards.forEach((c, i) => {
      if (["energy-gas-graph", "energy-resource-graph", "energy-sources-table"].includes(c.type)) idx = i;
    });
    return idx;
  };
  if (Array.isArray(view.cards)) {
    view.cards.splice(after(view.cards) + 1, 0, card);
    return true;
  }
  for (const section of view.sections || []) {
    const cards = section.cards || [];
    const idx = after(cards);
    if (idx !== -1) {
      cards.splice(idx + 1, 0, card);
      return true;
    }
  }
  const first = (view.sections || [])[0];
  if (first) first.cards = [...(first.cards || []), card];
  return !!first;
}

/** Water tab: card below the water consumption graph and the sources table. */
function injectWater(view, card) {
  const after = (cards) => {
    let idx = -1;
    cards.forEach((c, i) => {
      if (["energy-water-graph", "energy-resource-graph", "energy-sources-table"].includes(c.type)) idx = i;
    });
    return idx;
  };
  if (Array.isArray(view.cards)) {
    view.cards.splice(after(view.cards) + 1, 0, card);
    return true;
  }
  for (const section of view.sections || []) {
    const cards = section.cards || [];
    const idx = after(cards);
    if (idx !== -1) {
      cards.splice(idx + 1, 0, card);
      return true;
    }
  }
  const first = (view.sections || [])[0];
  if (first) first.cards = [...(first.cards || []), card];
  return !!first;
}

export const TARGETS = {
  "energy-view-strategy": { key: "electricity", inject: injectElectricity },
  "energy-overview-view-strategy": { key: "overview", inject: injectOverview },
  "gas-view-strategy": { key: "gas", inject: injectGas },
  "water-view-strategy": { key: "water", inject: injectWater },
  // Home Assistant 2027.1 builds the Gas and Water tabs with one strategy and
  // names the resource in its config.
  "energy-resource-view-strategy": {
    key: "resource",
    resources: {
      gas: { key: "gas", inject: injectGas },
      water: { key: "water", inject: injectWater },
    },
  },
};

/** Add our cards to a generated Energy view. */
export async function extendView(target, view, config, hass) {
  await loadOptions(hass);
  const found = await findPriceEntities(hass);
  const key = config?.collection_key || "energy_dashboard";
  const L = labels(hass);
  if (target.key === "water") {
    if (OPT.water) target.inject(view, waterCard(key, L));
    return;
  }
  const showGas = (tab) => OPT.gas && found.gas && OPT.gasViews.includes(tab);
  if (target.key === "gas") {
    if (showGas("gas")) target.inject(view, gasCard(found.gas, key, L));
    return;
  }
  // The average card also works without price sensors (it then shows a
  // fixed price, if configured, as the market value), so it does not
  // depend on the graph being shown.
  if (target.key === "electricity" && OPT.average) {
    injectAverage(view, averageCard(found, key, L));
  }
  // Injected after the average card at the same place, so it ends up above it.
  if (
    target.key === "electricity" &&
    OPT.showHoursCard &&
    (OPT.cheapestHours > 0 || OPT.expensiveHours > 0 || OPT.blockHours > 0)
  ) {
    injectAverage(view, hoursCard(found, key, L));
  }
  // Summary tab: the gas graph goes first, so the electricity graph that is
  // injected next ends up above it.
  if (target.key === "overview" && showGas("overview")) {
    target.inject(view, gasCard(found.gas, key, L));
  }
  if (!OPT.views.includes(target.key)) return;
  if (!found.imp && !found.exp) {
    console.info(TAG, "no price sensor found, no price graph added");
    return;
  }
  target.inject(view, priceCard(found, key, L));
}
