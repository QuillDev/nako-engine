# nako-engine

A small 3D engine and scene editor in Blood, drawn with nako-renderer.

```
git submodule update --init renderer nako-ui
blood pkg fetch
blood build editor.native.main -o build/editor
build/editor scene.json
```

For the browser, run `./build-web.sh OUT` with `assets/nako.vrm` in place and serve that folder. It needs WebGL 2.

Add `?city=100000` to the address to open a generated city with about that many cubes.

Use Blood 0.0.23 and run it from the repository root. Put `.vrm` or `.glb` models in `assets`. `tools/slim.py` writes a lighter copy of a model that is slow to draw.

Drag to orbit, Shift-drag to pan and scroll to zoom. Click an object to pick it, then drag it or one of its handles. In play, walk with WASD or the arrows, jump with Space and stop with Escape. F3 shows how fast it draws, and keeps it drawing while it is open.
