import { forecastFor, forecastScale } from "./forecast.js";
import { DAY, NOW_KEY, TAG } from "../constants.js";
import { cardConfig, lang, localMidnight } from "../helpers.js";

/* ------------------------------------------------------------------------ *
 * Current price chips
 *
 * Small chips in the card header (like the kWh total on the energy usage
 * graph) with the current import and export price.
 * ------------------------------------------------------------------------ */

export function formatPrice(hass, stateObj) {
  const value = Number(stateObj?.state);
  if (!stateObj || !Number.isFinite(value)) return "—";
  const locale = lang(hass);
  const text = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(value);
  let unit = stateObj.attributes?.unit_of_measurement || "";
  const m = unit.match(/^([A-Z]{3})\/(.+)$/);
  if (m) {
    try {
      const symbol = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: m[1],
        currencyDisplay: "narrowSymbol",
      })
        .formatToParts(0)
        .find((p) => p.type === "currency")?.value;
      if (symbol) unit = `${symbol}/${m[2]}`;
    } catch (e) {
      /* keep unit as is */
    }
  }
  return `${text} ${unit}`.trim();
}

const CHIP_STYLE =
  "display:inline-flex;align-items:center;gap:6px;white-space:nowrap;" +
  "font-size:var(--ha-font-size-m,14px);font-weight:var(--ha-font-weight-medium,500);" +
  "line-height:20px;letter-spacing:normal;color:var(--primary-text-color);" +
  "padding:var(--ha-space-1,4px) var(--ha-space-2,8px);" +
  "border-radius:var(--ha-border-radius-md,8px);border:1px solid var(--divider-color);";

const LEVEL_COLORS = {
  good: "var(--success-color, #43a047)",
  mid: "var(--warning-color, #ffa600)",
  bad: "var(--error-color, #db4437)",
};

export function decorateHeader(card) {
  try {
    const items = cardConfig(card)?.[NOW_KEY];
    if (!Array.isArray(items) || !items.length) return;
    const header = card.shadowRoot?.querySelector(".card-header");
    if (!header) return;

    let box = header.querySelector(".epg-now");
    if (!box) {
      box = document.createElement("span");
      box.className = "epg-now";
      box.style.cssText =
        "display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;" +
        "gap:8px;margin-inline-start:auto;margin-inline-end:8px;";
      const link = header.querySelector("a");
      header.insertBefore(box, link && link.parentNode === header ? link : null);
    }

    const hass = card.hass;
    items.forEach((item, i) => {
      let chip = box.children[i];
      if (!chip) {
        chip = document.createElement("span");
        chip.style.cssText = CHIP_STYLE;
        const dot = document.createElement("span");
        dot.style.cssText =
          "width:8px;height:8px;border-radius:50%;flex:none;display:inline-block;";
        const text = document.createElement("span");
        chip.append(dot, text);
        box.append(chip);
      }
      const [dot, text] = chip.children;
      dot.style.background = item.color || "var(--primary-color)";
      const stateObj = hass?.states?.[item.entity];
      const value = formatPrice(hass, stateObj);
      if (text.textContent !== value) text.textContent = value;
      let title = item.tooltip || item.name || "";
      const current = Number(stateObj?.state);
      const stats = item.colored ? todayStats(card, hass, item, current) : null;
      const level = stats ? levelFor(current, stats, item.better, item.threshold ?? 0.1) : null;
      if (level) {
        const color = LEVEL_COLORS[level];
        chip.style.borderColor = color;
        chip.style.background = `color-mix(in srgb, ${color} 14%, transparent)`;
        title += ` — ${item.todayAvgLabel || "average today"}: ${formatPrice(hass, { ...stateObj, state: stats.avg })}`;
      } else {
        chip.style.borderColor = "var(--divider-color)";
        chip.style.background = "";
      }
      chip.title = title;
      chip.setAttribute("aria-label", `${title} ${value}`);
    });
    while (box.children.length > items.length) box.lastElementChild.remove();
  } catch (e) {
    console.warn(TAG, "could not show current price", e);
  }
}

/**
 * How favourable the current price is compared with today: "good", "mid" or
 * "bad". The difference with the average is measured against the average
 * itself or, when prices are close to zero (where a relative difference
 * explodes), against half of today's price range, whichever is larger.
 */
export function levelFor(current, stats, better, threshold) {
  if (!stats || !Number.isFinite(current) || !Number.isFinite(stats.avg)) return null;
  const halfRange =
    Number.isFinite(stats.min) && Number.isFinite(stats.max) ? (stats.max - stats.min) / 2 : 0;
  const scale = Math.max(Math.abs(stats.avg), halfRange);
  if (!(scale > 0)) return null;
  let rel = (current - stats.avg) / scale;
  if (better !== "high") rel = -rel; // positive = favourable
  if (rel >= threshold) return "good";
  if (rel <= -threshold) return "bad";
  return "mid";
}

function statsOf(values) {
  if (!values.length) return null;
  return {
    avg: values.reduce((a, b) => a + b, 0) / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

// Today's prices per sensor from the recorder (used without a forecast):
// entity -> { day, stats, at, pending }. Refreshed every 15 minutes.
const TODAY_STATS = new Map();

/**
 * Today's average, lowest and highest price. With a forecast the whole day
 * is known (past and upcoming prices), otherwise the recorded prices since
 * midnight are used.
 */
function todayStats(card, hass, item, current) {
  if (!Number.isFinite(current)) return null;
  const start = localMidnight();
  if (item.forecast) {
    const points = forecastFor(hass, item.forecast, () => decorateHeader(card));
    const today = points.filter(([t]) => t >= start && t < start + DAY);
    if (today.length) {
      const factor = forecastScale(today, current);
      return statsOf(today.map(([, v]) => v * factor));
    }
  }
  const cached = TODAY_STATS.get(item.entity);
  const fresh = cached && cached.day === start && cached.at && Date.now() - cached.at < 15 * 60000;
  if (!fresh && !cached?.pending && hass?.callWS) {
    TODAY_STATS.set(item.entity, { ...(cached || {}), pending: true });
    hass
      .callWS({
        type: "recorder/statistics_during_period",
        start_time: new Date(start).toISOString(),
        statistic_ids: [item.entity],
        period: "hour",
        types: ["mean"],
      })
      .then((res) => {
        const vals = (res?.[item.entity] || []).map((r) => r.mean).filter((v) => typeof v === "number");
        TODAY_STATS.set(item.entity, { day: start, stats: statsOf(vals), at: Date.now(), pending: false });
        decorateHeader(card);
      })
      .catch(() => TODAY_STATS.set(item.entity, { day: start, stats: null, at: Date.now(), pending: false }));
  }
  return cached?.day === start ? cached.stats : null;
}
