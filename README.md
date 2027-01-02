# Nako Engine

Build 3D scenes on desktop or in the browser. Place GLB or VRM models, then switch to **Play** to walk through the scene. The engine and editor use [Blood](https://github.com/anomalyco/blood) and [nako-renderer](https://github.com/QuillDev/nako-renderer).

[Install on Windows](#windows) · [Open a project](#projects) · [Build from source](#try-it)

![The Add drawer below a sample room, with a reading chair ready to place](https://github.com/user-attachments/assets/3dfbfcfb-68fa-4065-bd10-a40ffa9bf085)

## Start a game

```sh
./new-game.sh ../my-game "My game"
cd ../my-game && ./nako check
```

That copies [a small game](starter) that already has a title, a save, a conversation and a pause, with tests, instructions and skills for coding agents. `./nako test` plays it and films it, `./nako play` opens it and `./nako web` packs it for a browser. In a game that is already there, `./new-game.sh --skills DIR` adds the skills and `./nako`.

## File-driven games

Build the native binary as below. `build/editor --play DIR` runs a [layered project](PROJECTS.md) directly, without the editor or a walking player. `--check-project DIR` and `--trace DIR inputs.json` validate and replay it without a window. `--shot DIR inputs.json out.png WIDTH HEIGHT` draws one frame offscreen after those inputs. These projects are separate from the editor's saved worlds.

## Standalone games in a browser

For a Blood game that supplies its own simulation and frames, use the [WebGPU game host](web/host/README.md). It runs without the editor.

## Windows

**Already installed?** Open the editor and save your scene. When **Update to 0.1.7** appears in the top bar, click it to restart with the new version. The editor uses Git to check the `windows` branch and verifies the download's signature before offering the update.

**First install:** With Git installed, run this in PowerShell. It adds **Nako Engine** to the Start menu and opens the editor.

```powershell
$from = Join-Path $env:TEMP ('nako-engine-' + [guid]::NewGuid()); git clone -q --depth 1 -b windows https://github.com/QuillDev/nako-engine.git $from; if ($?) { iex (Get-Content -Raw "$from\install.ps1") }
```

## Projects

On Windows or Linux, click the folder in the top left or press `Ctrl+O`. Choose the project's `scene.json`. The editor remembers that project. Linux uses Zenity for the file picker.

On first launch, the editor looks for `scene.json` in its launch folder (`Documents\Nako Engine` for the Windows shortcut). If the file is missing, you start with a floor, a step, a block and a wall. Press `Ctrl+S` to save. A scene path on the command line overrides the last selection.

### Place a model

1. Open **Add** next to **Play**. Search **Models** by name or asset ID, or [import your own model](#assets).
2. Select a model or choose **Cube** to try placement without a file. A thumbnail can appear while the button still says **Loading…**. The scene stays clear until the model is ready. If loading fails, choose **Try again**.
3. When the model and its handle appear, drag the preview into position. Click **Place here** to add it to the scene, then **Save** to keep your changes.

**Cancel** or `Esc` discards the preview, even while it's loading. Press `Esc` again to close the drawer. Saving before placement leaves the preview out of the scene.

### Edit the scene

Select an object to edit it in the inspector. Type a folder name in **Group** or use the arrow to pick an existing folder. Grouping doesn't move objects. For cubes, open **Appearance** and choose **Color** to pick a shade or enter a hex value.

**View** hides the side panels. On small screens, switch between **Scene**, **View** and **Inspector**. To enable **Play**, place at least one model. Cubes alone won't enable it.

### Sync a Git project

Open `scene.json` at the root of a cloned project to see the sync controls in the bottom bar. **Save** only writes the scene locally. **Commit & sync** saves the scene, commits all project changes, pulls from `origin/main` and pushes the result.

**Pull** and **Push** also commit local changes but transfer them in only one direction. If both sides changed a file, **Pull** and **Commit & sync** ask which version to keep. **Push** stops if you need to pull first.

## Assets

In the Windows or Linux editor, open **Add** and choose **Import files** (**Import** in narrow windows). Select one or more models (GLB or VRM with embedded textures), textures (PNG or JPEG) or sounds (16-bit WAV at 48 kHz). The editor checks each file, copies it into the project and registers it immediately. Importing doesn't place anything in your scene. The drawer shows progress for each file. If a file fails, **Try again** retries only the failed files.

The drawer groups models by ID prefix. `assets/registry.json` lists every file a scene can use, with an ID such as `character.hero.body`, a kind, a name and a file inside `assets`. Scenes refer to the ID, not the file. Files load when a scene first uses them and are let go when nothing does.

## Play and profile

- **Native and browser targets.** Build the desktop editor or run it in a browser with WebGPU or WebGL 2.
- **Edit and play in one window.** Orbit, pick, and move objects with handles, then jump straight into third-person play mode to walk, sprint, and jump around your scene.
- **Built-in frame profiler.** Press `F3` to see live CPU and GPU frame breakdowns, or `F4` to record and inspect timings.
- **Stress-test ready.** Open a generated 100,000-cube city in the browser build by adding `?city=100000` to the URL.

## Collision

Select an object and choose **Collision** in the inspector. **Off** lets the player and camera through. **Box** uses its world bounds. **Sphere** fits inside the bounds at their center. **Capsule** stretches that sphere vertically to the top and bottom. For loaded static models, **Model mesh** follows the triangles, including stairs and doorways. Each copy saves its own choice. Old scenes keep their solid setting and use the mesh for static models and boxes otherwise. The moving player still uses a simple walking body, not the animated mesh.

## Standalone game profiles

Standalone games prefer a high-performance GPU. For a debug build, call `engine.native.play(state, title, "scene.json", true)`. `F4` starts or saves a recording independently of `F3`. The game also saves on minimize, exit or after 60 seconds. Show `stage.profiler` in the game interface and wrap parts of the view with `stage.start(name)` and `stage.stop()` to include them in the export.

Run `python3 tools/profile.py FILE --hz 144` to see which frames missed your target and what took the most time. Add `--frame N` to inspect a single frame, starting at 1. The interval runs from the end of one presentation call to the end of the next. The first frame sets the clock. CPU spans include driver waits. Simulation and GPU work can overlap the display thread, and each timing includes its children. Don't add these times together.

Version 3 recordings with `matched` set attach delayed GPU times and counts to the original submission. Missing results stay unknown (`-1`). Without submission IDs, including in version 2, the last result can describe an earlier frame. Model and shadow counts describe submitted mesh work, not per-model GPU time, and exclude crowds. With both F3 and F4 off, native games skip GPU profiling, draw counting and view capture.

### Compare two builds

To support replay, set `stage.recorded_view` in `Program.view` only when `stage.profiler == .Recording`. Save the state you actually draw, **after** interpolation, without inputs or private data. Implement `engine.native.Replay.restore` to validate and decode it, and `render` to draw it without interpolating again. In the debug entry point, handle `--replay FILE` by calling `engine.native.replay<Game>(source)` instead of `play`.

From the game directory, run each debug build with `--replay profiles/profile-<number>.json` on the same recording. Keep assets and conditions the same. Each run warms up on the first view, then renders every saved view offscreen at its recorded size and writes a new file in `profiles/`. Repeat to check the spread. Run `python3 tools/profile.py BEFORE.json --compare AFTER.json` on two replay outputs. It checks the recorded views, sizes, renderer, reported card and sample count, and compares GPU times only where both runs have a result. Matching input and work counts don't prove the pictures are identical.

Replay includes the game interface but not live F3 readings, simulation, audio playback or display pacing. The interval includes waits and replay bookkeeping. GPU timestamps exclude the offscreen copy where measured before readback. Use a live recording, not replay throughput, to investigate a hitch or frame rate on screen.

## Try it

Requires Blood 0.0.27.

```sh
git submodule update --init --recursive nako-native
blood pkg fetch
blood build editor.native.main -o build/editor
build/editor scene.json
```

For the browser build (requires Python 3 to package the registered models and textures, and WebGPU or WebGL 2 to run):

```sh
./build-web.sh OUT
```

### Windows builds

Use `native/windows/build.sh VERSION OUT.exe` to test a branch. From a clean checkout of remote `main`, `native/windows/publish.sh VERSION` builds, signs and pushes the editor to the `windows` branch.
