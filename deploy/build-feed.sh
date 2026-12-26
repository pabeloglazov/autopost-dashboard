#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
repo=us-central1-docker.pkg.dev/futuredropbot/cloud-run-source-deploy/fuche-feed
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp renderer/*.py "$tmp/"
# Keep the private media layer off GitHub. Same dependency lock and runtime as v10.
printf 'FROM %s:v10\nCOPY *.py /app/\n' "$repo" > "$tmp/Dockerfile"
gcloud builds submit --project futuredropbot --tag "$repo:${1:?image version}" "$tmp" --quiet --suppress-logs
