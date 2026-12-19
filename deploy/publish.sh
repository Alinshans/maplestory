#!/usr/bin/env bash
# Publish the committed tree. Saves live outside releases. Static-only changes
# take effect without reconnecting players. Keep old releases for rollback.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
host=${1:-ddr}
rev=$(git rev-parse --short=12 HEAD)
dest=/opt/maplestory/releases/$rev
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
git archive HEAD public server package.json package-lock.json | tar -xf - -C "$build"
sed "s/<body>/<body data-revision=\"$rev\">/" "$build/public/index.html" > "$build/index.html"
mv "$build/index.html" "$build/public/index.html"
printf '{"commit":"%s"}\n' "$rev" > "$build/public/version.json"
ssh "$host" "set -eu; mkdir -p $dest"
rsync -rc --link-dest=/opt/maplestory/current --chmod=D755,F644 "$build/" "$host:$dest/"
ssh "$host" "bash -se -- $rev" <<'REMOTE'
set -euo pipefail
base=/opt/maplestory
release=$base/releases/$1
cd "$release"
current=$(readlink -f "$base/current" || true)
restart=yes
if [[ -d "$current/node_modules" ]] && cmp -s package-lock.json "$current/package-lock.json"; then
  if [[ "$release" != "$current" ]]; then cp -a "$current/node_modules" .; fi
else
  npm ci --omit=dev --no-fund --no-audit --ignore-scripts
fi
if [[ -d "$current/server" ]] && diff -qr server "$current/server" &&
    cmp -s public/js/content.js "$current/public/js/content.js" &&
    cmp -s public/js/jobs.js "$current/public/js/jobs.js" &&
    cmp -s public/js/wire.js "$current/public/js/wire.js" &&
    cmp -s public/js/keymap.js "$current/public/js/keymap.js" &&
    cmp -s public/js/atlas.js "$current/public/js/atlas.js" &&
    cmp -s public/js/equipment.js "$current/public/js/equipment.js" &&
    cmp -s public/js/movement.js "$current/public/js/movement.js" &&
    diff -qr --exclude=.package-lock.json node_modules "$current/node_modules" &&
    systemctl is-active --quiet maplestory; then
  restart=no
fi
activate() {
  ln -sfn "$1" "$base/.next"
  mv -Tf "$base/.next" "$base/current"
}
activate "$release"
if [[ "$restart" == yes ]]; then systemctl restart maplestory; fi
if ! curl -fsS --retry 8 --retry-delay 1 --retry-connrefused http://127.0.0.1:3176/health; then
  if [[ -d "$current/server" && "$current" != "$release" ]]; then
    activate "$current"
    systemctl restart maplestory
  fi
  exit 1
fi
printf '\nActive revision %s (restart=%s)\n' "$1" "$restart"
REMOTE
