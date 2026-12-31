# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.9.2b3] - 2026-12-31

### Changed

- Internal: the source of the frontend module is split into files per subject (`frontend/src`) and built into the same single file as before. The texts of the cards are in one file per language, and the integration and the frontend module read the names of the price fields from one list. Nothing changes in how the graph and the cards work.

### Fixed

- Home Assistant 2027.1: the gas price graph on the Gas tab and the water costs card on the Water tab were missing, because these tabs are now built in a new way. Older versions keep working as before.
- The names of the cheapest and most expensive block in the price graph are now above the prices, so the price line no longer runs through them. They stay inside the graph and do not overlap each other, also with a short block or on a phone.
- The explanation of the option *Show the cheap and expensive hours card* said that the three options it depends on are above it, while one of them is below it. It now names them.

## [1.9.2b2] - 2026-12-31

### Added

- The cheapest and the most expensive block of consecutive hours are shown in the price graph, as a thick line along the top with its name, and on the hours card. The option *Cheapest block of consecutive hours* is now *Cheapest and most expensive block of consecutive hours*.
- The hours card shows the prices of the day as a strip of 24 hours, with the cheapest and most expensive hours coloured, the blocks below it and a line at the current time. Hover over (or tap) any hour to see its price.
- The average price card and the water costs card open with one sentence that says how you did (for example *You paid 12% less than the market average*), and show the timing and the comparison with the previous period as bars.
- An **i** button on the average price card and the water costs card explains the figures. It replaces the explanations that only showed when hovering with a mouse, so they can now be read on a phone and with a keyboard.
- Options: a step *Check what was found* that shows the price sensors found in the Energy settings, whether the cheapest hours and the upcoming prices are known and whether the graph is active in the browser.
- A visual editor for the cards on your own dashboards (kind of graph, title and the key of the date picker), instead of YAML only.

### Changed

- The options open as a menu with one page per subject, instead of one long form with collapsed sections. No option was removed or renamed.
- The sensors of a feature that is off are no longer created, instead of being unavailable all the time: the export sensors without export in the Energy settings, the hours sensors while the number of hours is 0 and *Cheapest block start* while the block is 0. They appear (or disappear) by themselves when the Energy settings or the options change.
- The bands of the cheapest and most expensive hours of today and tomorrow in the graph use the hours the integration calculated, so the graph, the hours card and the sensors always mark the same hours.
- The messages of the price graph card on your own dashboard when no price sensor is set are translated.

### Fixed

- Home Assistant 2027.1: the frontend module now also reads the new format of the Energy settings when it looks for the price sensors and the grid and water sources, like the sensors do since 1.9.2b1.
- Days on which the clock changes: on the day in autumn with 25 hours the two hours with the same clock time were treated as one, and runs of hours around the change could be split or joined wrongly. Hours are now kept apart correctly.
- Tibber with more than one home: the upcoming prices of the first home were always used. The home that belongs to the price sensor is used now.
- The market average on the average price card counted a short period (for example the current, unfinished hour) as much as a full one. Periods are now weighted by their length.
- The average price card and the water costs card kept retrying every half second, without end, on a dashboard without an Energy date picker. They now slow down after ten seconds.

## [1.9.2b1] - 2026-12-31

### Fixed

- Home Assistant 2027.1: all sensors were unavailable, and the cheapest and most expensive hours were missing, because the Energy settings are stored in a new format. The integration now reads both the new and the old format.

## [1.9.1] - 2026-12-02

### Fixed

- Selecting tomorrow in the Energy date picker showed *No statistics found* in the electricity and gas price graphs, even when tomorrow's prices were already known. The graph now shows tomorrow's prices as a dashed line, with the average price and the cheapest and most expensive hours of that day.
- The average price line (and the height of the cheapest / most expensive hours bands) of today also counted tomorrow's prices once they were published. Only the prices of the period shown in the graph are used now.

## [1.9.0] - 2026-11-10

### Added

- Compare in the price graphs: when *Compare data* is on in the Energy date picker, the electricity and gas price graphs also show the prices of the previous period (or the same period last year) as a faded line, shifted onto the selected period in the same way as the energy usage graph. The tooltip shows the day (and time) each compare price is from. Option *Show the compare period*, on by default.

