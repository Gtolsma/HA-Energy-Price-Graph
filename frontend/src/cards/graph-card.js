import { editorForm, gasCard, priceCard, standaloneConfig } from "../card-configs.js";
import { TAG } from "../constants.js";
import { collectionOf } from "../helpers.js";
import { labels } from "../labels.js";

/* ------------------------------------------------------------------------ *
 * Price graph card for other dashboards
 *
 * Builds the same statistics-graph card as on the Energy dashboard (with the
 * current price, upcoming prices and markers) and follows the Energy date
 * picker card of the dashboard it is on.
 * ------------------------------------------------------------------------ */

export class EnergyPriceGraphCard extends (globalThis.HTMLElement ?? class {}) {
  setConfig(config) {
    this._config = config || {};
    this._card = null;
    this._build();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._card) this._card.hass = hass;
    else this._build();
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 5;
  }

  getGridOptions() {
    return { columns: "full", min_columns: 6, rows: "auto" };
  }

  static getStubConfig() {
    return { kind: "electricity" };
  }

  static getConfigForm() {
    return editorForm(true);
  }

  disconnectedCallback() {
    clearTimeout(this._hint);
  }

  async _build() {
    if (!this._hass || !this._config || this._building) return;
    this._building = true;
    const config = this._config;
    try {
      const gas = config.kind === "gas";
      const cfg = await standaloneConfig(
        this._hass,
        (found, key, L) => {
          if (gas) return found.gas ? gasCard(found.gas, key, L) : null;
          return found.imp || found.exp ? priceCard(found, key, L) : null;
        },
        null
      ).catch(() => null);
      if (config !== this._config) return; // changed meanwhile
      const L = labels(this._hass);
      if (!cfg || !cfg.type) {
        this._message(`Energy Price Graph: ${gas ? L.noGasSensor : L.noPriceSensor}`);
        return;
      }
      if (config.collection_key) cfg.collection_key = config.collection_key;
      if (config.title !== undefined) cfg.title = config.title;
      const helpers = await window.loadCardHelpers();
      const card = helpers.createCardElement(cfg);
      card.hass = this._hass;
      this.replaceChildren(card);
      this._card = card;
      // Hint when the dashboard has no Energy date picker card.
      clearTimeout(this._hint);
      this._hint = setTimeout(() => {
        if (!collectionOf(this._hass, cfg.collection_key)) {
          const p = document.createElement("div");
          p.style.cssText = "padding:8px 16px;color:var(--secondary-text-color);font-size:12px";
          p.textContent = L.needPicker;
          this.append(p);
        }
      }, 5000);
    } catch (e) {
      console.warn(TAG, "could not build the price graph card", e);
    } finally {
      this._building = false;
    }
  }

  _message(text) {
    const card = document.createElement("ha-card");
    card.style.cssText = "display:block;padding:16px;color:var(--secondary-text-color)";
    card.textContent = text;
    this.replaceChildren(card);
  }
}
