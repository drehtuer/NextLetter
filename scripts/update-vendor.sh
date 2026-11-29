#!/bin/sh
# Downloads the browser builds of Asciidoctor.js and Paged.js into vendor/.
# Usage: scripts/update-vendor.sh [asciidoctor-version] [pagedjs-version]
# The Asciidoctor.js version defaults to the one in package.json (used to
# build the documentation), so both stay the same.
set -eu

root="$(cd "$(dirname "$0")/.." && pwd)"
ASCIIDOCTOR_VERSION="${1:-$(node -p "require('$root/package.json').devDependencies['@asciidoctor/core']")}"
PAGEDJS_VERSION="${2:-0.4.3}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cd "$tmp"
npm pack --silent "@asciidoctor/core@$ASCIIDOCTOR_VERSION" "pagedjs@$PAGEDJS_VERSION" >/dev/null
mkdir a p
tar xzf asciidoctor-core-*.tgz -C a
tar xzf pagedjs-*.tgz -C p

cp a/package/build/browser/index.js "$root/vendor/asciidoctor.js"
cp p/package/dist/paged.polyfill.js "$root/vendor/paged.polyfill.js"
cp p/package/LICENSE.md "$root/vendor/LICENSE.pagedjs.md"

sed -i -e "s/^| Asciidoctor.js | .* |$/| Asciidoctor.js | $ASCIIDOCTOR_VERSION | MIT |/" \
       -e "s/^| Paged.js | .* |$/| Paged.js | $PAGEDJS_VERSION | MIT |/" "$root/vendor/README.md"
echo "Asciidoctor.js $ASCIIDOCTOR_VERSION, Paged.js $PAGEDJS_VERSION"
