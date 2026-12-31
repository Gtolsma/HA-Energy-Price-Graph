/* Calculations with price points: [timestamp, price] pairs. */

import { HOUR } from "./constants.js";
import { localMidnight, toMs } from "./helpers.js";

/** Finite [timestamp, value] points of a series (gaps and nulls removed). */
export function seriesPoints(series) {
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

export function medianStep(points) {
  const diffs = [];
  for (let i = 1; i < points.length; i++) diffs.push(points[i][0] - points[i - 1][0]);
  diffs.sort((a, b) => a - b);
  return diffs.length ? diffs[Math.floor(diffs.length / 2)] : HOUR;
}

/** Duration each point's price holds: until the next point, at most `max`. */
function durations(points, max = Infinity) {
  const step = medianStep(points);
  return points.map(([t], i) => Math.min(max, (points[i + 1]?.[0] ?? t + step) - t, step * 4));
}

/** Time-weighted average of points (each price holds until the next point). */
export function timeWeightedMean(points) {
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

/**
 * Start times of the `count` cheapest (or, with `expensive`, the most
 * expensive) hours of each day. Only days of which at least 20 hours are
 * known count, so a day that has only just started is not marked. Hours in
 * `exclude` are skipped, so the cheapest and the most expensive hours never
 * overlap.
 */
export function extremeHourSet(points, count, expensive = false, exclude = new Set()) {
  const out = new Set();
  if (!(count > 0) || !points.length) return out;
  const w = durations(points, HOUR);
  const hours = new Map(); // hour start -> { sum, weight }
  points.forEach(([t, v], i) => {
    const h = Math.floor(t / HOUR) * HOUR;
    const b = hours.get(h) || { sum: 0, weight: 0 };
    b.sum += v * w[i];
    b.weight += w[i];
    hours.set(h, b);
  });
  const days = new Map(); // local midnight -> [[hour, avg]]
  for (const [h, b] of hours) {
    if (!(b.weight > 0)) continue;
    const d = localMidnight(h);
    if (!days.has(d)) days.set(d, []);
    days.get(d).push([h, b.sum / b.weight]);
  }
  const order = expensive ? (a, b) => b[1] - a[1] : (a, b) => a[1] - b[1];
  for (const list of days.values()) {
    if (list.length < 20) continue;
    list
      .filter(([h]) => !exclude.has(h))
      .sort(order)
      .slice(0, count)
      .forEach(([h]) => out.add(h));
  }
  return out;
}

/** Start times of the `count` cheapest hours of each day. */
export function cheapestHourSet(points, count) {
  return extremeHourSet(points, count);
}

/** Start times of the `count` most expensive hours of each day. */
export function expensiveHourSet(points, count, exclude) {
  return extremeHourSet(points, count, true, exclude);
}

/**
 * Data for a shaded area over the points for which `include` is true. Each
 * price holds until the next point, so a run ends at the next point's time.
 */
export function runData(points, include) {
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

/**
 * Average of the "mean" of statistic rows, weighted by how long each row
 * lasts. Daily and monthly rows differ in length (a month that has only just
 * started, 28 or 31 days), so a plain average would count a short row as
 * much as a long one. Rows without an end count equally.
 */
export function weightedMean(rows) {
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

/** Average price per hour (hour start -> price) of [timestamp, price] points. */
export function hourlyPrices(points) {
  const w = durations(points, HOUR);
  const sums = new Map();
  points.forEach(([t, v], i) => {
    const h = Math.floor(t / HOUR) * HOUR;
    const b = sums.get(h) || { sum: 0, weight: 0 };
    b.sum += v * w[i];
    b.weight += w[i];
    sums.set(h, b);
  });
  const out = new Map();
  for (const [h, b] of sums) if (b.weight > 0) out.set(h, b.sum / b.weight);
  return out;
}

/** [start, end] in ms of a block of `count` hours from an ISO start, or null. */
export function blockSpan(startIso, count) {
  const start = startIso ? Date.parse(startIso) : NaN;
  if (!Number.isFinite(start) || !(count > 0)) return null;
  return [start, start + count * HOUR];
}