## [1.8.1] - 2026-10-29

### Fixed

- Price graph with *Auto (fine)*: after picking a longer period (such as a month) in the date picker, the graph often showed only the last 10 days until a hard refresh of the browser. The card fetched the 5-minute statistics of the previous period and the hourly ones at the same time, and the slower answer won. The resolution is now chosen before the card fetches, and a newer date range always wins.
- Cards added by hand to a dashboard without `collection_key` now find the Energy date picker card of that dashboard (its collection is named after the dashboard).

### Changed

- Prepared for Home Assistant 2026.11: the current-price chips in the graph header keep updating now that the statistics graph card no longer redraws when the states change.
- A warning is logged once when the internal cost sensor data of the energy integration has an unexpected format, instead of silently leaving those costs out.
- README: installation via the Marketplace, which replaces HACS from Home Assistant 2026.11.

## [1.8.0] - 2026-10-20

### Added

- Water costs card on the Water tab, below the water consumption graph (option *Show water costs*, on by default): consumption, price and costs of the selected period next to the previous period, the costs per day and, for the current month, the expected costs. The price comes from the water source in the Energy settings (a fixed price or a price sensor). It can also be added to your own dashboards as `custom:energy-price-water-card`.
- Sensor *Cheapest block start* with the start, end and average price of the cheapest run of N hours in a row, for example for the washing machine or dishwasher (option *Cheapest block of consecutive hours*, off by default).
- Hours card: the average price of each run of hours is shown next to its time range.

### Changed

- Hours card: the price of the hovered hour is shown below the bars, so it no longer covers the time ranges.

## [1.7.3] - 2026-10-19

### Fixed

- After a restart of Home Assistant the hours card said "No prices for today yet" (and the hours sensors were unavailable) for up to 15 minutes, while the price integration was still fetching its upcoming prices. The hours are now calculated as soon as the price sensor has its prices, and looked for again every minute until they are found.
- Price integrations that only list the upcoming prices no longer leave today without hours: the hours that have passed are taken from the recorded prices.

### Changed

- When there are no hours because the price sensor gives no upcoming prices, the hours card now says so (and where to look) instead of "No prices for today yet".

## [1.7.2] - 2026-10-19

### Added

- Hours card: hover over (or tap) a green or orange block to see the price of that hour.
- Hours card: follows the Energy date picker; for a past day the hours are calculated from the recorded prices.
- Gas price graph: own settings *Highlight the cheapest / most expensive hours per day* (off by default). Before, the electricity settings were also applied to the gas graph, where a flat price made the bands meaningless.

## [1.7.1] - 2026-10-19

### Fixed

- The automatic checks failed after a dependency update: they now run on Python 3.14 with the newest Home Assistant test packages. The integration itself is unchanged.

## [1.7.0] - 2026-10-19

### Added

- Cheap and expensive hours card on the Electricity tab, above *Average price*: today's cheapest and most expensive hours as bars, with a line at the current time and tomorrow's hours once they are known (option *Show the cheap and expensive hours card*, on by default; only shown when one of the two hour options is set).
- Sensors for automations: *Cheapest hours now* and *Most expensive hours now* (binary sensors with today's and tomorrow's hours as attributes) and *Next cheapest hours* / *Next most expensive hours* (when the next run starts).
- All cards can be added to your own dashboards, also from the *Add card* dialog: `custom:energy-price-graph-card` (electricity or gas price graph), `custom:energy-price-average-card` and `custom:energy-price-hours-card`. The price graph and average price card follow the Energy date picker card of that dashboard.
- Markers in the price graph: the most expensive hours of each day as an orange band (option *Highlight the most expensive hours per day*, off by default). An hour is never marked as both cheapest and most expensive.
- Swedish, Danish and Norwegian translation of the setup, options, sensors, repair messages and the cards on the Energy dashboard.
- Issue templates for bug reports and feature requests.

### Changed

