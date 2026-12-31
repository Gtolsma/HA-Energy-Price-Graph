/* Photographs the cards of the demo Home Assistant; started by make.py. */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");

const OUT = process.env.EPG_OUT || join(dirname(fileURLToPath(import.meta.url)), "..", "images");
const tokens = JSON.parse(process.env.EPG_TOKENS);
const url = tokens.hassUrl;
const only = process.argv.slice(2);
const wanted = (name) => !only.length || only.includes(name);
const MARGIN = 12;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1600, height: 1400 },
  deviceScaleFactor: 2,
  colorScheme: "dark",
  locale: "en-GB",
  timezoneId: "Europe/Amsterdam",
});
// The page follows the clock of the demo Home Assistant.
const started = Date.now();
const moment = Date.parse(process.env.EPG_MOMENT);
await context.addInitScript(
  (t) => localStorage.setItem("hassTokens", t),
  JSON.stringify({ ...tokens, expires: moment + tokens.expires_in * 1000 })
);

async function open(path, width = 1600) {
  const page = await context.newPage();
  await page.setViewportSize({ width, height: 1400 });
  await page.clock.install({ time: moment + 30000 + (Date.now() - started) });
  page.on("pageerror", (e) => console.error("page error:", e.message));
  await page.goto(url + path);
  await page.waitForFunction(() => document.querySelector("home-assistant")?.hass?.connected);
  return page;
}

/** Select a period in the Energy date picker, with local dates. */
async function period(page, start, end) {
  await page.waitForFunction(() => {
    const conn = document.querySelector("home-assistant").hass.connection;
    return Object.keys(conn).some((k) => k.startsWith("_energy") && conn[k]?.setPeriod);
  });
  await page.evaluate(
    ([from, to]) => {
      const conn = document.querySelector("home-assistant").hass.connection;
      for (const key of Object.keys(conn).filter((k) => k.startsWith("_energy") && conn[k]?.setPeriod)) {
        conn[key].setPeriod(new Date(`${from}T00:00:00`), new Date(`${to}T23:59:59.999`));
        conn[key].refresh();
      }
    },
    [start, end]
  );
}

/** Hide everything around an element, without moving it. */
async function isolate(target) {
  await target.evaluate((element) => {
    for (let node = element; node && node !== document.body; node = node.parentNode ?? node.host) {
      if (node.host) node = node.host;
      for (const other of node.parentNode?.children ?? []) {
        if (other !== node && other.style) other.style.opacity = "0";
      }
    }
  });
}

/** Photograph a card with a small margin around it. */
async function shoot(page, target, name, margin = MARGIN) {
  await target.waitFor();
  await page.waitForTimeout(4000); // data, chart animation, fonts
  await target.scrollIntoViewIfNeeded();
  await isolate(target);
  const box = await target.boundingBox();
  const clip = {
    x: box.x - margin,
    y: box.y - margin,
    width: box.width + 2 * margin,
    height: box.height + 2 * margin,
  };
  await page.screenshot({ path: join(OUT, `${name}.png`), clip });
  console.log(`${name}.png: ${Math.round(clip.width)} x ${Math.round(clip.height)}`);
}

/** One-time settings: a 24-hour clock, and keep the port of the demo server. */
async function prepare() {
  const page = await open("/profile");
  await page.evaluate(async () => {
    const { connection } = document.querySelector("home-assistant").hass;
    const value = { language: "en", number_format: "language", time_format: "24", date_format: "language", time_zone: "local", first_weekday: "monday" };
    await connection.sendMessagePromise({ type: "frontend/set_user_data", key: "language", value });
    // Newer versions of Home Assistant ask to confirm a changed port.
    await connection.sendMessagePromise({ type: "http/config/promote" }).catch(() => {});
  });
  await page.close();
}

/** The visible card; the dashboard also keeps hidden copies for other screen widths. */
const card = (page, tag) => page.locator(`${tag} ha-card >> visible=true`).first();
/** The chart card with this title (the price graphs are standard statistics cards). */
const chart = (page, title) => page.locator("hui-statistics-graph-card").filter({ hasText: title }).first();

const dialog = (page) => page.locator("dialog-data-entry-flow").locator("dialog[open], [role=dialog]").first();

async function openOptions() {
  const page = await open("/config/integrations/integration/energy_price_graph");
  await page.getByRole("button", { name: "Configure" }).first().click();
  await page.getByText("Check what was found").waitFor();
  return page;
}

const shots = {
  "price-graph": async (name) => {
    const page = await open("/energy/electricity");
    await shoot(page, chart(page, "Electricity price"), name);
  },
  "hours-card": async (name) => {
    const page = await open("/energy/electricity", 460);
    await shoot(page, card(page, "energy-price-hours-card"), name, 8);
  },
  "average-price": async (name) => {
    const page = await open("/energy/electricity", 460);
    await period(page, "2026-10-01", "2026-10-31");
    await shoot(page, card(page, "energy-price-average-card"), name, 8);
  },
  "gas-price": async (name) => {
    const page = await open("/energy/gas", 1160);
    await period(page, "2026-10-06", "2026-10-12");
    await shoot(page, chart(page, "Gas price"), name);
  },
  "water-costs": async (name) => {
    const page = await open("/energy/water", 460);
    await period(page, "2026-10-01", "2026-10-31");
    await shoot(page, card(page, "energy-price-water-card"), name, 8);
  },
  "options": async (name) => {
    const page = await openOptions();
    await shoot(page, dialog(page), name);
  },
  "options-markers": async (name) => {
    const page = await openOptions();
    await page.getByText("Markers in the graph").click();
    await shoot(page, dialog(page), name);
  },
};

try {
  await prepare();
  for (const [name, shot] of Object.entries(shots)) if (wanted(name)) await shot(name);
} finally {
  await browser.close();
}
