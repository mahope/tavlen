#!/usr/bin/env bash
# Samler klasse B-skabelonen, som F0 gør det: skabelon/ først og skabelon-b/ ovenpå.
# Brug: skabelon-b/scripts/saml.sh <tom-maalmappe>
# Bruges til udvikling og CI af skabelon-b (lockfil, typecheck, tests, build, worker-test).
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
base="$(cd "$here/../skabelon" && pwd)"
maal="${1:?brug: saml.sh <maalmappe>}"
mkdir -p "$maal"
if [ -n "$(ls -A "$maal" 2>/dev/null)" ]; then
  echo "maalmappen skal være tom: $maal" >&2
  exit 1
fi
ekskl=(--exclude=node_modules --exclude=dist --exclude=.shipbymorning --exclude=test-results --exclude=playwright-report --exclude=.wrangler)
(cd "$base" && tar "${ekskl[@]}" -cf - .) | tar -xf - -C "$maal"
(cd "$here" && tar "${ekskl[@]}" -cf - .) | tar -xf - -C "$maal"
echo "$maal"
