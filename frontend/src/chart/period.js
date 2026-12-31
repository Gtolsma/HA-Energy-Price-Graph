/* Resolution of the price graph for the selected date range. */

import { DAY, FINE_KEY, TAG } from "../constants.js";
import { cardConfig, collectionOf } from "../helpers.js";

/* "Auto (fine)": choose the resolution from the selected date range. */
export const FINE_STATE = new WeakMap(); // card -> { unsub } (fallback only)

export function finePeriod(start, end, now = Date.now()) {
  const days = ((end ? end.getTime() : now) - start.getTime()) / DAY;
  const ageDays = (now - start.getTime()) / DAY;
  // 5-minute statistics are kept as long as the recorder keeps history
  // (purge_keep_days, 10 days by default).
  if (days <= 7.5 && ageDays <= 10) return "5minute";
  if (days <= 35) return "hour";
  if (days <= 400) return "day";
  return "month";
}

/**
 * Fallback for frontends without the card's own fetch method (see
 * patchStatisticsCard): follow the date picker ourselves and set the period.
 * This can race with the card's own fetch, so it is only used when needed.
 */
export function handleFinePeriod(card) {
  const cfg = cardConfig(card);
  if (!cfg?.[FINE_KEY] || FINE_STATE.has(card) || !card.hass) return;
  const collection = collectionOf(card.hass, cfg.collection_key);
  if (!collection?.subscribe) return; // tried again on the next update
  const state = {};
  FINE_STATE.set(card, state);
  state.unsub = collection.subscribe((data) => {
    if (!card.isConnected) {
      state.unsub?.();
      FINE_STATE.delete(card);
      return;
    }
    if (!data?.start) return;
    const run = (state.run = (state.run || 0) + 1);
    resolveFinePeriod(card, data).then((period) => {
      if (run !== state.run) return; // a newer date range was selected
      state.period = period;
      applyFinePeriod(card, period);
    });
  });
}

/**
 * 5-minute statistics only exist for sensors the recorder samples itself and
 * only for the last purge_keep_days; if there are none for this range, use
 * hourly averages instead of showing an empty graph.
 */
async function resolveFinePeriod(card, data) {
  const period = finePeriod(data.start, data.end);
  if (period !== "5minute") return period;
  const ids = (cardConfig(card)?.entities || []).map((e) => (typeof e === "string" ? e : e.entity));
  try {
    const callWS = card.hass?.callWS ? (msg) => card.hass.callWS(msg) : card._api?.callWS;
    if (!callWS) return "hour";
    const res = await callWS({
      type: "recorder/statistics_during_period",
      start_time: data.start.toISOString(),
      ...(data.end && { end_time: data.end.toISOString() }),
      statistic_ids: ids,
      period: "5minute",
      types: ["mean"],
    });
    const rows = ids.reduce((n, id) => n + (res?.[id]?.length || 0), 0);
    return rows > 0 ? "5minute" : "hour";
  } catch (e) {
    return "hour";
  }
}

export function applyFinePeriod(card, period) {
  const current = cardConfig(card);
  if (period && current && current.period !== period && typeof card.setConfig === "function") {
    card.setConfig({ ...current, period });
  }
}

/*
 * The statistics-graph card fetches its statistics itself as soon as the date
 * range changes, with the period in its config at that moment. Changing the
 * period afterwards (from our own date picker subscription) started a second
 * fetch, and whichever answer came last was shown: often the slower 5-minute
 * one, so a month showed only the last 10 days until a hard refresh. Instead
 * we now decide the period inside the card's fetch, before it asks the
 * recorder, and run the fetches of a card one after the other so the newest
 * date range always wins.
 */
const FETCH_STATE = new WeakMap(); // card -> { seq, chain, key, period, pending }

function rangeKey(start, end) {
  return `${start ? start.getTime() : ""}-${end ? end.getTime() : ""}`;
}

/** Period for a date range, cached per card so a repeated fetch does not ask again. */
function finePeriodFor(card, state, start, end) {
  const key = rangeKey(start, end);
  if (state.key === key && state.period) return Promise.resolve(state.period);
  if (state.key === key && state.pending) return state.pending;
  state.key = key;
  state.period = null;
  const pending = resolveFinePeriod(card, { start, end }).then((period) => {
    if (state.key === key) state.period = period;
    return period;
  });
  state.pending = pending.finally(() => {
    if (state.pending === pending) state.pending = null;
  });
  return pending;
}

/** Put the period in the card's config; true when it changed. */
function setCardPeriod(card, period) {
  const current = cardConfig(card);
  if (!period || !current || current.period === period) return false;
  if ("_config" in card) card._config = { ...current, period };
  else if (typeof card.setConfig === "function") card.setConfig({ ...current, period });
  else return false;
  return true;
}

export function patchFetch(proto) {
  const original = proto._getStatistics;
  if (typeof original !== "function") return false;
  proto._getStatistics = function (...args) {
    if (!cardConfig(this)?.[FINE_KEY]) return original.apply(this, args);
    let state = FETCH_STATE.get(this);
    if (!state) FETCH_STATE.set(this, (state = { seq: 0, chain: Promise.resolve() }));
    const seq = ++state.seq;
    const run = async () => {
      if (seq !== state.seq) return; // a newer fetch was asked for meanwhile
      const start = this._energyStart;
      let period = "hour"; // no date range (yet): the card shows its default days
      try {
        if (start) period = await finePeriodFor(this, state, start, this._energyEnd);
      } catch (e) {
        console.warn(TAG, "could not choose the resolution", e);
      }
      if (seq !== state.seq) return;
      if (setCardPeriod(this, period)) {
        // The card fetches again by itself when its period changes; only
        // fetch here when it did not.
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (seq !== state.seq) return;
      }
      return original.apply(this, args);
    };
    state.chain = state.chain.then(run, run);
    return state.chain;
  };
  return true;
}
