#!/bin/sh
# Site standard P5: fail when the Worker's gzipped size passes the plan's limit.
# Usage: scripts/check-worker-size.sh [limit in KiB]  (default 3072, Workers Free)
set -eu
limit="${1:-${WORKER_GZIP_LIMIT_KIB:-3072}}"
out="$(npx wrangler deploy --dry-run --outdir "${TMPDIR:-/tmp}/worker-dry-run" 2>&1)" || { echo "$out"; exit 1; }
size="$(printf '%s\n' "$out" | sed -n 's/.*gzip: \([0-9.]*\) KiB.*/\1/p' | tail -1)"
[ -n "$size" ] || { echo "$out"; echo "No gzip size in the dry run's output"; exit 1; }
echo "Worker: ${size} KiB gzipped (limit ${limit} KiB)"
awk -v s="$size" -v l="$limit" 'BEGIN { exit (s > l) }' || { echo "Over the limit"; exit 1; }
