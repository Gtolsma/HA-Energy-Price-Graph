/* Keys, names and units shared by the whole module. */

// Marker key on our card config. The statistics-graph card ignores unknown
// keys, so it is safe to carry it along; we use it to recognise our cards.
export const LINE_KEY = "energy_price_graph_line";
// Marker key with the current-price chips to show in the card header.
export const NOW_KEY = "energy_price_graph_now";
// Marker key: pick the resolution from the selected date range ("auto_fine").
export const FINE_KEY = "energy_price_graph_fine";
// Marker key with the forecast series to draw as dashed lines.
export const FORECAST_KEY = "energy_price_graph_forecast";
// Marker key with the extra lines and areas (now, average, cheapest and most
// expensive hours, negative).
export const OVERLAY_KEY = "energy_price_graph_overlays";
// Marker key with the labels of the compare line (Energy date picker →
// compare); present when the option is on.
export const COMPARE_KEY = "energy_price_graph_compare";
export const TAG = "[energy-price-graph]";
export const MARK = "__energyPriceInjected";
export const LINE_STYLES = ["smooth", "straight", "stepped"];
export const FORECAST_PREFIX = "epg-forecast-";
export const OVERLAY_PREFIX = "epg-overlay-";
export const COMPARE_PREFIX = "epg-compare-";
export const HOUR = 3600000;
export const DAY = 86400000;
export const AVG_CARD = "energy-price-average-card";
export const HOURS_CARD = "energy-price-hours-card";
export const GRAPH_CARD = "energy-price-graph-card";
export const WATER_CARD = "energy-price-water-card";
