import { editorForm, forecastEntity, hoursCard, standaloneConfig } from "../card-configs.js";
import { formatPrice } from "../chart/current-price.js";
import { forecastFor, forecastScale } from "../chart/forecast.js";
import { DAY, HOUR, TAG } from "../constants.js";
import { collectionOf, colors, esc, lang, localMidnight, toMs } from "../helpers.js";
import { LABELS, labels } from "../labels.js";
import { OPT } from "../options.js";
import { blockSpan, extremeHourSet, hourlyPrices } from "../prices.js";

/* ------------------------------------------------------------------------ *
 * Cheap and expensive hours card
 *
 * The cheapest and most expensive hours of a day as bars, from the integration
 * (the same hours as the binary sensors; past days are calculated from the
 * recorded prices). Hovering over a block shows the price of that hour. The day
 * follows the Energy date picker. Shown on the Energy dashboard above the
 * average price card, and available for other dashboards.
 * ------------------------------------------------------------------------ */

/** Runs of consecutive hours, from a list of hour starts (ms). */
export function hourRuns(hours) {
  const out = [];
  for (const t of [...hours].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[1] === t) last[1] = t + HOUR;
    else out.push([t, t + HOUR]);
  }
  return out;
}

/** Average price of the hours of a run ([start, end] in ms); null without known prices. */
export function runAverage(prices, run) {
  const values = [];
  for (let t = run[0]; t < run[1]; t += HOUR) {
    const v = prices.get(t);
    if (typeof v === "number" && Number.isFinite(v)) values.push(v);
  }
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Local midnight at the end of the day that starts at `day` (23 to 25 hours later). */
export function nextMidnight(day) {
  return localMidnight(day + 1.5 * DAY);
}

/**
 * The day an hours card shows for the selected date range: today when it is
 * in the range, otherwise the last day of the range.
 */
export function shownDay(start, end, now = Date.now()) {
  const s = start ? start.getTime() : localMidnight(now);
  const e = end ? end.getTime() : Math.max(now, s) + 1;
  const today = localMidnight(now);
  if (today >= localMidnight(s) && today < e) return today;
  return localMidnight(Math.max(s, e - 1));
}

/** Cheapest and most expensive hours (starts, ms) of one day from its hourly prices. */
export function dayHours(prices, cheapestCount, expensiveCount) {
  const points = [...prices].sort((a, b) => a[0] - b[0]);
  const cheap = extremeHourSet(points, cheapestCount);
  const dear = extremeHourSet(points, expensiveCount, true, cheap);
  const sorted = (set) => [...set].sort((a, b) => a - b);
  return { cheapest: sorted(cheap), expensive: sorted(dear) };
}

/**
 * The hours of a day as bars for the hours card: the start, the price (null
 * when unknown), whether it is one of the cheapest or the most expensive
 * hours, and the height (0..1). The height runs from the lowest to the
 * highest price of the day, with a floor so the cheapest hour stays visible.
 * Stepping by an hour gives 23 or 25 bars on the days the clock changes.
 */
export function hourBars(start, end, prices, hours) {
  const cheap = new Set(hours?.cheapest || []);
  const dear = new Set(hours?.expensive || []);
  const bars = [];
  for (let t = start; t < end; t += HOUR) {
    const price = prices?.get(t);
    bars.push({
      t,
      price: typeof price === "number" && Number.isFinite(price) ? price : null,
      kind: cheap.has(t) ? "cheapest" : dear.has(t) ? "expensive" : null,
      height: 0,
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

export class EnergyPriceHoursCard extends (globalThis.HTMLElement ?? class {}) {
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
    // New prices arrive in the afternoon; the "now" line moves every minute.
    this._timer = setInterval(() => this._load(), 5 * 60000);
    this._tick = setInterval(() => !this._hovering && this._render(), 60000);
    this._load();
    this._subscribe();
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    clearInterval(this._tick);
    clearTimeout(this._retry);
    clearTimeout(this._again);
    this._unsub?.();
    this._unsub = undefined;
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
      // Added by hand to a dashboard: fill in the rest like on the Energy dashboard.
      this._autoConfig();
      return;
    }
    const collection = collectionOf(this._hass, this._config.collection_key);
    if (!collection?.subscribe) {
      // No date picker (yet): show today and look again for a while.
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
    // No hours yet (for example just after a restart): look again after a minute.
    const d = this._data;
    clearTimeout(this._again);
    const wanted = d && (d.cheapest_count > 0 || d.expensive_count > 0 || d.block_count > 0);
    if (wanted && !(d.cheapest?.length || d.expensive?.length || d.block_start)) {
      this._again = setTimeout(() => this._load(), 60000);
    }
  }

  /** Recorded hourly prices of the shown day, for the prices in the tooltip and for past days. */
  async _loadPrices() {
    const entity = this._config?.import_entity;
    const day = this._day ?? localMidnight();
    if (!entity || !this._hass?.callWS) return;
    this._stats ??= new Map();
    const cached = this._stats.get(day);
    if (cached && Date.now() - cached.at < 15 * 60000) return;
    this._stats.set(day, { at: Date.now(), prices: cached?.prices || new Map() });
    try {
      const res = await this._hass.callWS({
        type: "recorder/statistics_during_period",
        start_time: new Date(day).toISOString(),
        end_time: new Date(nextMidnight(day)).toISOString(),
        statistic_ids: [entity],
        period: "hour",
        types: ["mean"],
      });
      const prices = new Map();
      for (const row of res?.[entity] || []) {
        const t = toMs(row.start);
        if (Number.isFinite(t) && typeof row.mean === "number") prices.set(t, row.mean);
      }
      this._stats.set(day, { at: Date.now(), prices });
    } catch (e) {
      /* no recorded prices: the tooltip then only has the time */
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
    const hour12 = format === "12" ? true : format === "24" ? false : undefined;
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
      price: this._config.colors?.price || c.import,
    };
    const d = this._data;
    const kinds = ["cheapest", "expensive"].filter((k) => d && d[`${k}_count`] > 0);
    const blockOn = !!d && d.block_count > 0;
    // On the Energy dashboard the card disappears when everything is off.
    const off = !kinds.length && !blockOn;
    this.style.display = off && this._config.hide_when_off && this._data !== undefined ? "none" : "";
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
    const pos = (t) => `${((Math.min(Math.max(t, start), end) - start) / span) * 100}%`;
    const entity = this._config?.import_entity;
    const hasPrices = bars.some((b) => b.price != null);
    const anyHours = kinds.some((k) => hours[k].length);
    // The cheapest and the most expensive block still to come (today's view only).
    const blocks = isToday && blockOn
      ? [
          ["cheapest", L.cheapBlock, blockSpan(d.block_start, d.block_count), d.block_average],
          ["expensive", L.dearBlock, blockSpan(d.expensive_block_start, d.block_count), d.expensive_block_average],
        ].filter(([, , run]) => run)
      : [];
    let body;
    if (!d || off) {
      body = `<div class="muted">${esc(L.noHours)}</div>`;
    } else {
      const caption = isToday
        ? ""
        : `<div class="muted day">${esc(
            new Intl.DateTimeFormat(lang(this._hass), { weekday: "long", day: "numeric", month: "long" }).format(new Date(start))
          )}</div>`;
      const strip = bars
        .map((b) => {
          const past = isToday && b.t + HOUR <= now;
          const color = b.kind ? col[b.kind] : col.price;
          const height = b.price == null ? 4 : Math.round(b.height * 100);
          return `<i style="height:${height}%;background:${esc(b.price == null ? "var(--divider-color)" : color)}${past && !b.kind ? ";opacity:.45" : ""}"></i>`;
        })
        .join("");
      const track = blocks
        .map(([k, , run]) => `<i style="left:${pos(run[0])};width:calc(${pos(run[1])} - ${pos(run[0])});background:${esc(col[k])}"></i>`)
        .join("");
      const axis = [0, 6, 12, 18, 24]
        .map((h) => `<span>${esc(h === 24 ? this._end(end) : this._time(start + (h / 24) * span))}</span>`)
        .join("");
      const rows = kinds
        .map((k) => {
          const spans = hourRuns(hours[k])
            .map((r) => {
              const avg = entity ? runAverage(prices, r) : null;
              return avg == null ? this._span(r) : `${this._span(r)} (${L.avgShort || "avg."} ${this._price(entity, avg)})`;
            })
            .join(", ");
          return `<div class="label"><span class="name"><span class="dot" style="background:${esc(col[k])}"></span>${esc(L[k])}</span><span class="muted spans">${esc(spans || "—")}</span></div>`;
        })
        .join("");
      const blockRows = blocks
        .map(([k, name, run, avg]) => {
          const when = `${run[0] >= end ? `${L.tomorrow} ` : ""}${this._span(run)}`;
          const price = entity && typeof avg === "number" ? ` (${L.avgShort || "avg."} ${this._price(entity, avg)})` : "";
          return `<div class="label"><span class="name"><span class="sq" style="background:${esc(col[k])}"></span>${esc(name)}</span><span class="muted spans">${esc(when + price)}</span></div>`;
        })
        .join("");
      const tomorrow = isToday
        ? kinds
            .map((k) => {
              const runs = hourRuns((d[k] || []).map((h) => Date.parse(h)).filter((t) => t >= end));
              if (!runs.length) return "";
              const spans = runs.map((r) => this._span(r)).join(", ");
              return `<span><span class="dot" style="background:${esc(col[k])}"></span>${esc(spans)}</span>`;
            })
            .filter(Boolean)
        : [];
      const message = `<div class="muted">${esc(isToday && d.reason && L.noForecast ? L.noForecast : L.noHours)}</div>`;
      body = hasPrices || anyHours
        ? `${caption}
          <div class="strip">${strip}${isToday ? `<b style="left:${pos(now)}"></b>` : ""}<em class="hl"></em></div>
          ${track ? `<div class="track">${track}</div>` : ""}
          <div class="axis">${axis}</div>
          ${rows}${blockRows}${!anyHours && kinds.length && !blockRows ? message : ""}`
        : `${caption}${message}`;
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
      hl.style.left = `${(index / bars.length) * 100}%`;
      hl.style.width = `${100 / bars.length}%`;
      hl.style.display = "block";
      tip.innerHTML =
        `<span class="dot" style="display:inline-block;background:${esc(bar.kind ? col[bar.kind] : col.price)};margin-right:6px"></span>` +
        `<b>${esc(this._time(bar.t))} – ${esc(this._end(bar.t + HOUR))}</b>` +
        (bar.price == null || !entity ? "" : ` · ${esc(this._price(entity, bar.price))}`);
      tip.style.display = "block";
      const box = host.getBoundingClientRect();
      const half = tip.offsetWidth / 2;
      const x = Math.min(Math.max(ev.clientX - box.left, half), Math.max(half, box.width - half));
      tip.style.left = `${x - half}px`;
      // Just below the bars, over the time axis.
      tip.style.top = `${rect.bottom - box.top + 4}px`;
    };
    strip.addEventListener("pointermove", show);
    strip.addEventListener("pointerdown", show);
    strip.addEventListener("pointerleave", hide);
    strip.addEventListener("pointercancel", hide);
  }
}
