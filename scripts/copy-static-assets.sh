#!/bin/sh
set -e
# SmartEye Lab 12 — Vite статикасын жасап, /srv/static/Assets-ге көшіреді.
mkdir -p /tmp/frontend
cp -R /app/frontend/. /tmp/frontend/
cd /tmp/frontend
npm install --no-audit --no-fund
npm run build
mkdir -p /srv/static/assets
cp -r /tmp/frontend/dist/assets/* /srv/static/assets/
cp /app/frontend/src/shared/theme.css /srv/static/style.css
echo ">> Static assets copied to /srv/static/assets"
