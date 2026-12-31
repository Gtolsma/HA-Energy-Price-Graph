import { forecastFor } from "./forecast.js";
import { FORECAST_KEY, HOUR } from "../constants.js";
import { cardConfig, toMs } from "../helpers.js";

/* ------------------------------------------------------------------------ *
 * Days in the future
 *
 * The statistics chart shows "No statistics found" instead of a graph when
 * the recorder has no prices for the selected period, which is always the
 * case for tomorrow. When the upcoming prices cover part of that period, the
 * card gets an empty placeholder statistic instead: the chart then draws its
 * (empty) axes, and the upcoming prices are added as dashed lines with their
 * markers like on any other day. The placeholder has no values, so the chart
 * draws no line or legend item for it.
 * ------------------------------------------------------------------------ */

/**
 * Placeholder statistics for a period without statistics but with upcoming
 * prices, or null when not needed. `pointsFor(entity)` gives the upcoming
 * prices of a forecast entity.
 */
export function futureStatistics(stats, forecasts, start, end, pointsFor, now = Date.now()) {
  if (!stats || typeof stats !== "object" || Object.keys(stats).length) return null;
  if (!Array.isArray(forecasts) || !Number.isFinite(start) || !Number.isFinite(end) || !(end > now)) return null;
  const covers = (f) => (pointsFor(f.entity) || []).some(([t]) => t >= start && t < end && t + HOUR > now);
  const f = forecasts.find(covers);
  return f ? { [f.reference]: [{ start, end: start + HOUR }] } : null;
}

const FUTURE_REDRAW = Symbol("energyPriceGraphFutureRedraw");

/** Show the upcoming prices on a statistics-graph card for a future period. */
export function handleFuture(card) {
  const forecasts = cardConfig(card)?.[FORECAST_KEY];
  const hass = card.hass;
  if (!Array.isArray(forecasts) || !forecasts.length || !hass) return;
  const redraw = (card[FUTURE_REDRAW] ??= () => card.requestUpdate?.());
  const stats = futureStatistics(
    card._statistics,
    forecasts,
    toMs(card._energyStart),
    toMs(card._energyEnd),
    (entity) => forecastFor(hass, entity, redraw)
  );
  if (stats) card._statistics = stats;
}
