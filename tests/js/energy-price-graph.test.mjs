// Tests for the pure functions of the frontend module.
// Run with `npm test` (sets TZ=Europe/Amsterdam, so day boundaries are fixed).
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import {
  cheapestHourSet,
  collectionOf,
  collectionProp,
  cardPeriod,
  compareFor,
  compareIds,
  compareRange,
  compareRealTime,
  compareTransform,
  costPerDay,
  fetchCompare,
  handleCompare,
  stopCompare,
  withCompare,
  dayHours,
  expensiveHourSet,
  finePeriod,
  forecastPoints,
  forecastScale,
  energySources,
  gridStatIds,
  blockNames,
  blockSpan,
  PATCHED,
  patchStrategy,
  watchActive,
  cardTop,
  compareSentence,
  editorForm,
  helpPanel,
  hourBars,
  hourRuns,
  mergeBackendHours,
  hourlyPrices,
  levelFor,
  marketPeriod,
  monthOutlook,
  monthPeriod,
  patchFetch,
  nextMidnight,
  paidAverage,
  previousPeriod,
  runAverage,
  runData,
  savings,
  shownDay,
  sumChange,
  timeWeightedMean,
  timingShares,
  waterPeriod,
  waterSources,
  weightedMean,
  withForecast,
  withOverlays,
  axisRange,
  futureStatistics,
  handleFuture,
} from "../../custom_components/energy_price_graph/frontend/energy-price-graph.js";

const HOUR = 3600000;
const DAY = 24 * HOUR;
const T0 = Date.parse("2026-09-28T00:00:00+02:00"); // local midnight

/** Hourly points for a whole day with the given prices. */
function day(prices, start = T0) {
  return prices.map((v, i) => [start + i * HOUR, v]);
}

describe("paidAverage", () => {
  const flows = [{ energy: "sensor.energy", cost: "sensor.cost" }];
  const stats = (energy, cost) => ({
    stats: {
      "sensor.energy": energy.map((change, i) => ({ start: i, change })),
      "sensor.cost": cost.map((change, i) => ({ start: i, change })),
    },
  });

  it("divides cost by energy", () => {
    const r = paidAverage(stats([1, 3], [0.2, 0.6]), flows);
    assert.equal(r.energy, 4);
    assert.ok(Math.abs(r.avg - 0.2) < 1e-9);
  });

  it("keeps the sign of the cost at negative prices", () => {
    // 1 kWh at +0.30 and 1 kWh at -0.10: on average 0.10 per kWh, not 0.20.
    const r = paidAverage(stats([1, 1], [0.3, -0.1]), flows);
    assert.ok(Math.abs(r.avg - 0.1) < 1e-9);
  });

  it("skips periods without cost or without energy", () => {
    const data = {
      stats: {
        "sensor.energy": [{ start: 0, change: 1 }, { start: 1, change: 2 }, { start: 2, change: 0 }],
        "sensor.cost": [{ start: 0, change: 0.25 }, { start: 2, change: 5 }],
      },
    };
    const r = paidAverage(data, flows);
    assert.equal(r.energy, 1);
    assert.equal(r.avg, 0.25);
  });

  it("returns null without cost statistic", () => {
    assert.equal(paidAverage(stats([1], [1]), [{ energy: "sensor.energy", cost: null }]), null);
  });
});

describe("savings", () => {
  it("is positive when you did better than the market", () => {
    const s = savings({
      importPaid: 0.2, importMarket: 0.25, importEnergy: 10,
      hasExport: true, exportPaid: 0.05, exportMarket: 0.1, exportEnergy: 4,
    });
    assert.ok(Math.abs(s.import - 0.5) < 1e-9);
    assert.ok(Math.abs(s.export + 0.2) < 1e-9);
    assert.ok(Math.abs(s.total - 0.3) < 1e-9);
  });

  it("is null without data", () => {
    assert.deepEqual(savings({ importPaid: null, importMarket: null, hasExport: false }), {
      import: null, export: null, total: null,
    });
  });
});

describe("gridStatIds", () => {
  it("reads the older schema and cost sensors", () => {
    const prefs = {
      energy_sources: [
        {
          type: "grid",
          flow_from: [{ stat_energy_from: "sensor.in", stat_cost: null, number_energy_price: 0.3 }],
          flow_to: [{ stat_energy_to: "sensor.out", stat_compensation: "sensor.comp" }],
        },
      ],
    };
    const out = gridStatIds(prefs, { cost_sensors: { "sensor.in": "sensor.in_cost" } });
    assert.deepEqual(out.from, [{ energy: "sensor.in", cost: "sensor.in_cost" }]);
    assert.deepEqual(out.to, [{ energy: "sensor.out", cost: "sensor.comp" }]);
    assert.equal(out.fixedImport, 0.3);
  });

  it("reads the current schema", () => {
    const prefs = {
      energy_sources: [
        { type: "grid", stat_energy_from: "sensor.in", stat_cost: "sensor.c", stat_energy_to: "sensor.out", number_energy_price_export: 0.07 },
      ],
    };
    const out = gridStatIds(prefs, {});
    assert.deepEqual(out.from, [{ energy: "sensor.in", cost: "sensor.c" }]);
    assert.equal(out.to[0].energy, "sensor.out");
    assert.equal(out.fixedExport, 0.07);
  });
});

describe("forecastPoints", () => {
  it("reads Nord Pool raw_today / raw_tomorrow", () => {
    const state = {
      attributes: {
        raw_today: [{ start: "2026-09-28T00:00:00+02:00", end: "2026-09-28T01:00:00+02:00", value: 0.2 }],
        raw_tomorrow: [{ start: "2026-09-29T00:00:00+02:00", end: "2026-09-29T01:00:00+02:00", value: 0.3 }],
      },
    };
    assert.deepEqual(forecastPoints(state).map(([, v]) => v), [0.2, 0.3]);
  });

  it("reads Zonneplan's electricity_price among other numbers", () => {
    const state = { attributes: { forecast: [{ datetime: "2026-09-28T10:00:00Z", electricity_price: 2500000, sustainability_score: 7 }] } };
    assert.deepEqual(forecastPoints(state), [[Date.parse("2026-09-28T10:00:00Z"), 2500000]]);
  });

  it("does not guess between several unknown numbers", () => {
    const state = { attributes: { items: [{ start: "2026-09-28T10:00:00Z", a: 1, b: 2 }] } };
    assert.deepEqual(forecastPoints(state), []);
  });

  it("uses a single unknown number", () => {
    const state = { attributes: { items: [{ start: "2026-09-28T10:00:00Z", end: "2026-09-28T11:00:00Z", eur: 0.4 }] } };
    assert.deepEqual(forecastPoints(state).map(([, v]) => v), [0.4]);
  });

  it("honours the attribute and field options", () => {
    const state = {
      attributes: {
        today: [{ start: "2026-09-28T10:00:00Z", price: 1, price_excl: 0.8 }],
        tomorrow: [{ start: "2026-09-29T10:00:00Z", price: 2, price_excl: 1.6 }],
      },
    };
    assert.deepEqual(forecastPoints(state, "tomorrow").map(([, v]) => v), [2]);
    assert.deepEqual(forecastPoints(state, null, "price_excl").map(([, v]) => v), [0.8, 1.6]);
  });
});

describe("forecastScale", () => {
  it("scales cents, €/MWh and Zonneplan units to €/kWh", () => {
    assert.equal(forecastScale([[0, 25]], 0.25), 0.01);
    assert.equal(forecastScale([[0, 250]], 0.25), 0.001);
    assert.equal(forecastScale([[0, 2500000]], 0.25), 1e-7);
    assert.equal(forecastScale([[0, 0.24]], 0.25), 1);
  });
});

describe("withForecast", () => {
  it("adds a dashed line from the running period on", () => {
    const now = Date.now();
    const hass = {
      states: {
        "sensor.price": { state: "0.25", attributes: {} },
        "sensor.fc": {
          state: "0.25",
          attributes: {
            prices: [
              { start: new Date(now - HOUR).toISOString(), price: 20 },
              { start: new Date(now - 1000).toISOString(), price: 25 },
              { start: new Date(now + HOUR).toISOString(), price: 30 },
            ],
          },
        },
      },
    };
    const data = [{ id: "sensor.price-mean", type: "line", data: [], xAxisIndex: 1 }];
    const out = withForecast(data, [{ entity: "sensor.fc", reference: "sensor.price", name: "f", color: "#000" }], hass, "stepped");
    assert.equal(out.length, 2);
    assert.equal(out[1].id, "epg-forecast-0");
    assert.equal(out[1].xAxisIndex, 1);
    assert.equal(out[1].step, "end");
    assert.deepEqual(out[1].data.map(([, v]) => v), [0.25, 0.3]);
  });
});

