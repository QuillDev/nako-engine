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

Use Blood 0.0.24 and run it from the repository root. Put `.vrm` or `.glb` models in `assets`. `tools/slim.py` writes a lighter copy of a model that is slow to draw.

Drag to orbit, Shift-drag to pan and scroll to zoom. Click an object to pick it, then drag it or one of its handles. In play, the mouse turns the camera and WASD or the arrows run where it looks. Hold Shift to sprint, press C to switch between walking and running, jump with Space and scroll to zoom. Escape gives the mouse back, and again stops. Click the scene to take the mouse again. Profile or F3 shows how fast it draws, and keeps it drawing while it is open. The pie splits the frame into its parts. Press a part to see what is inside it, or GPU for the graphics card. Record or F4 starts a recording and ends it, and Save recording writes every part of every frame to a file. `tools/profile.py FILE` sums it up. To time something new, put `gfx.Trace.start("Name")` and `gfx.Trace.stop()` around it.
