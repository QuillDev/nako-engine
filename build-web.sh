#!/bin/sh
# Builds the browser editor into a folder any static server can serve: ./build-web.sh OUT
set -e
cd "$(dirname "$0")"
OUT=${1:?usage: build-web.sh OUT}
BLOOD=${BLOOD:-$HOME/.blood/toolchains/v0.0.24/blood}
kit=nako-native/ui/kit/web/js host=nako-native/ui/web
mkdir -p "$OUT"
# Blood skips linking while its last output is there, so only a build that fails or is stopped removes it.
trap 'rm -f "$OUT/app.wasm"' EXIT
trap 'exit 1' HUP INT TERM
"$BLOOD" build web --target wasm32-unknown-unknown --emit cdylib -o "$OUT/app.wasm"
trap - EXIT HUP INT TERM
cp $kit/abi.js $kit/editor.js $kit/host.js $kit/trap.js $host/js/input.js $host/js/render.js $host/page/inter* $host/page/page.css web/page/* nako-native/renderer/webgl/webgl.js "$OUT/"
cp $kit/render.js "$OUT/blood-render.js"
cp nako-native/ui/kit/ui/linux/shaders.wgsl.inc "$OUT/ui.wgsl"
cp $kit/window.js "$OUT/blood-window.js"
cp $host/js/window.js "$OUT/nako-window.js"
sh nako-native/renderer/browser/copy.sh "$OUT/webgpu"
cp assets/registry.json "$OUT/"
# Only copy models and textures the project lists, not stray files in the local assets folder.
python3 - "$OUT" <<'PYTHON'
import json, shutil, sys
from pathlib import Path

assets = Path("assets")
registry = json.loads((assets / "registry.json").read_text(encoding="utf-8"))
endings = {"Model": (".vrm", ".glb"), "Texture": (".png", ".jpg", ".jpeg")}
files = {a["file"] for a in registry["assets"] if Path(a["file"]).suffix.lower() in endings.get(a["kind"], ())}
for path in assets.iterdir():
    if path.name in files and not path.is_symlink() and path.is_file():
        shutil.copyfile(path, Path(sys.argv[1]) / path.name)
PYTHON