describe("levelFor", () => {
  const stats = { avg: 0.25, min: 0.2, max: 0.3 };

  it("compares with the average", () => {
    assert.equal(levelFor(0.2, stats, "low", 0.1), "good");
    assert.equal(levelFor(0.25, stats, "low", 0.1), "mid");
    assert.equal(levelFor(0.3, stats, "low", 0.1), "bad");
    assert.equal(levelFor(0.3, stats, "high", 0.1), "good");
  });

  it("stays sensible when the average is close to zero", () => {
    // Average 0.005, prices from -0.05 to 0.15: 0.01 is about average, not
    // "100 % more expensive".
    const s = { avg: 0.005, min: -0.05, max: 0.15 };
    assert.equal(levelFor(0.01, s, "low", 0.1), "mid");
    assert.equal(levelFor(-0.04, s, "low", 0.1), "good");
    assert.equal(levelFor(0.12, s, "low", 0.1), "bad");
  });

  it("uses the threshold", () => {
    assert.equal(levelFor(0.27, stats, "low", 0.1), "mid");
    assert.equal(levelFor(0.27, stats, "low", 0.05), "bad");
  });

  it("returns null without data", () => {
    assert.equal(levelFor(0.2, null, "low", 0.1), null);
    assert.equal(levelFor(0.2, { avg: 0, min: 0, max: 0 }, "low", 0.1), null);
  });
});

describe("timeWeightedMean", () => {
  it("weights each price by how long it holds", () => {
    // 0.1 for 1 hour, then 0.4 for 3 hours (single point at the end holds a step)
    const points = [[0, 0.1], [HOUR, 0.4], [2 * HOUR, 0.4], [3 * HOUR, 0.4]];
    assert.ok(Math.abs(timeWeightedMean(points) - 0.325) < 1e-9);
    assert.equal(timeWeightedMean([]), null);
  });
});

describe("cheapestHourSet", () => {
  it("picks the cheapest hours of a complete day", () => {
    const prices = Array.from({ length: 24 }, (_, i) => 0.3 - (i === 3 ? 0.2 : 0) - (i === 14 ? 0.25 : 0));
    const set = cheapestHourSet(day(prices), 2);
    assert.deepEqual([...set].sort((a, b) => a - b), [T0 + 3 * HOUR, T0 + 14 * HOUR]);
  });

  it("combines quarter-hour prices into hours", () => {
    const points = [];
    for (let i = 0; i < 24 * 4; i++) points.push([T0 + i * HOUR / 4, i >= 40 && i < 44 ? 0.01 : 0.3]);
    assert.deepEqual([...cheapestHourSet(points, 1)], [T0 + 10 * HOUR]);
  });

  it("skips days that are not (almost) complete", () => {
    assert.equal(cheapestHourSet(day([0.1, 0.2, 0.3]), 1).size, 0);
  });
});

describe("expensiveHourSet", () => {
  it("picks the most expensive hours of a complete day", () => {
    const prices = Array.from({ length: 24 }, (_, i) => (i === 8 ? 0.5 : i === 19 ? 0.6 : 0.3));
    const set = expensiveHourSet(day(prices), 2);
    assert.deepEqual([...set].sort((a, b) => a - b), [T0 + 8 * HOUR, T0 + 19 * HOUR]);
  });

  it("never takes an hour that is already among the cheapest", () => {
    // Only two distinct prices: with 12 + 13 hours the sets would overlap.
    const prices = Array.from({ length: 24 }, (_, i) => (i < 12 ? 0.1 : 0.2));
    const cheap = cheapestHourSet(day(prices), 12);
    const expensive = expensiveHourSet(day(prices), 13, cheap);
    assert.equal(expensive.size, 12);
    assert.ok([...expensive].every((h) => !cheap.has(h)));
  });

  it("skips days that are not (almost) complete", () => {
    assert.equal(expensiveHourSet(day([0.1, 0.2, 0.3]), 1).size, 0);
  });
});

describe("hourRuns", () => {
  it("joins consecutive hours", () => {
    const hours = [T0 + 14 * HOUR, T0 + 2 * HOUR, T0 + 13 * HOUR, T0 + 3 * HOUR, T0 + 20 * HOUR];
    assert.deepEqual(hourRuns(hours), [
      [T0 + 2 * HOUR, T0 + 4 * HOUR],
      [T0 + 13 * HOUR, T0 + 15 * HOUR],
      [T0 + 20 * HOUR, T0 + 21 * HOUR],
    ]);
    assert.deepEqual(hourRuns([]), []);
  });
});

describe("runAverage", () => {
  it("averages the known prices of the hours in a run", () => {
    const prices = new Map([
      [T0 + 13 * HOUR, 0.04],
      [T0 + 14 * HOUR, 0.02],
      [T0 + 15 * HOUR, 0.12],
    ]);
    assert.ok(Math.abs(runAverage(prices, [T0 + 13 * HOUR, T0 + 15 * HOUR]) - 0.03) < 1e-12);
    // Hours without a price are left out; without any price there is no average.
    assert.ok(Math.abs(runAverage(prices, [T0 + 15 * HOUR, T0 + 17 * HOUR]) - 0.12) < 1e-12);
    assert.equal(runAverage(prices, [T0 + 2 * HOUR, T0 + 4 * HOUR]), null);
  });
});

describe("shownDay", () => {
  const at = (s) => new Date(Date.parse(s));
  const NOW = Date.parse("2026-09-28T15:00:00+02:00");

  it("shows today when it is in the selected range", () => {
    assert.equal(shownDay(at("2026-09-28T00:00:00+02:00"), at("2026-09-28T23:59:59+02:00"), NOW), T0);
    // A week or month that includes today.
    assert.equal(shownDay(at("2026-09-22T00:00:00+02:00"), at("2026-09-28T23:59:59+02:00"), NOW), T0);
    assert.equal(shownDay(at("2026-09-01T00:00:00+02:00"), at("2026-09-30T23:59:59+02:00"), NOW), T0);
    // Without an end: until now.
    assert.equal(shownDay(at("2026-09-20T00:00:00+02:00"), undefined, NOW), T0);
  });

  it("shows the last day of a range in the past", () => {
    assert.equal(shownDay(at("2026-09-27T00:00:00+02:00"), at("2026-09-27T23:59:59+02:00"), NOW), T0 - 24 * HOUR);
    assert.equal(shownDay(at("2026-09-01T00:00:00+02:00"), at("2026-09-07T23:59:59+02:00"), NOW), Date.parse("2026-09-07T00:00:00+02:00"));
  });

  it("shows tomorrow when that is selected", () => {
    assert.equal(shownDay(at("2026-09-29T00:00:00+02:00"), at("2026-09-29T23:59:59+02:00"), NOW), T0 + 24 * HOUR);
  });

  it("falls back to today without a range", () => {
    assert.equal(shownDay(undefined, undefined, NOW), T0);
  });
});

describe("nextMidnight", () => {
  it("handles days of 23 and 25 hours", () => {
    const spring = Date.parse("2026-03-29T00:00:00+01:00"); // clocks go forward
    const autumn = Date.parse("2026-10-25T00:00:00+02:00"); // clocks go back
    assert.equal(nextMidnight(spring) - spring, 23 * HOUR);
    assert.equal(nextMidnight(autumn) - autumn, 25 * HOUR);
    assert.equal(nextMidnight(T0) - T0, 24 * HOUR);
  });
});

describe("hourlyPrices", () => {
  it("averages quarter-hour prices per hour", () => {
    const points = [1, 2, 3, 6].map((v, i) => [T0 + (10 * HOUR) + (i * HOUR) / 4, v]);
    assert.deepEqual([...hourlyPrices(points)], [[T0 + 10 * HOUR, 3]]);
  });

  it("keeps hourly prices as they are", () => {
    assert.deepEqual([...hourlyPrices(day([0.1, 0.2]))], [
      [T0, 0.1],
      [T0 + HOUR, 0.2],
    ]);
  });
});

