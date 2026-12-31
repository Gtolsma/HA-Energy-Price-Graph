/* Small helpers. */

export function lang(hass) {
  return hass?.locale?.language || hass?.language || "en";
}

/**
 * Property of the energy data collection on the connection. Without a key
 * the Energy date picker card on an ordinary dashboard uses a collection
 * named after the dashboard ("_energy_<url path>"), or "_energy" when the
 * page has no URL path.
 */
export function collectionProp(key, panelUrl) {
  if (key) return `_${key}`;
  return panelUrl ? `_energy_${panelUrl}` : "_energy";
}

/** The energy data collection a card follows, if it exists yet. */
export function collectionOf(hass, key) {
  const conn = hass?.connection;
  if (!conn) return undefined;
  return conn[collectionProp(key, hass.panelUrl)] || (key ? undefined : conn[collectionProp()]);
}

export function esc(text) {
  return String(text ?? "").replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

export function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Statistic row start (ms number, ISO string or Date) as a timestamp. */
export function toMs(value) {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : NaN;
}

/** Local midnight of the day of a timestamp (default: today). */
export function localMidnight(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Same colours as grid import / export on the Energy dashboard. */
function themeColor(varName, fallback) {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    if (/^#[0-9a-f]{3,8}$/i.test(v)) return v;
  } catch (e) { /* ignore */ }
  return fallback;
}

export function colors() {
  return {
    import: themeColor("--energy-grid-consumption-color", "#488fc2"),
    export: themeColor("--energy-grid-return-color", "#8353d1"),
    gas: themeColor("--energy-gas-color", "#8e021b"),
    good: themeColor("--success-color", "#43a047"),
    warn: themeColor("--warning-color", "#ffa600"),
    bad: themeColor("--error-color", "#db4437"),
    muted: themeColor("--secondary-text-color", "#727272"),
  };
}

export function cardConfig(card) {
  return card?._config ?? card?.parentElement?.config ?? card?.config;
}

export function currencySymbol(hass) {
  const code = hass?.config?.currency;
  if (!code) return "";
  try {
    return (
      new Intl.NumberFormat(lang(hass), { style: "currency", currency: code, currencyDisplay: "narrowSymbol" })
        .formatToParts(0)
        .find((p) => p.type === "currency")?.value || code
    );
  } catch (e) {
    return code;
  }
}
