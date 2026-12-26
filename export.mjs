import { read, snapshot } from "./state.mjs";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const data = snapshot(read());
const areas = Object.values(data.areas);
assert.equal(areas.length, 23);
let partial = 0;
for (const a of areas) {
  if (a.missing.length || a.failed.length) partial++;
  assert.equal(new Set(a.rows.map((r) => r.id)).size, a.rows.length);
  for (const r of a.rows) {
    assert.equal(
      new Set(r.products.map((p) => p.item)).size,
      r.products.length,
    );
  }
}
console.log({ areas: areas.length, partial });
assert(partial < areas.length, "No complete areas");
writeFileSync("data.json", JSON.stringify(data));