describe("dayHours", () => {
  it("calculates the hours of a past day from its hourly prices", () => {
    const prices = new Map(day(Array.from({ length: 24 }, (_, i) => (i === 3 ? 0.05 : i === 19 ? 0.6 : 0.3))));
    assert.deepEqual(dayHours(prices, 1, 1), { cheapest: [T0 + 3 * HOUR], expensive: [T0 + 19 * HOUR] });
    assert.deepEqual(dayHours(prices, 0, 0), { cheapest: [], expensive: [] });
  });

  it("returns nothing for a day with too few hours", () => {
    assert.deepEqual(dayHours(new Map(day([0.1, 0.2, 0.3])), 1, 1), { cheapest: [], expensive: [] });
  });
});

describe("collectionProp", () => {
  it("uses the Energy date picker collection without a key", () => {
    assert.equal(collectionProp(undefined), "_energy");
    assert.equal(collectionProp("energy_dashboard"), "_energy_dashboard");
  });

  it("uses the dashboard's own collection on a dashboard with a URL path", () => {
    assert.equal(collectionProp(undefined, "dashboard-home"), "_energy_dashboard-home");
    assert.equal(collectionProp("energy_custom", "dashboard-home"), "_energy_custom");
  });
});

describe("collectionOf", () => {
  const sub = { subscribe() {} };
  it("finds the collection of the dashboard, then the plain one", () => {
    assert.equal(collectionOf({ panelUrl: "home", connection: { "_energy_home": sub } }), sub);
    assert.equal(collectionOf({ panelUrl: "home", connection: { _energy: sub } }), sub);
    assert.equal(collectionOf({ panelUrl: "home", connection: {} }), undefined);
  });
  it("does not fall back when a key is given", () => {
    assert.equal(collectionOf({ connection: { _energy: sub } }, "energy_dashboard"), undefined);
  });
});

describe("patchFetch", () => {
  // A stand-in for hui-statistics-graph-card: _getStatistics fetches with the
  // period in its config; changing _config makes it fetch again (like Lit).
  function makeCard({ delays, has5min = true }) {
    const calls = [];
    class Card {
      constructor() {
        this.__config = { entities: [{ entity: "sensor.price" }], period: "5minute", energy_price_graph_fine: true };
        this.shown = null;
        this.hass = {
          callWS: async () => ({ "sensor.price": has5min ? [{ mean: 1 }] : [] }),
        };
      }
      get _config() {
        return this.__config;
      }
      set _config(v) {
        const old = this.__config;
        this.__config = v;
        if (old.period !== v.period) queueMicrotask(() => this._getStatistics());
      }
      async _getStatistics() {
        const period = this._config.period;
        calls.push(period);
        await new Promise((r) => setTimeout(r, delays[period] ?? 1));
        this.shown = period;
      }
    }
    patchFetch(Card.prototype);
    return { card: new Card(), calls };
  }
  const settle = () => new Promise((r) => setTimeout(r, 120));

  it("fetches a month with hourly statistics, even when 5-minute ones are slow", async () => {
    const { card } = makeCard({ delays: { "5minute": 60, hour: 5 } });
    // The card was showing today (5 minutes) and the date picker moves to a month.
    card._energyStart = new Date(Date.now() - 28 * DAY);
    card._energyEnd = new Date();
    card._getStatistics();
    await settle();
    assert.equal(card._config.period, "hour");
    assert.equal(card.shown, "hour");
  });

  it("lets the newest date range win when fetches overlap", async () => {
    const { card } = makeCard({ delays: { "5minute": 60, hour: 5 } });
    card._energyStart = new Date(Date.now() - 6 * HOUR);
    card._energyEnd = new Date(Date.now() + 18 * HOUR);
    card._getStatistics(); // today: 5 minutes, slow
    card._energyStart = new Date(Date.now() - 28 * DAY);
    card._energyEnd = new Date();
    card._getStatistics(); // month: hourly
    await settle();
    assert.equal(card.shown, "hour");
  });

  it("falls back to hourly statistics when there are no 5-minute ones", async () => {
    const { card } = makeCard({ delays: {}, has5min: false });
    card._energyStart = new Date(Date.now() - 6 * HOUR);
    card._energyEnd = new Date(Date.now() + 18 * HOUR);
    card._getStatistics();
    await settle();
    assert.equal(card.shown, "hour");
  });

  it("leaves cards without the marker alone", async () => {
    const { card, calls } = makeCard({ delays: {} });
    card.__config = { entities: [], period: "5minute" };
    await card._getStatistics();
    assert.deepEqual(calls, ["5minute"]);
  });
});

describe("runData", () => {
  it("ends each run at the next point", () => {
    const points = day([1, 2, 3, 4]);
    const out = runData(points, (t) => t === T0 + HOUR);
    assert.deepEqual(out, [[T0 + HOUR, 2], [T0 + 2 * HOUR, 2], [T0 + 2 * HOUR, null]]);
  });
});

describe("withOverlays", () => {
  const colors = { good: "#0f0", bad: "#f00", muted: "#888" };
  const series = (prices) => [{ id: "sensor.price-mean", type: "line", xAxisIndex: 1, data: day(prices) }];
  const ids = (out) => out.map((s) => s.id).filter((id) => id.startsWith("epg-overlay-"));

  it("adds the now line, average line and cheapest hours", () => {
    const prices = Array.from({ length: 24 }, (_, i) => 0.2 + i / 100);
    const ov = { reference: "sensor.price", now: true, average: true, cheapest: 3, negative: true, colors };
    const out = withOverlays(series(prices), ov, "stepped", T0 + 12 * HOUR);
    assert.deepEqual(ids(out).sort(), ["epg-overlay-average", "epg-overlay-cheapest", "epg-overlay-now"]);
    const now = out.find((s) => s.id === "epg-overlay-now");
    assert.deepEqual(now.data.map(([t]) => t), [T0 + 12 * HOUR, T0 + 12 * HOUR]);
    assert.ok(Math.abs(now.data[0][1] - 0.2) < 1e-9 && Math.abs(now.data[1][1] - 0.43) < 1e-9);
    assert.equal(now.xAxisIndex, 1);
    assert.deepEqual(now.tooltip, { show: false });
    // The cheapest hours (00:00-03:00) are a band up to the top of the graph.
    const cheapest = out.find((s) => s.id === "epg-overlay-cheapest");
    assert.deepEqual(cheapest.data.map(([t]) => t), [T0, T0 + HOUR, T0 + 2 * HOUR, T0 + 3 * HOUR, T0 + 3 * HOUR]);
    assert.ok(cheapest.data.slice(0, 4).every(([, v]) => Math.abs(v - 0.43) < 1e-9));
    assert.equal(cheapest.data[4][1], null);
  });

  it("adds the most expensive hours as a separate band", () => {
    const prices = Array.from({ length: 24 }, (_, i) => 0.2 + i / 100);
    const ov = { reference: "sensor.price", now: false, average: false, cheapest: 2, expensive: 2, negative: true, colors };
    const out = withOverlays(series(prices), ov, "stepped");
    assert.deepEqual(ids(out).sort(), ["epg-overlay-cheapest", "epg-overlay-expensive"]);
    const expensive = out.find((s) => s.id === "epg-overlay-expensive");
    // 22:00-24:00, up to the top of the graph.
    assert.deepEqual(expensive.data.map(([t]) => t), [T0 + 22 * HOUR, T0 + 23 * HOUR, T0 + 24 * HOUR, T0 + 24 * HOUR]);
    assert.ok(expensive.data.slice(0, 3).every(([, v]) => Math.abs(v - 0.43) < 1e-9));
  });

  it("highlights negative prices with a zero line", () => {
    const prices = Array.from({ length: 24 }, (_, i) => (i === 13 ? -0.05 : 0.1));
    const ov = { reference: "sensor.price", now: false, average: false, cheapest: 0, negative: true, colors };
    const out = withOverlays(series(prices), ov, "straight");
    assert.deepEqual(ids(out).sort(), ["epg-overlay-negative", "epg-overlay-zero"]);
    const negative = out.find((s) => s.id === "epg-overlay-negative");
    assert.equal(negative.data[13][1], -0.05);
    assert.equal(negative.data[0][1], 0);
  });

  it("adds nothing when everything is off or there is no data", () => {
    const ov = { reference: "sensor.price", now: false, average: false, cheapest: 0, negative: true, colors };
    assert.equal(withOverlays(series([0.1, 0.2]), ov, "straight").length, 1);
    assert.equal(withOverlays([{ id: "sensor.price-mean", type: "line", data: [] }], { ...ov, now: true }).length, 1);
  });

  it("includes upcoming prices", () => {
    const measured = [{ id: "sensor.price-mean", type: "line", data: day(Array(12).fill(0.3)) }];
    const forecast = {
      id: "epg-forecast-0",
      type: "line",
      epgReference: "sensor.price",
      data: day(Array(12).fill(0.1), T0 + 12 * HOUR),
    };
    const ov = { reference: "sensor.price", now: false, average: true, cheapest: 0, negative: false, colors };
    const out = withOverlays([...measured, forecast], ov, "stepped");
    const avg = out.find((s) => s.id === "epg-overlay-average");
    assert.ok(Math.abs(avg.data[0][1] - 0.2) < 1e-9);
  });
});

