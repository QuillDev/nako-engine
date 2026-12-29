#!/bin/sh
# Package a project with the generic browser player. Paths are relative to the caller.
set -eu
project=${1:?usage: build-player.sh PROJECT OUT.html}
out=${2:?usage: build-player.sh PROJECT OUT.html}
root=$(cd "$(dirname "$0")" && pwd)
(
    cd "$root"
    mkdir -p build
    "${BLOOD:-$HOME/.blood/toolchains/v0.0.24/blood}" build web/player --target wasm32-unknown-unknown --emit cdylib -o build/player.wasm
)
python3 "$root/web/player/pack.py" "$project" "$out"
