/* Hooking the custom element registry and registering the cards. */

import { EnergyPriceAverageCard } from "./cards/average-card.js";
import { EnergyPriceGraphCard } from "./cards/graph-card.js";
import { EnergyPriceHoursCard } from "./cards/hours-card.js";
import { EnergyPriceWaterCard } from "./cards/water-card.js";
import { patchStatisticsCard } from "./chart/patch-card.js";
import { patchChartBase } from "./chart/patch-chart.js";
import { AVG_CARD, GRAPH_CARD, HOURS_CARD, MARK, TAG, WATER_CARD } from "./constants.js";
import { extendView, TARGETS } from "./inject.js";
import { checkActive, PATCHED, report } from "./report.js";

export function patchStrategy(tag, ctor) {
  const target = TARGETS[tag];
  if (!target) return;
  if (!ctor || typeof ctor.generate !== "function" || ctor[MARK]) return;

  const original = ctor.generate;
  ctor.generate = async function (config, hass, ...rest) {
    const view = await original.call(this, config, hass, ...rest);
    const tab = target.resources ? target.resources[config?.resource] : target;
    if (!tab) return view; // a resource without a card of ours
    try {
      await extendView(tab, view, config, hass);
      report(hass, "ok", tab.key);
    } catch (e) {
      console.error(TAG, "injection failed, dashboard left unchanged", e);
      report(hass, "failed", tab.key, e);
    }
    return view;
  };
  ctor[MARK] = true;
  PATCHED.add(target.key);
  console.info(TAG, `active on ${target.key}`);
}

// The energy strategies are only loaded when the Energy dashboard is opened.
// We hook the custom element registry so we can patch them before first use:
// - define(): patch when the strategy is registered;
// - get(): the dashboard looks the strategy up right before calling
//   generate(), so patching there is deterministic.
// The frontend may replace window.customElements with a scoped-registry
// polyfill after this module has run, so we (re)install the hooks on every
// registry object we see.
const HOOK = "__energyPriceGraphHooked";
let watching = false;

export function installRegistryHooks() {
  const reg = window.customElements;
  if (!reg || reg[HOOK]) return;
  const define = reg.define;
  const get = reg.get;
  try {
    reg.define = function (name, ctor, options) {
      if (name in TARGETS) patchStrategy(name, ctor);
      return define.call(this, name, ctor, options);
    };
    reg.get = function (name) {
      const ctor = get.call(this, name);
      if (ctor && name in TARGETS) patchStrategy(name, ctor);
      return ctor;
    };
    reg[HOOK] = true;
  } catch (e) {
    console.warn(TAG, "could not hook custom element registry", e);
  }
  defineAverageCard(reg, get);
  for (const tag of Object.keys(TARGETS)) {
    const existing = get.call(reg, tag);
    if (existing) patchStrategy(tag, existing);
    reg
      .whenDefined(tag)
      .then(() => patchStrategy(tag, get.call(reg, tag)))
      .catch(() => {});
  }
  reg
    .whenDefined("hui-statistics-graph-card")
    .then(() => patchStatisticsCard(get.call(reg, "hui-statistics-graph-card")))
    .catch(() => {});
  reg
    .whenDefined("ha-chart-base")
    .then(() => patchChartBase(get.call(reg, "ha-chart-base")))
    .catch(() => {});
  if (!watching) {
    watching = true;
    reg
      .whenDefined("ha-panel-energy")
      .then(() => setTimeout(checkActive, 20000))
      .catch(() => {});
  }
}

/**
 * Define the card on a registry. The frontend may swap window.customElements
 * for a scoped-registry polyfill after this module ran, so this is called for
 * every registry we hook; each gets its own subclass because a constructor
 * can only be registered once.
 */
function defineAverageCard(reg, get) {
  const cards = [
    [AVG_CARD, EnergyPriceAverageCard],
    [HOURS_CARD, EnergyPriceHoursCard],
    [WATER_CARD, EnergyPriceWaterCard],
    [GRAPH_CARD, EnergyPriceGraphCard],
  ];
  for (const [tag, base] of cards) {
    try {
      if (!get.call(reg, tag)) reg.define(tag, class extends base {});
    } catch (e) {
      console.warn(TAG, `could not define ${tag}`, e);
    }
  }
}

/** Offer the cards in the "Add card" dialog of a dashboard. */
export function registerCardPicker() {
  const w = globalThis.window;
  if (!w || w.__energyPriceGraphCards) return;
  w.__energyPriceGraphCards = true;
  w.customCards = w.customCards || [];
  const docs = "https://github.com/Gtolsma/HA-Energy-Price-Graph#-cards-on-your-own-dashboards";
  w.customCards.push(
    {
      type: GRAPH_CARD,
      name: "Energy Price Graph",
      description: "Electricity or gas price with upcoming prices and markers, like on the Energy dashboard.",
      documentationURL: docs,
    },
    {
      type: AVG_CARD,
      name: "Energy Price Graph: average price",
      description: "What you paid and received per kWh compared with the market.",
      documentationURL: docs,
    },
    {
      type: HOURS_CARD,
      name: "Energy Price Graph: cheap and expensive hours",
      description: "Today's cheapest and most expensive hours as bars.",
      documentationURL: docs,
    },
    {
      type: WATER_CARD,
      name: "Energy Price Graph: water costs",
      description: "Water consumption, price and costs compared with the previous period.",
      documentationURL: docs,
    }
  );
}