describe("withOverlays on a day in the future or with tomorrow's prices", () => {
  const colors = { good: "#0f0", bad: "#f00", muted: "#888" };
  const ov = { reference: "sensor.price", now: false, average: true, cheapest: 2, negative: false, colors };
  const forecast = (points) => ({ id: "epg-forecast-0", type: "line", epgReference: "sensor.price", data: points });

  it("uses the upcoming prices alone when nothing was measured", () => {
    const prices = Array.from({ length: 24 }, (_, i) => 0.2 + i / 100);
    const out = withOverlays([forecast(day(prices))], ov, "stepped", T0 - HOUR, { start: T0, end: T0 + DAY });
    const avg = out.find((s) => s.id === "epg-overlay-average");
    assert.ok(Math.abs(avg.data[0][1] - 0.315) < 1e-9);
    assert.equal(avg.xAxisIndex, undefined);
    const cheapest = out.find((s) => s.id === "epg-overlay-cheapest");
    assert.deepEqual(cheapest.data.map(([t]) => t), [T0, T0 + HOUR, T0 + 2 * HOUR, T0 + 2 * HOUR]);
  });

  it("leaves prices outside the visible period out of the average", () => {
    const measured = [{ id: "sensor.price-mean", type: "line", data: day(Array(12).fill(0.3)) }];
    // The rest of today at 0.1, tomorrow at 1.0.
    const upcoming = forecast([...day(Array(12).fill(0.1), T0 + 12 * HOUR), ...day(Array(24).fill(1), T0 + DAY)]);
    const out = withOverlays([...measured, upcoming], ov, "stepped", T0 + 12 * HOUR, { start: T0, end: T0 + DAY });
    const avg = out.find((s) => s.id === "epg-overlay-average");
    assert.ok(Math.abs(avg.data[0][1] - 0.2) < 1e-9);
    assert.equal(avg.data[1][0], T0 + DAY);
  });

  it("shows tomorrow's markers when tomorrow is selected", () => {
    const upcoming = forecast([...day(Array(24).fill(0.1)), ...day(Array(24).fill(1), T0 + DAY)]);
    const out = withOverlays([upcoming], ov, "stepped", T0 + 18 * HOUR, { start: T0 + DAY, end: T0 + 2 * DAY });
    const avg = out.find((s) => s.id === "epg-overlay-average");
    assert.equal(avg.data[0][1], 1);
    assert.equal(avg.data[0][0], T0 + DAY);
  });
});

describe("axisRange", () => {
  it("reads the visible period of the time axis", () => {
    assert.deepEqual(axisRange({ xAxis: [{ min: new Date(T0), max: new Date(T0 + DAY) }, { id: "hidden" }] }), {
      start: T0,
      end: T0 + DAY,
    });
    assert.deepEqual(axisRange({ xAxis: { min: T0 } }), { start: T0, end: NaN });
  });

  it("returns null without bounds", () => {
    assert.equal(axisRange(undefined), null);
    assert.equal(axisRange({ xAxis: [{ type: "time" }] }), null);
    assert.equal(axisRange({ xAxis: [{ min: () => 0 }] }), null);
  });
});

describe("futureStatistics", () => {
  const forecasts = [
    { entity: "sensor.fc_import", reference: "sensor.import" },
    { entity: "sensor.fc_export", reference: "sensor.export" },
  ];
  const tomorrow = day(Array(24).fill(0.3), T0 + DAY);
  const now = T0 + 18 * HOUR;

  it("adds an empty placeholder when tomorrow's prices are known", () => {
    const points = { "sensor.fc_import": [], "sensor.fc_export": tomorrow };
    const out = futureStatistics({}, forecasts, T0 + DAY, T0 + 2 * DAY, (e) => points[e], now);
    assert.deepEqual(out, { "sensor.export": [{ start: T0 + DAY, end: T0 + DAY + HOUR }] });
  });

  it("does nothing when there are statistics, no prices for the period, or the period has passed", () => {
    const pointsFor = () => tomorrow;
    assert.equal(futureStatistics({ "sensor.import": [] }, forecasts, T0 + DAY, T0 + 2 * DAY, pointsFor, now), null);
    assert.equal(futureStatistics(undefined, forecasts, T0 + DAY, T0 + 2 * DAY, pointsFor, now), null);
    assert.equal(futureStatistics({}, forecasts, T0 + 2 * DAY, T0 + 3 * DAY, pointsFor, now), null);
    assert.equal(futureStatistics({}, forecasts, T0 - DAY, T0, pointsFor, now), null);
    assert.equal(futureStatistics({}, [], T0 + DAY, T0 + 2 * DAY, pointsFor, now), null);
    assert.equal(futureStatistics({}, forecasts, NaN, NaN, pointsFor, now), null);
  });
});

describe("handleFuture", () => {
  it("gives a card without statistics for tomorrow the placeholder", () => {
    // A period starting a day after now, whatever the date the tests run on.
    const now = Date.now();
    const start = new Date(now + DAY);
    const prices = Array.from({ length: 24 }, (_, i) => ({
      start: new Date(start.getTime() + i * HOUR).toISOString(),
      price: 0.3,
    }));
    const card = {
      _config: { energy_price_graph_forecast: [{ entity: "sensor.fc", reference: "sensor.price" }] },
      hass: { states: { "sensor.fc": { state: "0.3", attributes: { prices } } } },
      _statistics: {},
      _energyStart: start,
      _energyEnd: new Date(now + 2 * DAY),
    };
    handleFuture(card);
    assert.deepEqual(Object.keys(card._statistics), ["sensor.price"]);
    // Statistics that arrive later are left alone.
    card._statistics = { "sensor.price": [{ start: 1, mean: 0.2 }] };
    handleFuture(card);
    assert.equal(card._statistics["sensor.price"][0].mean, 0.2);
  });
});

describe("timingShares", () => {
  it("measures the share of energy in cheap and expensive hours", () => {
    const prices = new Map(day(Array.from({ length: 24 }, (_, i) => i)));
    const energy = new Map([
      [T0, 3], // cheapest hour
      [T0 + 23 * HOUR, 1], // most expensive hour
      [T0 + 12 * HOUR, 4],
    ]);
    const r = timingShares(energy, prices);
    assert.equal(r.energy, 8);
    assert.equal(r.cheap, 3 / 8);
    assert.equal(r.expensive, 1 / 8);
  });

  it("returns null without energy", () => {
    assert.equal(timingShares(new Map(), new Map(day([1, 2, 3, 4]))), null);
  });
});

describe("periods", () => {
  const now = Date.parse("2026-09-28T12:00:00Z");
  it("finePeriod follows the range and recorder history", () => {
    assert.equal(finePeriod(new Date(now - 86400000), null, now), "5minute");
    assert.equal(finePeriod(new Date(now - 20 * 86400000), new Date(now - 19 * 86400000), now), "hour");
    assert.equal(finePeriod(new Date(now - 30 * 86400000), null, now), "hour");
    assert.equal(finePeriod(new Date(now - 200 * 86400000), null, now), "day");
    assert.equal(finePeriod(new Date(now - 800 * 86400000), null, now), "month");
  });

  it("marketPeriod uses hours up to 35 days", () => {
    assert.equal(marketPeriod(new Date(now - 30 * 86400000), null, new Date(now)), "hour");
    assert.equal(marketPeriod(new Date(now - 60 * 86400000), null, new Date(now)), "day");
  });
});

