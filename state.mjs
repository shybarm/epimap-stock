import fs from "node:fs";
import assert from "node:assert/strict";
import { catalog } from "./collect.mjs";
export const cities = JSON.parse(
  fs.readFileSync(new URL("cities.json", import.meta.url)),
);
export const keys = Object.keys(catalog);
export const ttl = 2 * 3600000;
export const dir = new URL("./cache/", import.meta.url);
fs.mkdirSync(dir, { recursive: true });
const file = new URL("state.json", dir);
export const read = () =>
  fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
export function save(state) {
  const tmp = new URL("next.json", dir);
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, file);
}
const statuses = new Map([
  ["קיים במלאי", 0],
  ["במלאי", 0],
  ["מלאי מצומצם", 1],
  ["מלאי מוגבל", 1],
  ["אין במלאי", 2],
  ["חסר במלאי", 2],
]);
export function ingest(state, city, key, d) {
  assert(
    Object.hasOwn(cities, city) &&
      city === d.city &&
      d.results.length &&
      Number.isFinite(Date.parse(d.time)),
  );
  assert.deepEqual(d.items, catalog[key]);
  const sp = key === "super",
    rows = new Map();
  for (const { code, point, heading, drugs } of d.results) {
    const [name, address] = sp ? heading : heading.slice(2);
    assert(name && address && (sp || Number.isInteger(code)));
    const id = sp
      ? "sp:" + JSON.stringify([name.trim(), address.trim()])
      : "cl:" + code;
    const row = rows.get(id) || {
      id,
      name,
      address,
      network: sp ? "סופר־פארם" : "כללית",
      products: [],
    };
    if (
      point?.length === 2 &&
      point.every(Number.isFinite) &&
      point[0] > 29 &&
      point[0] < 34 &&
      point[1] > 34 &&
      point[1] < 36
    )
      row.point = point;
    for (const line of drugs) {
      const [item, status] = line.split("\n").map((x) => x.trim());
      assert(catalog[key].includes(item) && statuses.has(status));
      const prev = row.products.find((p) => p.item === item);
      if (prev) assert.equal(prev.status, status);
      else
        row.products.push({
          item,
          status,
          state: statuses.get(status),
          time: d.time,
        });
    }
    if (sp) assert.equal(row.products.length, 4);
    rows.set(id, row);
  }
  assert([...rows.values()].some((r) => r.products.length));
  const current = (state[city] ??= {});
  if (current[key]?.time > d.time) return;
  current[key] = { time: d.time, branch: d.branch, rows: [...rows.values()] };
}
export function snapshot(state, now = Date.now()) {
  const areas = {};
  for (const city of Object.keys(cities)) {
    const rows = new Map(),
      missing = [],
      failed = [],
      items = [];
    let branch;
    for (const key of keys) {
      const g = state[city]?.[key];
      if (!g || now - Date.parse(g.time) >= ttl) {
        missing.push(key);
        continue;
      }
      if (g.failed) failed.push(key);
      if (g.branch) branch = g.branch;
      items.push(...catalog[key]);
      for (const r of g.rows) {
        const row = rows.get(r.id) || { ...r, products: [] };
        row.point ??= r.point;
        row.products.push(...r.products);
        rows.set(r.id, row);
      }
    }
    areas[city] = {
      city,
      branch,
      missing,
      failed,
      items,
      rows: [...rows.values()],
    };
  }
  return { cities, areas };
}
