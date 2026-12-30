# WebGPU game host

Use this for a standalone Blood game, not a `project.json` player. Include `web/host` and `web/host/entry` from the engine in your game's workspace alongside `engine.native`, `browser` and their dependencies. Only the game workspace includes `entry`: it links your package named `game.web` into the Wasm library. That package needs `engine.host`, `engine.native` and `engine` with `allow_ffi: true`, plus `gfx`.

Expose `pub struct Game`, implement [engine.host.Program](host.blood) for it and provide:

```blood
pub fn start(mut stage: engine.native.Stage, mut assets: engine.native.Assets) -> Option<Game> needs { std.sys.Fs }
```

`start` runs after loading `scene.json` and `assets/registry.json` but before uploading. Add meshes, set the second member of a picture pair to request smaller copies, or load extra worlds with `engine.World.load(std.sys.Fs.read_text(path) ?? return .None)`. The in-memory files are only available during startup. Keep the worlds you need in `Game`.

Implement `tick` and `frame`. The host splits elapsed time into steps of at most 1/60 s, delivers presses and pointer drift once, and asks for one frame. Use `stage.frame` or return your own frame. Return true from `still` to sleep until input. `message` returns text for your page. `action` receives a name and two numbers from it.

From the game's root, with the engine under `lib`, run `sh lib/web/host/build.sh out [extra-scene.json ...]`. Then copy your own page and modules to `out`. The renderer files are in `out/webgpu`. Serve `out` over HTTPS or localhost with `application/wasm` for `.wasm`. Set `touch-action: none` on the canvas for dragging.

```js
import { play } from './host.js'
const host = await play(document.querySelector('canvas'), {
  size: () => [1280, 720],
  frame(host) { updatePage(host.message()) },
  error: console.error,
})
```

`keyboard(name, event)` and `look()` can return false to leave keys or pointer gestures to the page. `lock()` opts into pointer lock on click. Right drag and touch drag also turn the camera. Use `host.tap(name)`, `host.move(dx, dy)` and `host.action(name, x, y)` for custom controls. `release()` clears page gestures on focus loss. `delta(seconds)` may adjust the clock before a frame. `frame` may return a boolean to override whether to schedule another frame.

Set `save` to a stable, unique name to enable local storage under `nako-games/<name>`. `resume` receives saved text before the first tick. Returning false preserves the old save and disables writes. `save` returns text, or an empty string to skip. The host saves every 180 seconds of play (`every: 0` disables the interval), on pause, hiding and close, or when you call `host.save()`.

`host.pause(true)` pauses the clock and audio; `host.pause(false)` resumes. Hidden pages and offscreen canvases pause automatically. `host.sound(false)` suspends audio alone. Pass `audio` and `destination` to use the game's audio context and output node, or `audio: null` for silence. `host.gain` is the mixer's gain parameter. `host.close()` releases the player; a supplied context remains yours.