describe("water", () => {
  const start = (y, m, d = 1) => new Date(y, m, d).getTime();
  const rows = (...changes) => changes.map((change, i) => ({ start: i, change }));

  it("finds the water sources and their price in the energy prefs", () => {
    const prefs = {
      energy_sources: [
        { type: "grid", stat_energy_from: "sensor.grid" },
        { type: "water", stat_energy_from: "sensor.water", stat_cost: "sensor.water_cost", number_energy_price: 1.5 },
        { type: "water", stat_energy_from: "sensor.garden", entity_energy_price: "sensor.garden_price" },
        { type: "water" },
      ],
    };
    const info = { cost_sensors: { "sensor.garden": "sensor.garden_costs" } };
    assert.deepEqual(waterSources(prefs, info), [
      { energy: "sensor.water", cost: "sensor.water_cost", fixed: 1.5, priceEntity: null },
      { energy: "sensor.garden", cost: "sensor.garden_costs", fixed: null, priceEntity: "sensor.garden_price" },
    ]);
    assert.deepEqual(waterSources({ energy_sources: [] }, null), []);
  });

  it("sums the changes of statistic rows", () => {
    assert.equal(sumChange(rows(1, 2.5, 0)), 3.5);
    assert.equal(sumChange([]), null);
    assert.equal(sumChange(undefined), null);
  });

  it("takes the costs from the cost statistic, else consumption times the price", () => {
    const withCost = [{ energy: "e", cost: "c", fixed: 1, priceEntity: null }];
    const r = waterPeriod({ e: rows(2, 3), c: rows(10, 15) }, withCost);
    assert.deepEqual(r, { volume: 5, cost: 25, price: 5 });
    // No cost statistic: fixed price.
    const fixed = [{ energy: "e", cost: null, fixed: 4, priceEntity: null }];
    assert.deepEqual(waterPeriod({ e: rows(2, 3) }, fixed), { volume: 5, cost: 20, price: 4 });
    // No cost statistic: average of a price sensor.
    const sensor = [{ energy: "e", cost: null, fixed: null, priceEntity: "p" }];
    assert.deepEqual(waterPeriod({ e: rows(5) }, sensor, { p: 3 }), { volume: 5, cost: 15, price: 3 });
    // Nothing known: no costs, no price.
    assert.deepEqual(waterPeriod({ e: rows(5) }, sensor), { volume: 5, cost: null, price: null });
    // No consumption in the period: the price is still shown.
    assert.deepEqual(waterPeriod({ e: [] }, fixed), { volume: null, cost: null, price: 4 });
  });

  it("knows calendar months", () => {
    const now = start(2026, 9, 19);
    assert.equal(monthPeriod(start(2026, 9), start(2026, 10) - 1, now), true);
    assert.equal(monthPeriod(start(2026, 9), null, now), true);
    assert.equal(monthPeriod(start(2026, 9, 5), null, now), false);
    assert.equal(monthPeriod(start(2026, 8), start(2026, 10), now), false);
  });

  it("compares with the month before a month, else with a period of the same length", () => {
    const now = start(2026, 9, 19);
    // A finished month: the whole month before.
    assert.deepEqual(previousPeriod(start(2026, 8), start(2026, 9) - 1, now), {
      start: start(2026, 7),
      end: start(2026, 8),
      partial: false,
    });
    assert.deepEqual(previousPeriod(start(2026, 0), start(2026, 1) - 1, start(2026, 5)), {
      start: start(2025, 11),
      end: start(2026, 0),
      partial: false,
    });
    const week = previousPeriod(start(2026, 9, 12), start(2026, 9, 19), now);
    assert.deepEqual(week, { start: start(2026, 9, 5), end: start(2026, 9, 12), partial: false });
  });

  it("compares a period that is not over with the same part of the previous one", () => {
    const now = start(2026, 9, 19);
    // October so far (the picker ends at the end of the month): 18 days.
    assert.deepEqual(previousPeriod(start(2026, 9), start(2026, 10) - 1, now), {
      start: start(2026, 8),
      end: start(2026, 8, 19),
      partial: true,
    });
    assert.deepEqual(previousPeriod(start(2026, 9), null, now), {
      start: start(2026, 8),
      end: start(2026, 8, 19),
      partial: true,
    });
    // Today so far, until 15:00, against yesterday until 15:00.
    const three = start(2026, 9, 19) + 15 * HOUR;
    assert.deepEqual(previousPeriod(start(2026, 9, 19), null, three), {
      start: start(2026, 9, 18),
      end: start(2026, 9, 18) + 15 * HOUR,
      partial: true,
    });
  });

  it("calculates the costs per day and what the month will cost", () => {
    const noon = start(2026, 9, 11) + 12 * HOUR; // 10.5 days into October
    assert.equal(costPerDay(21, start(2026, 9), null, noon), 2);
    assert.equal(costPerDay(null, start(2026, 9), null, noon), null);
    // Less than a day: the costs so far are the costs of the day.
    assert.equal(costPerDay(3, start(2026, 9, 11), null, noon), 3);
    assert.equal(monthOutlook(21, start(2026, 9), null, noon), 62);
    assert.equal(monthOutlook(21, start(2026, 9), start(2026, 10) - 1, noon), 62);
    // Not for other periods, finished months or the first day.
    assert.equal(monthOutlook(21, start(2026, 9, 5), null, noon), null);
    assert.equal(monthOutlook(21, start(2026, 8), start(2026, 9) - 1, noon), null);
    assert.equal(monthOutlook(1, start(2026, 9), null, start(2026, 9) + 5 * HOUR), null);
  });
});

describe("compareTransform", () => {
  const local = (y, m, d, h = 0) => new Date(y, m - 1, d, h).getTime();

  it("shifts by whole days when a day is compared with the day before", () => {
    const shift = compareTransform(local(2026, 11, 3), local(2026, 11, 2));
    assert.equal(shift(local(2026, 11, 2, 14)), local(2026, 11, 3, 14));
  });

  it("keeps the local time across a DST change", () => {
    // Sunday 25 October 2026 has 25 hours in Europe/Amsterdam.
    const shift = compareTransform(local(2026, 10, 26), local(2026, 10, 25));
    assert.equal(shift(local(2026, 10, 25, 18)), local(2026, 10, 26, 18));
  });

  it("shifts by whole weeks", () => {
    const shift = compareTransform(local(2026, 11, 2), local(2026, 10, 26));
    assert.equal(shift(local(2026, 10, 27, 8)), local(2026, 11, 3, 8));
  });

  it("shifts by months, and by days where the month is shorter", () => {
    // November compared with October: 31 October has no counterpart.
    const shift = compareTransform(local(2026, 11, 1), local(2026, 10, 1));
    assert.equal(shift(local(2026, 10, 15, 9)), local(2026, 11, 15, 9));
    assert.equal(shift(local(2026, 10, 31, 9)), local(2026, 12, 1, 9));
  });

  it("shifts by years for the same period last year", () => {
    const shift = compareTransform(local(2026, 1, 1), local(2025, 1, 1));
    assert.equal(shift(local(2025, 3, 10, 12)), local(2026, 3, 10, 12));
  });

  it("uses a fixed offset when the period does not start at midnight", () => {
    const shift = compareTransform(local(2026, 11, 3, 6), local(2026, 11, 2, 18));
    assert.equal(shift(local(2026, 11, 2, 20)), local(2026, 11, 3, 8));
  });

  it("does nothing without a compare start", () => {
    assert.equal(compareTransform(T0, null)(T0 + HOUR), T0 + HOUR);
  });
});

describe("compareRange", () => {
  it("is null when compare is off", () => {
    assert.equal(compareRange({ start: new Date(T0) }), null);
    assert.equal(compareRange(undefined), null);
  });

  it("takes the compare period and mode", () => {
    const r = compareRange({
      start: new Date(T0),
      startCompare: new Date(T0 - DAY),
      endCompare: new Date(T0 - 1),
      compareMode: "yoy",
    });
    assert.deepEqual(r, { start: T0, end: null, compareStart: T0 - DAY, compareEnd: T0 - 1, mode: "yoy" });
  });
});

