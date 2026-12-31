import { COMPARE_PREFIX, FORECAST_PREFIX, LINE_KEY, OVERLAY_PREFIX } from "../constants.js";

/* ------------------------------------------------------------------------ *
 * Line style
 *
 * The statistics-graph card always draws line charts smoothed. For prices a
 * stepped line is more accurate (a price holds for the whole period), so we
 * adjust the series right before the chart renders — only for charts that
 * belong to one of our cards.
 * ------------------------------------------------------------------------ */

/** Walk up from a chart to the statistics-graph card that hosts it. */
export function hostCard(chart) {
  let node = chart;
  for (let i = 0; i < 6 && node; i++) {
    node = node.getRootNode?.()?.host;
    if (node && node.localName === "hui-statistics-graph-card") return node;
  }
  return null;
}

export function lineStyleFor(chart) {
  let node = chart;
  for (let i = 0; i < 6 && node; i++) {
    const root = node.getRootNode?.();
    node = root?.host;
    if (!node) return null;
    const style =
      node._config?.[LINE_KEY] ??
      node.config?.[LINE_KEY] ??
      node.parentElement?.config?.[LINE_KEY];
    if (style) return style;
  }
  return null;
}

export function lineShape(style) {
  return { smooth: style === "smooth" ? 0.4 : false, step: style === "stepped" ? "end" : false };
}

export function styleSeries(data, style) {
  if (!Array.isArray(data)) return data;
  return data.map((s) => (s && s.type === "line" ? { ...s, ...lineShape(style) } : s));
}

/** Our own series, so they can be removed before they are added again. */
export function isOwnSeries(s) {
  const id = String(s?.id || "");
  return id.startsWith(FORECAST_PREFIX) || id.startsWith(OVERLAY_PREFIX) || id.startsWith(COMPARE_PREFIX);
}

/** Redraw a chart, e.g. when upcoming prices arrived from the integration. */
export function refreshChart(chart) {
  if (chart.isConnected && Array.isArray(chart.data)) chart.data = [...chart.data];
}
