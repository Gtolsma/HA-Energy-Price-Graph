import { lineShape } from "./series.js";
import { FORECAST_PREFIX } from "../constants.js";
import { localMidnight, toMs } from "../helpers.js";
import { OPT } from "../options.js";
import PRICE_FIELDS from "../../../custom_components/energy_price_graph/price_fields.json";

/* ------------------------------------------------------------------------ *
 * Forecast (upcoming prices) as dashed lines
 *
 * Price integrations publish upcoming prices in different attribute formats,
 * e.g. Nord Pool (raw_today / raw_tomorrow: {start, end, value}), ENTSO-e
 * (prices: {time, price}), Zonneplan (forecast: {datetime, electricity_price})
 * or Frank Energie (prices: {from, till, price}). We look for lists of objects
 * with a time and a numeric price and scale the values to the unit of the
 * price sensor. Integrations that offer the prices through an action instead
 * (Nord Pool, Tibber, EnergyZero and easyEnergy in Home Assistant core) are
 * asked through the integration's websocket API.
 * ------------------------------------------------------------------------ */

// Names of the fields with the time and the price; hours.py reads the same file.
const { time: TIME_KEYS, end: END_KEYS, value: VALUE_KEYS } = PRICE_FIELDS;

/**
 * Points [timestamp, value] from the attributes of a sensor. With
 * `attribute` only that attribute is read; with `valueKey` only that field
 * is used as the price. Without a known price field, a field is only used
 * when it is the only other number in the item, so an unrelated number (a
 * score, an index) is never drawn as a price.
 */
export function forecastPoints(stateObj, attribute = null, valueKey = null) {
  const points = new Map();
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

/** Pick the factor (€, ct, €/MWh, 1e-7 € like Zonneplan) closest to the current price. */
export function forecastScale(points, reference) {
  const values = points.map((p) => Math.abs(p[1])).filter((v) => v > 0).sort((a, b) => a - b);
  if (!values.length || !(Math.abs(reference) > 0)) return 1;
  const median = values[Math.floor(values.length / 2)];
  let best = 1;
  let bestDiff = Infinity;
  for (const f of [1, 0.01, 0.001, 1e-5, 1e-7]) {
    const diff = Math.abs(Math.log10((median * f) / Math.abs(reference)));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = f;
    }
  }
  return best;
}

// Upcoming prices from the integration's action, per entity:
// { points, at, day, pending, waiters }. Refreshed every 15 minutes.
const ACTION_FORECAST = new Map();

function actionForecast(hass, entity, onLoad) {
  const day = localMidnight();
  let entry = ACTION_FORECAST.get(entity);
  // Without prices (e.g. just after a restart) look again after a minute.
  const maxAge = (entry?.points?.length ? 15 : 1) * 60000;
  const fresh = entry && entry.day === day && entry.at && Date.now() - entry.at < maxAge;
  if (!entry) ACTION_FORECAST.set(entity, (entry = { points: [], waiters: new Set() }));
  if (onLoad) entry.waiters.add(onLoad);
  if (!fresh && !entry.pending && hass?.callWS) {
    entry.pending = true;
    hass
      .callWS({ type: "energy_price_graph/forecast", entity_id: entity })
      .then((res) => {
        entry.points = (res?.points || [])
          .map(([t, v]) => [toMs(t), v])
          .filter(([t, v]) => Number.isFinite(t) && typeof v === "number");
      })
      .catch(() => {
        entry.points = []; // integration not loaded or older
      })
      .finally(() => {
        entry.pending = false;
        entry.at = Date.now();
        entry.day = day;
        const waiters = [...entry.waiters];
        entry.waiters.clear();
        if (entry.points.length) waiters.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
      });
  }
  return entry.points;
}

/** Upcoming prices from the sensor's attributes, or else from the action. */
export function forecastFor(hass, entity, onLoad) {
  const attr = forecastPoints(hass?.states?.[entity], OPT.forecastAttribute, OPT.forecastValueKey);
  return attr.length ? attr : actionForecast(hass, entity, onLoad);
}

export function withForecast(data, forecasts, hass, style, onLoad) {
  if (!Array.isArray(data) || !hass) return data;
  const out = [...data];
  const now = Date.now();
  forecasts.forEach((f, i) => {
    const points = forecastFor(hass, f.entity, onLoad);
    if (!points.length) return;
    const factor = forecastScale(points, Number(hass.states?.[f.reference]?.state));
    // Start with the period that is running now, so the dashed line connects
    // to the measured line.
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
      ...(ref?.xAxisIndex != null && { xAxisIndex: ref.xAxisIndex }),
      cursor: "default",
      epgReference: f.reference,
    });
  });
  return out;
}
