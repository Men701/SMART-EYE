#!/bin/sh
set -e
# SmartEye Lab 12 — Vite статикасын жасап, /srv/static/Assets-ге көшіреді.
cd /app
npm install --no-audit --no-fund
npm run build
mkdir -p /srv/static/assets
cp -r /app/dist/assets/* /srv/static/assets/
echo ">> Static assets copied to /srv/static/assets"