const mean = (id, color = "#ff0000") => ({ id: `${id}-mean`, name: "Import", type: "line", color, data: [] });
const range = { start: T0, compareStart: T0 - DAY, compareEnd: T0 - 1, mode: "previous" };
const labels = { previous: "previous period", year: "last year" };

describe("withCompare", () => {
  const stats = { "sensor.p": [{ start: T0 - DAY, mean: 0.2 }, { start: T0 - DAY + HOUR, mean: 0.3 }] };

  it("adds a faded line shifted onto the selected period", () => {
    const out = withCompare([mean("sensor.p")], stats, range, labels, "straight");
    assert.equal(out.length, 2);
    const c = out[1];
    assert.equal(c.id, "epg-compare-sensor.p");
    assert.equal(c.name, "Import (previous period)");
    assert.deepEqual(c.data, [[T0, 0.2], [T0 + HOUR, 0.3]]);
    assert.equal(c.color, "#ff0000");
    assert.ok(c.lineStyle.opacity < 1);
    assert.deepEqual(c.epgTimes.real, [T0 - DAY, T0 - DAY + HOUR]);
  });

  it("is labelled last year in year-over-year mode", () => {
    const out = withCompare([mean("sensor.p")], stats, { ...range, mode: "yoy" }, labels, "straight");
    assert.equal(out[1].name, "Import (last year)");
  });

  it("skips own series, min/max and statistics without data", () => {
    const data = [
      mean("sensor.p"),
      { id: "sensor.p-max", type: "line", data: [] },
      { id: "epg-forecast-0", type: "line", data: [] },
      mean("sensor.q"),
    ];
    const out = withCompare(data, stats, range, labels, "straight");
    assert.deepEqual(out.map((s) => s.id).slice(4), ["epg-compare-sensor.p"]);
  });

  it("leaves the data alone without a compare period", () => {
    const data = [mean("sensor.p")];
    assert.equal(withCompare(data, stats, null, labels, "straight"), data);
  });
});

describe("compareIds", () => {
  it("lists the measured lines only", () => {
    const data = [mean("sensor.p"), { id: "sensor.p-min", type: "line" }, { id: "epg-compare-sensor.p-mean", type: "line" }];
    assert.deepEqual(compareIds(data), ["sensor.p"]);
  });
});

describe("compareRealTime", () => {
  const series = { epgTimes: { shifted: [T0, T0 + HOUR], real: [T0 - DAY, T0 - DAY + HOUR] } };

  it("finds the real time of a shifted point", () => {
    assert.equal(compareRealTime(series, T0 + HOUR), T0 - DAY + HOUR);
  });

  it("uses the nearest earlier point for thinned-out data", () => {
    assert.equal(compareRealTime(series, T0 + 30 * 60000), T0 - DAY + 30 * 60000);
  });

  it("is null before the first point", () => {
    assert.equal(compareRealTime(series, T0 - 1), null);
    assert.equal(compareRealTime({}, T0), null);
  });
});

describe("fetchCompare", () => {
  it("asks the recorder for the compare period", async () => {
    const calls = [];
    const callWS = async (msg) => (calls.push(msg), { "sensor.p": [{ start: T0, mean: 1 }] });
    const res = await fetchCompare(callWS, ["sensor.p"], range, "hour");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].type, "recorder/statistics_during_period");
    assert.equal(calls[0].start_time, new Date(T0 - DAY).toISOString());
    assert.equal(calls[0].end_time, new Date(T0 - 1).toISOString());
    assert.deepEqual(calls[0].types, ["mean"]);
    assert.equal(res["sensor.p"].length, 1);
  });

  it("falls back to hours when there are no 5-minute statistics", async () => {
    const periods = [];
    const callWS = async (msg) => (periods.push(msg.period), msg.period === "hour" ? { "sensor.p": [{}] } : {});
    await fetchCompare(callWS, ["sensor.p"], range, "5minute");
    assert.deepEqual(periods, ["5minute", "hour"]);
  });
});

describe("compare in a card", () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

  function setup() {
    let subscriber;
    const unsubscribed = [];
    const collection = {
      subscribe: (fn) => ((subscriber = fn), () => unsubscribed.push(true)),
    };
    const calls = [];
    const hass = {
      panelUrl: "energy",
      connection: { _energy_dashboard: collection },
      callWS: async (msg) => (calls.push(msg), { "sensor.p": [{ start: T0 - DAY, mean: 0.25 }] }),
    };
    const card = {
      hass,
      _period: "hour",
      _config: { collection_key: "energy_dashboard", energy_price_graph_compare: labels },
    };
    const chart = { isConnected: true, data: [mean("sensor.p")], hass };
    return { card, chart, calls, unsubscribed, push: (d) => subscriber(d) };
  }

  it("fetches the compare prices once and redraws the chart", async () => {
    const { card, chart, calls, push } = setup();
    handleCompare(card);
    push({ start: new Date(T0), startCompare: new Date(T0 - DAY), endCompare: new Date(T0 - 1) });
    // Nothing yet: the prices are being fetched.
    assert.equal(compareFor(card, chart, chart.data, "straight").length, 1);
    await tick();
    assert.equal(calls.length, 1);
    const out = compareFor(card, chart, [mean("sensor.p")], "straight");
    assert.equal(out.length, 2);
    assert.deepEqual(out[1].data, [[T0, 0.25]]);
    compareFor(card, chart, [mean("sensor.p")], "straight");
    assert.equal(calls.length, 1); // cached
    stopCompare(card);
  });

  it("removes the line when compare is turned off", async () => {
    const { card, chart, push, unsubscribed } = setup();
    handleCompare(card);
    push({ start: new Date(T0), startCompare: new Date(T0 - DAY), endCompare: new Date(T0 - 1) });
    compareFor(card, chart, chart.data, "straight");
    await tick();
    push({ start: new Date(T0) });
    assert.equal(compareFor(card, chart, [mean("sensor.p")], "straight").length, 1);
    stopCompare(card);
    assert.equal(unsubscribed.length, 1);
  });

  it("does nothing when the option is off", () => {
    const { card, chart, push } = setup();
    delete card._config.energy_price_graph_compare;
    handleCompare(card);
    assert.throws(() => push({}));
    assert.equal(compareFor(card, chart, chart.data, "straight"), chart.data);
  });
});

describe("cardPeriod", () => {
  const local = (y, m, d, h = 0) => new Date(y, m - 1, d, h).getTime();
  const at = (start, end) => ({ start, end, compareStart: start - DAY, compareEnd: start - 1 });

  it("uses the resolution of the card", () => {
    assert.equal(cardPeriod({ _period: "5minute" }, at(T0, T0 + DAY)), "5minute");
    assert.equal(cardPeriod({ _config: { period: "day" } }, at(T0, T0 + DAY)), "day");
  });

  it("picks what the card picks for auto on older frontends", () => {
    assert.equal(cardPeriod({}, at(local(2026, 11, 3), local(2026, 11, 3, 23))), "hour");
    assert.equal(cardPeriod({}, at(local(2026, 10, 26), local(2026, 11, 1, 23))), "day");
    assert.equal(cardPeriod({ _config: { period: "auto" } }, at(local(2026, 1, 1), local(2026, 12, 31, 23))), "month");
  });
});

