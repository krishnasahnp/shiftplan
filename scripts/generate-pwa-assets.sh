#!/usr/bin/env bash
set -euo pipefail

# Generate iOS apple-touch-startup-image splash screens & PNG icons via pwa-asset-generator
npx --yes pwa-asset-generator ./public/icons/icon-512.svg ./public/splash \
  --splash-only --portrait-only --background "#004aad" --type png --quality 85 \
  --path-override /splash || true

npx --yes pwa-asset-generator ./public/icons/icon-512.svg ./public/splash \
  --splash-only --portrait-only --dark-mode --background "#0b1220" --type png --quality 85 \
  --path-override /splash || true

npx --yes pwa-asset-generator ./public/icons/icon-512.svg ./public/icons \
  --icon-only --favicon --maskable --padding "12%" || true
