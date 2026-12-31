/* Average market prices from the recorder. */

import { DAY } from "./constants.js";
import { weightedMean } from "./prices.js";

export function marketPeriod(start, end, now = new Date()) {
  const days = ((end || now) - start) / DAY;
  if (days <= 35) return "hour";
  if (days <= 400) return "day";
  return "month";
}

export async function marketAverages(hass, start, end, ids) {
  const wanted = ids.filter(Boolean);
  if (!wanted.length) return {};
  const res = await hass.callWS({
    type: "recorder/statistics_during_period",
    start_time: start.toISOString(),
    ...(end && { end_time: end.toISOString() }),
    statistic_ids: wanted,
    period: marketPeriod(start, end),
    types: ["mean"],
  });
  const out = {};
  for (const id of wanted) out[id] = weightedMean(res?.[id]);
  return out;
}
