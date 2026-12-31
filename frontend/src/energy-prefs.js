/* Reading the energy preferences of Home Assistant. */

import { TAG } from "./constants.js";
import { OPT } from "./options.js";

/**
 * The energy sources of the energy preferences as [{ kind, src }], with kind
 * "grid", "gas", "water", ... Home Assistant 2027.1 stores them as "sources"
 * with a resource and a role ("meter", "production", ...) instead of as
 * "energy_sources" with a type; the fields of a source are the same.
 */
export function energySources(prefs) {
  if (!prefs) return [];
  if (!Array.isArray(prefs.sources)) {
    return (prefs.energy_sources || []).map((src) => ({ kind: src?.type, src }));
  }
  return prefs.sources.map((src) => {
    let kind = src?.type;
    if (kind === "meter") kind = src.resource === "electricity" ? "grid" : src.resource;
    return { kind, src };
  });
}

/**
 * Find the price sensors (import + export) in the energy preferences.
 * Supports the sources of Home Assistant 2027.1, the schema before that
 * (entity_energy_price[_export] on the grid source) and the older one
 * (flow_from / flow_to).
 */
export async function findPriceEntities(hass) {
  let imp = OPT.entity;
  let exp = OPT.exportEntity;
  let gas = OPT.gasEntity;
  if (!imp || (!exp && OPT.showExport) || (!gas && OPT.gas)) {
    try {
      const prefs = await hass.callWS({ type: "energy/get_prefs" });
      for (const { kind, src } of energySources(prefs)) {
        if (kind === "gas") gas = gas || src.entity_energy_price || null;
        if (kind !== "grid") continue;
        // current schema
        imp = imp || src.entity_energy_price || null;
        exp = exp || src.entity_energy_price_export || null;
        // older schema
        for (const f of src.flow_from || []) imp = imp || f.entity_energy_price || null;
        for (const f of src.flow_to || []) exp = exp || f.entity_energy_price || null;
      }
    } catch (e) {
      console.warn(TAG, "could not read energy preferences", e);
    }
  }
  if (!OPT.showExport) exp = null;
  return { imp, exp, gas };
}

/** Grid import/export energy and cost statistic ids from the energy prefs. */
export function gridStatIds(prefs, info) {
  const out = { from: [], to: [], fixedImport: null, fixedExport: null };
  const fixed = (key, v) => {
    if (typeof v === "number" && out[key] == null) out[key] = v;
  };
  for (const { kind, src } of energySources(prefs)) {
    if (kind !== "grid") continue;
    fixed("fixedImport", src.number_energy_price);
    fixed("fixedExport", src.number_energy_price_export);
    for (const f of src.flow_from || []) fixed("fixedImport", f.number_energy_price);
    for (const f of src.flow_to || []) fixed("fixedExport", f.number_energy_price);
  }
  const cost = info?.cost_sensors || {};
  for (const { kind, src } of energySources(prefs)) {
    if (kind !== "grid") continue;
    // current schema
    if (src.stat_energy_from) {
      out.from.push({ energy: src.stat_energy_from, cost: src.stat_cost || cost[src.stat_energy_from] });
    }
    if (src.stat_energy_to) {
      out.to.push({ energy: src.stat_energy_to, cost: src.stat_compensation || cost[src.stat_energy_to] });
    }
    // older schema
    for (const f of src.flow_from || []) {
      out.from.push({ energy: f.stat_energy_from, cost: f.stat_cost || cost[f.stat_energy_from] });
    }
    for (const f of src.flow_to || []) {
      out.to.push({ energy: f.stat_energy_to, cost: f.stat_compensation || cost[f.stat_energy_to] });
    }
  }
  return out;
}
