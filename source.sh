#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "${EPI_ONLY:-}" in clalit|super) ;; *) exit 2;; esac
start=$(node -p 'new Date().toISOString()')
node worker.mjs --once
node push-source.mjs
if ! node --input-type=module -e 'import {read,cities} from "./state.mjs";const a=read();const ks=process.env.EPI_ONLY==="super"?["super"]:["cl1","cl2"];process.exitCode=Number(Object.keys(cities).some(c=>ks.some(k=>!a[c]?.[k]||a[c][k].failed||a[c][k].time<process.argv[1])))' "$start"; then
  sleep 45
  EPI_SINCE="$start" node worker.mjs --once
  node push-source.mjs
fi
