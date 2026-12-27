# nako-engine

A small 3D engine and interactive scene editor written in [Blood](https://github.com/anomalyco/blood) and drawn with [nako-renderer](https://github.com/QuillDev/nako-renderer). Load `.vrm` or `.glb` character and world models, edit scenes and play-test them natively or in the browser, and inspect live per-frame CPU and GPU timings right inside the viewport.

## Why nako-engine

- **Native and browser targets.** Build a fast native desktop editor or export a WebGL 2 browser build from the same Blood codebase.
- **Edit and play in one window.** Orbit, pick, and move objects with handles, then jump straight into third-person play mode to walk, sprint, and jump around your scene.
- **Built-in frame profiler.** Press `F3` to see live CPU and GPU frame breakdowns, or `F4` to record and inspect timings.
- **Stress-test ready.** Open a generated 100,000-cube city in the browser build by adding `?city=100000` to the URL.

## Assets

`assets/registry.json` lists every file a scene can use, with an id such as `character.nako.body`, a kind, a name and a file inside `assets`. Scenes name the id, never the file. Files load when a scene first uses them and are let go when nothing does.

## Try it

Requires Blood 0.0.24.

```sh
git submodule update --init renderer nako-ui platform
blood pkg fetch
blood build editor.native.main -o build/editor
build/editor scene.json
```

For the browser build (requires WebGL 2 and `assets/nako.vrm`):

```sh
./build-web.sh OUT
```

## Windows

`native/windows/publish.sh VERSION` builds, signs and pushes the editor to the `windows` branch. Installed editors look there with the PC's own git login and offer the new version. The first install, in PowerShell:

```powershell
$from = Join-Path $env:TEMP ('nako-engine-' + [guid]::NewGuid()); git clone -q --depth 1 -b windows https://github.com/QuillDev/nako-engine.git $from; if ($?) { iex (Get-Content -Raw "$from\install.ps1") }
```

## Projects

The editor opens the project in the folder it starts in: `scene.json`, and `assets` with its `registry.json`. Pull and Push sync that folder with the private `nako-project` repository through the PC's own git login. When both sides changed the same file, Pull asks whose to keep before it merges anything.
