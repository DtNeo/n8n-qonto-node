#!/bin/sh
# Runs in the "build" container of compose.yaml.
set -e

repo=/home/node/repo
package=/home/node/.n8n/nodes/node_modules/n8n-nodes-qonto
export DIST_DIR="$package/dist"

rm -f /tmp/ready
cd /home/node

# TypeScript finds these packages because the repository is in a folder below
if ! cmp -s "$repo/package-lock.json" installed-lock.json; then
	cp "$repo/package.json" "$repo/package-lock.json" .
	npm ci --include=dev --ignore-scripts --no-audit --no-fund
	cp package-lock.json installed-lock.json
fi

# n8n needs this to notice changes, but its Docker image lacks the part for Alpine Linux
watcher=$(node -p "
	const { version } = require('/usr/local/lib/node_modules/n8n/node_modules/@parcel/watcher/package.json');
	'@parcel/watcher-linux-' + process.arch + '-musl@' + version
")
npm install --prefix /home/node/.n8n/dev --prefer-offline --no-audit --no-fund "$watcher" ||
	echo 'Changes only take effect after "docker compose restart n8n"'

mkdir -p "$package"
cp "$repo/package.json" "$package/"
node "$repo/scripts/build-assets.js" clean
node "$repo/scripts/build-assets.js"

# TypeScript writes its output despite type errors, so n8n starts with unfinished code, too
node_modules/.bin/tsc --project "$repo" --outDir "$DIST_DIR" || true
touch /tmp/ready

# Docker Desktop does not report every change of a file, so look for changes instead
exec node_modules/.bin/tsc --project "$repo" --outDir "$DIST_DIR" --watch --preserveWatchOutput \
	--watchFile fixedPollingInterval --watchDirectory fixedPollingInterval
