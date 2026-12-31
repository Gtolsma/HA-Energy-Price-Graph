/* Configuration of the cards that are added to a dashboard. */

import {
  AVG_CARD,
  COMPARE_KEY,
  FINE_KEY,
  FORECAST_KEY,
  HOURS_CARD,
  LINE_KEY,
  NOW_KEY,
  OVERLAY_KEY,
  WATER_CARD,
} from "./constants.js";
import { findPriceEntities } from "./energy-prefs.js";
import { colors } from "./helpers.js";
import { labels } from "./labels.js";
import { loadOptions, OPT } from "./options.js";

/**
 * The form of the visual editor of a card on an own dashboard (the "Add
 * card" dialog). Needs a frontend with getConfigForm (2023.9 and newer);
 * older ones keep showing the YAML editor.
 */
export function editorForm(withKind) {
  const L = labels(globalThis.document?.querySelector?.("home-assistant")?.hass);
  const names = { kind: L.edKind, title: L.edTitle, collection_key: L.edKey };
  const kind = {
    name: "kind",
    selector: {
      select: {
        mode: "dropdown",
        options: [
          { value: "electricity", label: L.title },
          { value: "gas", label: L.gasTitle },
        ],
      },
    },
  };
  return {
    schema: [
      ...(withKind ? [kind] : []),
      { name: "title", selector: { text: {} } },
      { name: "collection_key", selector: { text: {} } },
    ],
    computeLabel: (field) => names[field.name] || field.name,
  };
}

export function averageCard({ imp, exp }, collectionKey, L) {
  const c = colors();
  return {
    type: `custom:${AVG_CARD}`,
    title: L.avgTitle,
    collection_key: collectionKey,
    import_entity: imp || null,
    export_entity: exp || null,
    labels: L,
    show_savings: OPT.savings,
    show_timing: OPT.timing,
    surcharge: { import: OPT.importSurcharge, export: OPT.exportSurcharge },
    colors: { import: c.import, export: c.export },
  };
}

export function hoursCard({ imp }, collectionKey, L) {
  const c = colors();
  return {
    type: `custom:${HOURS_CARD}`,
    title: L.hoursTitle,
    collection_key: collectionKey,
    import_entity: imp || null,
    labels: L,
    colors: { cheapest: c.good, expensive: c.warn, price: c.import },
    hide_when_off: true,
  };
}

/**
 * Configuration for a card that was added by hand to a dashboard: built like
 * on the Energy dashboard, with the user's own settings on top. Without a
 * collection_key the card follows the Energy date picker card of that
 * dashboard (the "_energy" collection).
 */
export async function standaloneConfig(hass, build, own) {
  await loadOptions(hass);
  const found = await findPriceEntities(hass);
  const L = labels(hass);
  const key = own?.collection_key || undefined;
  const base = build(found, key, L);
  const rest = { ...(own || {}) };
  delete rest.type;
  const cfg = { ...base, ...rest };
  if (!key) delete cfg.collection_key;
  return cfg;
}

/** Forecast entity: the chosen one, or the price sensor itself (auto). */
export function forecastEntity(chosen, priceEntity) {
  return chosen || (OPT.forecastAuto ? priceEntity : null);
}

/** Settings shared by the electricity and gas price graphs. */
function graphCard(title, entities, forecasts, collectionKey, L, hours, overlay = {}) {
  const fine = OPT.period === "auto_fine";
  const c = colors();
  return {
    type: "statistics-graph",
    title,
    entities: entities.map(({ entity, name, color }) => ({ entity, name, color })),
    stat_types: OPT.minmax ? ["mean", "min", "max"] : ["mean"],
    chart_type: "line",
    // "auto" is the card's default; leaving the key out keeps older frontends
    // (which do not know "auto") working. "auto_fine" starts at 5 minutes and
    // is adjusted to the selected date range (see patchStatisticsCard).
    ...(fine ? { period: "5minute", [FINE_KEY]: true } : OPT.period !== "auto" && { period: OPT.period }),
    energy_date_selection: true,
    collection_key: collectionKey,
    // A legend is only useful with more than one line.
    hide_legend: entities.length < 2 && !OPT.minmax,
    [LINE_KEY]: OPT.line,
    ...(OPT.current && {
      [NOW_KEY]: entities.map((e) => ({
        entity: e.entity,
        name: e.name,
        color: e.color,
        better: e.better,
        colored: OPT.priceColors,
        threshold: OPT.colorThreshold / 100,
        forecast: forecasts.find((f) => f.reference === e.entity)?.entity || null,
        tooltip: `${L.now}: ${e.name}`,
        todayAvgLabel: L.todayAvg,
      })),
    }),
    ...(forecasts.length && { [FORECAST_KEY]: forecasts }),
    ...(OPT.compare && { [COMPARE_KEY]: { previous: L.comparePrevious, year: L.compareYear } }),
    [OVERLAY_KEY]: {
      reference: entities[0]?.entity,
      color: entities[0]?.color,
      now: OPT.nowLine,
      average: OPT.averageLine,
      cheapest: hours.cheapest,
      expensive: hours.expensive,
      negative: OPT.highlightNegative,
      colors: { good: c.good, warn: c.warn, bad: c.bad, muted: c.muted },
      ...overlay,
    },
    grid_options: { columns: "full" },
  };
}

export function priceCard({ imp, exp }, collectionKey, L) {
  const entities = [];
  const forecasts = [];
  const sameEntity = imp && exp && imp === exp;
  const c = colors();
  if (imp) {
    const name = sameEntity ? L.title : L.imp;
    entities.push({ entity: imp, name, color: c.import, better: "low" });
    const f = forecastEntity(OPT.forecastImport, imp);
    if (f) forecasts.push({ entity: f, reference: imp, name: `${name} (${L.forecast})`, color: c.import });
  }
  if (exp && !sameEntity) {
    entities.push({ entity: exp, name: L.exp, color: c.export, better: "high" });
    const f = forecastEntity(OPT.forecastExport, exp);
    if (f) forecasts.push({ entity: f, reference: exp, name: `${L.exp} (${L.forecast})`, color: c.export });
  }
  return graphCard(
    L.title,
    entities,
    forecasts,
    collectionKey,
    L,
    { cheapest: OPT.cheapestHours, expensive: OPT.expensiveHours },
    // The hours of today and tomorrow come from the integration, so the graph
    // marks the same hours as the sensors, and it shows the blocks.
    { backend: true, blockLabels: { cheapest: L.cheapBlock, expensive: L.dearBlock } }
  );
}

export function gasCard(gas, collectionKey, L) {
  const color = colors().gas;
  const f = forecastEntity(OPT.forecastGas, gas);
  const forecasts = f ? [{ entity: f, reference: gas, name: `${L.gas} (${L.forecast})`, color }] : [];
  // Own settings: a gas price is often the same all day, so the cheapest and
  // most expensive hours are off unless asked for.
  return graphCard(L.gasTitle, [{ entity: gas, name: L.gas, color, better: "low" }], forecasts, collectionKey, L, {
    cheapest: OPT.gasCheapestHours,
    expensive: OPT.gasExpensiveHours,
  });
}

export function waterCard(collectionKey, L) {
  return {
    type: `custom:${WATER_CARD}`,
    title: L.waterTitle,
    collection_key: collectionKey,
    labels: L,
  };
}
