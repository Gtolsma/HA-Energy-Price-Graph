import { averageCard, editorForm, standaloneConfig } from "../card-configs.js";
import { cardTop, compareSentence, helpPanel, INFO_CSS, wireInfo } from "./info.js";
import { TAG } from "../constants.js";
import { gridStatIds } from "../energy-prefs.js";
import { collectionOf, currencySymbol, esc, lang, localMidnight, num, toMs } from "../helpers.js";
import { marketAverages, marketPeriod } from "../market.js";

/* ------------------------------------------------------------------------ *
 * Average price card
 *
 * For the period selected in the Energy dashboard:
 *  - "You": what you actually paid / received per kWh = cost ÷ energy, from
 *    the same statistics the Energy dashboard uses (weighted by when you
 *    used or exported energy);
 *  - "Market": the plain average of the price sensor over the period, plus
 *    the surcharge from the options;
 *  - "Timing": share of your import in the cheapest and most expensive
 *    hours of each day.
 * ------------------------------------------------------------------------ */

/**
 * Money per kWh over the period. Only periods in which both the energy and
 * the cost statistic have a value, and energy actually flowed, are counted,
 * so a sensor that was added or repaired halfway through the period does not
 * skew the result. The sign of the cost is kept: at a negative price the
 * cost (or compensation) of that period is negative.
 */
export function paidAverage(data, flows) {
  let energy = 0;
  let money = 0;
  for (const f of flows) {
    if (!f.cost) continue;
    const energyRows = data?.stats?.[f.energy];
    const costRows = data?.stats?.[f.cost];
    if (!Array.isArray(energyRows) || !Array.isArray(costRows)) continue;
    const costByStart = new Map();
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

/**
 * Share of the import energy in the cheapest and the most expensive quarter
 * of the hours of each day. `energy` and `prices` map hour start -> value.
 */
export function timingShares(energy, prices) {
  const days = new Map();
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
    ...(end && { end_time: end.toISOString() }),
    statistic_ids: [...ids, priceId],
    period: "hour",
    types: ["change", "mean"],
    units: { energy: "kWh" },
  });
  const energy = new Map();
  for (const id of ids) {
    for (const r of res?.[id] || []) {
      if (typeof r.change === "number") energy.set(toMs(r.start), (energy.get(toMs(r.start)) || 0) + r.change);
    }
  }
  const prices = new Map();
  for (const r of res?.[priceId] || []) {
    if (typeof r.mean === "number") prices.set(toMs(r.start), r.mean);
  }
  return timingShares(energy, prices);
}

/**
 * Result compared with the market average, per direction and in total.
 * Import: (market − you) × kWh bought. Export: (you − market) × kWh sold.
 * Positive means better than the market average.
 */
export function savings(r) {
  const imp =
    r.importPaid != null && r.importMarket != null && r.importEnergy > 0
      ? (r.importMarket - r.importPaid) * r.importEnergy
      : null;
  const exp =
    r.hasExport && r.exportPaid != null && r.exportMarket != null && r.exportEnergy > 0
      ? (r.exportPaid - r.exportMarket) * r.exportEnergy
      : null;
  const total = imp == null && exp == null ? null : (imp || 0) + (exp || 0);
  return { import: imp, export: exp, total };
}

