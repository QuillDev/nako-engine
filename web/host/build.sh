#!/bin/sh
# Run from the game workspace. Additional scene paths are relative to it.
set -eu
out=${1:?usage: build.sh OUTPUT_DIR [EXTRA_SCENE ...]}
shift
here=$(cd "$(dirname "$0")" && pwd)
compiler=${BLOOD:-$HOME/.blood/toolchains/v0.0.27/blood}
mkdir -p "$out"
rm -f "$out/app.wasm"
"$compiler" build engine.entry --target wasm32-unknown-unknown --emit cdylib -o "$out/app.wasm"
python3 "$here/pack.py" "$out/game.bin" "$@"
sh "$here/../../nako-native/renderer/browser/copy.sh" "$out/webgpu"
cp "$here"/*.js "$out/"
for file in LICENSE THIRD-PARTY-NOTICES.md UNICODE-LICENSE.txt; do
    cp "$(dirname "$compiler")/$file" "$out/"
done
