#!/bin/sh
# Vercel build for the redesigned Hub. Serves as the vercel.json buildCommand.
set -e

# 1. Install the redesign workspace's dependencies and generate its static output.
npm ci --prefix redesign
npm run generate:hub --prefix redesign

# 2. Copy the admin app (it has no redesign yet) and the favicon set into the Hub's output.
cp -r frontend/admin redesign/apps/hub/.output/public/admin
mkdir -p redesign/apps/hub/.output/public/images
cp -r frontend/images/favicon redesign/apps/hub/.output/public/images/favicon
