# Working on nako-engine

Nothing here depends on a graphics API. `engine` and `editor` describe what to draw with nako-renderer's `gfx`, and any renderer can take it.

- Only `native` and `web` pick what draws, through `desktop.Window` and `webgl.Renderer`. Name a renderer nowhere else, and put no drawing code or shaders in this repository.
- When the engine needs something the renderer can't do, add it to `gfx` in nako-renderer and to every renderer there, following its `AGENTS.md`.
