import test from "node:test";
import assert from "node:assert/strict";
import { ingest, snapshot, ttl, cities } from "./state.mjs";
import { catalog, extract } from "./collect.mjs";
const city = Object.keys(cities)[0],
  start = Date.now();
function sample(key = "cl1", offset = 0, status = "קיים במלאי") {
  const items = catalog[key],
    row = {
      code: 12,
      heading: ["", "", "דוגמה", "רחוב 1"],
      drugs: [items[0] + "\n" + status],
    };
  return {
    city,
    items,
    time: new Date(start + offset).toISOString(),
    results: [row, row],
  };
}
const area = (s, t = start) => snapshot(s, t).areas[city];
test("Duplicate cards, duplicate cycles and two package groups produce one branch", () => {
  const s = {};
  for (const k of ["cl1", "cl1", "cl2"]) ingest(s, city, k, sample(k));
  assert.equal(area(s).rows.length, 1);
  assert.equal(area(s).rows[0].products.length, 2);
});
test("New status replaces old, delayed updates and malformed results cannot overwrite", () => {
  const s = {};
  ingest(s, city, "cl1", sample());
  ingest(s, city, "cl1", sample("cl1", 100, "אין במלאי"));
  ingest(s, city, "cl1", sample());
  assert.throws(() => ingest(s, city, "cl1", sample("cl1", 200, "unknown")));
  assert.equal(area(s, start + 100).rows[0].products[0].state, 2);
});
test("Failed refresh keeps timestamp, only expired groups disappear", () => {
  const s = {};
  ingest(s, city, "cl1", sample());
  ingest(s, city, "cl2", sample("cl2", 100));
  s[city].cl1.failed = true;
  assert.deepEqual(area(s).failed, ["cl1"]);
  assert.equal(area(s, start + ttl).rows[0].products.length, 1);
  assert.equal(area(s, start + ttl + 100).rows.length, 0);
});
test("Wrong city and substitutes never count as inventory", () => {
  const r = {
    pharmacyCode: 12,
    cityName: city,
    medicationsList: [
      {
        medicationName: catalog.cl1[0],
        kodStatusMlay: 0,
        medicationsExchangeList: [{ kodStatusMlay: 30 }],
      },
    ],
  };
  const d = { pharmaciesList: [r] };
  assert.throws(() => extract(d, "חיפה", catalog.cl1));
  assert.equal(
    extract(d, city, catalog.cl1).results[0].drugs[0].split("\n")[1],
    "אין במלאי",
  );
});
