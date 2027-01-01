// Energy Price Graph – frontend module
// Built from frontend/src with `npm run build`: change the files there, not this one.
// Source: https://github.com/Gtolsma/HA-Energy-Price-Graph

// frontend/src/constants.js
var LINE_KEY = "energy_price_graph_line";
var NOW_KEY = "energy_price_graph_now";
var FINE_KEY = "energy_price_graph_fine";
var FORECAST_KEY = "energy_price_graph_forecast";
var OVERLAY_KEY = "energy_price_graph_overlays";
var COMPARE_KEY = "energy_price_graph_compare";
var TAG = "[energy-price-graph]";
var MARK = "__energyPriceInjected";
var LINE_STYLES = ["smooth", "straight", "stepped"];
var FORECAST_PREFIX = "epg-forecast-";
var OVERLAY_PREFIX = "epg-overlay-";
var COMPARE_PREFIX = "epg-compare-";
var HOUR = 36e5;
var DAY = 864e5;
var AVG_CARD = "energy-price-average-card";
var HOURS_CARD = "energy-price-hours-card";
var GRAPH_CARD = "energy-price-graph-card";
var WATER_CARD = "energy-price-water-card";

// frontend/src/helpers.js
function lang(hass) {
  return hass?.locale?.language || hass?.language || "en";
}
function collectionProp(key, panelUrl) {
  if (key) return `_${key}`;
  return panelUrl ? `_energy_${panelUrl}` : "_energy";
}
function collectionOf(hass, key) {
  const conn = hass?.connection;
  if (!conn) return void 0;
  return conn[collectionProp(key, hass.panelUrl)] || (key ? void 0 : conn[collectionProp()]);
}
function esc(text) {
  return String(text ?? "").replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
}
function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function toMs(value) {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : NaN;
}
function localMidnight(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function themeColor(varName, fallback) {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    if (/^#[0-9a-f]{3,8}$/i.test(v)) return v;
  } catch (e) {
  }
  return fallback;
}
function colors() {
  return {
    import: themeColor("--energy-grid-consumption-color", "#488fc2"),
    export: themeColor("--energy-grid-return-color", "#8353d1"),
    gas: themeColor("--energy-gas-color", "#8e021b"),
    good: themeColor("--success-color", "#43a047"),
    warn: themeColor("--warning-color", "#ffa600"),
    bad: themeColor("--error-color", "#db4437"),
    muted: themeColor("--secondary-text-color", "#727272")
  };
}
function cardConfig(card) {
  return card?._config ?? card?.parentElement?.config ?? card?.config;
}
function currencySymbol(hass) {
  const code = hass?.config?.currency;
  if (!code) return "";
  try {
    return new Intl.NumberFormat(lang(hass), { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value || code;
  } catch (e) {
    return code;
  }
}

// frontend/src/options.js
var params = new URL(import.meta.url).searchParams;
var OPT = {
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
  line: ["smooth", "straight", "stepped"].includes(params.get("line")) ? params.get("line") : "straight",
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
  compare: params.get("compare") !== "0"
};
var MODULE_VERSION = params.get("v");
async function loadOptions(hass) {
  let o;
  try {
    const res = await hass.callWS({ type: "energy_price_graph/options" });
    reloadIfOutdated(res?.version);
    o = res?.options;
  } catch (e) {
    return;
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
function reloadIfOutdated(serverVersion) {
  if (!serverVersion || !MODULE_VERSION || serverVersion === MODULE_VERSION) return;
  const key = `energy-price-graph-reloaded-${serverVersion}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch (e) {
    return;
  }
  console.info(TAG, `updated from ${MODULE_VERSION} to ${serverVersion}, reloading`);
  location.reload();
}

// frontend/src/energy-prefs.js
function energySources(prefs) {
  if (!prefs) return [];
  if (!Array.isArray(prefs.sources)) {
    return (prefs.energy_sources || []).map((src) => ({ kind: src?.type, src }));
  }
  return prefs.sources.map((src) => {
    let kind = src?.type;
    if (kind === "meter") kind = src.resource === "electricity" ? "grid" : src.resource;
    return { kind, src };
  });
}
async function findPriceEntities(hass) {
  let imp = OPT.entity;
  let exp = OPT.exportEntity;
  let gas = OPT.gasEntity;
  if (!imp || !exp && OPT.showExport || !gas && OPT.gas) {
    try {
      const prefs = await hass.callWS({ type: "energy/get_prefs" });
      for (const { kind, src } of energySources(prefs)) {
        if (kind === "gas") gas = gas || src.entity_energy_price || null;
        if (kind !== "grid") continue;
        imp = imp || src.entity_energy_price || null;
        exp = exp || src.entity_energy_price_export || null;
        for (const f of src.flow_from || []) imp = imp || f.entity_energy_price || null;
        for (const f of src.flow_to || []) exp = exp || f.entity_energy_price || null;
      }
    } catch (e) {
      console.warn(TAG, "could not read energy preferences", e);
    }
  }
  if (!OPT.showExport) exp = null;
  return { imp, exp, gas };
}
function gridStatIds(prefs, info) {
  const out = { from: [], to: [], fixedImport: null, fixedExport: null };
  const fixed = (key, v) => {
    if (typeof v === "number" && out[key] == null) out[key] = v;
  };
  for (const { kind, src } of energySources(prefs)) {
    if (kind !== "grid") continue;
    fixed("fixedImport", src.number_energy_price);
    fixed("fixedExport", src.number_energy_price_export);
    for (const f of src.flow_from || []) fixed("fixedImport", f.number_energy_price);
    for (const f of src.flow_to || []) fixed("fixedExport", f.number_energy_price);
  }
  const cost = info?.cost_sensors || {};
  for (const { kind, src } of energySources(prefs)) {
    if (kind !== "grid") continue;
    if (src.stat_energy_from) {
      out.from.push({ energy: src.stat_energy_from, cost: src.stat_cost || cost[src.stat_energy_from] });
    }
    if (src.stat_energy_to) {
      out.to.push({ energy: src.stat_energy_to, cost: src.stat_compensation || cost[src.stat_energy_to] });
    }
    for (const f of src.flow_from || []) {
      out.from.push({ energy: f.stat_energy_from, cost: f.stat_cost || cost[f.stat_energy_from] });
    }
    for (const f of src.flow_to || []) {
      out.to.push({ energy: f.stat_energy_to, cost: f.stat_compensation || cost[f.stat_energy_to] });
    }
  }
  return out;
}

// frontend/src/translations/da.json
var da_default = {
  title: "Elpris",
  imp: "Import",
  exp: "Eksport",
  now: "Aktuel pris",
  gasTitle: "Gaspris",
  gas: "Gas",
  forecast: "prognose",
  todayAvg: "gennemsnit i dag",
  result: "Resultat ift. markedet",
  savingsHelp: "Import: (markedspris − din pris) × købt energi. Eksport: (din pris − markedspris) × solgt energi. Positiv betyder, at du klarede dig bedre end markedsgennemsnittet.",
  avgTitle: "Gennemsnitspris",
  you: "Dig",
  market: "Marked",
  youHelp: "Hvad du faktisk betalte eller modtog pr. kWh i den valgte periode (omkostning ÷ energi)",
  marketHelp: "Gennemsnitlig markedspris i den valgte periode",
  surchargeHelp: "inklusive tillægget fra integrationens indstillinger",
  timing: "Timing",
  cheapHours: "i billige timer",
  expensiveHours: "i dyre timer",
  timingHelp: "Andel af din import i den billigste og den dyreste fjerdedel af døgnets timer. Ved jævnt fordelt forbrug er begge cirka 25 %.",
  hoursTitle: "Billige og dyre timer",
  cheapest: "Billigste timer",
  expensive: "Dyreste timer",
  tomorrow: "I morgen",
  noHours: "Ingen priser for i dag endnu",
  noForecast: "Prissensoren giver (endnu) ingen kommende priser. Se Prognose i indstillingerne.",
  avgShort: "gns.",
  waterTitle: "Vandomkostninger",
  waterThis: "Denne periode",
  waterPrevious: "Forrige periode",
  waterUse: "Forbrug",
  waterPrice: "Pris",
  waterCosts: "Omkostninger",
  waterPerDay: "Pr. dag",
  waterExpected: "Forventet denne måned",
  waterExpectedHelp: "I det tempo indtil nu, fra månedens start",
  waterSameDays: "Den forrige periode er regnet til samme tidspunkt.",
  noWater: "Ingen vandkilde i energiindstillingerne.",
  waterNoPrice: "Ingen vandpris angivet. Angiv prisen i energiindstillingerne under vandkilden.",
  needPicker: "Tilføj kortet Energi-datovælger til dette dashboard for at vælge perioden.",
  comparePrevious: "forrige periode",
  compareYear: "sidste år",
  cheapBlock: "Billigste blok",
  dearBlock: "Dyreste blok",
  help: "Forklaring",
  sumImportBetter: "Du købte {p} billigere end markedet.",
  sumImportWorse: "Du købte {p} dyrere end markedet.",
  sumExportBetter: "Du solgte {p} over markedsprisen.",
  sumExportWorse: "Du solgte {p} under markedsprisen.",
  waterLess: "Du brugte {p} mindre vand end i den forrige periode.",
  waterMore: "Du brugte {p} mere vand end i den forrige periode.",
  noPriceSensor: "Ingen elprissensor i energiindstillingerne.",
  noGasSensor: "Ingen gasprissensor i energiindstillingerne.",
  edKind: "Graf",
  edTitle: "Titel",
  edKey: "Nøgle til energi-datovælgeren (valgfrit)"
};

// frontend/src/translations/de.json
var de_default = {
  title: "Strompreis",
  imp: "Bezug",
  exp: "Einspeisung",
  now: "Aktueller Preis",
  gasTitle: "Gaspreis",
  gas: "Gas",
  forecast: "Prognose",
  todayAvg: "Durchschnitt heute",
  result: "Ergebnis ggü. Markt",
  savingsHelp: "Bezug: (Marktpreis − dein Preis) × bezogene Energie. Einspeisung: (dein Preis − Marktpreis) × eingespeiste Energie. Positiv heißt besser als der Marktdurchschnitt.",
  avgTitle: "Durchschnittspreis",
  you: "Du",
  market: "Markt",
  youHelp: "Was du im gewählten Zeitraum pro kWh tatsächlich bezahlt oder erhalten hast (Kosten ÷ Energie)",
  marketHelp: "Durchschnittlicher Marktpreis im gewählten Zeitraum",
  surchargeHelp: "einschließlich des Aufschlags aus den Integrationsoptionen",
  timing: "Timing",
  cheapHours: "in günstigen Stunden",
  expensiveHours: "in teuren Stunden",
  timingHelp: "Anteil deines Bezugs im günstigsten und im teuersten Viertel der Stunden jedes Tages. Bei gleichmäßigem Verbrauch sind beide etwa 25 %.",
  hoursTitle: "Günstige und teure Stunden",
  cheapest: "Günstigste Stunden",
  expensive: "Teuerste Stunden",
  tomorrow: "Morgen",
  noHours: "Noch keine Preise für heute",
  noForecast: "Der Preissensor liefert (noch) keine kommenden Preise. Siehe Prognose in den Optionen.",
  avgShort: "Ø",
  waterTitle: "Wasserkosten",
  waterThis: "Dieser Zeitraum",
  waterPrevious: "Voriger Zeitraum",
  waterUse: "Verbrauch",
  waterPrice: "Preis",
  waterCosts: "Kosten",
  waterPerDay: "Pro Tag",
  waterExpected: "Erwartet diesen Monat",
  waterExpectedHelp: "Im bisherigen Tempo, ab Monatsbeginn",
  waterSameDays: "Der vorige Zeitraum ist bis zum selben Zeitpunkt gerechnet.",
  noWater: "Keine Wasserquelle in den Energie-Einstellungen.",
  waterNoPrice: "Kein Wasserpreis festgelegt. Den Preis in den Energie-Einstellungen bei der Wasserquelle eintragen.",
  needPicker: "Füge diesem Dashboard die Karte Energie-Datumsauswahl hinzu, um den Zeitraum zu wählen.",
  comparePrevious: "Vorperiode",
  compareYear: "Vorjahr",
  cheapBlock: "Günstigster Block",
  dearBlock: "Teuerster Block",
  help: "Erklärung",
  sumImportBetter: "Du hast {p} günstiger eingekauft als der Markt.",
  sumImportWorse: "Du hast {p} teurer eingekauft als der Markt.",
  sumExportBetter: "Du hast {p} über dem Marktpreis eingespeist.",
  sumExportWorse: "Du hast {p} unter dem Marktpreis eingespeist.",
  waterLess: "Du hast {p} weniger Wasser verbraucht als im vorigen Zeitraum.",
  waterMore: "Du hast {p} mehr Wasser verbraucht als im vorigen Zeitraum.",
  noPriceSensor: "Kein Strompreissensor in den Energie-Einstellungen.",
  noGasSensor: "Kein Gaspreissensor in den Energie-Einstellungen.",
  edKind: "Diagramm",
  edTitle: "Titel",
  edKey: "Schlüssel der Energie-Datumsauswahl (optional)"
};

// frontend/src/translations/en.json
var en_default = {
  title: "Electricity price",
  imp: "Import",
  exp: "Export",
  now: "Current price",
  gasTitle: "Gas price",
  gas: "Gas",
  forecast: "forecast",
  todayAvg: "average today",
  result: "Result vs market",
  savingsHelp: "Import: (market price − your price) × energy bought. Export: (your price − market price) × energy sold. Positive means you did better than the market average.",
  avgTitle: "Average price",
  you: "You",
  market: "Market",
  youHelp: "What you actually paid or received per kWh in the selected period (cost ÷ energy)",
  marketHelp: "Average market price in the selected period",
  surchargeHelp: "including the surcharge from the integration options",
  timing: "Timing",
  cheapHours: "in cheap hours",
  expensiveHours: "in expensive hours",
  timingHelp: "Share of your import in the cheapest and the most expensive quarter of the hours of each day. With evenly spread use both are about 25 %.",
  hoursTitle: "Cheap and expensive hours",
  cheapest: "Cheapest hours",
  expensive: "Most expensive hours",
  tomorrow: "Tomorrow",
  noHours: "No prices for today yet",
  noForecast: "The price sensor does not provide upcoming prices (yet). See Forecast in the options.",
  avgShort: "avg.",
  waterTitle: "Water costs",
  waterThis: "This period",
  waterPrevious: "Previous period",
  waterUse: "Consumption",
  waterPrice: "Price",
  waterCosts: "Costs",
  waterPerDay: "Per day",
  waterExpected: "Expected this month",
  waterExpectedHelp: "At the pace so far, from the start of the month",
  waterSameDays: "The previous period is counted up to the same point.",
  noWater: "No water source in the Energy settings.",
  waterNoPrice: "No water price set. Add the price in the Energy settings, under the water source.",
  needPicker: "Add the Energy date picker card to this dashboard to choose the period.",
  comparePrevious: "previous period",
  compareYear: "last year",
  cheapBlock: "Cheapest block",
  dearBlock: "Most expensive block",
  help: "Explanation",
  sumImportBetter: "You paid {p} less than the market.",
  sumImportWorse: "You paid {p} more than the market.",
  sumExportBetter: "You sold {p} above the market price.",
  sumExportWorse: "You sold {p} below the market price.",
  waterLess: "You used {p} less water than in the previous period.",
  waterMore: "You used {p} more water than in the previous period.",
  noPriceSensor: "No electricity price sensor in the Energy settings.",
  noGasSensor: "No gas price sensor in the Energy settings.",
  edKind: "Graph",
  edTitle: "Title",
  edKey: "Key of the Energy date picker (optional)"
};

// frontend/src/translations/nb.json
var nb_default = {
  title: "Strømpris",
  imp: "Import",
  exp: "Eksport",
  now: "Nåværende pris",
  gasTitle: "Gasspris",
  gas: "Gass",
  forecast: "prognose",
  todayAvg: "gjennomsnitt i dag",
  result: "Resultat mot markedet",
  savingsHelp: "Import: (markedspris − din pris) × kjøpt energi. Eksport: (din pris − markedspris) × solgt energi. Positivt betyr at du gjorde det bedre enn markedsgjennomsnittet.",
  avgTitle: "Gjennomsnittspris",
  you: "Du",
  market: "Marked",
  youHelp: "Hva du faktisk betalte eller mottok per kWh i den valgte perioden (kostnad ÷ energi)",
  marketHelp: "Gjennomsnittlig markedspris i den valgte perioden",
  surchargeHelp: "inkludert påslaget fra integrasjonens alternativer",
  timing: "Timing",
  cheapHours: "i billige timer",
  expensiveHours: "i dyre timer",
  timingHelp: "Andel av importen din i den billigste og den dyreste fjerdedelen av døgnets timer. Ved jevnt fordelt forbruk er begge omtrent 25 %.",
  hoursTitle: "Billige og dyre timer",
  cheapest: "Billigste timer",
  expensive: "Dyreste timer",
  tomorrow: "I morgen",
  noHours: "Ingen priser for i dag ennå",
  noForecast: "Prissensoren gir (ennå) ingen kommende priser. Se Prognose i innstillingene.",
  avgShort: "snitt",
  waterTitle: "Vannkostnader",
  waterThis: "Denne perioden",
  waterPrevious: "Forrige periode",
  waterUse: "Forbruk",
  waterPrice: "Pris",
  waterCosts: "Kostnader",
  waterPerDay: "Per dag",
  waterExpected: "Forventet denne måneden",
  waterExpectedHelp: "I tempoet så langt, fra månedens start",
  waterSameDays: "Forrige periode er regnet til samme tidspunkt.",
  noWater: "Ingen vannkilde i energiinnstillingene.",
  waterNoPrice: "Ingen vannpris angitt. Angi prisen i energiinnstillingene, under vannkilden.",
  needPicker: "Legg til kortet Energi-datovelger i dette dashbordet for å velge perioden.",
  comparePrevious: "forrige periode",
  compareYear: "i fjor",
  cheapBlock: "Billigste blokk",
  dearBlock: "Dyreste blokk",
  help: "Forklaring",
  sumImportBetter: "Du kjøpte {p} billigere enn markedet.",
  sumImportWorse: "Du kjøpte {p} dyrere enn markedet.",
  sumExportBetter: "Du solgte {p} over markedsprisen.",
  sumExportWorse: "Du solgte {p} under markedsprisen.",
  waterLess: "Du brukte {p} mindre vann enn i forrige periode.",
  waterMore: "Du brukte {p} mer vann enn i forrige periode.",
  noPriceSensor: "Ingen strømprissensor i energiinnstillingene.",
  noGasSensor: "Ingen gassprissensor i energiinnstillingene.",
  edKind: "Graf",
  edTitle: "Tittel",
  edKey: "Nøkkel for energi-datovelgeren (valgfritt)"
};

// frontend/src/translations/nl.json
var nl_default = {
  title: "Stroomprijs",
  imp: "Inkoop",
  exp: "Teruglevering",
  now: "Huidige prijs",
  gasTitle: "Gasprijs",
  gas: "Gas",
  forecast: "verwacht",
  todayAvg: "gemiddelde vandaag",
  result: "Resultaat t.o.v. markt",
  savingsHelp: "Inkoop: (marktprijs − jouw prijs) × ingekochte energie. Teruglevering: (jouw prijs − marktprijs) × teruggeleverde energie. Positief betekent beter dan het marktgemiddelde.",
  avgTitle: "Gemiddelde prijs",
  you: "Jij",
  market: "Markt",
  youHelp: "Wat je in de gekozen periode echt betaalde of ontving per kWh (kosten ÷ energie)",
  marketHelp: "Gemiddelde marktprijs in de gekozen periode",
  surchargeHelp: "inclusief de opslag uit de integratie-opties",
  timing: "Timing",
  cheapHours: "in goedkope uren",
  expensiveHours: "in dure uren",
  timingHelp: "Aandeel van je inkoop in het goedkoopste en het duurste kwart van de uren van elke dag. Bij gelijkmatig verbruik zijn beide ongeveer 25 %.",
  hoursTitle: "Goedkope en dure uren",
  cheapest: "Goedkoopste uren",
  expensive: "Duurste uren",
  tomorrow: "Morgen",
  noHours: "Nog geen prijzen voor vandaag",
  noForecast: "De prijssensor geeft (nog) geen komende prijzen. Zie Voorspelling in de opties.",
  avgShort: "gem.",
  waterTitle: "Waterkosten",
  waterThis: "Deze periode",
  waterPrevious: "Vorige periode",
  waterUse: "Verbruik",
  waterPrice: "Prijs",
  waterCosts: "Kosten",
  waterPerDay: "Per dag",
  waterExpected: "Verwacht deze maand",
  waterExpectedHelp: "Op het tempo tot nu toe, vanaf het begin van de maand",
  waterSameDays: "De vorige periode is tot hetzelfde moment geteld.",
  noWater: "Geen watermeter in de Energie-instellingen.",
  waterNoPrice: "Geen waterprijs ingesteld. Stel de prijs in bij de Energie-instellingen, onder de watermeter.",
  needPicker: "Voeg de kaart Energie-datumkiezer toe aan dit dashboard om de periode te kiezen.",
  comparePrevious: "vorige periode",
  compareYear: "vorig jaar",
  cheapBlock: "Goedkoopste blok",
  dearBlock: "Duurste blok",
  help: "Uitleg",
  sumImportBetter: "Je kocht {p} goedkoper in dan de markt.",
  sumImportWorse: "Je kocht {p} duurder in dan de markt.",
  sumExportBetter: "Je leverde {p} boven de marktprijs terug.",
  sumExportWorse: "Je leverde {p} onder de marktprijs terug.",
  waterLess: "Je verbruikte {p} minder water dan in de vorige periode.",
  waterMore: "Je verbruikte {p} meer water dan in de vorige periode.",
  noPriceSensor: "Geen prijssensor voor stroom in de Energie-instellingen.",
  noGasSensor: "Geen prijssensor voor gas in de Energie-instellingen.",
  edKind: "Grafiek",
  edTitle: "Titel",
  edKey: "Sleutel van de Energie-datumkiezer (optioneel)"
};

// frontend/src/translations/sv.json
var sv_default = {
  title: "Elpris",
  imp: "Import",
  exp: "Export",
  now: "Aktuellt pris",
  gasTitle: "Gaspris",
  gas: "Gas",
  forecast: "prognos",
  todayAvg: "medel idag",
  result: "Resultat mot marknaden",
  savingsHelp: "Import: (marknadspris − ditt pris) × köpt energi. Export: (ditt pris − marknadspris) × såld energi. Positivt betyder att du gjorde det bättre än marknadsgenomsnittet.",
  avgTitle: "Medelpris",
  you: "Du",
  market: "Marknad",
  youHelp: "Vad du faktiskt betalade eller fick per kWh under den valda perioden (kostnad ÷ energi)",
  marketHelp: "Genomsnittligt marknadspris under den valda perioden",
  surchargeHelp: "inklusive påslaget från integrationens alternativ",
  timing: "Timing",
  cheapHours: "under billiga timmar",
  expensiveHours: "under dyra timmar",
  timingHelp: "Andel av din import under den billigaste och den dyraste fjärdedelen av dygnets timmar. Vid jämnt fördelad förbrukning är båda ungefär 25 %.",
  hoursTitle: "Billiga och dyra timmar",
  cheapest: "Billigaste timmarna",
  expensive: "Dyraste timmarna",
  tomorrow: "Imorgon",
  noHours: "Inga priser för idag än",
  noForecast: "Prissensorn ger (ännu) inga kommande priser. Se Prognos i alternativen.",
  avgShort: "snitt",
  waterTitle: "Vattenkostnad",
  waterThis: "Denna period",
  waterPrevious: "Föregående period",
  waterUse: "Förbrukning",
  waterPrice: "Pris",
  waterCosts: "Kostnad",
  waterPerDay: "Per dag",
  waterExpected: "Väntat denna månad",
  waterExpectedHelp: "Med takten hittills, från månadens början",
  waterSameDays: "Föregående period räknas till samma tidpunkt.",
  noWater: "Ingen vattenkälla i energiinställningarna.",
  waterNoPrice: "Inget vattenpris angivet. Ange priset i energiinställningarna, under vattenkällan.",
  needPicker: "Lägg till kortet Energidatumväljare på den här instrumentpanelen för att välja period.",
  comparePrevious: "föregående period",
  compareYear: "förra året",
  cheapBlock: "Billigaste blocket",
  dearBlock: "Dyraste blocket",
  help: "Förklaring",
  sumImportBetter: "Du köpte {p} billigare än marknaden.",
  sumImportWorse: "Du köpte {p} dyrare än marknaden.",
  sumExportBetter: "Du sålde {p} över marknadspriset.",
  sumExportWorse: "Du sålde {p} under marknadspriset.",
  waterLess: "Du använde {p} mindre vatten än föregående period.",
  waterMore: "Du använde {p} mer vatten än föregående period.",
  noPriceSensor: "Ingen elprissensor i energiinställningarna.",
  noGasSensor: "Ingen gasprissensor i energiinställningarna.",
  edKind: "Graf",
  edTitle: "Titel",
  edKey: "Nyckel för energidatumväljaren (valfritt)"
};

// frontend/src/labels.js
var LABELS = { en: en_default, nl: nl_default, de: de_default, sv: sv_default, da: da_default, nb: nb_default };
function labels(hass) {
  const code = lang(hass).split("-")[0];
  const l = LABELS[code === "nn" || code === "no" ? "nb" : code] || LABELS.en;
  return {
    ...l,
    title: OPT.title || l.title,
    imp: OPT.importName || l.imp,
    exp: OPT.exportName || l.exp
  };
}

// frontend/src/card-configs.js
function editorForm(withKind) {
  const L = labels(globalThis.document?.querySelector?.("home-assistant")?.hass);
  const names = { kind: L.edKind, title: L.edTitle, collection_key: L.edKey };
  const kind = {
    name: "kind",
    selector: {
      select: {
        mode: "dropdown",
        options: [
          { value: "electricity", label: L.title },
          { value: "gas", label: L.gasTitle }
        ]
      }
    }
  };
  return {
    schema: [
      ...withKind ? [kind] : [],
      { name: "title", selector: { text: {} } },
      { name: "collection_key", selector: { text: {} } }
    ],
    computeLabel: (field) => names[field.name] || field.name
  };
}
function averageCard({ imp, exp }, collectionKey, L) {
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
    colors: { import: c.import, export: c.export }
  };
}
function hoursCard({ imp }, collectionKey, L) {
  const c = colors();
  return {
    type: `custom:${HOURS_CARD}`,
    title: L.hoursTitle,
    collection_key: collectionKey,
    import_entity: imp || null,
    labels: L,
    colors: { cheapest: c.good, expensive: c.warn, price: c.import },
    hide_when_off: true
  };
}
async function standaloneConfig(hass, build, own) {
  await loadOptions(hass);
  const found = await findPriceEntities(hass);
  const L = labels(hass);
  const key = own?.collection_key || void 0;
  const base = build(found, key, L);
  const rest = { ...own || {} };
  delete rest.type;
  const cfg = { ...base, ...rest };
  if (!key) delete cfg.collection_key;
  return cfg;
}
function forecastEntity(chosen, priceEntity) {
  return chosen || (OPT.forecastAuto ? priceEntity : null);
}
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
    ...fine ? { period: "5minute", [FINE_KEY]: true } : OPT.period !== "auto" && { period: OPT.period },
    energy_date_selection: true,
    collection_key: collectionKey,
    // A legend is only useful with more than one line.
    hide_legend: entities.length < 2 && !OPT.minmax,
    [LINE_KEY]: OPT.line,
    ...OPT.current && {
      [NOW_KEY]: entities.map((e) => ({
        entity: e.entity,
        name: e.name,
        color: e.color,
        better: e.better,
        colored: OPT.priceColors,
        threshold: OPT.colorThreshold / 100,
        forecast: forecasts.find((f) => f.reference === e.entity)?.entity || null,
        tooltip: `${L.now}: ${e.name}`,
        todayAvgLabel: L.todayAvg
      }))
    },
    ...forecasts.length && { [FORECAST_KEY]: forecasts },
    ...OPT.compare && { [COMPARE_KEY]: { previous: L.comparePrevious, year: L.compareYear } },
    [OVERLAY_KEY]: {
      reference: entities[0]?.entity,
      color: entities[0]?.color,
      now: OPT.nowLine,
      average: OPT.averageLine,
      cheapest: hours.cheapest,
      expensive: hours.expensive,
      negative: OPT.highlightNegative,
      colors: { good: c.good, warn: c.warn, bad: c.bad, muted: c.muted },
      ...overlay
    },
    grid_options: { columns: "full" }
  };
}
function priceCard({ imp, exp }, collectionKey, L) {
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
function gasCard(gas, collectionKey, L) {
  const color = colors().gas;
  const f = forecastEntity(OPT.forecastGas, gas);
  const forecasts = f ? [{ entity: f, reference: gas, name: `${L.gas} (${L.forecast})`, color }] : [];
  return graphCard(L.gasTitle, [{ entity: gas, name: L.gas, color, better: "low" }], forecasts, collectionKey, L, {
    cheapest: OPT.gasCheapestHours,
    expensive: OPT.gasExpensiveHours
  });
}
function waterCard(collectionKey, L) {
  return {
    type: `custom:${WATER_CARD}`,
    title: L.waterTitle,
    collection_key: collectionKey,
    labels: L
  };
}

// frontend/src/cards/info.js
var INFO_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v6M12 7.5v.5"></path></svg>';
var INFO_CSS = `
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
function cardTop(title, label, open, hasHelp) {
  const button = hasHelp ? `<button class="info" type="button" aria-label="${esc(label || "Explanation")}" aria-expanded="${open ? "true" : "false"}">${INFO_ICON}</button>` : "";
  if (!title && !button) return "";
  return `<div class="top"><div class="card-header">${esc(title || "")}</div>${button}</div>`;
}
function helpPanel(items) {
  const rows = items.filter(([, text]) => text).map(([term, text]) => `<dt>${esc(term)}</dt><dd>${esc(text)}</dd>`);
  return rows.length ? `<dl class="help">${rows.join("")}</dl>` : "";
}
function wireInfo(card) {
  const button = card.shadowRoot?.querySelector(".info");
  if (!button) return;
  button.addEventListener("click", () => {
    card._helpOpen = !card._helpOpen;
    card._render();
    card.shadowRoot.querySelector(".info")?.focus();
  });
}
function compareSentence(you, market, higherIsBetter, better, worse, format) {
  if (you == null || market == null || !market || !better || !worse) return "";
  const rel = (you - market) / Math.abs(market);
  if (!Number.isFinite(rel) || Math.abs(rel) < 5e-4) return "";
  const good = higherIsBetter ? rel > 0 : rel < 0;
  return (good ? better : worse).replace("{p}", format(Math.abs(rel)));
}

// frontend/src/prices.js
function seriesPoints(series) {
  const out = [];
  for (const p of series?.data || []) {
    const pair = Array.isArray(p) ? p : p?.value;
    if (!Array.isArray(pair)) continue;
    const t = toMs(pair[0]);
    const v = pair[1];
    if (Number.isFinite(t) && typeof v === "number" && Number.isFinite(v)) out.push([t, v]);
  }
  return out;
}
function medianStep(points) {
  const diffs = [];
  for (let i = 1; i < points.length; i++) diffs.push(points[i][0] - points[i - 1][0]);
  diffs.sort((a, b) => a - b);
  return diffs.length ? diffs[Math.floor(diffs.length / 2)] : HOUR;
}
function durations(points, max = Infinity) {
  const step = medianStep(points);
  return points.map(([t], i) => Math.min(max, (points[i + 1]?.[0] ?? t + step) - t, step * 4));
}
function timeWeightedMean(points) {
  if (!points.length) return null;
  const w = durations(points);
  let sum = 0;
  let total = 0;
  points.forEach(([, v], i) => {
    sum += v * w[i];
    total += w[i];
  });
  return total > 0 ? sum / total : null;
}
function extremeHourSet(points, count, expensive = false, exclude = /* @__PURE__ */ new Set()) {
  const out = /* @__PURE__ */ new Set();
  if (!(count > 0) || !points.length) return out;
  const w = durations(points, HOUR);
  const hours = /* @__PURE__ */ new Map();
  points.forEach(([t, v], i) => {
    const h = Math.floor(t / HOUR) * HOUR;
    const b = hours.get(h) || { sum: 0, weight: 0 };
    b.sum += v * w[i];
    b.weight += w[i];
    hours.set(h, b);
  });
  const days = /* @__PURE__ */ new Map();
  for (const [h, b] of hours) {
    if (!(b.weight > 0)) continue;
    const d = localMidnight(h);
    if (!days.has(d)) days.set(d, []);
    days.get(d).push([h, b.sum / b.weight]);
  }
  const order = expensive ? (a, b) => b[1] - a[1] : (a, b) => a[1] - b[1];
  for (const list of days.values()) {
    if (list.length < 20) continue;
    list.filter(([h]) => !exclude.has(h)).sort(order).slice(0, count).forEach(([h]) => out.add(h));
  }
  return out;
}
function cheapestHourSet(points, count) {
  return extremeHourSet(points, count);
}
function expensiveHourSet(points, count, exclude) {
  return extremeHourSet(points, count, true, exclude);
}
function runData(points, include) {
  const out = [];
  const step = medianStep(points);
  points.forEach(([t, v], i) => {
    if (!include(t)) return;
    out.push([t, v]);
    const next = points[i + 1];
    if (!next || !include(next[0])) {
      const end = next ? next[0] : t + step;
      out.push([end, v], [end, null]);
    }
  });
  return out;
}
function weightedMean(rows) {
  let sum = 0;
  let total = 0;
  for (const r of rows || []) {
    if (typeof r?.mean !== "number") continue;
    const length = toMs(r.end) - toMs(r.start);
    const w = Number.isFinite(length) && length > 0 ? length : 1;
    sum += r.mean * w;
    total += w;
  }
  return total > 0 ? sum / total : null;
}
function hourlyPrices(points) {
  const w = durations(points, HOUR);
  const sums = /* @__PURE__ */ new Map();
  points.forEach(([t, v], i) => {
    const h = Math.floor(t / HOUR) * HOUR;
    const b = sums.get(h) || { sum: 0, weight: 0 };
    b.sum += v * w[i];
    b.weight += w[i];
    sums.set(h, b);
  });
  const out = /* @__PURE__ */ new Map();
  for (const [h, b] of sums) if (b.weight > 0) out.set(h, b.sum / b.weight);
  return out;
}
function blockSpan(startIso, count) {
  const start = startIso ? Date.parse(startIso) : NaN;
  if (!Number.isFinite(start) || !(count > 0)) return null;
  return [start, start + count * HOUR];
}

// frontend/src/market.js
function marketPeriod(start, end, now = /* @__PURE__ */ new Date()) {
  const days = ((end || now) - start) / DAY;
  if (days <= 35) return "hour";
  if (days <= 400) return "day";
  return "month";
}
async function marketAverages(hass, start, end, ids) {
  const wanted = ids.filter(Boolean);
  if (!wanted.length) return {};
  const res = await hass.callWS({
    type: "recorder/statistics_during_period",
    start_time: start.toISOString(),
    ...end && { end_time: end.toISOString() },
    statistic_ids: wanted,
    period: marketPeriod(start, end),
    types: ["mean"]
  });
  const out = {};
  for (const id of wanted) out[id] = weightedMean(res?.[id]);
  return out;
}

// frontend/src/cards/average-card.js
function paidAverage(data, flows) {
  let energy = 0;
  let money = 0;
  for (const f of flows) {
    if (!f.cost) continue;
    const energyRows = data?.stats?.[f.energy];
    const costRows = data?.stats?.[f.cost];
    if (!Array.isArray(energyRows) || !Array.isArray(costRows)) continue;
    const costByStart = /* @__PURE__ */ new Map();
    for (const r of costRows) {
      if (typeof r?.change === "number") costByStart.set(r.start, r.change);
    }
    for (const r of energyRows) {
      const e = r?.change;
      const c = costByStart.get(r?.start);
      if (typeof e !== "number" || e <= 0 || typeof c !== "number") continue;
      energy += e;
      money += c;
    }
  }
  return energy > 0 ? { avg: money / energy, energy } : null;
}
function timingShares(energy, prices) {
  const days = /* @__PURE__ */ new Map();
  for (const [t, price] of prices) {
    if (typeof price !== "number") continue;
    const d = localMidnight(t);
    if (!days.has(d)) days.set(d, []);
    days.get(d).push([t, price]);
  }
  let cheap = 0;
  let expensive = 0;
  let total = 0;
  for (const hours of days.values()) {
    if (hours.length < 4) continue;
    hours.sort((a, b) => a[1] - b[1]);
    const k = Math.max(1, Math.round(hours.length / 4));
    hours.forEach(([t], i) => {
      const e = energy.get(t) || 0;
      total += e;
      if (i < k) cheap += e;
      if (i >= hours.length - k) expensive += e;
    });
  }
  return total > 0 ? { cheap: cheap / total, expensive: expensive / total, energy: total } : null;
}
async function timingData(hass, start, end, energyIds, priceId) {
  const ids = [...new Set(energyIds.filter(Boolean))];
  if (!ids.length || !priceId) return null;
  const res = await hass.callWS({
    type: "recorder/statistics_during_period",
    start_time: start.toISOString(),
    ...end && { end_time: end.toISOString() },
    statistic_ids: [...ids, priceId],
    period: "hour",
    types: ["change", "mean"],
    units: { energy: "kWh" }
  });
  const energy = /* @__PURE__ */ new Map();
  for (const id of ids) {
    for (const r of res?.[id] || []) {
      if (typeof r.change === "number") energy.set(toMs(r.start), (energy.get(toMs(r.start)) || 0) + r.change);
    }
  }
  const prices = /* @__PURE__ */ new Map();
  for (const r of res?.[priceId] || []) {
    if (typeof r.mean === "number") prices.set(toMs(r.start), r.mean);
  }
  return timingShares(energy, prices);
}
function savings(r) {
  const imp = r.importPaid != null && r.importMarket != null && r.importEnergy > 0 ? (r.importMarket - r.importPaid) * r.importEnergy : null;
  const exp = r.hasExport && r.exportPaid != null && r.exportMarket != null && r.exportEnergy > 0 ? (r.exportPaid - r.exportMarket) * r.exportEnergy : null;
  const total = imp == null && exp == null ? null : (imp || 0) + (exp || 0);
  return { import: imp, export: exp, total };
}
var EnergyPriceAverageCard = class extends (globalThis.HTMLElement ?? class {
}) {
  setConfig(config) {
    this._config = config;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._render();
    if (this._data && this._hass) this._update(this._data);
  }
  set hass(hass) {
    this._hass = hass;
    if (this.isConnected) this._subscribe();
  }
  get hass() {
    return this._hass;
  }
  connectedCallback() {
    this._subscribe();
  }
  disconnectedCallback() {
    this._unsub?.();
    this._unsub = void 0;
    clearTimeout(this._retry);
    clearTimeout(this._retryMarket);
  }
  getCardSize() {
    return 3;
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }
  static getStubConfig() {
    return {};
  }
  static getConfigForm() {
    return editorForm(false);
  }
  _subscribe() {
    if (this._unsub || !this._hass || !this._config) return;
    if (!this._config.labels) {
      this._autoConfig();
      return;
    }
    const collection = collectionOf(this._hass, this._config.collection_key);
    if (!collection?.subscribe) {
      clearTimeout(this._retry);
      this._waited = (this._waited || 0) + 1;
      if (this._waited === 10) this._render();
      this._retry = setTimeout(() => this._subscribe(), this._waited < 20 ? 500 : 1e4);
      return;
    }
    this._waited = 0;
    this._unsub = collection.subscribe((data) => this._update(data));
  }
  async _autoConfig() {
    if (this._autoPending) return;
    this._autoPending = true;
    try {
      const own = this._config;
      const base = await standaloneConfig(this._hass, (found, key, L) => averageCard(found, key, L), own);
      this._config = base;
      this._render();
      this._subscribe();
    } catch (e) {
      console.warn(TAG, "could not set up the average price card", e);
    } finally {
      this._autoPending = false;
    }
  }
  async _update(data) {
    this._data = data;
    clearTimeout(this._retryMarket);
    const run = this._run = (this._run || 0) + 1;
    const c = this._config || {};
    const surcharge = c.surcharge || {};
    let result;
    let marketFailed = false;
    try {
      const flows = gridStatIds(data?.prefs, data?.info);
      const imp = paidAverage(data, flows.from);
      const exp = flows.to.length ? paidAverage(data, flows.to) : null;
      result = {
        importPaid: imp?.avg ?? null,
        importEnergy: imp?.energy ?? 0,
        exportPaid: exp?.avg ?? null,
        exportEnergy: exp?.energy ?? 0,
        hasExport: !!c.export_entity || flows.to.length > 0,
        importMarket: flows.fixedImport,
        exportMarket: flows.fixedExport,
        surcharged: false,
        timing: null
      };
      if (data?.start && (c.import_entity || c.export_entity)) {
        try {
          const market = await marketAverages(this._hass, data.start, data.end, [
            c.import_entity,
            c.export_entity
          ]);
          const withSurcharge = (value, extra) => {
            if (value == null) return null;
            if (extra) result.surcharged = true;
            return value + num(extra);
          };
          if (c.import_entity) {
            result.importMarket = withSurcharge(market[c.import_entity], surcharge.import) ?? result.importMarket;
          }
          if (c.export_entity) {
            result.exportMarket = withSurcharge(market[c.export_entity], surcharge.export) ?? result.exportMarket;
          }
        } catch (e) {
          marketFailed = true;
          console.warn(TAG, "could not load market average, retrying", e);
        }
      }
      if (c.show_timing !== false && data?.start && c.import_entity && marketPeriod(data.start, data.end) === "hour") {
        try {
          result.timing = await timingData(
            this._hass,
            data.start,
            data.end,
            flows.from.map((f) => f.energy),
            c.import_entity
          );
        } catch (e) {
          console.warn(TAG, "could not calculate timing", e);
        }
      }
    } catch (e) {
      console.error(TAG, "could not calculate average price", e);
      result = { importPaid: null, exportPaid: null, hasExport: false, importMarket: null, exportMarket: null };
    }
    if (run !== this._run) return;
    result.savings = savings(result);
    this._result = result;
    this._render();
    if (marketFailed && this.isConnected) {
      this._retryMarket = setTimeout(() => this._data && this._update(this._data), 15e3);
    }
  }
  _fmt(value) {
    if (value == null || !Number.isFinite(value)) return "—";
    const text = new Intl.NumberFormat(lang(this._hass), {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3
    }).format(value);
    return `${text} ${currencySymbol(this._hass)}/kWh`.trim();
  }
  _pct(value, signed = false) {
    return new Intl.NumberFormat(lang(this._hass), {
      style: "percent",
      maximumFractionDigits: signed ? 1 : 0,
      ...signed && { signDisplay: "exceptZero" }
    }).format(value);
  }
  _diff(you, market, higherIsBetter) {
    if (you == null || market == null || !market) return "";
    const rel = (you - market) / Math.abs(market);
    const good = higherIsBetter ? rel >= 0 : rel <= 0;
    return `<span class="${good ? "good" : "bad"}">${this._pct(rel, true)}</span>`;
  }
  /** Signed money amount, e.g. "+€0,06" / "−€0,19". */
  _money(amount) {
    const currency = this._hass?.config?.currency;
    try {
      return new Intl.NumberFormat(lang(this._hass), {
        ...currency ? { style: "currency", currency } : { minimumFractionDigits: 2, maximumFractionDigits: 2 },
        signDisplay: "exceptZero"
      }).format(amount);
    } catch (e) {
      return (amount >= 0 ? "+" : "−") + Math.abs(amount).toFixed(2);
    }
  }
  _total(amount, L) {
    return `
      <div class="footer">
        <span>${esc(L.result)}</span>
        <span class="value ${amount >= 0 ? "good" : "bad"}">${this._money(amount)}</span>
      </div>`;
  }
  _timing(timing, L) {
    const share = (v) => `${Math.round(Math.min(Math.max(v, 0), 1) * 1e3) / 10}%`;
    return `
      <div class="timing">
        <div>${esc(L.timing)}</div>
        <div class="tbar"><i class="cheap" style="width:${share(timing.cheap)}"></i><i class="dear" style="width:${share(timing.expensive)}"></i></div>
        <div class="tlabels"><span>${this._pct(timing.cheap)} ${esc(L.cheapHours)}</span><span>${this._pct(timing.expensive)} ${esc(L.expensiveHours)}</span></div>
      </div>`;
  }
  /** One or two sentences that say what the figures below mean. */
  _summary(r, L) {
    const format = (v) => new Intl.NumberFormat(lang(this._hass), { style: "percent", maximumFractionDigits: 1 }).format(v);
    const parts = [
      compareSentence(r.importPaid, r.importMarket, false, L.sumImportBetter, L.sumImportWorse, format),
      r.hasExport ? compareSentence(r.exportPaid, r.exportMarket, true, L.sumExportBetter, L.sumExportWorse, format) : ""
    ].filter(Boolean);
    return parts.length ? `<p class="summary">${esc(parts.join(" "))}</p>` : "";
  }
  _row(color, name, you, market, higherIsBetter, amount) {
    const parts = [
      this._diff(you, market, higherIsBetter),
      amount != null ? `<span class="${amount >= 0 ? "good" : "bad"}">${this._money(amount)}</span>` : ""
    ].filter(Boolean);
    const sub = parts.length ? `<span class="diff">${parts.join('<span class="sep">·</span>')}</span>` : "";
    return `
      <div class="row">
        <div class="name"><span class="dot" style="background:${esc(color)}"></span>${esc(name)}</div>
        <div class="you">${this._fmt(you)}${sub}</div>
        <div class="market">${this._fmt(market)}</div>
      </div>`;
  }
  _render() {
    if (!this.shadowRoot || !this._config) return;
    const c = this._config;
    const L = c.labels || {};
    const r = this._result;
    const money = c.show_savings !== false;
    const marketHelp = r?.surcharged ? `${L.marketHelp}, ${L.surchargeHelp}` : L.marketHelp;
    const showTotal = money && r?.savings?.total != null;
    const help = r && this._helpOpen ? helpPanel([
      [L.you, L.youHelp],
      [L.market, marketHelp],
      [L.result, showTotal ? L.savingsHelp : ""],
      [L.timing, r.timing ? L.timingHelp : ""]
    ]) : "";
    const body = !r ? `<div class="loading">${this._waited >= 10 && L.needPicker ? esc(L.needPicker) : "…"}</div>` : `
        ${help}${this._summary(r, L)}
        <div class="row head">
          <div></div>
          <div class="you">${esc(L.you)}</div>
          <div class="market">${esc(L.market)}</div>
        </div>
        ${this._row(c.colors?.import, L.imp, r.importPaid, r.importMarket, false, money ? r.savings?.import : null)}
        ${r.hasExport ? this._row(c.colors?.export, L.exp, r.exportPaid, r.exportMarket, true, money ? r.savings?.export : null) : ""}
        ${showTotal ? this._total(r.savings.total, L) : ""}
        ${r.timing ? this._timing(r.timing, L) : ""}`;
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { height: 100%; }
        .card-header { padding: 16px 16px 0; font-size: var(--ha-card-header-font-size, 24px);
          font-weight: var(--ha-font-weight-normal, 400); line-height: 32px;
          color: var(--ha-card-header-color, var(--primary-text-color)); }
        .content { padding: 12px 16px 16px; }
        .row { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr);
          gap: 8px; align-items: baseline; padding: 6px 0; }
        .row + .row { border-top: 1px solid var(--divider-color); }
        .head { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); padding-top: 0; }
        .name { display: flex; align-items: center; gap: 8px; min-width: 0; }
        .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
        .you { font-weight: var(--ha-font-weight-medium, 500); text-align: end; }
        .market { color: var(--secondary-text-color); text-align: end; }
        .diff { display: block; font-size: var(--ha-font-size-s, 12px); font-weight: 400; white-space: nowrap; }
        .sep { margin: 0 6px; color: var(--secondary-text-color); }
        .good { color: var(--success-color, #43a047); }
        .bad { color: var(--error-color, #db4437); }
        .loading { color: var(--secondary-text-color); }
        .footer { display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
          margin-top: 6px; padding-top: 10px; border-top: 1px solid var(--divider-color); }
        .footer .value { font-weight: var(--ha-font-weight-medium, 500); text-align: end; }
        .timing { margin-top: 6px; padding-top: 10px; border-top: 1px solid var(--divider-color); }
        .tbar { display: flex; justify-content: space-between; height: 8px; margin: 8px 0 6px; border-radius: 4px;
          overflow: hidden; background: var(--divider-color); }
        .tbar .cheap { background: var(--success-color, #43a047); }
        .tbar .dear { background: var(--warning-color, #ffa600); }
        .tlabels { display: flex; justify-content: space-between; gap: 8px;
          font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); }
        .tlabels span:last-child { text-align: end; }
        ${INFO_CSS}
      </style>
      <ha-card>
        ${cardTop(c.title, L.help, this._helpOpen, !!r)}
        <div class="content">${body}</div>
      </ha-card>`;
    wireInfo(this);
  }
};

// frontend/src/cards/graph-card.js
var EnergyPriceGraphCard = class extends (globalThis.HTMLElement ?? class {
}) {
  setConfig(config) {
    this._config = config || {};
    this._card = null;
    this._build();
  }
  set hass(hass) {
    this._hass = hass;
    if (this._card) this._card.hass = hass;
    else this._build();
  }
  get hass() {
    return this._hass;
  }
  getCardSize() {
    return 5;
  }
  getGridOptions() {
    return { columns: "full", min_columns: 6, rows: "auto" };
  }
  static getStubConfig() {
    return { kind: "electricity" };
  }
  static getConfigForm() {
    return editorForm(true);
  }
  disconnectedCallback() {
    clearTimeout(this._hint);
  }
  async _build() {
    if (!this._hass || !this._config || this._building) return;
    this._building = true;
    const config = this._config;
    try {
      const gas = config.kind === "gas";
      const cfg = await standaloneConfig(
        this._hass,
        (found, key, L2) => {
          if (gas) return found.gas ? gasCard(found.gas, key, L2) : null;
          return found.imp || found.exp ? priceCard(found, key, L2) : null;
        },
        null
      ).catch(() => null);
      if (config !== this._config) return;
      const L = labels(this._hass);
      if (!cfg || !cfg.type) {
        this._message(`Energy Price Graph: ${gas ? L.noGasSensor : L.noPriceSensor}`);
        return;
      }
      if (config.collection_key) cfg.collection_key = config.collection_key;
      if (config.title !== void 0) cfg.title = config.title;
      const helpers = await window.loadCardHelpers();
      const card = helpers.createCardElement(cfg);
      card.hass = this._hass;
      this.replaceChildren(card);
      this._card = card;
      clearTimeout(this._hint);
      this._hint = setTimeout(() => {
        if (!collectionOf(this._hass, cfg.collection_key)) {
          const p = document.createElement("div");
          p.style.cssText = "padding:8px 16px;color:var(--secondary-text-color);font-size:12px";
          p.textContent = L.needPicker;
          this.append(p);
        }
      }, 5e3);
    } catch (e) {
      console.warn(TAG, "could not build the price graph card", e);
    } finally {
      this._building = false;
    }
  }
  _message(text) {
    const card = document.createElement("ha-card");
    card.style.cssText = "display:block;padding:16px;color:var(--secondary-text-color)";
    card.textContent = text;
    this.replaceChildren(card);
  }
};

// frontend/src/chart/series.js
function hostCard(chart) {
  let node = chart;
  for (let i = 0; i < 6 && node; i++) {
    node = node.getRootNode?.()?.host;
    if (node && node.localName === "hui-statistics-graph-card") return node;
  }
  return null;
}
function lineStyleFor(chart) {
  let node = chart;
  for (let i = 0; i < 6 && node; i++) {
    const root = node.getRootNode?.();
    node = root?.host;
    if (!node) return null;
    const style = node._config?.[LINE_KEY] ?? node.config?.[LINE_KEY] ?? node.parentElement?.config?.[LINE_KEY];
    if (style) return style;
  }
  return null;
}
function lineShape(style) {
  return { smooth: style === "smooth" ? 0.4 : false, step: style === "stepped" ? "end" : false };
}
function styleSeries(data, style) {
  if (!Array.isArray(data)) return data;
  return data.map((s) => s && s.type === "line" ? { ...s, ...lineShape(style) } : s);
}
function isOwnSeries(s) {
  const id = String(s?.id || "");
  return id.startsWith(FORECAST_PREFIX) || id.startsWith(OVERLAY_PREFIX) || id.startsWith(COMPARE_PREFIX);
}
function refreshChart(chart) {
  if (chart.isConnected && Array.isArray(chart.data)) chart.data = [...chart.data];
}

// custom_components/energy_price_graph/price_fields.json
var price_fields_default = {
  time: [
    "start",
    "from",
    "time",
    "datetime",
    "date_time",
    "start_time",
    "startsAt",
    "starts_at",
    "valid_from",
    "date",
    "timestamp"
  ],
  end: [
    "end",
    "till",
    "to",
    "end_time",
    "endsAt",
    "ends_at",
    "valid_till"
  ],
  value: [
    "value",
    "price",
    "total",
    "electricity_price",
    "price_eur",
    "marketPrice",
    "market_price",
    "price_incl_vat",
    "energy_price",
    "gas_price"
  ]
};

// frontend/src/chart/forecast.js
var { time: TIME_KEYS, end: END_KEYS, value: VALUE_KEYS } = price_fields_default;
function forecastPoints(stateObj, attribute = null, valueKey = null) {
  const points = /* @__PURE__ */ new Map();
  const visit = (value, depth) => {
    if (depth > 2 || !value) return;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (!item || typeof item !== "object" || Array.isArray(item)) continue;
        const tKey = TIME_KEYS.find((k) => item[k] != null);
        if (!tKey) continue;
        const ts = toMs(item[tKey]);
        if (!Number.isFinite(ts)) continue;
        let vKey;
        if (valueKey) {
          vKey = typeof item[valueKey] === "number" ? valueKey : null;
        } else {
          vKey = VALUE_KEYS.find((k) => typeof item[k] === "number");
          if (!vKey) {
            const others = Object.keys(item).filter(
              (k) => !TIME_KEYS.includes(k) && !END_KEYS.includes(k) && typeof item[k] === "number"
            );
            vKey = others.length === 1 ? others[0] : null;
          }
        }
        if (vKey) points.set(ts, item[vKey]);
      }
    } else if (typeof value === "object") {
      for (const v of Object.values(value)) visit(v, depth + 1);
    }
  };
  const attrs = stateObj?.attributes || {};
  const sources = attribute ? [attrs[attribute]] : Object.values(attrs);
  for (const v of sources) visit(v, 0);
  return [...points.entries()].sort((a, b) => a[0] - b[0]);
}
function forecastScale(points, reference) {
  const values = points.map((p) => Math.abs(p[1])).filter((v) => v > 0).sort((a, b) => a - b);
  if (!values.length || !(Math.abs(reference) > 0)) return 1;
  const median = values[Math.floor(values.length / 2)];
  let best = 1;
  let bestDiff = Infinity;
  for (const f of [1, 0.01, 1e-3, 1e-5, 1e-7]) {
    const diff = Math.abs(Math.log10(median * f / Math.abs(reference)));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = f;
    }
  }
  return best;
}
var ACTION_FORECAST = /* @__PURE__ */ new Map();
function actionForecast(hass, entity, onLoad) {
  const day = localMidnight();
  let entry = ACTION_FORECAST.get(entity);
  const maxAge = (entry?.points?.length ? 15 : 1) * 6e4;
  const fresh = entry && entry.day === day && entry.at && Date.now() - entry.at < maxAge;
  if (!entry) ACTION_FORECAST.set(entity, entry = { points: [], waiters: /* @__PURE__ */ new Set() });
  if (onLoad) entry.waiters.add(onLoad);
  if (!fresh && !entry.pending && hass?.callWS) {
    entry.pending = true;
    hass.callWS({ type: "energy_price_graph/forecast", entity_id: entity }).then((res) => {
      entry.points = (res?.points || []).map(([t, v]) => [toMs(t), v]).filter(([t, v]) => Number.isFinite(t) && typeof v === "number");
    }).catch(() => {
      entry.points = [];
    }).finally(() => {
      entry.pending = false;
      entry.at = Date.now();
      entry.day = day;
      const waiters = [...entry.waiters];
      entry.waiters.clear();
      if (entry.points.length) waiters.forEach((fn) => {
        try {
          fn();
        } catch (e) {
        }
      });
    });
  }
  return entry.points;
}
function forecastFor(hass, entity, onLoad) {
  const attr = forecastPoints(hass?.states?.[entity], OPT.forecastAttribute, OPT.forecastValueKey);
  return attr.length ? attr : actionForecast(hass, entity, onLoad);
}
function withForecast(data, forecasts, hass, style, onLoad) {
  if (!Array.isArray(data) || !hass) return data;
  const out = [...data];
  const now = Date.now();
  forecasts.forEach((f, i) => {
    const points = forecastFor(hass, f.entity, onLoad);
    if (!points.length) return;
    const factor = forecastScale(points, Number(hass.states?.[f.reference]?.state));
    const idx = points.findIndex((p) => p[0] > now);
    const from = idx === -1 ? points.length : Math.max(0, idx - 1);
    const future = points.slice(from).map(([t, v]) => [t, v * factor]);
    if (!future.length) return;
    const ref = data.find((s) => s?.id === `${f.reference}-mean`);
    out.push({
      id: `${FORECAST_PREFIX}${i}`,
      name: f.name,
      type: "line",
      data: future,
      color: f.color,
      itemStyle: { color: f.color },
      lineStyle: { type: "dashed", width: 1.5, color: f.color },
      symbol: "none",
      ...lineShape(style),
      ...ref?.xAxisIndex != null && { xAxisIndex: ref.xAxisIndex },
      cursor: "default",
      epgReference: f.reference
    });
  });
  return out;
}

// frontend/src/chart/current-price.js
function formatPrice(hass, stateObj) {
  const value = Number(stateObj?.state);
  if (!stateObj || !Number.isFinite(value)) return "—";
  const locale = lang(hass);
  const text = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3
  }).format(value);
  let unit = stateObj.attributes?.unit_of_measurement || "";
  const m = unit.match(/^([A-Z]{3})\/(.+)$/);
  if (m) {
    try {
      const symbol = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: m[1],
        currencyDisplay: "narrowSymbol"
      }).formatToParts(0).find((p) => p.type === "currency")?.value;
      if (symbol) unit = `${symbol}/${m[2]}`;
    } catch (e) {
    }
  }
  return `${text} ${unit}`.trim();
}
var CHIP_STYLE = "display:inline-flex;align-items:center;gap:6px;white-space:nowrap;font-size:var(--ha-font-size-m,14px);font-weight:var(--ha-font-weight-medium,500);line-height:20px;letter-spacing:normal;color:var(--primary-text-color);padding:var(--ha-space-1,4px) var(--ha-space-2,8px);border-radius:var(--ha-border-radius-md,8px);border:1px solid var(--divider-color);";
var LEVEL_COLORS = {
  good: "var(--success-color, #43a047)",
  mid: "var(--warning-color, #ffa600)",
  bad: "var(--error-color, #db4437)"
};
function decorateHeader(card) {
  try {
    const items = cardConfig(card)?.[NOW_KEY];
    if (!Array.isArray(items) || !items.length) return;
    const header = card.shadowRoot?.querySelector(".card-header");
    if (!header) return;
    let box = header.querySelector(".epg-now");
    if (!box) {
      box = document.createElement("span");
      box.className = "epg-now";
      box.style.cssText = "display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:8px;margin-inline-start:auto;margin-inline-end:8px;";
      const link = header.querySelector("a");
      header.insertBefore(box, link && link.parentNode === header ? link : null);
    }
    const hass = card.hass;
    items.forEach((item, i) => {
      let chip = box.children[i];
      if (!chip) {
        chip = document.createElement("span");
        chip.style.cssText = CHIP_STYLE;
        const dot2 = document.createElement("span");
        dot2.style.cssText = "width:8px;height:8px;border-radius:50%;flex:none;display:inline-block;";
        const text2 = document.createElement("span");
        chip.append(dot2, text2);
        box.append(chip);
      }
      const [dot, text] = chip.children;
      dot.style.background = item.color || "var(--primary-color)";
      const stateObj = hass?.states?.[item.entity];
      const value = formatPrice(hass, stateObj);
      if (text.textContent !== value) text.textContent = value;
      let title = item.tooltip || item.name || "";
      const current = Number(stateObj?.state);
      const stats = item.colored ? todayStats(card, hass, item, current) : null;
      const level = stats ? levelFor(current, stats, item.better, item.threshold ?? 0.1) : null;
      if (level) {
        const color = LEVEL_COLORS[level];
        chip.style.borderColor = color;
        chip.style.background = `color-mix(in srgb, ${color} 14%, transparent)`;
        title += ` — ${item.todayAvgLabel || "average today"}: ${formatPrice(hass, { ...stateObj, state: stats.avg })}`;
      } else {
        chip.style.borderColor = "var(--divider-color)";
        chip.style.background = "";
      }
      chip.title = title;
      chip.setAttribute("aria-label", `${title} ${value}`);
    });
    while (box.children.length > items.length) box.lastElementChild.remove();
  } catch (e) {
    console.warn(TAG, "could not show current price", e);
  }
}
function levelFor(current, stats, better, threshold) {
  if (!stats || !Number.isFinite(current) || !Number.isFinite(stats.avg)) return null;
  const halfRange = Number.isFinite(stats.min) && Number.isFinite(stats.max) ? (stats.max - stats.min) / 2 : 0;
  const scale = Math.max(Math.abs(stats.avg), halfRange);
  if (!(scale > 0)) return null;
  let rel = (current - stats.avg) / scale;
  if (better !== "high") rel = -rel;
  if (rel >= threshold) return "good";
  if (rel <= -threshold) return "bad";
  return "mid";
}
function statsOf(values) {
  if (!values.length) return null;
  return {
    avg: values.reduce((a, b) => a + b, 0) / values.length,
    min: Math.min(...values),
    max: Math.max(...values)
  };
}
var TODAY_STATS = /* @__PURE__ */ new Map();
function todayStats(card, hass, item, current) {
  if (!Number.isFinite(current)) return null;
  const start = localMidnight();
  if (item.forecast) {
    const points = forecastFor(hass, item.forecast, () => decorateHeader(card));
    const today = points.filter(([t]) => t >= start && t < start + DAY);
    if (today.length) {
      const factor = forecastScale(today, current);
      return statsOf(today.map(([, v]) => v * factor));
    }
  }
  const cached = TODAY_STATS.get(item.entity);
  const fresh = cached && cached.day === start && cached.at && Date.now() - cached.at < 15 * 6e4;
  if (!fresh && !cached?.pending && hass?.callWS) {
    TODAY_STATS.set(item.entity, { ...cached || {}, pending: true });
    hass.callWS({
      type: "recorder/statistics_during_period",
      start_time: new Date(start).toISOString(),
      statistic_ids: [item.entity],
      period: "hour",
      types: ["mean"]
    }).then((res) => {
      const vals = (res?.[item.entity] || []).map((r) => r.mean).filter((v) => typeof v === "number");
      TODAY_STATS.set(item.entity, { day: start, stats: statsOf(vals), at: Date.now(), pending: false });
      decorateHeader(card);
    }).catch(() => TODAY_STATS.set(item.entity, { day: start, stats: null, at: Date.now(), pending: false }));
  }
  return cached?.day === start ? cached.stats : null;
}

// frontend/src/cards/hours-card.js
function hourRuns(hours) {
  const out = [];
  for (const t of [...hours].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[1] === t) last[1] = t + HOUR;
    else out.push([t, t + HOUR]);
  }
  return out;
}
function runAverage(prices, run) {
  const values = [];
  for (let t = run[0]; t < run[1]; t += HOUR) {
    const v = prices.get(t);
    if (typeof v === "number" && Number.isFinite(v)) values.push(v);
  }
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
function nextMidnight(day) {
  return localMidnight(day + 1.5 * DAY);
}
function shownDay(start, end, now = Date.now()) {
  const s = start ? start.getTime() : localMidnight(now);
  const e = end ? end.getTime() : Math.max(now, s) + 1;
  const today = localMidnight(now);
  if (today >= localMidnight(s) && today < e) return today;
  return localMidnight(Math.max(s, e - 1));
}
function dayHours(prices, cheapestCount, expensiveCount) {
  const points = [...prices].sort((a, b) => a[0] - b[0]);
  const cheap = extremeHourSet(points, cheapestCount);
  const dear = extremeHourSet(points, expensiveCount, true, cheap);
  const sorted = (set) => [...set].sort((a, b) => a - b);
  return { cheapest: sorted(cheap), expensive: sorted(dear) };
}
function hourBars(start, end, prices, hours) {
  const cheap = new Set(hours?.cheapest || []);
  const dear = new Set(hours?.expensive || []);
  const bars = [];
  for (let t = start; t < end; t += HOUR) {
    const price = prices?.get(t);
    bars.push({
      t,
      price: typeof price === "number" && Number.isFinite(price) ? price : null,
      kind: cheap.has(t) ? "cheapest" : dear.has(t) ? "expensive" : null,
      height: 0
    });
  }
  const known = bars.filter((b) => b.price != null).map((b) => b.price);
  if (!known.length) return bars;
  const min = Math.min(...known);
  const range = Math.max(...known) - min;
  for (const b of bars) {
    if (b.price != null) b.height = range > 0 ? 0.15 + 0.85 * ((b.price - min) / range) : 0.6;
  }
  return bars;
}
var EnergyPriceHoursCard = class extends (globalThis.HTMLElement ?? class {
}) {
  setConfig(config) {
    this._config = config || {};
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._render();
    if (this.isConnected) this._subscribe();
  }
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._load();
    if (this.isConnected) this._subscribe();
  }
  get hass() {
    return this._hass;
  }
  connectedCallback() {
    clearInterval(this._timer);
    clearInterval(this._tick);
    this._timer = setInterval(() => this._load(), 5 * 6e4);
    this._tick = setInterval(() => !this._hovering && this._render(), 6e4);
    this._load();
    this._subscribe();
  }
  disconnectedCallback() {
    clearInterval(this._timer);
    clearInterval(this._tick);
    clearTimeout(this._retry);
    clearTimeout(this._again);
    this._unsub?.();
    this._unsub = void 0;
  }
  getCardSize() {
    return 3;
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }
  static getStubConfig() {
    return {};
  }
  static getConfigForm() {
    return editorForm(false);
  }
  /** Follow the Energy date picker (the day that is shown changes with it). */
  _subscribe() {
    if (this._unsub || !this._hass || !this._config) return;
    if (!this._config.labels) {
      this._autoConfig();
      return;
    }
    const collection = collectionOf(this._hass, this._config.collection_key);
    if (!collection?.subscribe) {
      clearTimeout(this._retry);
      this._waited = (this._waited || 0) + 1;
      if (this._waited < 20) this._retry = setTimeout(() => this._subscribe(), 500);
      return;
    }
    this._unsub = collection.subscribe((data) => this._select(data));
  }
  async _autoConfig() {
    if (this._autoPending) return;
    this._autoPending = true;
    try {
      const own = this._config;
      this._config = await standaloneConfig(
        this._hass,
        (found, key, L) => ({ ...hoursCard(found, key, L), hide_when_off: false }),
        own
      );
      this._render();
      this._subscribe();
      this._loadPrices();
    } catch (e) {
      console.warn(TAG, "could not set up the hours card", e);
    } finally {
      this._autoPending = false;
    }
  }
  _select(data) {
    const day = shownDay(data?.start, data?.end);
    if (day === this._day) return;
    this._day = day;
    this._loadPrices();
    this._render();
  }
  async _load() {
    if (!this._hass) return;
    try {
      this._data = await this._hass.callWS({ type: "energy_price_graph/hours" });
    } catch (e) {
      this._data = null;
    }
    this._render();
    this._loadPrices();
    const d = this._data;
    clearTimeout(this._again);
    const wanted = d && (d.cheapest_count > 0 || d.expensive_count > 0 || d.block_count > 0);
    if (wanted && !(d.cheapest?.length || d.expensive?.length || d.block_start)) {
      this._again = setTimeout(() => this._load(), 6e4);
    }
  }
  /** Recorded hourly prices of the shown day, for the prices in the tooltip and for past days. */
  async _loadPrices() {
    const entity = this._config?.import_entity;
    const day = this._day ?? localMidnight();
    if (!entity || !this._hass?.callWS) return;
    this._stats ??= /* @__PURE__ */ new Map();
    const cached = this._stats.get(day);
    if (cached && Date.now() - cached.at < 15 * 6e4) return;
    this._stats.set(day, { at: Date.now(), prices: cached?.prices || /* @__PURE__ */ new Map() });
    try {
      const res = await this._hass.callWS({
        type: "recorder/statistics_during_period",
        start_time: new Date(day).toISOString(),
        end_time: new Date(nextMidnight(day)).toISOString(),
        statistic_ids: [entity],
        period: "hour",
        types: ["mean"]
      });
      const prices = /* @__PURE__ */ new Map();
      for (const row of res?.[entity] || []) {
        const t = toMs(row.start);
        if (Number.isFinite(t) && typeof row.mean === "number") prices.set(t, row.mean);
      }
      this._stats.set(day, { at: Date.now(), prices });
    } catch (e) {
    }
    this._render();
  }
  /** Price per hour of a day: recorded, with the upcoming prices on top for today and later. */
  _prices(day, end) {
    const out = new Map(this._stats?.get(day)?.prices || []);
    const entity = this._config?.import_entity;
    if (!entity || !this._hass || day < localMidnight()) return out;
    const source = forecastEntity(OPT.forecastImport, entity);
    if (!source) return out;
    const points = forecastFor(this._hass, source, () => this._render()).filter(([t]) => t >= day && t < end);
    if (!points.length) return out;
    const factor = forecastScale(points, Number(this._hass.states?.[entity]?.state));
    for (const [h, v] of hourlyPrices(points)) out.set(h, v * factor);
    return out;
  }
  /** Hours of the shown day: from the integration for today and later, calculated for past days. */
  _hoursOf(d, day, end, prices) {
    if (day >= localMidnight()) {
      const of = (k) => (d?.[k] || []).map((h) => Date.parse(h)).filter((t) => Number.isFinite(t) && t >= day && t < end);
      return { cheapest: of("cheapest"), expensive: of("expensive") };
    }
    return dayHours(prices, d?.cheapest_count || 0, d?.expensive_count || 0);
  }
  _labels() {
    const own = this._config?.labels;
    return own || (this._hass ? labels(this._hass) : LABELS.en);
  }
  /** Time of day in the user's format (Settings → Profile → Time format). */
  _time(t) {
    const format = this._hass?.locale?.time_format;
    const hour12 = format === "12" ? true : format === "24" ? false : void 0;
    return new Intl.DateTimeFormat(lang(this._hass), { hour: "numeric", minute: "2-digit", hour12 }).format(
      new Date(t)
    );
  }
  /** Like _time, but midnight at the end of a day is 24:00 in a 24-hour format. */
  _end(t) {
    const text = this._time(t);
    return /^0?0[:.]00$/.test(text) ? "24:00" : text;
  }
  _span([start, end]) {
    return `${this._time(start)} – ${this._end(end)}`;
  }
  _price(entity, value) {
    const attributes = this._hass?.states?.[entity]?.attributes;
    return formatPrice(this._hass, { state: String(value), attributes });
  }
  _render() {
    if (!this.shadowRoot || !this._config) return;
    const L = this._labels();
    const c = colors();
    const col = {
      cheapest: this._config.colors?.cheapest || c.good,
      expensive: this._config.colors?.expensive || c.warn,
      price: this._config.colors?.price || c.import
    };
    const d = this._data;
    const kinds = ["cheapest", "expensive"].filter((k) => d && d[`${k}_count`] > 0);
    const blockOn = !!d && d.block_count > 0;
    const off = !kinds.length && !blockOn;
    this.style.display = off && this._config.hide_when_off && this._data !== void 0 ? "none" : "";
    const now = Date.now();
    const today = localMidnight(now);
    const start = this._day ?? today;
    const end = nextMidnight(start);
    const isToday = start === today;
    const prices = this._prices(start, end);
    const hours = this._hoursOf(d, start, end, prices);
    const bars = hourBars(start, end, prices, hours);
    this._shown = { start, end, bars };
    const span = end - start;
    const pos = (t) => `${(Math.min(Math.max(t, start), end) - start) / span * 100}%`;
    const entity = this._config?.import_entity;
    const hasPrices = bars.some((b) => b.price != null);
    const anyHours = kinds.some((k) => hours[k].length);
    const blocks = isToday && blockOn ? [
      ["cheapest", L.cheapBlock, blockSpan(d.block_start, d.block_count), d.block_average],
      ["expensive", L.dearBlock, blockSpan(d.expensive_block_start, d.block_count), d.expensive_block_average]
    ].filter(([, , run]) => run) : [];
    let body;
    if (!d || off) {
      body = `<div class="muted">${esc(L.noHours)}</div>`;
    } else {
      const caption = isToday ? "" : `<div class="muted day">${esc(
        new Intl.DateTimeFormat(lang(this._hass), { weekday: "long", day: "numeric", month: "long" }).format(new Date(start))
      )}</div>`;
      const strip = bars.map((b) => {
        const past = isToday && b.t + HOUR <= now;
        const color = b.kind ? col[b.kind] : col.price;
        const height = b.price == null ? 4 : Math.round(b.height * 100);
        return `<i style="height:${height}%;background:${esc(b.price == null ? "var(--divider-color)" : color)}${past && !b.kind ? ";opacity:.45" : ""}"></i>`;
      }).join("");
      const track = blocks.map(([k, , run]) => `<i style="left:${pos(run[0])};width:calc(${pos(run[1])} - ${pos(run[0])});background:${esc(col[k])}"></i>`).join("");
      const axis = [0, 6, 12, 18, 24].map((h) => `<span>${esc(h === 24 ? this._end(end) : this._time(start + h / 24 * span))}</span>`).join("");
      const rows = kinds.map((k) => {
        const spans = hourRuns(hours[k]).map((r) => {
          const avg = entity ? runAverage(prices, r) : null;
          return avg == null ? this._span(r) : `${this._span(r)} (${L.avgShort || "avg."} ${this._price(entity, avg)})`;
        }).join(", ");
        return `<div class="label"><span class="name"><span class="dot" style="background:${esc(col[k])}"></span>${esc(L[k])}</span><span class="muted spans">${esc(spans || "—")}</span></div>`;
      }).join("");
      const blockRows = blocks.map(([k, name, run, avg]) => {
        const when = `${run[0] >= end ? `${L.tomorrow} ` : ""}${this._span(run)}`;
        const price = entity && typeof avg === "number" ? ` (${L.avgShort || "avg."} ${this._price(entity, avg)})` : "";
        return `<div class="label"><span class="name"><span class="sq" style="background:${esc(col[k])}"></span>${esc(name)}</span><span class="muted spans">${esc(when + price)}</span></div>`;
      }).join("");
      const tomorrow = isToday ? kinds.map((k) => {
        const runs = hourRuns((d[k] || []).map((h) => Date.parse(h)).filter((t) => t >= end));
        if (!runs.length) return "";
        const spans = runs.map((r) => this._span(r)).join(", ");
        return `<span><span class="dot" style="background:${esc(col[k])}"></span>${esc(spans)}</span>`;
      }).filter(Boolean) : [];
      const message = `<div class="muted">${esc(isToday && d.reason && L.noForecast ? L.noForecast : L.noHours)}</div>`;
      body = hasPrices || anyHours ? `${caption}
          <div class="strip">${strip}${isToday ? `<b style="left:${pos(now)}"></b>` : ""}<em class="hl"></em></div>
          ${track ? `<div class="track">${track}</div>` : ""}
          <div class="axis">${axis}</div>
          ${rows}${blockRows}${!anyHours && kinds.length && !blockRows ? message : ""}` : `${caption}${message}`;
      if (tomorrow.length) {
        body += `<div class="tomorrow"><div class="muted">${esc(L.tomorrow)}</div><div class="items">${tomorrow.join("")}</div></div>`;
      }
    }
    const title = this._config.title ?? L.hoursTitle;
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { height: 100%; }
        .card-header { padding: 16px 16px 0; font-size: var(--ha-card-header-font-size, 24px);
          font-weight: var(--ha-font-weight-normal, 400); line-height: 32px;
          color: var(--ha-card-header-color, var(--primary-text-color)); }
        .content { padding: 12px 16px 16px; position: relative; }
        .day { margin-bottom: 6px; text-transform: capitalize; }
        .strip { position: relative; display: flex; align-items: flex-end; gap: 2px; height: 72px;
          touch-action: pan-y; }
        .strip i { flex: 1; min-width: 0; min-height: 3px; border-radius: 2px 2px 0 0; }
        .strip b { position: absolute; top: -4px; bottom: 0; width: 2px; margin-left: -1px;
          background: var(--primary-text-color); pointer-events: none; }
        .hl { position: absolute; top: 0; bottom: 0; display: none; pointer-events: none;
          background: rgba(127,127,127,0.25); }
        .track { position: relative; height: 4px; margin-top: 3px; }
        .track i { position: absolute; top: 0; bottom: 0; border-radius: 2px; }
        .axis { display: flex; justify-content: space-between; color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s, 12px); margin: 4px 0 8px; }
        .label { display: flex; justify-content: space-between; gap: 12px; margin: 6px 0 0; }
        .name { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
        .spans { text-align: right; }
        .muted { color: var(--secondary-text-color); }
        .tomorrow { display: flex; gap: 16px; align-items: baseline; margin-top: 10px;
          padding-top: 10px; border-top: 1px solid var(--divider-color); }
        .items { flex: 1; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
        .items > span { display: inline-flex; align-items: center; gap: 6px; }
        .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
        .sq { width: 12px; height: 4px; border-radius: 2px; flex: none; }
        .tip { position: absolute; display: none; z-index: 1; pointer-events: none; white-space: nowrap;
          padding: 6px 10px; border-radius: 8px; font-size: var(--ha-font-size-s, 12px); line-height: 16px;
          background: var(--card-background-color, #1c1c1c); color: var(--primary-text-color);
          border: 1px solid var(--divider-color); box-shadow: 0 2px 8px rgba(0,0,0,0.3); }
        .tip b { font-weight: var(--ha-font-weight-medium, 500); }
      </style>
      <ha-card>
        ${title ? `<div class="card-header">${esc(title)}</div>` : ""}
        <div class="content">${body}<div class="tip"></div></div>
      </ha-card>`;
    this._wire(col);
  }
  /** Show the time and the price of the hour under the pointer (or the finger). */
  _wire(col) {
    const root = this.shadowRoot;
    const tip = root.querySelector(".tip");
    const host = root.querySelector(".content");
    const strip = root.querySelector(".strip");
    if (!strip || !tip) return;
    const hl = strip.querySelector(".hl");
    const { bars } = this._shown;
    const entity = this._config?.import_entity;
    const hide = () => {
      tip.style.display = "none";
      hl.style.display = "none";
      this._hovering = false;
    };
    const show = (ev) => {
      const rect = strip.getBoundingClientRect();
      if (!rect.width || !bars.length) return;
      const ratio = Math.min(Math.max((ev.clientX - rect.left) / rect.width, 0), 0.9999);
      const index = Math.floor(ratio * bars.length);
      const bar = bars[index];
      this._hovering = true;
      hl.style.left = `${index / bars.length * 100}%`;
      hl.style.width = `${100 / bars.length}%`;
      hl.style.display = "block";
      tip.innerHTML = `<span class="dot" style="display:inline-block;background:${esc(bar.kind ? col[bar.kind] : col.price)};margin-right:6px"></span><b>${esc(this._time(bar.t))} – ${esc(this._end(bar.t + HOUR))}</b>` + (bar.price == null || !entity ? "" : ` · ${esc(this._price(entity, bar.price))}`);
      tip.style.display = "block";
      const box = host.getBoundingClientRect();
      const half = tip.offsetWidth / 2;
      const x = Math.min(Math.max(ev.clientX - box.left, half), Math.max(half, box.width - half));
      tip.style.left = `${x - half}px`;
      tip.style.top = `${rect.bottom - box.top + 4}px`;
    };
    strip.addEventListener("pointermove", show);
    strip.addEventListener("pointerdown", show);
    strip.addEventListener("pointerleave", hide);
    strip.addEventListener("pointercancel", hide);
  }
};

// frontend/src/cards/water-card.js
function waterUnit(hass) {
  return hass?.config?.unit_system?.length === "km" ? "m³" : "ft³";
}
function waterSources(prefs, info) {
  const costs = info?.cost_sensors || {};
  const out = [];
  for (const { kind, src } of energySources(prefs)) {
    if (kind !== "water" || !src.stat_energy_from) continue;
    out.push({
      energy: src.stat_energy_from,
      cost: src.stat_cost || costs[src.stat_energy_from] || null,
      fixed: typeof src.number_energy_price === "number" ? src.number_energy_price : null,
      priceEntity: src.entity_energy_price || null
    });
  }
  return out;
}
function sumChange(rows) {
  if (!Array.isArray(rows)) return null;
  let sum = 0;
  let any = false;
  for (const r of rows) {
    if (typeof r?.change === "number" && Number.isFinite(r.change)) {
      sum += r.change;
      any = true;
    }
  }
  return any ? sum : null;
}
function waterPeriod(stats, sources, prices = {}) {
  let volume = null;
  let cost = null;
  let fallback = null;
  for (const s of sources) {
    const v = sumChange(stats[s.energy]);
    if (v != null) volume = (volume || 0) + v;
    const price2 = s.fixed ?? prices[s.priceEntity] ?? null;
    if (fallback == null) fallback = price2;
    let c = s.cost ? sumChange(stats[s.cost]) : null;
    if (c == null && v != null && price2 != null) c = v * price2;
    if (c != null) cost = (cost || 0) + c;
  }
  const price = volume > 0 && cost != null ? cost / volume : fallback;
  return { volume, cost, price };
}
function monthPeriod(start, end, now = Date.now()) {
  const d = new Date(start);
  if (d.getDate() !== 1 || localMidnight(start) !== start) return false;
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  return (end ?? now) <= next;
}
function previousPeriod(start, end, now = Date.now()) {
  let prev;
  if (monthPeriod(start, end, now)) {
    const d = new Date(start);
    prev = { start: new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), end: start };
  } else {
    const length = Math.max((end ?? now) - start, DAY);
    prev = { start: start - length, end: start };
  }
  if (end != null && end <= now) return { ...prev, partial: false };
  const cut = prev.start + Math.max(now - start, 0);
  return cut < prev.end ? { start: prev.start, end: cut, partial: true } : { ...prev, partial: false };
}
function costPerDay(cost, start, end, now = Date.now()) {
  if (cost == null) return null;
  return cost / Math.max((Math.min(end ?? now, now) - start) / DAY, 1);
}
function monthOutlook(cost, start, end, now = Date.now()) {
  if (cost == null || !monthPeriod(start, end, now)) return null;
  const d = new Date(start);
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  if (now < start || now >= next) return null;
  const elapsed = (now - start) / DAY;
  if (elapsed < 1) return null;
  return cost / elapsed * Math.round((next - start) / DAY);
}
var EnergyPriceWaterCard = class extends (globalThis.HTMLElement ?? class {
}) {
  setConfig(config) {
    this._config = config || {};
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._render();
    if (this._data && this._hass) this._update(this._data);
  }
  set hass(hass) {
    this._hass = hass;
    if (this.isConnected) this._subscribe();
  }
  get hass() {
    return this._hass;
  }
  connectedCallback() {
    this._subscribe();
  }
  disconnectedCallback() {
    this._unsub?.();
    this._unsub = void 0;
    clearTimeout(this._retry);
    clearTimeout(this._retryLoad);
  }
  getCardSize() {
    return 4;
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }
  static getStubConfig() {
    return {};
  }
  static getConfigForm() {
    return editorForm(false);
  }
  _subscribe() {
    if (this._unsub || !this._hass || !this._config) return;
    if (!this._config.labels) {
      this._autoConfig();
      return;
    }
    const collection = collectionOf(this._hass, this._config.collection_key);
    if (!collection?.subscribe) {
      clearTimeout(this._retry);
      this._waited = (this._waited || 0) + 1;
      if (this._waited === 10) this._render();
      this._retry = setTimeout(() => this._subscribe(), this._waited < 20 ? 500 : 1e4);
      return;
    }
    this._waited = 0;
    this._unsub = collection.subscribe((data) => this._update(data));
  }
  async _autoConfig() {
    if (this._autoPending) return;
    this._autoPending = true;
    try {
      this._config = await standaloneConfig(this._hass, (found, key, L) => waterCard(key, L), this._config);
      this._render();
      this._subscribe();
    } catch (e) {
      console.warn(TAG, "could not set up the water costs card", e);
    } finally {
      this._autoPending = false;
    }
  }
  async _update(data) {
    this._data = data;
    clearTimeout(this._retryLoad);
    const run = this._run = (this._run || 0) + 1;
    const sources = waterSources(data?.prefs, data?.info);
    let result = { sources: sources.length };
    let failed = false;
    if (sources.length && data?.start) {
      try {
        result = { ...result, ...await this._compute(data, sources) };
      } catch (e) {
        failed = true;
        console.warn(TAG, "could not load the water statistics, retrying", e);
      }
    }
    if (run !== this._run) return;
    this._result = result;
    this._render();
    if (failed && this.isConnected) this._retryLoad = setTimeout(() => this._data && this._update(this._data), 15e3);
  }
  async _compute(data, sources) {
    const now = Date.now();
    const start = data.start.getTime();
    const end = data.end ? data.end.getTime() : null;
    const prev = previousPeriod(start, end, now);
    const ids = [...new Set(sources.flatMap((s) => [s.energy, s.cost]).filter(Boolean))];
    const res = await this._hass.callWS({
      type: "recorder/statistics_during_period",
      start_time: new Date(prev.start).toISOString(),
      ...end && { end_time: new Date(end).toISOString() },
      statistic_ids: ids,
      period: marketPeriod(prev.start, end),
      types: ["change"],
      units: { volume: waterUnit(this._hass) }
    });
    const within = (from, to) => {
      const out = {};
      for (const id of ids) {
        out[id] = (res?.[id] || []).filter((r) => {
          const t = toMs(r.start);
          return t >= from && (to == null || t < to);
        });
      }
      return out;
    };
    const sensors = [...new Set(sources.filter((s) => s.priceEntity && s.fixed == null).map((s) => s.priceEntity))];
    let currentPrices = {};
    let previousPrices = {};
    if (sensors.length) {
      try {
        currentPrices = await marketAverages(this._hass, data.start, data.end, sensors);
        previousPrices = await marketAverages(this._hass, new Date(prev.start), new Date(prev.end), sensors);
      } catch (e) {
        console.warn(TAG, "could not load the water price", e);
      }
    }
    const current = waterPeriod(within(start, null), sources, currentPrices);
    const previous = waterPeriod(within(prev.start, prev.end), sources, previousPrices);
    return {
      current,
      previous,
      start,
      end,
      month: monthPeriod(start, end, now),
      partial: prev.partial,
      previousStart: prev.start,
      perDay: costPerDay(current.cost, start, end, now),
      outlook: monthOutlook(current.cost, start, end, now)
    };
  }
  _number(value, digits) {
    return new Intl.NumberFormat(lang(this._hass), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(value);
  }
  _volume(value) {
    if (value == null) return "—";
    const digits = Math.abs(value) < 10 ? 2 : 1;
    return `${this._number(value, digits)} ${waterUnit(this._hass)}`;
  }
  _price(value) {
    if (value == null) return "—";
    return `${this._number(value, 2)} ${currencySymbol(this._hass)}/${waterUnit(this._hass)}`.replace(/\s+/g, " ");
  }
  _cost(value, signed = false) {
    if (value == null) return "—";
    const currency = this._hass?.config?.currency;
    try {
      return new Intl.NumberFormat(lang(this._hass), {
        ...currency ? { style: "currency", currency } : { minimumFractionDigits: 2, maximumFractionDigits: 2 },
        ...signed && { signDisplay: "exceptZero" }
      }).format(value);
    } catch (e) {
      return value.toFixed(2);
    }
  }
  /** Change compared with the previous period; more water or higher costs is shown as worse. */
  _change(now, before, money = false) {
    if (now == null || before == null || !before) return "";
    const rel = (now - before) / Math.abs(before);
    if (Math.abs(rel) < 5e-4) return "";
    const parts = [
      new Intl.NumberFormat(lang(this._hass), {
        style: "percent",
        maximumFractionDigits: 1,
        signDisplay: "exceptZero"
      }).format(rel)
    ];
    if (money) parts.push(this._cost(now - before, true));
    return `<span class="diff ${rel > 0 ? "bad" : "good"}">${parts.join('<span class="sep">·</span>')}</span>`;
  }
  _names(r, L) {
    if (r.month) {
      const month = (t) => new Intl.DateTimeFormat(lang(this._hass), { month: "long" }).format(new Date(t));
      return [month(r.start), month(r.previousStart)];
    }
    return [L.waterThis, L.waterPrevious];
  }
  _row(name, now, before, text, money = false) {
    return `
      <div class="row">
        <div class="name">${esc(name)}</div>
        <div class="you">${text(now)}${this._change(now, before, money)}</div>
        <div class="market">${text(before)}</div>
      </div>`;
  }
  _footer(name, value) {
    return `
      <div class="footer">
        <span>${esc(name)}</span><span class="value">${this._cost(value)}</span>
      </div>`;
  }
  /** Bars that compare the consumption with the previous period. */
  _bars(now, before) {
    if (!(now > 0) || !(before > 0)) return "";
    const max = Math.max(now, before);
    const width = (v) => `${Math.round(v / max * 1e3) / 10}%`;
    return `
      <div class="bars" aria-hidden="true">
        <div class="wbar"><i class="now" style="width:${width(now)}"></i></div>
        <div class="wbar"><i style="width:${width(before)}"></i></div>
      </div>`;
  }
  _summary(now, before, L) {
    const format = (v) => new Intl.NumberFormat(lang(this._hass), { style: "percent", maximumFractionDigits: 1 }).format(v);
    const text = compareSentence(now, before, false, L.waterLess, L.waterMore, format);
    return text ? `<p class="summary">${esc(text)}</p>` : "";
  }
  _render() {
    if (!this.shadowRoot || !this._config) return;
    const c = this._config;
    const L = c.labels || {};
    const r = this._result;
    let body;
    let hasHelp = false;
    if (!r) {
      body = `<div class="loading">${this._waited >= 10 && L.needPicker ? esc(L.needPicker) : "…"}</div>`;
    } else if (!r.sources) {
      body = `<div class="loading">${esc(L.noWater)}</div>`;
    } else if (!r.current) {
      body = `<div class="loading">…</div>`;
    } else {
      const [now, before] = this._names(r, L);
      const cur = r.current;
      const prev = r.previous;
      hasHelp = r.outlook != null && !!L.waterExpectedHelp;
      body = `
        ${hasHelp && this._helpOpen ? helpPanel([[L.waterExpected, L.waterExpectedHelp]]) : ""}
        ${this._summary(cur.volume, prev.volume, L)}
        <div class="row head">
          <div></div><div class="you">${esc(now)}</div><div class="market">${esc(before)}</div>
        </div>
        ${r.partial && L.waterSameDays ? `<div class="note">${esc(L.waterSameDays)}</div>` : ""}
        ${this._row(L.waterUse, cur.volume, prev.volume, (v) => this._volume(v))}
        ${this._bars(cur.volume, prev.volume)}
        ${this._row(L.waterPrice, cur.price, prev.price, (v) => this._price(v))}
        ${this._row(L.waterCosts, cur.cost, prev.cost, (v) => this._cost(v), true)}
        ${cur.cost == null ? `<div class="loading">${esc(L.waterNoPrice)}</div>` : ""}
        ${r.perDay != null ? this._footer(L.waterPerDay, r.perDay) : ""}
        ${r.outlook != null ? this._footer(L.waterExpected, r.outlook) : ""}`;
    }
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { height: 100%; }
        .card-header { padding: 16px 16px 0; font-size: var(--ha-card-header-font-size, 24px);
          font-weight: var(--ha-font-weight-normal, 400); line-height: 32px;
          color: var(--ha-card-header-color, var(--primary-text-color)); }
        .content { padding: 12px 16px 16px; }
        .row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr);
          gap: 8px; align-items: baseline; padding: 6px 0; }
        .row + .row { border-top: 1px solid var(--divider-color); }
        .head { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); padding-top: 0;
          text-transform: capitalize; }
        .you { font-weight: var(--ha-font-weight-medium, 500); text-align: end; }
        .market { color: var(--secondary-text-color); text-align: end; }
        .diff { display: block; font-size: var(--ha-font-size-s, 12px); font-weight: 400; white-space: nowrap; }
        .sep { margin: 0 6px; color: var(--secondary-text-color); }
        .good { color: var(--success-color, #43a047); }
        .bad { color: var(--error-color, #db4437); }
        .loading { color: var(--secondary-text-color); padding-top: 4px; }
        .note { color: var(--secondary-text-color); font-size: var(--ha-font-size-s, 12px); padding-bottom: 4px; }
        .footer { display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
          margin-top: 6px; padding-top: 10px; border-top: 1px solid var(--divider-color); }
        .footer .value { font-weight: var(--ha-font-weight-medium, 500); text-align: end; }
        .bars { display: flex; flex-direction: column; gap: 4px; padding: 2px 0 8px; }
        .bars + .row { border-top: 1px solid var(--divider-color); }
        .wbar { height: 6px; border-radius: 3px; background: var(--divider-color); overflow: hidden; }
        .wbar i { display: block; height: 100%; border-radius: 3px; background: var(--secondary-text-color); }
        .wbar i.now { background: var(--energy-water-color, #00bcd4); }
        ${INFO_CSS}
      </style>
      <ha-card>
        ${cardTop(c.title, L.help, this._helpOpen, hasHelp)}
        <div class="content">${body}</div>
      </ha-card>`;
    wireInfo(this);
  }
};

// frontend/src/chart/compare.js
function sameLocalTime(a, b) {
  return a.getHours() === b.getHours() && a.getMinutes() === b.getMinutes() && a.getSeconds() === b.getSeconds() && a.getMilliseconds() === b.getMilliseconds();
}
function addDays(ts, n) {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
}
function addMonths(ts, n) {
  const d = new Date(ts);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d.getTime();
}
function wholeUnits(a, b, rough, add) {
  let n = rough;
  if (n > 0 && add(b, n) > a) n--;
  else if (n < 0 && add(b, n) < a) n++;
  return n;
}
function differenceInDays(a, b) {
  const da = new Date(a);
  const db = new Date(b);
  const days = Math.round(
    (Date.UTC(da.getFullYear(), da.getMonth(), da.getDate()) - Date.UTC(db.getFullYear(), db.getMonth(), db.getDate())) / DAY
  );
  return wholeUnits(a, b, days, addDays);
}
function differenceInMonths(a, b) {
  const da = new Date(a);
  const db = new Date(b);
  const months = (da.getFullYear() - db.getFullYear()) * 12 + da.getMonth() - db.getMonth();
  return wholeUnits(a, b, months, addMonths);
}
function isStartOf(ts, unit) {
  const d = new Date(ts);
  if (!sameLocalTime(d, new Date(2e3, 0, 1))) return false;
  if (unit === "day") return true;
  return d.getDate() === 1 && (unit === "month" || d.getMonth() === 0);
}
function compareTransform(start, compareStart) {
  if (compareStart == null) return (ts) => ts;
  const dayDiff = differenceInDays(start, compareStart);
  const monthDiff = differenceInMonths(start, compareStart);
  const yearDiff = Math.trunc(monthDiff / 12);
  const byMonths = (months) => (ts) => {
    const shifted = addMonths(ts, months);
    return new Date(shifted).getDate() === new Date(ts).getDate() ? shifted : addDays(ts, dayDiff);
  };
  if (yearDiff !== 0 && isStartOf(start, "year")) return byMonths(yearDiff * 12);
  if (monthDiff !== 0 && isStartOf(start, "month")) return byMonths(monthDiff);
  if (dayDiff !== 0 && isStartOf(start, "day")) return (ts) => addDays(ts, dayDiff);
  const offset = start - compareStart;
  return (ts) => ts + offset;
}
function compareRange(data) {
  if (!data?.start || !data?.startCompare) return null;
  return {
    start: data.start.getTime(),
    end: data.end ? data.end.getTime() : null,
    compareStart: data.startCompare.getTime(),
    compareEnd: data.endCompare ? data.endCompare.getTime() : null,
    mode: data.compareMode || "previous"
  };
}
function compareKey(range, period) {
  return range ? `${range.compareStart}-${range.compareEnd}-${range.start}-${period}` : "";
}
function compareIds(data) {
  return (Array.isArray(data) ? data : []).filter((s) => s?.type === "line" && !isOwnSeries(s) && String(s.id || "").endsWith("-mean")).map((s) => String(s.id).slice(0, -5));
}
async function fetchCompare(callWS, ids, range, period) {
  const ask = (p) => callWS({
    type: "recorder/statistics_during_period",
    start_time: new Date(range.compareStart).toISOString(),
    ...range.compareEnd != null && { end_time: new Date(range.compareEnd).toISOString() },
    statistic_ids: ids,
    period: p,
    types: ["mean"]
  });
  let res = await ask(period);
  if (period === "5minute" && !ids.some((id) => res?.[id]?.length)) res = await ask("hour");
  return res || {};
}
function withCompare(data, stats, range, labels2, style) {
  if (!Array.isArray(data) || !range || !stats) return data;
  const shift = compareTransform(range.start, range.compareStart);
  const label = range.mode === "yoy" ? labels2?.year : labels2?.previous;
  const out = [...data];
  for (const ref of data) {
    if (ref?.type !== "line" || isOwnSeries(ref) || !String(ref.id || "").endsWith("-mean")) continue;
    const id = String(ref.id).slice(0, -5);
    const times = [];
    const points = [];
    for (const row of stats[id] || []) {
      const t = toMs(row?.start);
      if (!Number.isFinite(t) || typeof row.mean !== "number" || !Number.isFinite(row.mean)) continue;
      points.push([shift(t), row.mean]);
      times.push(t);
    }
    if (!points.length) continue;
    const color = ref.lineStyle?.color || ref.itemStyle?.color || ref.color;
    out.push({
      id: `${COMPARE_PREFIX}${id}`,
      name: label ? `${ref.name} (${label})` : ref.name,
      type: "line",
      data: points,
      color,
      itemStyle: { color },
      lineStyle: { width: 1.5, opacity: 0.45, ...color && { color } },
      symbol: "none",
      z: 1,
      ...lineShape(style),
      ...ref.xAxisIndex != null && { xAxisIndex: ref.xAxisIndex },
      cursor: "default",
      epgReference: id,
      epgTimes: { shifted: points.map(([t]) => t), real: times }
    });
  }
  return out;
}
function compareRealTime(series, x) {
  const { shifted = [], real = [] } = series?.epgTimes || {};
  let lo = 0;
  let hi = shifted.length - 1;
  if (hi < 0 || x < shifted[0]) return null;
  while (lo < hi) {
    const mid = lo + hi + 1 >> 1;
    if (shifted[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  return real[lo] + (x - shifted[lo]);
}
function formatCompareTime(ts, language, withTime) {
  try {
    return new Intl.DateTimeFormat(language, {
      weekday: "short",
      day: "numeric",
      month: "short",
      ...withTime && { hour: "2-digit", minute: "2-digit" }
    }).format(new Date(ts));
  } catch (e) {
    return new Date(ts).toLocaleString();
  }
}
var COMPARE_STATE = /* @__PURE__ */ new WeakMap();
function cardPeriod(card, range) {
  const period = card?._period || cardConfig(card)?.period;
  if (period && period !== "auto") return period;
  const end = range?.end ?? Date.now();
  const days = range ? differenceInDays(end, range.start) : 0;
  const lastDay = new Date(end);
  const wholeMonths = isStartOf(range?.start, "month") && new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + 1).getDate() === 1;
  return wholeMonths && days > 35 ? "month" : days > 2 ? "day" : "hour";
}
function handleCompare(card) {
  const cfg = cardConfig(card);
  if (!cfg?.[COMPARE_KEY] || COMPARE_STATE.has(card) || !card.hass) return;
  const collection = collectionOf(card.hass, cfg.collection_key);
  if (!collection?.subscribe) return;
  const state = {};
  COMPARE_STATE.set(card, state);
  state.unsub = collection.subscribe((data) => {
    const range = compareRange(data);
    const changed = JSON.stringify(range) !== JSON.stringify(state.range);
    state.range = range;
    if (changed && state.chart) refreshChart(state.chart);
  });
}
function stopCompare(card) {
  const state = COMPARE_STATE.get(card);
  if (!state) return;
  state.unsub?.();
  COMPARE_STATE.delete(card);
}
function compareFor(card, chart, data, style) {
  const state = COMPARE_STATE.get(card);
  if (!state) return data;
  state.chart = chart;
  const range = state.range;
  if (!range) return data;
  const period = cardPeriod(card, range);
  const key = compareKey(range, period);
  if (state.key === key && state.stats) {
    return withCompare(data, state.stats, range, cardConfig(card)?.[COMPARE_KEY], style);
  }
  if (state.key !== key) {
    const ids = compareIds(data);
    const hass = chart.hass || card.hass;
    const callWS = hass?.callWS ? (msg) => hass.callWS(msg) : card._api?.callWS;
    if (!ids.length || !callWS) return data;
    state.key = key;
    state.stats = null;
    fetchCompare(callWS, ids, range, period).then((stats) => {
      if (state.key !== key) return;
      state.stats = stats;
      refreshChart(chart);
    }).catch((e) => {
      if (state.key === key) state.key = null;
      console.warn(TAG, "could not fetch the prices of the compare period", e);
    });
  }
  return data;
}
function withCompareTime(chart, p) {
  if (!String(p?.seriesId || "").startsWith(COMPARE_PREFIX)) return p;
  try {
    const series = (chart.data || []).find((s) => s?.id === p.seriesId);
    const x = toMs(Array.isArray(p.value) ? p.value[0] : p.data?.[0]);
    const real = compareRealTime(series, x);
    if (real == null) return p;
    const step = medianStep(seriesPoints(series));
    const when = formatCompareTime(real, lang(chart.hass || hostCard(chart)?.hass), step < DAY);
    return { ...p, seriesName: `${p.seriesName} · ${when}` };
  } catch (e) {
    return p;
  }
}

// frontend/src/chart/future.js
function futureStatistics(stats, forecasts, start, end, pointsFor, now = Date.now()) {
  if (!stats || typeof stats !== "object" || Object.keys(stats).length) return null;
  if (!Array.isArray(forecasts) || !Number.isFinite(start) || !Number.isFinite(end) || !(end > now)) return null;
  const covers = (f2) => (pointsFor(f2.entity) || []).some(([t]) => t >= start && t < end && t + HOUR > now);
  const f = forecasts.find(covers);
  return f ? { [f.reference]: [{ start, end: start + HOUR }] } : null;
}
var FUTURE_REDRAW = /* @__PURE__ */ Symbol("energyPriceGraphFutureRedraw");
function handleFuture(card) {
  const forecasts = cardConfig(card)?.[FORECAST_KEY];
  const hass = card.hass;
  if (!Array.isArray(forecasts) || !forecasts.length || !hass) return;
  const redraw = card[FUTURE_REDRAW] ??= () => card.requestUpdate?.();
  const stats = futureStatistics(
    card._statistics,
    forecasts,
    toMs(card._energyStart),
    toMs(card._energyEnd),
    (entity) => forecastFor(hass, entity, redraw)
  );
  if (stats) card._statistics = stats;
}

// frontend/src/chart/period.js
var FINE_STATE = /* @__PURE__ */ new WeakMap();
function finePeriod(start, end, now = Date.now()) {
  const days = ((end ? end.getTime() : now) - start.getTime()) / DAY;
  const ageDays = (now - start.getTime()) / DAY;
  if (days <= 7.5 && ageDays <= 10) return "5minute";
  if (days <= 35) return "hour";
  if (days <= 400) return "day";
  return "month";
}
function handleFinePeriod(card) {
  const cfg = cardConfig(card);
  if (!cfg?.[FINE_KEY] || FINE_STATE.has(card) || !card.hass) return;
  const collection = collectionOf(card.hass, cfg.collection_key);
  if (!collection?.subscribe) return;
  const state = {};
  FINE_STATE.set(card, state);
  state.unsub = collection.subscribe((data) => {
    if (!card.isConnected) {
      state.unsub?.();
      FINE_STATE.delete(card);
      return;
    }
    if (!data?.start) return;
    const run = state.run = (state.run || 0) + 1;
    resolveFinePeriod(card, data).then((period) => {
      if (run !== state.run) return;
      state.period = period;
      applyFinePeriod(card, period);
    });
  });
}
async function resolveFinePeriod(card, data) {
  const period = finePeriod(data.start, data.end);
  if (period !== "5minute") return period;
  const ids = (cardConfig(card)?.entities || []).map((e) => typeof e === "string" ? e : e.entity);
  try {
    const callWS = card.hass?.callWS ? (msg) => card.hass.callWS(msg) : card._api?.callWS;
    if (!callWS) return "hour";
    const res = await callWS({
      type: "recorder/statistics_during_period",
      start_time: data.start.toISOString(),
      ...data.end && { end_time: data.end.toISOString() },
      statistic_ids: ids,
      period: "5minute",
      types: ["mean"]
    });
    const rows = ids.reduce((n, id) => n + (res?.[id]?.length || 0), 0);
    return rows > 0 ? "5minute" : "hour";
  } catch (e) {
    return "hour";
  }
}
function applyFinePeriod(card, period) {
  const current = cardConfig(card);
  if (period && current && current.period !== period && typeof card.setConfig === "function") {
    card.setConfig({ ...current, period });
  }
}
var FETCH_STATE = /* @__PURE__ */ new WeakMap();
function rangeKey(start, end) {
  return `${start ? start.getTime() : ""}-${end ? end.getTime() : ""}`;
}
function finePeriodFor(card, state, start, end) {
  const key = rangeKey(start, end);
  if (state.key === key && state.period) return Promise.resolve(state.period);
  if (state.key === key && state.pending) return state.pending;
  state.key = key;
  state.period = null;
  const pending = resolveFinePeriod(card, { start, end }).then((period) => {
    if (state.key === key) state.period = period;
    return period;
  });
  state.pending = pending.finally(() => {
    if (state.pending === pending) state.pending = null;
  });
  return pending;
}
function setCardPeriod(card, period) {
  const current = cardConfig(card);
  if (!period || !current || current.period === period) return false;
  if ("_config" in card) card._config = { ...current, period };
  else if (typeof card.setConfig === "function") card.setConfig({ ...current, period });
  else return false;
  return true;
}
function patchFetch(proto) {
  const original = proto._getStatistics;
  if (typeof original !== "function") return false;
  proto._getStatistics = function(...args) {
    if (!cardConfig(this)?.[FINE_KEY]) return original.apply(this, args);
    let state = FETCH_STATE.get(this);
    if (!state) FETCH_STATE.set(this, state = { seq: 0, chain: Promise.resolve() });
    const seq = ++state.seq;
    const run = async () => {
      if (seq !== state.seq) return;
      const start = this._energyStart;
      let period = "hour";
      try {
        if (start) period = await finePeriodFor(this, state, start, this._energyEnd);
      } catch (e) {
        console.warn(TAG, "could not choose the resolution", e);
      }
      if (seq !== state.seq) return;
      if (setCardPeriod(this, period)) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (seq !== state.seq) return;
      }
      return original.apply(this, args);
    };
    state.chain = state.chain.then(run, run);
    return state.chain;
  };
  return true;
}

// frontend/src/chart/patch-card.js
function hasHassAccessor(proto) {
  for (let p = proto; p && p !== HTMLElement.prototype; p = Object.getPrototypeOf(p)) {
    const d = Object.getOwnPropertyDescriptor(p, "hass");
    if (d && (d.set || d.get)) return true;
  }
  return false;
}
var HASS = /* @__PURE__ */ Symbol("energyPriceGraphHass");
var HEADER_QUEUED = /* @__PURE__ */ Symbol("energyPriceGraphHeaderQueued");
function queueHeader(card) {
  if (card[HEADER_QUEUED]) return;
  card[HEADER_QUEUED] = true;
  queueMicrotask(() => {
    card[HEADER_QUEUED] = false;
    decorateHeader(card);
  });
}
function patchStatisticsCard(cls) {
  const proto = cls?.prototype;
  if (!proto || proto[MARK]) return;
  const fetchPatched = patchFetch(proto);
  if (!hasHassAccessor(proto)) {
    Object.defineProperty(proto, "hass", {
      configurable: true,
      get() {
        return this[HASS];
      },
      set(value) {
        this[HASS] = value;
        if (value) queueHeader(this);
      }
    });
  }
  const original = proto.updated;
  proto.updated = function(changed) {
    const result = original?.call(this, changed);
    decorateHeader(this);
    try {
      handleFuture(this);
    } catch (e) {
      console.warn(TAG, "could not show the upcoming prices of a future day", e);
    }
    try {
      handleCompare(this);
    } catch (e) {
      console.warn(TAG, "could not follow the compare setting", e);
    }
    if (!fetchPatched) {
      try {
        handleFinePeriod(this);
        const state = FINE_STATE.get(this);
        if (state?.period) applyFinePeriod(this, state.period);
      } catch (e) {
        console.warn(TAG, "could not adjust the resolution", e);
      }
    }
    return result;
  };
  const originalDisconnected = proto.disconnectedCallback;
  proto.disconnectedCallback = function() {
    stopCompare(this);
    const state = FINE_STATE.get(this);
    if (state) {
      state.unsub?.();
      FINE_STATE.delete(this);
    }
    return originalDisconnected?.call(this);
  };
  proto[MARK] = true;
}

// frontend/src/chart/markers.js
var HOURS_CACHE = { data: null, at: 0, pending: false, waiters: /* @__PURE__ */ new Set() };
function backendHours(hass, onLoad) {
  const cache = HOURS_CACHE;
  const fresh = cache.at && Date.now() - cache.at < 5 * 6e4;
  if (onLoad && !fresh) cache.waiters.add(onLoad);
  if (!fresh && !cache.pending && hass?.callWS) {
    cache.pending = true;
    hass.callWS({ type: "energy_price_graph/hours" }).then((res) => {
      cache.data = res || null;
    }).catch(() => {
      cache.data = null;
    }).finally(() => {
      cache.pending = false;
      cache.at = Date.now();
      const waiters = [...cache.waiters];
      cache.waiters.clear();
      if (cache.data) waiters.forEach((fn) => {
        try {
          fn();
        } catch (e) {
        }
      });
    });
  }
  return cache.data;
}
function mergeBackendHours(calculated, isoHours) {
  const known = (isoHours || []).map((h) => Date.parse(h)).filter((t) => Number.isFinite(t));
  if (!known.length) return calculated;
  const days = new Set(known.map((t) => localMidnight(t)));
  const out = new Set([...calculated].filter((t) => !days.has(localMidnight(t))));
  known.forEach((t) => out.add(t));
  return out;
}
var BLOCK_NAME_HEIGHT = 15;
function blockNames(blocks, x0, x1, width) {
  const perPx = (x1 - x0) / (width > 0 ? width : 600);
  const taken = [];
  return blocks.map(({ from, to, text }) => {
    const size = String(text || "").length * 6.5 * perPx;
    let at = (from + to) / 2;
    let align = "center";
    let left = at - size / 2;
    if (left < x0) {
      [at, align, left] = [from, "left", from];
    } else if (left + size > x1) {
      [at, align, left] = [to, "right", to - size];
    }
    const gap = 8 * perPx;
    const row = size && taken.some(([l, r]) => left < r + gap && left + size + gap > l) ? 1 : 0;
    if (size) taken.push([left, left + size]);
    return { at, align, row };
  });
}
function withOverlays(data, ov, style, now = Date.now(), range = null) {
  if (!Array.isArray(data) || !ov) return data;
  const forecastSeries = data.find(
    (s) => String(s?.id || "").startsWith(FORECAST_PREFIX) && s.epgReference === ov.reference
  );
  const ref = data.find((s) => s?.id === `${ov.reference}-mean`) || data.find((s) => s?.type === "line" && !isOwnSeries(s)) || forecastSeries;
  if (!ref) return data;
  const measured = ref === forecastSeries ? [] : seriesPoints(ref);
  const lastMeasured = measured.length ? measured[measured.length - 1][0] : -Infinity;
  const forecast = seriesPoints(forecastSeries).filter(([t]) => t > lastMeasured);
  const from = Number.isFinite(range?.start) ? range.start : -Infinity;
  const to = Number.isFinite(range?.end) ? range.end : Infinity;
  const points = [...measured, ...forecast].filter(([t]) => t >= from && t < to);
  if (!points.length) return data;
  const out = [...data];
  const x0 = points[0][0];
  const x1 = points[points.length - 1][0] + medianStep(points);
  const hasNegative = ov.negative && points.some(([, v]) => v < 0);
  const values = points.map(([, v]) => v).concat(hasNegative ? [0] : []);
  const yMin = Math.min(...values);
  const yMax = Math.max(...values);
  const c = ov.colors || {};
  const common = {
    type: "line",
    symbol: "none",
    silent: true,
    animation: false,
    cursor: "default",
    tooltip: { show: false },
    ...ref.xAxisIndex != null && { xAxisIndex: ref.xAxisIndex }
  };
  const area = (id, series, color) => ({
    ...common,
    ...lineShape(style),
    id: `${OVERLAY_PREFIX}${id}`,
    data: series,
    z: 1,
    lineStyle: { width: 0, opacity: 0 },
    areaStyle: { color, opacity: 0.2 }
  });
  const line = (id, series, color, type, width = 1) => ({
    ...common,
    id: `${OVERLAY_PREFIX}${id}`,
    data: series,
    smooth: false,
    step: false,
    z: 3,
    color,
    lineStyle: { color, type, width, opacity: 0.8 }
  });
  if ((ov.cheapest > 0 || ov.expensive > 0) && medianStep(points) <= HOUR) {
    const top = yMax > 0 ? yMax : yMin;
    const band = (id, hours, color) => {
      if (!hours.size) return;
      const inside = (t) => hours.has(Math.floor(t / HOUR) * HOUR);
      const data2 = runData(points.map(([t]) => [t, top]), inside);
      out.push({ ...area(id, data2, color), smooth: false, step: false, z: 0 });
    };
    let cheap = cheapestHourSet(points, ov.cheapest);
    let dear = expensiveHourSet(points, ov.expensive, cheap);
    const known = ov.hoursData;
    if (known && known.cheapest_count === ov.cheapest && known.expensive_count === ov.expensive) {
      cheap = mergeBackendHours(cheap, known.cheapest);
      dear = mergeBackendHours(dear, known.expensive);
      dear = new Set([...dear].filter((t) => !cheap.has(t)));
    }
    band("cheapest", cheap, c.good || "#43a047");
    band("expensive", dear, c.warn || "#ffa600");
  }
  if (ov.hoursData?.block_count > 0 && medianStep(points) <= HOUR) {
    const height = yMax - yMin || Math.abs(yMax) * 0.1 || 0.01;
    const level = yMax + height * 0.03;
    const spans = [
      ["cheapest", ov.hoursData.block_start, c.good || "#43a047"],
      ["expensive", ov.hoursData.expensive_block_start, c.warn || "#ffa600"]
    ].map(([id, startIso, color]) => ({ id, color, run: blockSpan(startIso, ov.hoursData.block_count) })).filter(({ run }) => run && run[1] > x0 && run[0] < x1).map((b) => ({ ...b, from: Math.max(b.run[0], x0), to: Math.min(b.run[1], x1), text: ov.blockLabels?.[b.id] || "" }));
    const names = blockNames(spans, x0, x1, ov.plotWidth);
    spans.forEach(({ id, color, from: from2, to: to2, text }, i) => {
      const { at, align, row } = names[i];
      const ends = [from2, at, to2].filter((t, n, all) => all.indexOf(t) === n);
      out.push({
        ...line(`block-${id}`, [], color, "solid", 3),
        z: 4,
        // The name is drawn at one of the points; a symbol of size 0 is needed
        // for the chart to draw a label at all.
        symbol: "circle",
        symbolSize: 0,
        showSymbol: true,
        data: ends.map(
          (t) => t !== at || !text ? [t, level] : {
            value: [t, level],
            label: {
              show: true,
              formatter: String(text),
              position: "top",
              distance: 4 + row * BLOCK_NAME_HEIGHT,
              align,
              color,
              fontSize: 12
            }
          }
        )
      });
    });
    if (spans.some((b) => b.text)) {
      const rows = 1 + Math.max(...names.map((n) => n.row));
      out.push(line("block-room", [[x0, level + height * 0.09 * rows]], "transparent", "solid", 0));
    }
  }
  if (hasNegative) {
    out.push(area("negative", points.map(([t, v]) => [t, Math.min(v, 0)]), c.bad || "#db4437"));
    out.push(line("zero", [[x0, 0], [x1, 0]], c.bad || "#db4437", "solid"));
  }
  if (ov.average) {
    const avg = timeWeightedMean(points);
    if (avg != null) out.push(line("average", [[x0, avg], [x1, avg]], ov.color || c.muted, "dotted", 1.5));
  }
  if (ov.now && now >= x0 && now <= x1 && yMax > yMin) {
    out.push(line("now", [[now, yMin], [now, yMax]], c.muted || "#727272", "dashed"));
  }
  return out;
}

// frontend/src/chart/patch-chart.js
function wrapTooltip(chart) {
  const opts = chart.options;
  const tooltip = opts?.tooltip;
  if (!tooltip || typeof tooltip.formatter !== "function" || tooltip.formatter[MARK]) return;
  const original = tooltip.formatter;
  const formatter = function(items, ...rest) {
    const shown = Array.isArray(items) ? items.filter((p) => !String(p?.seriesId || "").startsWith(OVERLAY_PREFIX)).map((p) => withCompareTime(chart, p)) : items;
    return original.call(this, shown, ...rest);
  };
  formatter[MARK] = true;
  chart.options = { ...opts, tooltip: { ...tooltip, formatter } };
}
function axisRange(options) {
  const axis = Array.isArray(options?.xAxis) ? options.xAxis[0] : options?.xAxis;
  if (!axis) return null;
  const start = axis.min instanceof Date || typeof axis.min === "number" ? toMs(axis.min) : NaN;
  const end = axis.max instanceof Date || typeof axis.max === "number" ? toMs(axis.max) : NaN;
  if (!Number.isFinite(start) && !Number.isFinite(end)) return null;
  return { start, end };
}
function patchChartBase(cls) {
  const proto = cls?.prototype;
  if (!proto || proto[MARK]) return;
  const original = proto.willUpdate;
  proto.willUpdate = function(changed) {
    try {
      const card = hostCard(this);
      if (card) queueMicrotask(() => decorateHeader(card));
      const cfg = card && cardConfig(card);
      const style = cfg?.[LINE_KEY] ?? (card ? lineStyleFor(this) : null);
      if (card && style) {
        if (changed?.has?.("options")) wrapTooltip(this);
        if (changed?.has?.("data") && Array.isArray(this.data)) {
          const hass = this.hass || card.hass;
          let data = this.data.filter((s) => !isOwnSeries(s));
          if (style !== "smooth") data = styleSeries(data, style);
          if (Array.isArray(cfg?.[FORECAST_KEY])) {
            data = withForecast(data, cfg[FORECAST_KEY], hass, style, () => refreshChart(this));
          }
          if (cfg?.[OVERLAY_KEY]) {
            const ov = cfg[OVERLAY_KEY];
            const hoursData = ov.backend ? backendHours(hass, () => refreshChart(this)) : null;
            data = withOverlays(data, { ...ov, hoursData, plotWidth: this.clientWidth - 50 }, style, Date.now(), axisRange(this.options));
          }
          if (cfg?.[COMPARE_KEY]) data = compareFor(card, this, data, style);
          this.data = data;
        }
      }
    } catch (e) {
      console.warn(TAG, "could not adjust the price graph", e);
    }
    return original?.call(this, changed);
  };
  proto[MARK] = true;
}

// frontend/src/inject.js
function injectAverage(view, card) {
  if (Array.isArray(view.cards)) {
    const idx = view.cards.findIndex((c) => c.type === "energy-distribution");
    view.cards.splice(idx + 1, 0, { ...card, view_layout: { position: "sidebar" } });
    return;
  }
  const sidebarCards = view.sidebar?.sections?.[0]?.cards;
  if (Array.isArray(sidebarCards)) {
    const idx = sidebarCards.findIndex((c) => c.type === "energy-distribution");
    sidebarCards.splice(idx + 1, 0, card);
    const sections = view.sections || [];
    const sIdx = sections.findIndex(
      (s) => s.visibility && (s.cards || []).some((c) => c.type === "energy-distribution")
    );
    const visibility = sIdx !== -1 ? sections[sIdx].visibility : [{ condition: "view_columns", max: 1 }];
    sections.splice(sIdx + 1, 0, { type: "grid", column_span: 1, visibility, cards: [card] });
    return;
  }
  const first = (view.sections || [])[0];
  if (first) first.cards = [card, ...first.cards || []];
}
function injectIntoCards(view, card) {
  if (!Array.isArray(view.cards)) return false;
  const idx = view.cards.findIndex((c) => c.type === "energy-usage-graph");
  view.cards.splice(idx === -1 ? 0 : idx + 1, 0, card);
  return true;
}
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
  const main = (view.sections || []).find((s) => s.column_span === 3);
  if (main) {
    main.cards = [card, ...main.cards || []];
    return true;
  }
  return false;
}
function injectOverview(view, card) {
  if (injectIntoCards(view, card)) return true;
  const sections = view.sections || (view.sections = []);
  const idx = sections.findIndex(
    (s) => (s.cards || []).some((c) => c.type === "energy-usage-graph")
  );
  const newSection = { type: "grid", cards: [card] };
  if (idx !== -1) sections.splice(idx + 1, 0, newSection);
  else sections.push(newSection);
  return true;
}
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
  if (first) first.cards = [...first.cards || [], card];
  return !!first;
}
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
  if (first) first.cards = [...first.cards || [], card];
  return !!first;
}
var TARGETS = {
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
      water: { key: "water", inject: injectWater }
    }
  }
};
async function extendView(target, view, config, hass) {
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
  if (target.key === "electricity" && OPT.average) {
    injectAverage(view, averageCard(found, key, L));
  }
  if (target.key === "electricity" && OPT.showHoursCard && (OPT.cheapestHours > 0 || OPT.expensiveHours > 0 || OPT.blockHours > 0)) {
    injectAverage(view, hoursCard(found, key, L));
  }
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

// frontend/src/report.js
var REPORTED = /* @__PURE__ */ new Set();
var PATCHED = /* @__PURE__ */ new Set();
function report(hass, status, view, error) {
  if (!hass?.callWS || REPORTED.has(status)) return;
  if (status === "ok" && REPORTED.has("failed")) return;
  REPORTED.add(status);
  hass.callWS({
    type: "energy_price_graph/report",
    status,
    ...view && { view },
    ...error && { error: String(error?.message || error).slice(0, 500) },
    ...MODULE_VERSION && { version: MODULE_VERSION }
  }).catch(() => {
  });
}
var TABS = ["", "overview", "electricity", "gas", "water"];
var BUILT_IN_CARDS = [
  "hui-energy-usage-graph-card",
  "hui-energy-sources-table-card",
  "hui-energy-gas-graph-card",
  "hui-energy-water-graph-card",
  "hui-energy-resource-graph-card"
];
var CHECK_EVERY = 5e3;
var CHECKS = 4;
function onExtendedTab() {
  const [, panel, tab = ""] = location.pathname.split("/");
  return panel === "energy" && TABS.includes(tab) && !document.hidden && BUILT_IN_CARDS.some((tag) => customElements.get(tag));
}
function watchActive() {
  let seen = 0;
  const timer = setInterval(async () => {
    if (PATCHED.size) {
      clearInterval(timer);
      return;
    }
    seen = onExtendedTab() ? seen + 1 : 0;
    if (seen < CHECKS) return;
    seen = 0;
    const hass = document.querySelector("home-assistant")?.hass;
    if (!hass?.callWS) return;
    let prefs;
    try {
      prefs = await hass.callWS({ type: "energy/get_prefs" });
    } catch (e) {
      return;
    }
    if (PATCHED.size) return;
    clearInterval(timer);
    if (!energySources(prefs).some((s) => s.kind === "grid")) return;
    report(hass, "not_active", null, "Energy dashboard strategies not found");
  }, CHECK_EVERY);
}

// frontend/src/registry.js
function patchStrategy(tag, ctor) {
  const target = TARGETS[tag];
  if (!target) return;
  if (!ctor || typeof ctor.generate !== "function" || ctor[MARK]) return;
  const original = ctor.generate;
  ctor.generate = async function(config, hass, ...rest) {
    const view = await original.call(this, config, hass, ...rest);
    const tab = target.resources ? target.resources[config?.resource] : target;
    if (!tab) return view;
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
var HOOK = "__energyPriceGraphHooked";
var watching = false;
function installRegistryHooks() {
  const reg = window.customElements;
  if (!reg || reg[HOOK]) return;
  const define = reg.define;
  const get = reg.get;
  try {
    reg.define = function(name, ctor, options) {
      if (name in TARGETS) patchStrategy(name, ctor);
      return define.call(this, name, ctor, options);
    };
    reg.get = function(name) {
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
    reg.whenDefined(tag).then(() => patchStrategy(tag, get.call(reg, tag))).catch(() => {
    });
  }
  reg.whenDefined("hui-statistics-graph-card").then(() => patchStatisticsCard(get.call(reg, "hui-statistics-graph-card"))).catch(() => {
  });
  reg.whenDefined("ha-chart-base").then(() => patchChartBase(get.call(reg, "ha-chart-base"))).catch(() => {
  });
  if (!watching) {
    watching = true;
    reg.whenDefined("ha-panel-energy").then(watchActive).catch(() => {
    });
  }
}
function defineAverageCard(reg, get) {
  const cards = [
    [AVG_CARD, EnergyPriceAverageCard],
    [HOURS_CARD, EnergyPriceHoursCard],
    [WATER_CARD, EnergyPriceWaterCard],
    [GRAPH_CARD, EnergyPriceGraphCard]
  ];
  for (const [tag, base] of cards) {
    try {
      if (!get.call(reg, tag)) reg.define(tag, class extends base {
      });
    } catch (e) {
      console.warn(TAG, `could not define ${tag}`, e);
    }
  }
}
function registerCardPicker() {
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
      documentationURL: docs
    },
    {
      type: AVG_CARD,
      name: "Energy Price Graph: average price",
      description: "What you paid and received per kWh compared with the market.",
      documentationURL: docs
    },
    {
      type: HOURS_CARD,
      name: "Energy Price Graph: cheap and expensive hours",
      description: "Today's cheapest and most expensive hours as bars.",
      documentationURL: docs
    },
    {
      type: WATER_CARD,
      name: "Energy Price Graph: water costs",
      description: "Water consumption, price and costs compared with the previous period.",
      documentationURL: docs
    }
  );
}

// frontend/src/index.js
if (globalThis.window?.customElements) {
  registerCardPicker();
  installRegistryHooks();
  const hookTimer = setInterval(installRegistryHooks, 100);
  setTimeout(() => clearInterval(hookTimer), 12e4);
}
export {
  PATCHED,
  axisRange,
  blockNames,
  blockSpan,
  cardPeriod,
  cardTop,
  cheapestHourSet,
  collectionOf,
  collectionProp,
  compareFor,
  compareIds,
  compareRange,
  compareRealTime,
  compareSentence,
  compareTransform,
  costPerDay,
  dayHours,
  editorForm,
  energySources,
  expensiveHourSet,
  fetchCompare,
  finePeriod,
  forecastPoints,
  forecastScale,
  futureStatistics,
  gridStatIds,
  handleCompare,
  handleFuture,
  helpPanel,
  hourBars,
  hourRuns,
  hourlyPrices,
  levelFor,
  marketPeriod,
  mergeBackendHours,
  monthOutlook,
  monthPeriod,
  nextMidnight,
  paidAverage,
  patchFetch,
  patchStrategy,
  previousPeriod,
  runAverage,
  runData,
  savings,
  shownDay,
  stopCompare,
  sumChange,
  timeWeightedMean,
  timingShares,
  watchActive,
  waterPeriod,
  waterSources,
  weightedMean,
  withCompare,
  withForecast,
  withOverlays
};