export class EnergyPriceAverageCard extends (globalThis.HTMLElement ?? class {}) {
  setConfig(config) {
    // Lovelace may call setConfig again on an existing card (for example when
    // a view is rebuilt). Keep the last data and recalculate instead of
    // falling back to the loading state, which would otherwise stay until
    // the energy data changes again.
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
    this._unsub = undefined;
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
      // Added by hand to a dashboard: fill in the rest like on the Energy
      // dashboard (price sensors, labels, colours and options).
      this._autoConfig();
      return;
    }
    const collection = collectionOf(this._hass, this._config.collection_key);
    if (!collection?.subscribe) {
      // The Energy dashboard (or an Energy date picker card) creates the
      // collection; wait until it exists and give a hint after a while.
      clearTimeout(this._retry);
      this._waited = (this._waited || 0) + 1;
      if (this._waited === 10) this._render();
      // Twice a second at first; a dashboard without a date picker is only
      // looked at again every ten seconds after that.
      this._retry = setTimeout(() => this._subscribe(), this._waited < 20 ? 500 : 10000);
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
    const run = (this._run = (this._run || 0) + 1);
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
        timing: null,
      };
      if (data?.start && (c.import_entity || c.export_entity)) {
        try {
          const market = await marketAverages(this._hass, data.start, data.end, [
            c.import_entity,
            c.export_entity,
          ]);
          // The surcharge only applies to a price sensor, not to a fixed price.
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
            this._hass, data.start, data.end, flows.from.map((f) => f.energy), c.import_entity
          );
        } catch (e) {
          console.warn(TAG, "could not calculate timing", e);
        }
      }
    } catch (e) {
      console.error(TAG, "could not calculate average price", e);
      result = { importPaid: null, exportPaid: null, hasExport: false, importMarket: null, exportMarket: null };
    }
    if (run !== this._run) return; // a newer period was selected meanwhile
    result.savings = savings(result);
    this._result = result;
    this._render();
    // The recorder may still be starting (e.g. right after a restart): retry.
    if (marketFailed && this.isConnected) {
      this._retryMarket = setTimeout(() => this._data && this._update(this._data), 15000);
    }
  }

  _fmt(value) {
    if (value == null || !Number.isFinite(value)) return "—";
    const text = new Intl.NumberFormat(lang(this._hass), {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(value);
    return `${text} ${currencySymbol(this._hass)}/kWh`.trim();
  }

  _pct(value, signed = false) {
    return new Intl.NumberFormat(lang(this._hass), {
      style: "percent",
      maximumFractionDigits: signed ? 1 : 0,
      ...(signed && { signDisplay: "exceptZero" }),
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
        ...(currency ? { style: "currency", currency } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        signDisplay: "exceptZero",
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
    const share = (v) => `${Math.round(Math.min(Math.max(v, 0), 1) * 1000) / 10}%`;
    return `
      <div class="timing">
        <div>${esc(L.timing)}</div>
        <div class="tbar"><i class="cheap" style="width:${share(timing.cheap)}"></i><i class="dear" style="width:${share(timing.expensive)}"></i></div>
        <div class="tlabels"><span>${this._pct(timing.cheap)} ${esc(L.cheapHours)}</span><span>${this._pct(timing.expensive)} ${esc(L.expensiveHours)}</span></div>
      </div>`;
  }

  /** One or two sentences that say what the figures below mean. */
  _summary(r, L) {
    const format = (v) =>
      new Intl.NumberFormat(lang(this._hass), { style: "percent", maximumFractionDigits: 1 }).format(v);
    const parts = [
      compareSentence(r.importPaid, r.importMarket, false, L.sumImportBetter, L.sumImportWorse, format),
      r.hasExport
        ? compareSentence(r.exportPaid, r.exportMarket, true, L.sumExportBetter, L.sumExportWorse, format)
        : "",
    ].filter(Boolean);
    return parts.length ? `<p class="summary">${esc(parts.join(" "))}</p>` : "";
  }

  _row(color, name, you, market, higherIsBetter, amount) {
    // Percentage and money amount side by side on one line below the price.
    const parts = [
      this._diff(you, market, higherIsBetter),
      amount != null ? `<span class="${amount >= 0 ? "good" : "bad"}">${this._money(amount)}</span>` : "",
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
    const help = r && this._helpOpen
      ? helpPanel([
          [L.you, L.youHelp],
          [L.market, marketHelp],
          [L.result, showTotal ? L.savingsHelp : ""],
          [L.timing, r.timing ? L.timingHelp : ""],
        ])
      : "";
    const body = !r
      ? `<div class="loading">${this._waited >= 10 && L.needPicker ? esc(L.needPicker) : "…"}</div>`
      : `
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
}
