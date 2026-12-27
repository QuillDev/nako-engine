#!/usr/bin/env bash
# Builds, signs and publishes the Windows editor: native/windows/publish.sh VERSION
# Installed editors update themselves from the `windows` branch, which only ever holds the newest build.
set -euo pipefail
version=$1 remote=${REMOTE:-origin}
[[ $version =~ ^[0-9]+(\.[0-9]+)*$ ]] || { echo "A version is numbers with dots between them" >&2; exit 1; }
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/out"
native/windows/build.sh "$version" "$work/out/NakoEngine.exe"
printf %s "$version" >"$work/out/VERSION"
cp native/windows/install.ps1 "$work/out/"
WORK=$work VERSION=$version nako secret run NAKO_UPDATER_KEY_PASSWORD -- nako secret run NAKO_UPDATER_KEY -- bash -euo pipefail -c '
  umask 077
  printf %s "$NAKO_UPDATER_KEY" | base64 -d >"$WORK/key"
  printf "%s\n" "$NAKO_UPDATER_KEY_PASSWORD" | minisign -Sm "$WORK/out/NakoEngine.exe" -s "$WORK/key" -t "NakoEngine.exe $VERSION" >/dev/null
  rm "$WORK/key"'
export GIT_INDEX_FILE=$work/index
for f in "$work/out/"*; do git update-index --add --cacheinfo "100644,$(git hash-object -w --no-filters "$f"),$(basename "$f")"; done
commit=$(git commit-tree "$(git write-tree)" -m "Nako Engine $version for Windows" -m "Co-authored-by: Nako <nako@quill.moe>")
git push -f "$remote" "$commit:refs/heads/windows"
