#!/bin/sh
# Vercel build for the redesigned Hub. Serves as the vercel.json buildCommand.
set -e

# The Hub is a static build here, so its public links are fixed at build time. Override in Vercel's env if needed.
export NUXT_PUBLIC_SITE_URL="${NUXT_PUBLIC_SITE_URL:-https://www.venturebuiltclub.com}"
export NUXT_PUBLIC_HUB_URL="${NUXT_PUBLIC_HUB_URL:-https://hub.venturebuiltclub.com}"

# 1. Install the redesign workspace's dependencies and generate its static output.
npm ci --prefix redesign

# 1b. Vercel's build cache restores .nuxt/.nitro/Vite caches between deployments, and a
#     stale restored cache has served yesterday's chunks from a "fresh" build (seen
#     2027-01-02: three deploys in a row shipped the old bundle). Wipe build state so
#     every deployment compiles from the checked-out source, not the cache.
rm -rf redesign/apps/hub/.nuxt redesign/apps/hub/.nitro redesign/apps/hub/node_modules/.cache \
       redesign/node_modules/.cache redesign/packages/ui/node_modules/.cache \
       redesign/apps/web/.nuxt redesign/apps/web/node_modules/.cache

npm run generate:hub --prefix redesign

OUT=redesign/apps/hub/.output/public

# 2. The classic admin goes to /admin-classic (the new admin owns /admin). Its page loads scripts from /admin/...,
#    so point those at the new folder.
cp -r frontend/admin "$OUT/admin-classic"
sed -i.bak 's#src="/admin/#src="/admin-classic/#g' "$OUT/admin-classic/index.html" && rm -f "$OUT/admin-classic/index.html.bak"

# 3. The favicon set.
mkdir -p "$OUT/images"
cp -r frontend/images/favicon "$OUT/images/favicon"
