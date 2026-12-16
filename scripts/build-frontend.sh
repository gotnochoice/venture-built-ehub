#!/bin/sh
# Vercel build for the redesigned Hub. Serves as the vercel.json buildCommand.
set -e

# The Hub is a static build here, so its public links are fixed at build time. Override in Vercel's env if needed.
export NUXT_PUBLIC_SITE_URL="${NUXT_PUBLIC_SITE_URL:-https://www.venturebuiltclub.com}"
export NUXT_PUBLIC_HUB_URL="${NUXT_PUBLIC_HUB_URL:-https://hub.venturebuiltclub.com}"

# 1. Install the redesign workspace's dependencies and generate its static output.
npm ci --prefix redesign
npm run generate:hub --prefix redesign

OUT=redesign/apps/hub/.output/public

# 2. The classic admin goes to /admin-classic (the new admin owns /admin). Its page loads scripts from /admin/...,
#    so point those at the new folder.
cp -r frontend/admin "$OUT/admin-classic"
sed -i.bak 's#src="/admin/#src="/admin-classic/#g' "$OUT/admin-classic/index.html" && rm -f "$OUT/admin-classic/index.html.bak"

# 3. The favicon set.
mkdir -p "$OUT/images"
cp -r frontend/images/favicon "$OUT/images/favicon"