describe("energy sources of Home Assistant 2027.1", () => {
  const prefs = {
    sources: [
      {
        type: "meter",
        resource: "electricity",
        stat_energy_from: "sensor.in",
        stat_energy_to: "sensor.out",
        stat_cost: "sensor.in_cost",
        entity_energy_price: "sensor.price",
        number_energy_price_export: 0.07,
      },
      { type: "production", resource: "electricity", stat_energy_from: "sensor.solar" },
      { type: "meter", resource: "gas", stat_energy_from: "sensor.gas", entity_energy_price: "sensor.gas_price" },
      { type: "meter", resource: "water", stat_energy_from: "sensor.water", number_energy_price: 1.3 },
    ],
  };

  it("gives each source its kind", () => {
    assert.deepEqual(energySources(prefs).map((s) => s.kind), ["grid", "production", "gas", "water"]);
    assert.deepEqual(energySources({ energy_sources: [{ type: "grid" }] }).map((s) => s.kind), ["grid"]);
    assert.deepEqual(energySources(null), []);
  });

  it("finds the grid statistics and the fixed price", () => {
    const out = gridStatIds(prefs, { cost_sensors: { "sensor.out": "sensor.out_comp" } });
    assert.deepEqual(out.from, [{ energy: "sensor.in", cost: "sensor.in_cost" }]);
    assert.deepEqual(out.to, [{ energy: "sensor.out", cost: "sensor.out_comp" }]);
    assert.equal(out.fixedExport, 0.07);
  });

  it("finds the water source", () => {
    assert.deepEqual(waterSources(prefs, null), [
      { energy: "sensor.water", cost: null, fixed: 1.3, priceEntity: null },
    ]);
  });
});

describe("weightedMean", () => {
  const DAY = 86400000;
  it("counts a row by how long it lasts", () => {
    const rows = [
      { start: 0, end: 30 * DAY, mean: 0.2 },
      { start: 30 * DAY, end: 31 * DAY, mean: 0.5 },
    ];
    assert.ok(Math.abs(weightedMean(rows) - (0.2 * 30 + 0.5) / 31) < 1e-12);
  });
  it("is a plain average for rows of the same length or without an end", () => {
    assert.equal(weightedMean([{ start: 0, end: 10, mean: 1 }, { start: 10, end: 20, mean: 3 }]), 2);
    assert.equal(weightedMean([{ start: 0, mean: 1 }, { start: 10, mean: 3 }]), 2);
    assert.equal(weightedMean([]), null);
    assert.equal(weightedMean([{ start: 0, end: 10, mean: null }]), null);
  });
});

describe("blocks and the hours of the integration in the graph", () => {
  const colors = { good: "#0f0", warn: "#fa0", bad: "#f00", muted: "#888" };
  const series = (prices) => [{ id: "sensor.price-mean", type: "line", xAxisIndex: 1, data: day(prices) }];
  const prices = Array.from({ length: 24 }, (_, i) => 0.2 + i / 100);
  const iso = (h) => new Date(T0 + h * HOUR).toISOString();
  const base = { reference: "sensor.price", now: false, average: false, cheapest: 2, expensive: 2, negative: false, colors };

  it("draws the cheapest and the most expensive block with their names", () => {
    const hoursData = {
      cheapest_count: 2, expensive_count: 2, cheapest: [], expensive: [],
      block_count: 3, block_start: iso(4), expensive_block_start: iso(20),
    };
    const ov = { ...base, hoursData, blockLabels: { cheapest: "Cheapest block", expensive: "Most expensive block" } };
    const out = withOverlays(series(prices), ov, "stepped");
    const cheap = out.find((s) => s.id === "epg-overlay-block-cheapest");
    assert.equal(cheap.data[0][0], T0 + 4 * HOUR);
    assert.equal(cheap.data[1].value[0], T0 + 5.5 * HOUR);
    assert.equal(cheap.data[2][0], T0 + 7 * HOUR);
    // Above the highest price (0.43), with room for the name above the line.
    const level = cheap.data[1].value[1];
    assert.ok(cheap.data[0][1] === level && level > 0.43);
    assert.ok(out.find((s) => s.id === "epg-overlay-block-room").data[0][1] > level);
    assert.equal(cheap.data[1].label.formatter, "Cheapest block");
    assert.equal(cheap.data[1].label.show, true);
    assert.equal(cheap.data[1].label.position, "top");
    assert.equal(cheap.lineStyle.width, 3);
    assert.deepEqual(cheap.tooltip, { show: false });
    const dear = out.find((s) => s.id === "epg-overlay-block-expensive");
    assert.equal(dear.data.find((p) => p.label).label.formatter, "Most expensive block");
    assert.equal(dear.color, "#fa0");
  });

  it("leaves out a block outside the graph and all blocks when the option is off", () => {
    const tomorrow = { cheapest_count: 2, expensive_count: 2, block_count: 3, block_start: iso(30) };
    let out = withOverlays(series(prices), { ...base, hoursData: tomorrow }, "stepped");
    assert.ok(!out.some((s) => String(s.id).includes("block")));
    const off = { cheapest_count: 2, expensive_count: 2, block_count: 0, block_start: iso(4) };
    out = withOverlays(series(prices), { ...base, hoursData: off }, "stepped");
    assert.ok(!out.some((s) => String(s.id).includes("block")));
  });

  it("marks the hours of the integration instead of its own for the days it knows", () => {
    // From the prices: 00:00-02:00 cheapest. The integration says 05:00 and 06:00.
    const hoursData = { cheapest_count: 2, expensive_count: 2, cheapest: [iso(5), iso(6)], expensive: [iso(22), iso(23)] };
    const out = withOverlays(series(prices), { ...base, hoursData }, "stepped");
    const cheapest = out.find((s) => s.id === "epg-overlay-cheapest");
    assert.equal(cheapest.data[0][0], T0 + 5 * HOUR);
    // Other settings than the graph uses: the hours of the graph are kept.
    const other = withOverlays(series(prices), { ...base, hoursData: { ...hoursData, cheapest_count: 3 } }, "stepped");
    assert.equal(other.find((s) => s.id === "epg-overlay-cheapest").data[0][0], T0);
  });

  it("mergeBackendHours only replaces the days that are known", () => {
    const calculated = new Set([T0 - 20 * HOUR, T0 + HOUR]);
    const out = mergeBackendHours(calculated, [iso(5)]);
    assert.deepEqual([...out].sort((a, b) => a - b), [T0 - 20 * HOUR, T0 + 5 * HOUR]);
    assert.equal(mergeBackendHours(calculated, []), calculated);
  });
});

describe("hours card as a price strip", () => {
  it("gives a bar per hour with its kind and height", () => {
    const prices = new Map([[T0, 0.1], [T0 + HOUR, 0.3], [T0 + 2 * HOUR, 0.2]]);
    const bars = hourBars(T0, T0 + 4 * HOUR, prices, { cheapest: [T0], expensive: [T0 + HOUR] });
    assert.deepEqual(bars.map((b) => b.kind), ["cheapest", "expensive", null, null]);
    assert.deepEqual(bars.map((b) => b.price), [0.1, 0.3, 0.2, null]);
    // The cheapest hour keeps a floor, the most expensive one is full height.
    assert.equal(bars[0].height, 0.15);
    assert.equal(bars[1].height, 1);
    assert.ok(Math.abs(bars[2].height - 0.575) < 1e-9);
    assert.equal(bars[3].height, 0);
  });

  it("handles a flat price, no prices and a day of 23 hours", () => {
    const flat = hourBars(T0, T0 + 2 * HOUR, new Map([[T0, 0.2], [T0 + HOUR, 0.2]]), {});
    assert.deepEqual(flat.map((b) => b.height), [0.6, 0.6]);
    assert.ok(hourBars(T0, T0 + 2 * HOUR, new Map(), null).every((b) => b.price == null && b.height === 0));
    // 28 March 2027 (clock forward) in Europe/Amsterdam has 23 hours.
    const start = new Date(2027, 2, 28).getTime();
    assert.equal(hourBars(start, nextMidnight(start), new Map(), {}).length, 23);
    const autumn = new Date(2027, 9, 31).getTime();
    assert.equal(hourBars(autumn, nextMidnight(autumn), new Map(), {}).length, 25);
  });

  it("blockSpan gives the start and end of a block", () => {
    const start = new Date(T0 + 12 * HOUR).toISOString();
    assert.deepEqual(blockSpan(start, 3), [T0 + 12 * HOUR, T0 + 15 * HOUR]);
    assert.equal(blockSpan(null, 3), null);
    assert.equal(blockSpan(start, 0), null);
    assert.equal(blockSpan("nonsense", 3), null);
  });
});

