import { energySources } from "./energy-prefs.js";
import { MODULE_VERSION } from "./options.js";

/* ------------------------------------------------------------------------ *
 * Health reports
 *
 * The integration shows a repair issue when the module cannot extend the
 * Energy dashboard (usually after a Home Assistant update changed the
 * frontend internals), and removes it again once it works.
 * ------------------------------------------------------------------------ */

const REPORTED = new Set();
export const PATCHED = new Set();

export function report(hass, status, view, error) {
  if (!hass?.callWS || REPORTED.has(status)) return;
  // One tab that works must not clear the issue of another tab that failed.
  if (status === "ok" && REPORTED.has("failed")) return;
  REPORTED.add(status);
  hass
    .callWS({
      type: "energy_price_graph/report",
      status,
      ...(view && { view }),
      ...(error && { error: String(error?.message || error).slice(0, 500) }),
      ...(MODULE_VERSION && { version: MODULE_VERSION }),
    })
    .catch(() => {}); // integration not loaded or older: ignore
}

/** The tabs that get our cards; "" is the single view of older versions. */
const TABS = ["", "overview", "electricity", "gas", "water"];

/** Cards of Home Assistant on those tabs: one of them shows a tab is built. */
const BUILT_IN_CARDS = [
  "hui-energy-usage-graph-card",
  "hui-energy-sources-table-card",
  "hui-energy-gas-graph-card",
  "hui-energy-water-graph-card",
  "hui-energy-resource-graph-card",
];

const CHECK_EVERY = 5000;
const CHECKS = 4;

/** Whether a tab of the Energy dashboard that should have our cards is shown. */
export function onExtendedTab() {
  const [, panel, tab = ""] = location.pathname.split("/");
  return (
    panel === "energy" &&
    TABS.includes(tab) &&
    !document.hidden &&
    BUILT_IN_CARDS.some((tag) => customElements.get(tag))
  );
}

/**
 * When a tab that should have our cards stays open but none of the strategies
 * could be patched, the frontend internals have changed. Other tabs (Now, the
 * setup) never load those strategies, so they say nothing. Only report this
 * when the energy settings have a grid source.
 */
export function watchActive() {
  let seen = 0;
  const timer = setInterval(async () => {
    if (PATCHED.size) {
      clearInterval(timer);
      return;
    }
    seen = onExtendedTab() ? seen + 1 : 0;
    if (seen < CHECKS) return;
    seen = 0;
    const hass = document.querySelector("home-assistant")?.hass;
    if (!hass?.callWS) return;
    let prefs;
    try {
      prefs = await hass.callWS({ type: "energy/get_prefs" });
    } catch (e) {
      return; // no connection or no energy settings yet: try again later
    }
    if (PATCHED.size) return;
    clearInterval(timer);
    if (!energySources(prefs).some((s) => s.kind === "grid")) return;
    report(hass, "not_active", null, "Energy dashboard strategies not found");
  }, CHECK_EVERY);
}
