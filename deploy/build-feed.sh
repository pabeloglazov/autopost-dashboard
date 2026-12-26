#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
repo=us-central1-docker.pkg.dev/futuredropbot/cloud-run-source-deploy/fuche-feed
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp renderer/*.py "$tmp/"
# Keep the private media layer off GitHub. Same dependency lock and runtime as v10.
printf 'FROM %s:v10\nCOPY *.py /app/\n' "$repo" > "$tmp/Dockerfile"
# Include only fingerprinted approved slides, never the local workspace.
mkdir -p "$tmp/proofs"
if [[ -n "${FEED_PROOFS:-}" ]]; then
  for file in "$FEED_PROOFS"/*.jpg; do
    [[ -f "$file" && ! -L "$file" && "${file##*/}" =~ ^[0-9a-f]{64}\.jpg$ ]] || exit 1
    cp "$file" "$tmp/proofs/"
  done
fi
printf 'COPY proofs/ /app/media/proofs/\n' >> "$tmp/Dockerfile"
gcloud builds submit --project futuredropbot --tag "$repo:${1:?image version}" "$tmp" --quiet --suppress-logs
