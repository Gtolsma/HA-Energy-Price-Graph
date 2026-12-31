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

/**
 * When the Energy panel is open but none of the strategies could be patched,
 * the frontend internals have changed. Only report this when the energy
 * settings have a grid source, otherwise the panel may just show its setup.
 */
export async function checkActive() {
  if (PATCHED.size || !location.pathname.startsWith("/energy")) return;
  const hass = document.querySelector("home-assistant")?.hass;
  if (!hass?.callWS) return;
  try {
    const prefs = await hass.callWS({ type: "energy/get_prefs" });
    if (!energySources(prefs).some((s) => s.kind === "grid")) return;
  } catch (e) {
    return;
  }
  report(hass, "not_active", null, "Energy dashboard strategies not found");
}
