#!/bin/sh
# systemd ExecCondition: use the public form only when it is available.
set -eu
cd "$(dirname "$0")"
mkdir -p cache
marker=cache/super-next-check
now=$(date +%s)
if test -s "$marker" && test "$(cat "$marker")" -gt "$now"; then
  echo "Super-Pharm availability check deferred"
  exit 1
fi
page=$(mktemp)
trap 'rm -f "$page"' EXIT
status=$(curl -sS --max-time 25 --max-filesize 5000000 -o "$page" -w '%{http_code}' https://shop.super-pharm.co.il/stock-check) || exit 1
if test "$status" = 200 && grep -Fq 'https://spinventoryapp.super-pharm.co.il/inventory' "$page"; then
  rm -f "$marker"
  echo 'Super-Pharm public stock form present'
  exit 0
fi
echo "Super-Pharm public form unavailable (HTTP $status), next check in 24 hours"
echo "$((now+86400))" >"$marker"
exit 1
