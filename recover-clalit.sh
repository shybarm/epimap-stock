#!/bin/sh
# Recover missing Clalit reports without repeating current searches.
set -eu
cd "$(dirname "$0")"
cutoff=$(node -p 'new Date(Date.now() - 105 * 60000).toISOString()')
missing_count() {
  node --input-type=module - "$cutoff" <<'JS'
import { cities, read } from "./state.mjs";
const state = read();
const cutoff = process.argv[2];
console.log(Object.keys(cities).flatMap(city => ["cl1", "cl2"].filter(
  key => !(state[city]?.[key]?.time >= cutoff)
)).length);
JS
}
remaining=$(missing_count)
for round in 1 2 3 4; do
  [ "$remaining" -gt 0 ] || break
  sleep 60
  EPI_ONLY=clalit EPI_SINCE="$cutoff" node worker.mjs --once
  EPI_ONLY=clalit node push-source.mjs
  next=$(missing_count)
  [ "$next" -lt "$remaining" ] || break
  remaining=$next
done
