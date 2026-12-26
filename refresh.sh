#!/bin/sh
# The only write target is an existing, dedicated clone of the incoming branch.
set -eu
cd "$(dirname "$0")"
dest="$PWD/cache/incoming"
test "$(git -C "$dest" branch --show-current)" = incoming
test "$(git -C "$dest" remote get-url origin)" = git@github.com:shybarm/epimap-stock.git
export GIT_TERMINAL_PROMPT=0
send() {
  (
    cd "$dest"
    git pull --ff-only origin incoming
    node ../../export.mjs
    git add -f data.json
    if ! git diff --cached --quiet; then
      git commit -m "Update observed pharmacy stock"
      git push origin HEAD:incoming
    fi
  )
}
start=$(node -p 'new Date().toISOString()')
node worker.mjs --once
send || echo "No publishable snapshot"
if ! node --input-type=module -e 'import {snapshot,read} from "./state.mjs";process.exitCode=Number(Object.values(snapshot(read()).areas).some(a=>a.missing.length || a.failed.length))'; then
  sleep 90
  EPI_SINCE="$start" node worker.mjs --once
  send
fi
