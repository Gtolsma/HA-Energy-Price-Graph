/* Texts of the graph and the cards, one file per language in translations/. */

import { lang } from "./helpers.js";
import { OPT } from "./options.js";
import da from "./translations/da.json";
import de from "./translations/de.json";
import en from "./translations/en.json";
import nb from "./translations/nb.json";
import nl from "./translations/nl.json";
import sv from "./translations/sv.json";

export const LABELS = { en, nl, de, sv, da, nb };

export function labels(hass) {
  const code = lang(hass).split("-")[0];
  // Norwegian: Nynorsk ("nn") and the generic code ("no") use the Bokmål labels.
  const l = LABELS[code === "nn" || code === "no" ? "nb" : code] || LABELS.en;
  return {
    ...l,
    title: OPT.title || l.title,
    imp: OPT.importName || l.imp,
    exp: OPT.exportName || l.exp,
  };
}
