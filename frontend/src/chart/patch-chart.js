/* Adjusting the chart of our price graphs right before it draws. */

import { compareFor, withCompareTime } from "./compare.js";
import { decorateHeader } from "./current-price.js";
import { withForecast } from "./forecast.js";
import { backendHours, withOverlays } from "./markers.js";
import { hostCard, isOwnSeries, lineStyleFor, refreshChart, styleSeries } from "./series.js";
import { COMPARE_KEY, FORECAST_KEY, LINE_KEY, MARK, OVERLAY_KEY, OVERLAY_PREFIX, TAG } from "../constants.js";
import { cardConfig, toMs } from "../helpers.js";

/** Keep the marker series out of the chart's tooltip. */
function wrapTooltip(chart) {
  const opts = chart.options;
  const tooltip = opts?.tooltip;
  if (!tooltip || typeof tooltip.formatter !== "function" || tooltip.formatter[MARK]) return;
  const original = tooltip.formatter;
  const formatter = function (items, ...rest) {
    const shown = Array.isArray(items)
      ? items
          .filter((p) => !String(p?.seriesId || "").startsWith(OVERLAY_PREFIX))
          .map((p) => withCompareTime(chart, p))
      : items;
    return original.call(this, shown, ...rest);
  };
  formatter[MARK] = true;
  chart.options = { ...opts, tooltip: { ...tooltip, formatter } };
}

/** The visible part of the time axis of the chart options: { start, end }. */
export function axisRange(options) {
  const axis = Array.isArray(options?.xAxis) ? options.xAxis[0] : options?.xAxis;
  if (!axis) return null;
  const start = axis.min instanceof Date || typeof axis.min === "number" ? toMs(axis.min) : NaN;
  const end = axis.max instanceof Date || typeof axis.max === "number" ? toMs(axis.max) : NaN;
  if (!Number.isFinite(start) && !Number.isFinite(end)) return null;
  return { start, end };
}

export function patchChartBase(cls) {
  const proto = cls?.prototype;
  if (!proto || proto[MARK]) return;
  const original = proto.willUpdate;
  proto.willUpdate = function (changed) {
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
