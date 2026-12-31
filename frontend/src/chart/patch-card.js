/* Extending the statistics-graph card for our price graphs. */

import { handleCompare, stopCompare } from "./compare.js";
import { decorateHeader } from "./current-price.js";
import { handleFuture } from "./future.js";
import { applyFinePeriod, FINE_STATE, handleFinePeriod, patchFetch } from "./period.js";
import { MARK, TAG } from "../constants.js";

/** Whether a prototype chain already has a hass property (a Lit property). */
function hasHassAccessor(proto) {
  for (let p = proto; p && p !== HTMLElement.prototype; p = Object.getPrototypeOf(p)) {
    const d = Object.getOwnPropertyDescriptor(p, "hass");
    if (d && (d.set || d.get)) return true;
  }
  return false;
}

const HASS = Symbol("energyPriceGraphHass");
const HEADER_QUEUED = Symbol("energyPriceGraphHeaderQueued");

function queueHeader(card) {
  if (card[HEADER_QUEUED]) return;
  card[HEADER_QUEUED] = true;
  queueMicrotask(() => {
    card[HEADER_QUEUED] = false;
    decorateHeader(card);
  });
}

export function patchStatisticsCard(cls) {
  const proto = cls?.prototype;
  if (!proto || proto[MARK]) return;
  const fetchPatched = patchFetch(proto);
  // Since Home Assistant 2026.11 the card gets its data from contexts and no
  // longer has a hass property: Lovelace still sets it, but that no longer
  // updates the card, so the current-price chips would stand still. Catch it
  // ourselves to refresh them.
  if (!hasHassAccessor(proto)) {
    Object.defineProperty(proto, "hass", {
      configurable: true,
      get() {
        return this[HASS];
      },
      set(value) {
        this[HASS] = value;
        if (value) queueHeader(this);
      },
    });
  }
  const original = proto.updated;
  proto.updated = function (changed) {
    const result = original?.call(this, changed);
    decorateHeader(this);
    try {
      handleFuture(this);
    } catch (e) {
      console.warn(TAG, "could not show the upcoming prices of a future day", e);
    }
    try {
      handleCompare(this);
    } catch (e) {
      console.warn(TAG, "could not follow the compare setting", e);
    }
    if (!fetchPatched) {
      try {
        handleFinePeriod(this);
        // Lovelace may set the original config again: re-apply our period.
        const state = FINE_STATE.get(this);
        if (state?.period) applyFinePeriod(this, state.period);
      } catch (e) {
        console.warn(TAG, "could not adjust the resolution", e);
      }
    }
    return result;
  };
  const originalDisconnected = proto.disconnectedCallback;
  proto.disconnectedCallback = function () {
    stopCompare(this);
    const state = FINE_STATE.get(this);
    if (state) {
      state.unsub?.();
      FINE_STATE.delete(this);
    }
    return originalDisconnected?.call(this);
  };
  proto[MARK] = true;
}