describe("explanation and summary of the cards", () => {
  const pct = (v) => `${Math.round(v * 100)}%`;

  it("compareSentence picks the sentence and fills in the percentage", () => {
    assert.equal(compareSentence(0.2, 0.25, false, "less {p}", "more {p}", pct), "less 20%");
    assert.equal(compareSentence(0.3, 0.25, false, "less {p}", "more {p}", pct), "more 20%");
    // Export: higher is better.
    assert.equal(compareSentence(0.3, 0.25, true, "above {p}", "below {p}", pct), "above 20%");
    assert.equal(compareSentence(0.05, 0.1, true, "above {p}", "below {p}", pct), "below 50%");
  });

  it("compareSentence is empty without a clear difference or without data", () => {
    assert.equal(compareSentence(0.25, 0.25, false, "a {p}", "b {p}", pct), "");
    assert.equal(compareSentence(null, 0.25, false, "a {p}", "b {p}", pct), "");
    assert.equal(compareSentence(0.2, 0, false, "a {p}", "b {p}", pct), "");
    assert.equal(compareSentence(0.2, 0.25, false, undefined, undefined, pct), "");
  });

  it("helpPanel leaves out entries without a text and escapes the rest", () => {
    assert.equal(helpPanel([["You", ""], ["Market", null]]), "");
    const html = helpPanel([["You", "a < b"], ["Timing", ""]]);
    assert.ok(html.includes("<dt>You</dt><dd>a &#60; b</dd>"));
    assert.ok(!html.includes("Timing"));
  });

  it("cardTop only has the button when there is something to explain", () => {
    assert.ok(!cardTop("Average price", "Explanation", false, false).includes("<button"));
    const top = cardTop("Average price", "Explanation", true, true);
    assert.ok(top.includes('aria-label="Explanation"') && top.includes('aria-expanded="true"'));
    assert.equal(cardTop("", "Explanation", false, false), "");
  });
});

describe("visual editor of the cards", () => {
  it("offers the kind of graph only for the graph card", () => {
    const graph = editorForm(true);
    assert.deepEqual(graph.schema.map((f) => f.name), ["kind", "title", "collection_key"]);
    assert.deepEqual(graph.schema[0].selector.select.options.map((o) => o.value), ["electricity", "gas"]);
    assert.deepEqual(editorForm(false).schema.map((f) => f.name), ["title", "collection_key"]);
  });

  it("names every field", () => {
    const form = editorForm(true);
    for (const field of form.schema) {
      const label = form.computeLabel(field);
      assert.ok(label && label !== field.name, field.name);
    }
  });
});

describe("names of the blocks in the graph", () => {
  const end = T0 + 24 * HOUR;
  const block = (from, to, text = "Most expensive block") => ({ from: T0 + from * HOUR, to: T0 + to * HOUR, text });

  it("centres the name above the block, also when the block is shorter than the name", () => {
    assert.deepEqual(blockNames([block(12, 14)], T0, end, 1000), [{ at: T0 + 13 * HOUR, align: "center", row: 0 }]);
  });

  it("keeps the name inside the graph", () => {
    const [first] = blockNames([block(0, 2)], T0, end, 1000);
    assert.deepEqual(first, { at: T0, align: "left", row: 0 });
    const [last] = blockNames([block(22, 24)], T0, end, 1000);
    assert.deepEqual(last, { at: end, align: "right", row: 0 });
  });

  it("puts the second name a row higher only when the names would overlap", () => {
    const blocks = [block(10, 12, "Cheapest block"), block(14, 16)];
    assert.deepEqual(blockNames(blocks, T0, end, 1000).map((n) => n.row), [0, 0]);
    assert.deepEqual(blockNames(blocks, T0, end, 300).map((n) => n.row), [0, 1]);
  });
});

describe("Gas and Water tab of Home Assistant 2027.1", () => {
  const options = { show_gas: true, gas_views: ["gas"], show_water: true };
  const prefs = {
    sources: [{ type: "meter", resource: "gas", stat_energy_from: "sensor.gas", entity_energy_price: "sensor.gas_price" }],
  };
  const hass = {
    language: "en",
    states: {},
    callWS: async ({ type }) => (type === "energy/get_prefs" ? prefs : type === "energy_price_graph/options" ? options : {}),
  };
  const strategy = () =>
    class {
      static async generate(config) {
        return {
          type: "sections",
          sections: [
            {
              type: "grid",
              cards: [
                { type: "energy-compare" },
                { type: "energy-resource-graph", resource: config.resource },
                { type: "energy-sources-table" },
              ],
            },
          ],
        };
      }
    };
  const cards = async (tag, config) => {
    const ctor = strategy();
    patchStrategy(tag, ctor);
    const view = await ctor.generate({ collection_key: "energy_dashboard", ...config }, hass);
    return view.sections[0].cards.map((c) => c.type);
  };

  it("adds the gas price graph below the gas graph and its totals", async () => {
    const types = await cards("energy-resource-view-strategy", { resource: "gas" });
    assert.equal(types.length, 4);
    assert.equal(types[3], "statistics-graph");
  });

  it("adds the water costs card", async () => {
    const types = await cards("energy-resource-view-strategy", { resource: "water" });
    assert.deepEqual(types.slice(3), ["custom:energy-price-water-card"]);
  });

  it("leaves the tab of another resource alone", async () => {
    assert.equal((await cards("energy-resource-view-strategy", { resource: "heat" })).length, 3);
  });

  it("still handles the separate strategies of older versions", async () => {
    assert.equal((await cards("gas-view-strategy", {})).length, 4);
    assert.equal((await cards("water-view-strategy", {})).length, 4);
  });
});

describe("watchActive", () => {
  const BUILT = "hui-energy-usage-graph-card";
  const PREFS = { energy_sources: [{ type: "grid", stat_energy_from: "sensor.in" }] };
  const GLOBALS = ["location", "document", "customElements"];
  let saved, patched, sent, page;

  beforeEach(() => {
    saved = GLOBALS.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
    patched = [...PATCHED];
    PATCHED.clear();
    sent = [];
    page = { path: "/energy/electricity", hidden: false, cards: [BUILT], prefs: PREFS };
    const hass = {
      callWS: async (msg) => {
        if (msg.type !== "energy/get_prefs") return void sent.push(msg.status);
        if (!page.prefs) throw new Error("no connection");
        return page.prefs;
      },
    };
    const fakes = {
      location: { get pathname() { return page.path; } },
      document: { get hidden() { return page.hidden; }, querySelector: () => ({ hass }) },
      customElements: { get: (tag) => (page.cards.includes(tag) ? class {} : undefined) },
    };
    for (const name of GLOBALS) {
      Object.defineProperty(globalThis, name, { value: fakes[name], configurable: true, writable: true });
    }
    mock.timers.enable({ apis: ["setInterval"] });
  });

  afterEach(() => {
    mock.timers.reset();
    PATCHED.clear();
    patched.forEach((key) => PATCHED.add(key));
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });

  /** Let the time pass, with room for the calls in between. */
  async function pass(seconds) {
    for (let i = 0; i < seconds; i += 5) {
      mock.timers.tick(5000);
      await new Promise((done) => setImmediate(done));
    }
  }

  // One test for everything that must not report: a report is only sent once
  // per page, so the test that does report comes last.
  it("says nothing on tabs without our cards or while a tab is not shown yet", async () => {
    watchActive();
    for (const path of ["/energy/now", "/energy/setup", "/energy/heat", "/lovelace/0", "/energy-custom"]) {
      page.path = path;
      await pass(60);
    }
    page.path = "/energy/electricity";
    page.cards = []; // still loading
    await pass(60);
    page.cards = [BUILT];
    page.hidden = true;
    await pass(60);
    page.hidden = false;
    await pass(15); // just opened
    page.path = "/energy/now";
    await pass(60);
    page.path = "/energy/electricity";
    await pass(15);
    PATCHED.add("electricity"); // works after all
    await pass(60);
    assert.deepEqual(sent, []);
  });

  it("says nothing without a grid source", async () => {
    page.prefs = { energy_sources: [{ type: "gas", stat_energy_from: "sensor.gas" }] };
    watchActive();
    await pass(60);
    assert.deepEqual(sent, []);
  });

  it("reports once when an extended tab stays without our cards, also after the Now tab", async () => {
    page.path = "/energy/now";
    page.prefs = null;
    watchActive();
    await pass(60);
    page.path = "/energy/electricity";
    await pass(20); // the settings cannot be read yet
    assert.deepEqual(sent, []);
    page.prefs = PREFS;
    await pass(60);
    assert.deepEqual(sent, ["not_active"]);
  });
});
