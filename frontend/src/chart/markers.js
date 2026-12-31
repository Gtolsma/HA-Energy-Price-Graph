import { isOwnSeries, lineShape } from "./series.js";
import { FORECAST_PREFIX, HOUR, OVERLAY_PREFIX } from "../constants.js";
import { localMidnight } from "../helpers.js";
import {
  blockSpan,
  cheapestHourSet,
  expensiveHourSet,
  medianStep,
  runData,
  seriesPoints,
  timeWeightedMean,
} from "../prices.js";

/* ------------------------------------------------------------------------ *
 * Markers: current time, average price, cheapest and most expensive hours,
 * negative prices
 *
 * The chart only has the line series components of ECharts, so these are
 * drawn as extra line series: a vertical or horizontal two-point line, or a
 * line without stroke whose area is shaded. They are kept out of the tooltip
 * (see wrapTooltip) and the legend (which lists the statistics only).
 * ------------------------------------------------------------------------ */

// The hours and blocks the integration calculated (the same as the sensors):
// { data, at, pending, waiters }. Refreshed every 5 minutes.
const HOURS_CACHE = { data: null, at: 0, pending: false, waiters: new Set() };

export function backendHours(hass, onLoad) {
  const cache = HOURS_CACHE;
  const fresh = cache.at && Date.now() - cache.at < 5 * 60000;
  if (onLoad && !fresh) cache.waiters.add(onLoad);
  if (!fresh && !cache.pending && hass?.callWS) {
    cache.pending = true;
    hass
      .callWS({ type: "energy_price_graph/hours" })
      .then((res) => {
        cache.data = res || null;
      })
      .catch(() => {
        cache.data = null; // integration not loaded or older
      })
      .finally(() => {
        cache.pending = false;
        cache.at = Date.now();
        const waiters = [...cache.waiters];
        cache.waiters.clear();
        if (cache.data) waiters.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
      });
  }
  return cache.data;
}

/**
 * Replace the hours of the days the integration knows (today and tomorrow)
 * by its hours, so the bands in the graph are the hours of the sensors.
 * Other days keep the hours calculated from the prices in the graph.
 */
export function mergeBackendHours(calculated, isoHours) {
  const known = (isoHours || []).map((h) => Date.parse(h)).filter((t) => Number.isFinite(t));
  if (!known.length) return calculated;
  const days = new Set(known.map((t) => localMidnight(t)));
  const out = new Set([...calculated].filter((t) => !days.has(localMidnight(t))));
  known.forEach((t) => out.add(t));
  return out;
}

/**
 * Markers over the measured prices and the upcoming prices. With `range`
 * ({ start, end }, the visible part of the time axis) only the prices inside
 * it count, so tomorrow's prices do not change today's average. Without
 * measured prices (a day in the future) the upcoming prices are used alone.
 */
export function withOverlays(data, ov, style, now = Date.now(), range = null) {
  if (!Array.isArray(data) || !ov) return data;
  const forecastSeries = data.find(
    (s) => String(s?.id || "").startsWith(FORECAST_PREFIX) && s.epgReference === ov.reference
  );
  const ref =
    data.find((s) => s?.id === `${ov.reference}-mean`) ||
    data.find((s) => s?.type === "line" && !isOwnSeries(s)) ||
    forecastSeries;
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
    ...(ref.xAxisIndex != null && { xAxisIndex: ref.xAxisIndex }),
  };
  const area = (id, series, color) => ({
    ...common,
    ...lineShape(style),
    id: `${OVERLAY_PREFIX}${id}`,
    data: series,
    z: 1,
    lineStyle: { width: 0, opacity: 0 },
    areaStyle: { color, opacity: 0.2 },
  });
  const line = (id, series, color, type, width = 1) => ({
    ...common,
    id: `${OVERLAY_PREFIX}${id}`,
    data: series,
    smooth: false,
    step: false,
    z: 3,
    color,
    lineStyle: { color, type, width, opacity: 0.8 },
  });

  if ((ov.cheapest > 0 || ov.expensive > 0) && medianStep(points) <= HOUR) {
    // Bands from zero to the top of the graph, so they stay visible next to
    // the line and do not mix with the negative-price area.
    const top = yMax > 0 ? yMax : yMin;
    const band = (id, hours, color) => {
      if (!hours.size) return;
      const inside = (t) => hours.has(Math.floor(t / HOUR) * HOUR);
      const data = runData(points.map(([t]) => [t, top]), inside);
      out.push({ ...area(id, data, color), smooth: false, step: false, z: 0 });
    };
    let cheap = cheapestHourSet(points, ov.cheapest);
    let dear = expensiveHourSet(points, ov.expensive, cheap);
    const known = ov.hoursData;
    if (known && known.cheapest_count === ov.cheapest && known.expensive_count === ov.expensive) {
      cheap = mergeBackendHours(cheap, known.cheapest);
      dear = mergeBackendHours(dear, known.expensive);
      // An hour is never both (a day of which only one kind is known).
      dear = new Set([...dear].filter((t) => !cheap.has(t)));
    }
    band("cheapest", cheap, c.good || "#43a047");
    band("expensive", dear, c.warn || "#ffa600");
  }
  if (ov.hoursData?.block_count > 0 && medianStep(points) <= HOUR) {
    // The cheapest and the most expensive block of consecutive hours: a
    // thick line along the top with its name.
    const top = yMax > 0 ? yMax : yMin;
    const block = (id, startIso, color, text) => {
      const run = blockSpan(startIso, ov.hoursData.block_count);
      if (!run || run[1] <= x0 || run[0] >= x1) return;
      const from = Math.max(run[0], x0);
      out.push({
        ...line(`block-${id}`, [], color, "solid", 3),
        z: 4,
        // The name is drawn at the first point; a symbol of size 0 is needed
        // for the chart to draw a label at all.
        symbol: "circle",
        symbolSize: 0,
        showSymbol: true,
        data: [
          {
            value: [from, top],
            label: {
              show: !!text,
              formatter: String(text || ""),
              position: "right",
              offset: [2, 10],
              color,
              fontSize: 12,
            },
          },
          [Math.min(run[1], x1), top],
        ],
      });
    };
    block("cheapest", ov.hoursData.block_start, c.good || "#43a047", ov.blockLabels?.cheapest);
    block("expensive", ov.hoursData.expensive_block_start, c.warn || "#ffa600", ov.blockLabels?.expensive);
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
