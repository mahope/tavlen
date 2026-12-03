#!/usr/bin/env bash
# CI for klasse B-skabelonen: samler skabelon/ og skabelon-b/ som F0, installerer fra
# lockfilen og kører typecheck, tests, build, wrangler-dry-run, kørselstesten mod
# wrangler dev, worker-gatens integrationstest og til sidst alle gates (ALL_ORDER) på den samlede
# skabelon, som en klasse B-nat møder dem i F6. Kræver Node 24, pnpm og Playwright-browsere
# (CI kører i Playwright-imaget), intet login. Uden gitleaks/osv-scanner springes kun secrets og vulns over.
# Brug: skabelon-b/scripts/ci.sh  (fra repoets rod eller hvor som helst)
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(cd "$here/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
maal="$tmp/vaerktoej"
bash "$here/scripts/saml.sh" "$maal" >/dev/null
cd "$maal"
export WRANGLER_SEND_METRICS=false CI=1
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm worker:dryrun
test -f .shipbymorning/worker/index.js
node scripts/worker-test.mjs .
cd "$repo/gates"
SBM_SKABELON_B_DIR="$maal" node --test tests/worker.test.mjs
SBM_SKABELON_B_DIR="$maal" node --test --test-name-pattern='skabelon-b' tests/skabelon.test.mjs
