# ⚡ Energy Price Graph for Home Assistant

[![HACS Default](https://img.shields.io/badge/HACS-Default-41BDF5.svg)](https://hacs.xyz/)
[![Release](https://img.shields.io/github/v/release/Gtolsma/HA-Energy-Price-Graph)](https://github.com/Gtolsma/HA-Energy-Price-Graph/releases)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-2025.8%2B-18BCF2.svg)](https://www.home-assistant.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Show your **dynamic electricity and gas prices** directly in the **built-in Energy dashboard** of Home Assistant, right below the energy usage graph — including the **upcoming prices** as a dashed line. 📈

![Electricity price graph on the Energy dashboard: import and export price with upcoming prices dashed, the current time, the average price, the cheapest and most expensive hours, the cheapest and most expensive block of consecutive hours and negative prices highlighted, and coloured current price chips in the header](https://raw.githubusercontent.com/Gtolsma/HA-Energy-Price-Graph/main/docs/images/price-graph.png)

> 💡 Home Assistant has no official way to add cards to the built-in Energy dashboard. This integration fills that gap until the feature exists in Home Assistant itself.

## ✨ Features

- 📊 **Import and export price** as two lines in one graph, in the grid import / export colours of the Energy dashboard
- 🔮 **Upcoming prices as a dashed line**: from the price sensor itself, a forecast sensor you choose, or the action of Nord Pool, Tibber, EnergyZero and easyEnergy
- 🚦 **Current price chips** in the card header, coloured green / orange / red compared to today's average
- 📍 **Markers in the graph**: the current time, the average price, the cheapest and the most expensive hours of the day, the cheapest and the most expensive block of consecutive hours and negative prices
- ⏰ **Cheap and expensive hours**: a card with today's prices as a strip of 24 hours with the cheapest and most expensive hours and blocks, plus sensors to use in automations
- 💶 **Average price card**: what you actually paid / received per kWh next to the market average, in one sentence and in figures, the result as an amount and your timing
- 🔥 **Gas price graph** on the Gas tab and, optionally, the Summary tab
- 💧 **Water costs card** on the Water tab: consumption, price and costs compared with the previous period
- 🧮 **Sensors** with your average prices and the result compared with the market, for today and this month
- 🧩 **All cards also on your own dashboards**, from the *Add card* dialog
- 📅 Follows the Energy dashboard **date picker** (today, yesterday, last week, …), including **Compare data**: the prices of the previous period or last year as a faded line
- 🔌 Uses the price sensors you already configured in the **Energy settings** — no extra setup needed
- ⚙️ Configurable from the UI: resolution, line style, tabs, markers, min/max, title, sensor overrides, with a check of what the integration found
- 🛠️ A repair message when a Home Assistant update breaks the graph or no price sensor is set, and diagnostics for bug reports
- 🌍 Translated into English, Dutch, German, Swedish, Danish and Norwegian

## 🖼️ Screenshots

### 📈 Electricity price

The screenshot above shows a sunny Sunday at 13:10, with made-up prices:

| In the graph | Meaning |
|---|---|
| Solid line | Prices recorded so far today |
| Dashed line ┄ | Upcoming prices (forecast) for the rest of the day; select tomorrow in the date picker to see tomorrow's prices once they are known |
| Grey dashed vertical line | The current time |
| Dotted horizontal line | Average import price of the day, including upcoming prices |
| 🟩 Green band | The cheapest hours of the day (here 3) |
| 🟧 Orange band | The most expensive hours of the day (here 3) |
| Thick green / orange line along the top | The cheapest and the most expensive block of consecutive hours (here 2) |
| 🟥 Red area + zero line | Negative import prices |
| Faded line | Prices of the compare period, when *Compare data* is on in the date picker |
| Chips in the header | Current import and export price: 🟢 favourable, 🟠 around average, 🔴 unfavourable compared to today's average |

### 🔥 Gas price

On the Gas tab the gas price gets its own graph below the gas consumption graph. With a dynamic gas contract the price changes once a day; tomorrow's price is shown dashed as soon as it is known.

![Gas price graph for seven days, with tomorrow's price dashed, the current time and the average price of those days](https://raw.githubusercontent.com/Gtolsma/HA-Energy-Price-Graph/main/docs/images/gas-price.png)

### ⏰ Cheap and expensive hours

On the Electricity tab, above *Average price*, a card shows the prices of the day as a strip of 24 hours: the cheapest hours green, the most expensive hours orange, hours that have passed faded and a line at the current time. Below the strip are the cheapest and the most expensive block of consecutive hours. The average price of each run of hours is listed next to its time range. **Hover over an hour** (or tap it) to see its price. As soon as tomorrow's prices are known, tomorrow's hours are listed below. The card follows the **date picker**: select yesterday or an earlier day and it shows that day's hours, calculated from the recorded prices. The card appears when *Highlight the cheapest / most expensive hours per day* or the block of consecutive hours is set in the options; the same hours are available as [sensors](#-sensors) for automations.

<img src="https://raw.githubusercontent.com/Gtolsma/HA-Energy-Price-Graph/main/docs/images/hours-card.png" alt="Card with today's prices as a strip of 24 hours: the cheapest hours (13:00 – 16:00) green, the most expensive hours (18:00 – 21:00) orange, a line at the current time, the cheapest and most expensive block of two hours below the strip, and tomorrow's hours at the bottom" width="460">

### 💧 Water costs

On the Water tab, below the water consumption graph, a card shows the **consumption, price and costs** of the selected period next to the period before it, with the change as a percentage and an amount, a sentence that sums it up and bars for both periods. Below that are the costs **per day** and, for the current month, what the month is **expected to cost** at the pace so far. A month that is not over yet is compared with the same days of the previous month, so the figures are fair. The card follows the **date picker**.

The costs come from the water source in your Energy settings. A fixed price per m³ (or ft³) or a price sensor set there is used; without a price the card says so and only the consumption is shown.

<img src="https://raw.githubusercontent.com/Gtolsma/HA-Energy-Price-Graph/main/docs/images/water-costs.png" alt="Water costs card: a sentence that sums it up, consumption, price and costs of October next to September with bars for both, and the costs per day and the expected costs for the month" width="460">

### 💶 Average price

On the Electricity tab, below *Energy distribution*, a card compares what you actually paid for import and received for export per kWh with the average market price for the selected period. It opens with one sentence that says how you did, and also shows the **result** compared with the market as an amount and your **timing**: the share of your import in the cheapest and the most expensive hours, as a bar. The **i** button in the corner explains each figure.

<img src="https://raw.githubusercontent.com/Gtolsma/HA-Energy-Price-Graph/main/docs/images/average-price.png" alt="Average price card: a sentence that says how you did, your average import and export price next to the market average, the result versus the market and your timing as a bar" width="460">

With solar panels the export result is usually negative, as in this example: you export mostly around midday, when prices are low.

## 📋 Requirements

- 🏠 Home Assistant **2025.8** or newer (tested on **2026.10.2**)
- 💰 A price sensor configured in **Settings → Dashboards → Energy → Electricity grid**:
  - *Costs*: "Use an entity with current price"
  - *Compensation* (optional): "Use an entity with current price"
- 🔥 For the gas graph: a gas price sensor configured in the gas section of the Energy settings
- 📚 The price sensor needs long-term statistics (`state_class: measurement`). Most price integrations provide this already.

## 📦 Installation

### Marketplace (Home Assistant 2026.11 and newer)

1. Go to **Settings → Marketplace**, search for **Energy Price Graph** and download it
2. Restart Home Assistant

### HACS (Home Assistant 2026.10 and older)

1. Open HACS and search for **Energy Price Graph**, or use the button below

   [![Open your Home Assistant instance and open this repository in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Gtolsma&repository=HA-Energy-Price-Graph&category=integration)

2. Download **Energy Price Graph** and restart Home Assistant

### Then, for both

1. Add the integration with the button below, or via **Settings → Devices & services → Add integration → Energy Price Graph**

   [![Open your Home Assistant instance and start setting up Energy Price Graph](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=energy_price_graph)

2. Refresh your browser once

### Manual

1. Copy `custom_components/energy_price_graph` to `/config/custom_components/energy_price_graph`
2. Restart Home Assistant and add the integration as described under *Then, for both*
3. Refresh your browser once

## ⚙️ Options

Go to **Settings → Devices & services → Energy Price Graph → Configure**. The options open as a menu with a page per subject: *Price graph*, *Markers in the graph*, *Current price*, *Average price*, *Gas*, *Water*, *Forecast* and *Advanced*. The last entry, *Check what was found*, shows which price sensors the integration found in your Energy settings, whether the cheapest hours and the upcoming prices are known and whether the graph is active in your browser. Start there when something is missing.

<img src="https://raw.githubusercontent.com/Gtolsma/HA-Energy-Price-Graph/main/docs/images/options.png" alt="Options menu of Energy Price Graph with a page per subject and, at the end, Check what was found" width="560">

### 📊 Price graph

| Option | Default | Description |
|---|---|---|
| Resolution | Auto (fine) | `Auto (fine)` shows every price step for periods up to a week: it uses 5-minute statistics, so quarter-hour prices change exactly at :00, :15, :30 and :45. Longer or older periods use hourly or daily averages. 5-minute statistics are kept as long as your recorder keeps history (`purge_keep_days`, default 10 days); without them the graph falls back to hourly averages. `Auto` uses hourly averages for a day. |
| Line style | Straight | `Straight` connects the points directly. `Stepped` shows the exact price per period (a price holds for the whole quarter or hour). `Smooth` draws a rounded curve like the standard statistics graph. |
| Show the price graph on tabs | Electricity, Summary | Energy dashboard tabs where the electricity price graph is added. The Summary tab only exists when you track more than one energy type or have a grid power sensor. |
| Show export price | On | Adds a second line when the export price is a different sensor than the import price. |
| Show min/max per period | Off | Also draws the lowest and highest price within each period. |
| Show the compare period | On | When *Compare data* is on in the Energy date picker, also draws the prices of the previous period (or the same period last year) as a faded line, shifted onto the selected period. |

### 📍 Markers in the graph

<img src="https://raw.githubusercontent.com/Gtolsma/HA-Energy-Price-Graph/main/docs/images/options-markers.png" alt="Options page Markers in the graph: switches for the lines at the current time and the average price, sliders for the cheapest hours, the most expensive hours and the block of consecutive hours, and switches for the hours card and negative prices" width="560">

| Option | Default | Description |
|---|---|---|
| Show a line at the current time | On | Vertical dashed line at the current time when the selected period includes now. |
| Show the average price as a line | Off | Horizontal dotted line at the average import price of the period shown, including upcoming prices. |
| Highlight the cheapest hours per day | 0 (off) | Shades the N cheapest hours of each day green, for example to plan the washing machine or charging. Only days of which at least 20 hours of prices are known are marked, so with a forecast also today and tomorrow. Only at a resolution of an hour or finer. |
| Highlight the most expensive hours per day | 0 (off) | Shades the N most expensive hours of each day orange, for example to avoid using much power or to discharge a home battery. Same rules as the cheapest hours; an hour is never marked as both. |
| Cheapest and most expensive block of consecutive hours | 0 (off) | Looks for the cheapest and the most expensive run of N hours in a row, for example for a washing machine or dishwasher. Both are drawn in the graph as a thick line along the top with their name, and listed on the hours card. The cheapest one is also the *Cheapest block start* [sensor](#-sensors). |
| Show the cheap and expensive hours card | On | Card above *Average price* on the Electricity tab with today's prices as a strip of 24 hours and the cheapest and most expensive hours and blocks. Only shown when the number of cheapest hours, the number of most expensive hours or the block is set. |
| Highlight negative prices | On | Shades the area below zero and draws a zero line when the price is negative. |

### 🚦 Current price

| Option | Default | Description |
|---|---|---|
| Show current price | On | Small chips in the card header with the current price. |
| Colour the current price | On | 🟢 Green when the current price is favourable compared to today's average price (low for import and gas, high for export), 🟠 orange around the average, 🔴 red when unfavourable. With a forecast the average covers the whole day, including the upcoming prices; otherwise the prices recorded so far today are used (so there is no colour in the first hour after midnight). |
| Margin around the average | 10 % | How far the price may differ from today's average and still count as average (orange). The difference is measured against the average price or, when prices are close to zero, against half of today's price range, so a price of 1 ct on a day that averages 0.5 ct is not shown as "twice as expensive". |

### 💶 Average price

| Option | Default | Description |
|---|---|---|
| Show average price | On | Card below *Energy distribution* on the Electricity tab. **You**: what you actually paid (import) or received (export) per kWh in the selected period, calculated as cost ÷ energy from the Energy dashboard statistics. **Market**: the plain average of the price sensor over the same period plus the surcharge below (or your fixed price, if you use one). Only periods in which both energy and cost were recorded are counted; hours with a negative price count as negative cost. The percentage shows how you did compared to the market (green is better). |
| Show result as an amount | On | Shows how much better (+) or worse (−) you did than the market average, in your currency: for import (market price − your price) × kWh bought, for export (your price − market price) × kWh sold, and the total. With solar panels the export part is usually negative, because you export mostly around midday when prices are low. |
| Show timing | On | Share of your import in the cheapest and the most expensive quarter of the hours of each day, for periods up to 35 days. With evenly spread use both are about 25 %; a higher first number means you shifted your use to cheap hours. |
| Surcharge on market import / export price | 0 | Added per kWh to the average of the price sensor, for example energy tax and your supplier's markup, when your cost statistics include them but the price sensor only has the bare market price. Can be negative. |

### 🔥 Gas

| Option | Default | Description |
|---|---|---|
| Show gas price | On | Gas price graph, using the gas price sensor from your Energy settings. |
| Show the gas price graph on tabs | Gas | On the Gas tab it is placed below the gas consumption graph; on the Summary tab below the electricity price graph. |
| Highlight the cheapest hours per day | 0 | Shades the N cheapest hours of each day green in the gas price graph (0 = off). Separate from the electricity setting, because a gas price is often the same all day. |
| Highlight the most expensive hours per day | 0 | Shades the N most expensive hours of each day orange in the gas price graph (0 = off). |

### 💧 Water

| Option | Default | Description |
|---|---|---|
| Show water costs | On | Card on the Water tab with consumption, price and costs. The price comes from the water source in your Energy settings. |

### 🔮 Forecast (upcoming prices)

Upcoming prices are drawn as a **dashed line** from now on; select tomorrow in the date picker to see tomorrow.

| Option | Default | Description |
|---|---|---|
| Use the price sensor itself | On | When no forecast sensor is chosen, upcoming prices are read from the price sensor itself (attributes or integration action). |
| Forecast for import / export / gas price | – | A separate sensor with the upcoming prices. Leave empty to use the price sensor itself or for no forecast line. |
| Attribute with the upcoming prices | – | Only read this attribute, for example `raw_tomorrow` or `prices`. Leave empty to search all attributes. |
| Field with the price | – | Name of the field with the price in each item, for example `value` or `price_incl_vat`. Leave empty to detect it. |

Supported sources:

- 🧾 **Sensor attributes** in formats such as Nord Pool (`raw_today` / `raw_tomorrow`), ENTSO-e (`prices`), Zonneplan (`forecast`) and Frank Energie (`prices`)
- 🎬 **Integration actions** for **Nord Pool, Tibber, EnergyZero and easyEnergy** in Home Assistant, which offer the prices through an action instead of attributes (cached for 15 minutes)
- 📏 Values in cents, per MWh or smaller units are scaled automatically to the unit of your price sensor

If the prices are not found, set the *attribute* and/or the *field* with the price.

### 🧰 Advanced

Card title, sensors to use instead of the ones in your Energy settings (import, export, gas) and the legend names of the import and export lines.

## 🧮 Sensors

The integration adds a service device *Energy Price Graph* with these sensors.

### Average prices

Updated every 15 minutes from the same statistics as the average price card:

| Sensor | Description |
|---|---|
| Average import price paid today / this month | What you paid per kWh (cost ÷ energy) |
| Average market import price today / this month | Average of the import price sensor, plus the surcharge |
| Average export price received today / this month | What you received per kWh |
| Average market export price today / this month | Average of the export price sensor, plus the surcharge |
| Result vs market today / this month | How much better (+) or worse (−) you did than the market average, in your currency |

The export sensors are only created with export in your Energy settings. Their history is kept in the long-term statistics.

### Cheap and expensive hours

The same hours as the green and orange bands in the graph. They need the upcoming prices of the day (see [Forecast](#-forecast-upcoming-prices)); hours that have already passed are taken from the recorded prices when your price sensor only lists the upcoming ones. The sensors of the cheapest hours only exist while *Highlight the cheapest hours per day* is above 0, and likewise for the most expensive hours and the block.

| Sensor | Description |
|---|---|
| Cheapest hours now | **On** during the cheapest hours of the day. Attributes: `today`, `tomorrow` (start of each hour) and `periods` (start and end of each run of hours) |
| Most expensive hours now | **On** during the most expensive hours of the day, with the same attributes |
| Next cheapest hours | When the next run of cheapest hours starts; *unknown* until tomorrow's prices are known |
| Next most expensive hours | When the next run of most expensive hours starts |
| Cheapest block start | Start of the cheapest run of N hours in a row that is still to come (N is *Cheapest block of consecutive hours* in the options). Attributes: `end`, `hours` and `average_price` |

For example, to switch on the boiler during the cheapest hours:

```yaml
automation:
  - alias: Boiler during the cheapest hours
    triggers:
      - trigger: state
        entity_id: binary_sensor.energy_price_graph_cheapest_hours_now
        to: ["on", "off"]
    actions:
      - action: "switch.turn_{{ trigger.to_state.state }}"
        target:
          entity_id: switch.boiler
```

## 🧩 Cards on your own dashboards

Everything on the Energy dashboard is also available as a card for your own dashboards. Pick them in **Add card** (search for *Energy Price Graph*) and set them in the visual editor, or add them in YAML. They use the same options and price sensors as on the Energy dashboard.

| Card | YAML | Options |
|---|---|---|
| 📈 Price graph | `type: custom:energy-price-graph-card` | `kind: electricity` (default) or `gas`, `title`, `collection_key` |
| 💶 Average price | `type: custom:energy-price-average-card` | `title`, `collection_key` |
| ⏰ Cheap and expensive hours | `type: custom:energy-price-hours-card` | `title`, `collection_key` |
| 💧 Water costs | `type: custom:energy-price-water-card` | `title`, `collection_key` |

The price graph, the average price card, the hours card and the water costs card show the period of the **Energy date picker** card, like the built-in energy cards. Add that card to the same dashboard:

```yaml
type: sections
sections:
  - cards:
      - type: energy-date-selection
      - type: custom:energy-price-graph-card
      - type: custom:energy-price-graph-card
        kind: gas
      - type: custom:energy-price-hours-card
      - type: custom:energy-price-average-card
      - type: custom:energy-price-water-card
```

The hours card shows one day: today when it is in the selected period, otherwise the last day of the period. Without a date picker card it shows today (and tomorrow, once known).

## 🔍 How it works

The Energy dashboard is generated in the frontend by "view strategies". This integration serves a small JavaScript module and registers it with the frontend. The module reads the integration's options over the websocket API each time the Energy dashboard is built. The module extends the output of the Electricity, Gas, Water and Summary strategies with a standard `statistics-graph` card configured with `energy_date_selection: true`, so it stays in sync with the dashboard's date picker, and adds its own average price and hours cards to the Electricity tab. The sensors and the hours card share the cheapest and most expensive hours calculated by the integration, with the same rules as the bands in the graph.

The cards do not appear in the Energy dashboard's **Customize cards** dialog; use the integration options instead, or add them to your own dashboard (see above).

## ⚠️ Limitations

- This relies on **internal frontend code** of Home Assistant, not a public API. A future Home Assistant update may break it. If that happens, the Energy dashboard keeps working normally, just without the price graph, and a repair message appears in **Settings → Repairs**. Please open an issue.
- The water costs card needs a water source in the Energy settings with a cost statistic or a price.

## 🩺 Troubleshooting

- **Settings → Devices & services → Energy Price Graph → Configure → Check what was found** shows at a glance which sensors were found and whether the graph is active.
- **Settings → Repairs** shows a message when the graph could not be added (usually after a Home Assistant update) or when no price sensor is found. The first one disappears by itself once the graph works again.
- **Settings → Devices & services → Energy Price Graph → ⋮ → Download diagnostics** gives a file with the options, the price sensors found in your Energy settings (names, units and attribute names, no history) and the last status of the frontend module. Please attach it to an [issue](https://github.com/Gtolsma/HA-Energy-Price-Graph/issues).
- Open the browser console (F12) and look for lines starting with `[energy-price-graph]`:
  - `active on electricity` / `active on overview` / `active on gas` / `active on water`: the module is loaded on that tab.
  - `no price sensor found, no price graph added`: no price entity is configured in the Energy settings and no override is set.

## 👩‍💻 Development

Python (integration) and JavaScript (frontend module) each have their own tests and linter:

```bash
pip install -r requirements_test.txt ruff
pytest
ruff check . && ruff format --check .

npm ci
npm test       # builds the frontend module, then node --test for its calculations
npm run lint   # ESLint
```

The source of the frontend module is in `frontend/src`, with the texts of the graph and the cards in `frontend/src/translations`. `npm run build` bundles it into `custom_components/energy_price_graph/frontend/energy-price-graph.js`, the one file the integration serves. Do not edit that file by hand, and commit it together with the source.

The same checks run on GitHub for every push, together with hassfest and the HACS validation.

The screenshots in `docs/images` are rendered with sample prices in the look of the Home Assistant dark theme.

## 📝 Changelog

See the [CHANGELOG](CHANGELOG.md) for what changed in each version.

## 📄 License

[MIT](LICENSE)
