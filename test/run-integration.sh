#!/bin/sh
# Usage: npm run test:integration
set -e
cd "$(dirname "$0")/.."
OUT=$(mktemp -d)
"${ESBUILD:-./node_modules/.bin/esbuild}" test/integration.mjs --bundle --platform=node --format=esm --outfile="$OUT/it.mjs" \
  --alias:@forge/api=./test/fake-forge-api.js --alias:@forge/resolver=./test/fake-resolver.js --log-level=warning
node "$OUT/it.mjs"