- README: new screenshots (price graph with upcoming prices and markers, gas price graph, average price card with result and timing, hours card, options), options grouped per section and a clearer layout, and buttons to open the repository in HACS and to start the setup. The sections about the old `www` script and about making releases are removed.

## [1.6.0] - 2026-09-28

### Added

- Markers in the price graph: a dashed line at the current time (on by default), a dotted line at the average price, the cheapest hours of each day as a green band (choose how many, off by default) and negative prices as a red area with a zero line (on by default). They are kept out of the tooltip.
- Upcoming prices for Nord Pool, Tibber, EnergyZero and easyEnergy in Home Assistant core, which offer them through an action instead of sensor attributes. The integration calls the action and caches the result for 15 minutes.
- The price sensor itself is now used for upcoming prices when no forecast sensor is chosen (option *Use the price sensor itself*, on by default), so Nord Pool, ENTSO-e and similar sensors show their forecast without extra setup.
- Forecast options to read only one attribute and to name the field with the price, for sensors whose format is not detected.
- Average price card: *Timing* shows the share of your import in the cheapest and the most expensive quarter of the hours of each day (periods up to 35 days).
- Average price card: optional surcharge per kWh on the market import and export price (for example energy tax and your supplier's markup), for when your costs include them but the price sensor does not.
- Sensors with the average import and export price you paid / received, the average market prices and the result compared with the market, for today and this month.
- The margin for the colour of the current price is now an option (default 10 %).
- The gas price graph can also be shown on the Summary tab.
- A repair message when the price graph cannot be added to the Energy dashboard (for example after a Home Assistant update changed the frontend internals). It disappears by itself once the graph works again.
- A repair message when no price sensor is found in the Energy settings.
- Diagnostics (options, price sensors found, status of the frontend module) to attach to bug reports.
- German translation of the setup and options.
- Tests for the calculations in the frontend module (`npm test`), ESLint and ruff, all run on GitHub for every push.

### Fixed

- Average price card: hours with a negative price were counted as a positive cost, so your average import price, export price and the result compared with the market were wrong on days with negative prices. The sign of the cost is now kept.
- Colour of the current price: on days with prices around zero almost every price was shown as red or green, because the difference was measured relative to an average close to zero. It is now measured against the average or half of today's price range, whichever is larger.
- Upcoming prices: for items with several unknown numbers, any number could be taken as the price. Now a field is only guessed when it is the only other number in the item.
- The log line when no price sensor is found is now described correctly in the README.

### Changed

- The option *Show result in euros* is renamed to *Show result as an amount*; the amount was already shown in the currency of your Home Assistant.
- The stray `download` file in the root of the repository is removed.

## [1.5.3] - 2026-09-24

### Changed

- Average price card: the result compared with the market average is now shown in euros for import and export separately, and the total is labelled *Result vs market* with a + or − sign. Previously only the total was shown as *Saved* or *Paid extra*, which was misleading when most of the difference came from export (for example with solar panels, where you mostly export when prices are low).
- The option *Show savings* is renamed to *Show result in euros*.

## [1.5.2] - 2026-09-24

### Fixed

- Repository clean-up: copies of the integration files had ended up in the root of the repository, which made the automatic hassfest and test checks fail. They have been removed, so the checks pass again for this release.

This is a maintenance release: the integration itself is identical to 1.5.1, so updating is optional.

## [1.5.1] - 2026-09-24

### Fixed

- After an update, open browser tabs kept running the old version until a hard refresh. The integration now registers a small loader that is never cached and always imports the installed version, and an open tab reloads itself once when it notices a newer version.
- Gas tab: the price graph is placed below the gas consumption graph and its totals table, so these stay side by side.

### Changed

- The colour of the current price compares with today's average price instead of the last 24 hours. With a forecast sensor the whole day, including upcoming prices, is used.
- The options form is grouped: Price graph, Current price, Average price, Gas, Forecast and Advanced.

## [1.5.0] - 2026-09-24

### Added

- Resolution *Auto (fine)*, the new default for new installations: 5-minute statistics for periods up to a week, so quarter-hour prices change exactly at :00, :15, :30 and :45; hourly or daily averages for longer periods. Falls back to hourly averages when there are no 5-minute statistics.
- Current price chips are coloured green, orange or red compared to the average of the last 24 hours (option *Colour the current price*).
- Savings compared to the market average in the average price card (option *Show savings*).
- Upcoming prices as a dashed line, from forecast sensors chosen in the new *Forecast* section of the options (import, export and gas). Nord Pool, ENTSO-e, Zonneplan and Frank Energie style attributes are recognised.
- Gas price graph on the Gas tab (option *Show gas price*), with current price chip.

### Changed

- The options form groups the forecast sensors and the overrides (title, sensors, names) in collapsible sections.

## [1.4.1] - 2026-09-23

### Fixed

- Average price card could stay empty until a hard browser refresh when Home Assistant rebuilt the view; it now keeps and recalculates its data.
- Average price card retries loading the market average when the recorder is not ready yet (for example right after a restart).
- Average price is now calculated only over periods in which both energy and cost were recorded, so a sensor added or repaired halfway through a day no longer produces an impossible price.
- Market average for export is also shown when import and export use the same price sensor.

### Changed

- The average price card no longer depends on the price graph being shown on the Electricity tab; it also works without price sensors and then shows a fixed price, if configured, as the market value.

## [1.4.0] - 2026-09-23

### Added

- Average price card below *Energy distribution* on the Electricity tab. Shows, for the selected period, what you actually paid for import and received for export per kWh (cost ÷ energy), next to the average market price, with the difference in percent. Can be turned off with the new *Show average price* option.

## [1.3.0] - 2026-09-23

### Changed

- Option changes no longer need a browser refresh: the frontend module reads the options over the websocket API each time the Energy dashboard is opened. The module URL only changes when the integration is updated.

## [1.2.2] - 2026-09-23

### Fixed

- CI: pin the test dependencies (`pytest-homeassistant-custom-component` and the matching `home-assistant-frontend`) so the tests run reliably. No functional changes to the integration.

## [1.2.1] - 2026-09-23

### Fixed

- CI: install the Home Assistant frontend package for the tests; update GitHub Actions to Node 24 versions.

## [1.2.0] - 2026-09-23

### Added

- Current import and export price as small chips in the header of the price graph (like the kWh total on the energy usage graph). Can be turned off with the new *Show current price* option.

### Changed

- Default line style is now *Straight*. Installations that never changed the line style switch from *Stepped* to *Straight*; pick *Stepped* under Configure to keep it.

## [1.1.0] - 2026-09-23

### Added

- Line style option: *Stepped* (exact price per period, new default), *Straight* or *Smooth*.

### Fixed

- The graph could be missing when the frontend replaces the custom element registry at start-up; the strategies are now hooked more reliably.
- Support for older Home Assistant versions whose Energy views use a flat card layout instead of sections.
- Resolution *Auto* no longer breaks the graph on frontends that do not know the `auto` period.

## [1.0.0] - 2026-09-23

### Added

- Electricity price graph on the built-in Energy dashboard (Electricity and Summary tabs), synced with the Energy date picker.
- Import and export price as separate lines, read automatically from the Energy settings.
- Options flow: resolution, tabs, export line, min/max, title, sensor overrides and line names.
- English, Dutch and German default labels; English and Dutch UI translations.
- Integration icon (`brand/`), shown in Home Assistant 2026.3 and newer.

[1.5.3]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.5.2...1.5.3
[1.5.2]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.5.1...1.5.2
[1.5.1]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.5.0...1.5.1
[1.5.0]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.4.1...1.5.0
[1.4.1]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.4.0...1.4.1
[1.4.0]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.3.0...1.4.0
[1.3.0]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.2.2...1.3.0
[1.2.2]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.2.1...1.2.2
[1.2.1]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.2.0...1.2.1
[1.2.0]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.1.0...1.2.0
[1.1.0]: https://github.com/Gtolsma/HA-Energy-Price-Graph/compare/1.0.0...1.1.0
[1.0.0]: https://github.com/Gtolsma/HA-Energy-Price-Graph/releases/tag/1.0.0
