import { editorForm, standaloneConfig, waterCard } from "../card-configs.js";
import { cardTop, compareSentence, helpPanel, INFO_CSS, wireInfo } from "./info.js";
import { DAY, TAG } from "../constants.js";
import { energySources } from "../energy-prefs.js";
import { collectionOf, currencySymbol, esc, lang, localMidnight, toMs } from "../helpers.js";
import { marketAverages, marketPeriod } from "../market.js";

/* ------------------------------------------------------------------------ *
 * Water costs card
 *
 * Consumption, price and costs of the water source from the Energy settings
 * for the selected period, next to the period before it, with the costs per
 * day and, for the current month, what the month is expected to cost. The
 * costs come from the cost statistic of the source; without one they are the
 * consumption times the price (a fixed price per m³, or the average of a price
 * sensor). Follows the Energy date picker.
 * ------------------------------------------------------------------------ */

/** Unit of the water statistics in the Energy dashboard: m³, or ft³ for imperial. */
function waterUnit(hass) {
  return hass?.config?.unit_system?.length === "km" ? "m³" : "ft³";
}

/** Water sources of the energy prefs: statistic ids and the price, if one is set. */
export function waterSources(prefs, info) {
  const costs = info?.cost_sensors || {};
  const out = [];
  for (const { kind, src } of energySources(prefs)) {
    if (kind !== "water" || !src.stat_energy_from) continue;
    out.push({
      energy: src.stat_energy_from,
      cost: src.stat_cost || costs[src.stat_energy_from] || null,
      fixed: typeof src.number_energy_price === "number" ? src.number_energy_price : null,
      priceEntity: src.entity_energy_price || null,
    });
  }
  return out;
}

/** Sum of the `change` of statistic rows; null without rows. */
export function sumChange(rows) {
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

/**
 * Consumption, costs and price of one period. `stats` maps a statistic id to
 * its rows, `prices` maps a price sensor to its average over the period.
 */
export function waterPeriod(stats, sources, prices = {}) {
  let volume = null;
  let cost = null;
  let fallback = null;
  for (const s of sources) {
    const v = sumChange(stats[s.energy]);
    if (v != null) volume = (volume || 0) + v;
    const price = s.fixed ?? prices[s.priceEntity] ?? null;
    if (fallback == null) fallback = price;
    let c = s.cost ? sumChange(stats[s.cost]) : null;
    if (c == null && v != null && price != null) c = v * price;
    if (c != null) cost = (cost || 0) + c;
  }
  const price = volume > 0 && cost != null ? cost / volume : fallback;
  return { volume, cost, price };
}

/** Whether a period is one calendar month (start on the 1st, ends within that month). */
export function monthPeriod(start, end, now = Date.now()) {
  const d = new Date(start);
  if (d.getDate() !== 1 || localMidnight(start) !== start) return false;
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  return (end ?? now) <= next;
}

/**
 * The period before the selected one: the calendar month before a month, else
 * as long as the period. A period that is not over yet (this month, today) is
 * compared with the same part of the previous one, so the figures are fair.
 */
export function previousPeriod(start, end, now = Date.now()) {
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

/** Costs per day over the part of the period that has passed (at least one day). */
export function costPerDay(cost, start, end, now = Date.now()) {
  if (cost == null) return null;
  return cost / Math.max((Math.min(end ?? now, now) - start) / DAY, 1);
}

/** What the current month will cost at the pace so far; null for other periods or the first day. */
export function monthOutlook(cost, start, end, now = Date.now()) {
  if (cost == null || !monthPeriod(start, end, now)) return null;
  const d = new Date(start);
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  if (now < start || now >= next) return null;
  const elapsed = (now - start) / DAY;
  if (elapsed < 1) return null;
  return (cost / elapsed) * Math.round((next - start) / DAY);
}

export class EnergyPriceWaterCard extends (globalThis.HTMLElement ?? class {}) {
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
    this._unsub = undefined;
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
    const run = (this._run = (this._run || 0) + 1);
    const sources = waterSources(data?.prefs, data?.info);
    let result = { sources: sources.length };
    let failed = false;
    if (sources.length && data?.start) {
      try {
        result = { ...result, ...(await this._compute(data, sources)) };
      } catch (e) {
        failed = true;
        console.warn(TAG, "could not load the water statistics, retrying", e);
      }
    }
    if (run !== this._run) return; // a newer period was selected meanwhile
    this._result = result;
    this._render();
    // The recorder may still be starting (e.g. right after a restart): retry.
    if (failed && this.isConnected) this._retryLoad = setTimeout(() => this._data && this._update(this._data), 15000);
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
      ...(end && { end_time: new Date(end).toISOString() }),
      statistic_ids: ids,
      period: marketPeriod(prev.start, end),
      types: ["change"],
      units: { volume: waterUnit(this._hass) },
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
    // A price sensor is only needed when a source has neither a cost statistic nor a fixed price.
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
      outlook: monthOutlook(current.cost, start, end, now),
    };
  }

  _number(value, digits) {
    return new Intl.NumberFormat(lang(this._hass), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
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
        ...(currency ? { style: "currency", currency } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        ...(signed && { signDisplay: "exceptZero" }),
      }).format(value);
    } catch (e) {
      return value.toFixed(2);
    }
  }

  /** Change compared with the previous period; more water or higher costs is shown as worse. */
  _change(now, before, money = false) {
    if (now == null || before == null || !before) return "";
    const rel = (now - before) / Math.abs(before);
    if (Math.abs(rel) < 0.0005) return "";
    const parts = [
      new Intl.NumberFormat(lang(this._hass), {
        style: "percent",
        maximumFractionDigits: 1,
        signDisplay: "exceptZero",
      }).format(rel),
    ];
    if (money) parts.push(this._cost(now - before, true));
    return `<span class="diff ${rel > 0 ? "bad" : "good"}">${parts.join('<span class="sep">·</span>')}</span>`;
  }

  _names(r, L) {
    if (r.month) {
      const month = (t) =>
        new Intl.DateTimeFormat(lang(this._hass), { month: "long" }).format(new Date(t));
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
    const width = (v) => `${Math.round((v / max) * 1000) / 10}%`;
    return `
      <div class="bars" aria-hidden="true">
        <div class="wbar"><i class="now" style="width:${width(now)}"></i></div>
        <div class="wbar"><i style="width:${width(before)}"></i></div>
      </div>`;
  }

  _summary(now, before, L) {
    const format = (v) =>
      new Intl.NumberFormat(lang(this._hass), { style: "percent", maximumFractionDigits: 1 }).format(v);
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
}
