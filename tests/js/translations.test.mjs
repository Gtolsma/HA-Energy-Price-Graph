// The texts of the graph and the cards must be complete in every language.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

const DIR = new URL("../../frontend/src/translations/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, DIR), "utf8"));
const placeholders = (text) => (text.match(/\{\w+\}/g) || []).sort();

describe("translations of the cards", () => {
  const en = read("en.json");
  const files = readdirSync(DIR);

  it("has the languages of the integration", () => {
    const own = readdirSync(new URL("../../custom_components/energy_price_graph/translations/", import.meta.url));
    assert.deepEqual(files.sort(), own.sort());
  });

  for (const file of files) {
    it(`${file} has every text, with the same placeholders`, () => {
      const texts = read(file);
      assert.deepEqual(Object.keys(texts).sort(), Object.keys(en).sort());
      for (const [key, text] of Object.entries(texts)) {
        assert.ok(text.trim(), key);
        assert.deepEqual(placeholders(text), placeholders(en[key]), key);
      }
    });
  }
});
