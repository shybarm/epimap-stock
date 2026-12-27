import assert from "node:assert/strict";
import test from "node:test";
import { clalitQueue } from "./refresh-order.mjs";
test("both groups advance across interruptions and successful groups skip recovery", () => {
  const cities = ["A","B","C"];
  const state = {A:{cl1:{time:"2026-12-27"}}};
  const since = "2026-12-27";
  const attempts = {A:{cl2:"2026-12-27"},B:{cl1:"2026-12-27"}};
  const q=clalitQueue(cities,state,attempts,since);
  assert.equal(q.length,5);
  assert.deepEqual(new Set(q.slice(0,2).map(x=>x.key)),new Set(["cl1","cl2"]));
  assert(q.slice(0,2).every(x=>!x.last));
  assert(!q.some(x=>x.city==="A" && x.key==="cl1"));
});
