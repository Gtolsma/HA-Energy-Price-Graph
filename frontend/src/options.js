/* The options: defaults, overrides in the module URL and the integration's options. */

import { LINE_STYLES, TAG } from "./constants.js";
import { num } from "./helpers.js";

// Defaults. Query parameters on the module URL can override them (useful when
// the script is loaded manually); the integration's options, fetched over the
// websocket API on every dashboard build, take precedence over both.
const params = new URL(import.meta.url).searchParams;

export const OPT = {
  entity: params.get("entity") || null,
  exportEntity: params.get("export_entity") || null,
  showExport: params.get("export") !== "0",
  period: params.get("period") || "auto",
  views: (params.get("views") || "electricity,overview").split(","),
  title: params.get("title") || null,
  importName: params.get("import_name") || null,
  exportName: params.get("export_name") || null,
  minmax: params.get("minmax") === "1",
  // smooth | straight | stepped
  line: ["smooth", "straight", "stepped"].includes(params.get("line"))
    ? params.get("line")
    : "straight",
  nowLine: params.get("now_line") !== "0",
  averageLine: params.get("average_line") === "1",
  blockHours: Number(params.get("block")) || 0,
  cheapestHours: Number(params.get("cheapest")) || 0,
  expensiveHours: Number(params.get("expensive")) || 0,
  showHoursCard: params.get("hours_card") !== "0",
  highlightNegative: params.get("negative") !== "0",
  current: params.get("current") !== "0",
  priceColors: params.get("colors") !== "0",
  colorThreshold: Number(params.get("threshold")) || 10,
  average: params.get("average") !== "0",
  savings: params.get("savings") !== "0",
  timing: params.get("timing") !== "0",
  importSurcharge: 0,
  exportSurcharge: 0,
  water: params.get("water") !== "0",
  gas: params.get("gas") !== "0",
  gasViews: (params.get("gas_views") || "gas").split(","),
  gasCheapestHours: Number(params.get("gas_cheapest")) || 0,
  gasExpensiveHours: Number(params.get("gas_expensive")) || 0,
  gasEntity: params.get("gas_entity") || null,
  forecastAuto: params.get("forecast_auto") !== "0",
  forecastImport: params.get("forecast_import") || null,
  forecastExport: params.get("forecast_export") || null,
  forecastGas: params.get("forecast_gas") || null,
  forecastAttribute: null,
  forecastValueKey: null,
  compare: params.get("compare") !== "0",
};

// Version of this module, from the ?v= parameter the loader adds.
export const MODULE_VERSION = params.get("v");

/**
 * Read the current options from the integration. Called every time the
 * Energy dashboard builds its views, so option changes apply the next time
 * the dashboard is opened, without a browser refresh.
 */
export async function loadOptions(hass) {
  let o;
  try {
    const res = await hass.callWS({ type: "energy_price_graph/options" });
    reloadIfOutdated(res?.version);
    o = res?.options;
  } catch (e) {
    return; // integration not loaded (e.g. script used manually): keep URL options
  }
  if (!o) return;
  OPT.period = o.period || "auto_fine";
  OPT.views = Array.isArray(o.views) && o.views.length ? o.views : OPT.views;
  OPT.showExport = o.show_export !== false;
  OPT.minmax = !!o.minmax;
  OPT.compare = o.show_compare !== false;
  OPT.line = LINE_STYLES.includes(o.line_style) ? o.line_style : "straight";
  OPT.nowLine = o.show_now_line !== false;
  OPT.averageLine = !!o.show_average_line;
  OPT.cheapestHours = Math.max(0, Math.round(num(o.cheapest_hours)));
  OPT.expensiveHours = Math.max(0, Math.round(num(o.expensive_hours)));
  OPT.blockHours = Math.max(0, Math.round(num(o.block_hours)));
  OPT.showHoursCard = o.show_hours_card !== false;
  OPT.highlightNegative = o.highlight_negative !== false;
  OPT.current = o.show_current !== false;
  OPT.priceColors = o.show_price_colors !== false;
  OPT.colorThreshold = num(o.price_color_threshold, 10) || 10;
  OPT.average = o.show_average !== false;
  OPT.savings = o.show_savings !== false;
  OPT.timing = o.show_timing !== false;
  OPT.importSurcharge = num(o.import_surcharge);
  OPT.exportSurcharge = num(o.export_surcharge);
  OPT.water = o.show_water !== false;
  OPT.gas = o.show_gas !== false;
  OPT.gasViews = Array.isArray(o.gas_views) ? o.gas_views : ["gas"];
  OPT.gasCheapestHours = Math.max(0, Math.round(num(o.gas_cheapest_hours)));
  OPT.gasExpensiveHours = Math.max(0, Math.round(num(o.gas_expensive_hours)));
  OPT.gasEntity = o.gas_entity || null;
  OPT.forecastAuto = o.forecast_auto !== false;
  OPT.forecastImport = o.forecast_import_entity || null;
  OPT.forecastExport = o.forecast_export_entity || null;
  OPT.forecastGas = o.forecast_gas_entity || null;
  OPT.forecastAttribute = o.forecast_attribute || null;
  OPT.forecastValueKey = o.forecast_value_key || null;
  OPT.title = o.title || null;
  OPT.entity = o.import_entity || null;
  OPT.exportEntity = o.export_entity || null;
  OPT.importName = o.import_name || null;
  OPT.exportName = o.export_name || null;
}

/**
 * After an update of the integration an open browser tab still runs the old
 * module. When the installed version differs from the one running here,
 * reload the page once so the loader imports the new module.
 */
function reloadIfOutdated(serverVersion) {
  if (!serverVersion || !MODULE_VERSION || serverVersion === MODULE_VERSION) return;
  const key = `energy-price-graph-reloaded-${serverVersion}`;
  try {
    if (sessionStorage.getItem(key)) return; // reloaded once already: avoid a loop
    sessionStorage.setItem(key, "1");
  } catch (e) {
    return; // no storage: do not risk a reload loop
  }
  console.info(TAG, `updated from ${MODULE_VERSION} to ${serverVersion}, reloading`);
  location.reload();
}
