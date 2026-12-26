#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "${EPI_ONLY:-}" in clalit|super) ;; *) exit 2;; esac
start=$(node -p 'new Date().toISOString()')
complete() {
  node --input-type=module - "$start" <<'JS'
import {read,cities} from "./state.mjs";
const state = read();
const keys = process.env.EPI_ONLY === "super" ? ["super"] : ["cl1","cl2"];
const missing = Object.keys(cities).filter(city => keys.some(key => {
  const g = state[city]?.[key];
  return g?.failed || !(Date.parse(g?.time) >= Date.parse(process.argv[2]));
}));
console.log(process.env.EPI_ONLY, "cities pending", missing);
process.exitCode = Number(missing.length > 0);
JS
}
node worker.mjs --once
node push-source.mjs
if ! complete; then
  sleep 45
  EPI_SINCE="$start" node worker.mjs --once
  node push-source.mjs
  complete
fi
