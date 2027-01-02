---
name: make-the-game
description: Use before changing a Nako Engine game's project.json, assets, scenes, UI, dialogue, world, saves or controls, or when the engine seems to lack something.
---

# Make the game

The loop: read `GAME.md`, play the part you are about to change, make one change, `./nako check`, play it, look at the picture, write or update its test.

## Where to look things up

Don't guess a field name. `./nako` keeps the engine in `~/.cache/nako-engine/<version>`, or wherever `NAKO_ENGINE` points.

- `PROJECTS.md` there explains every feature with examples. Search it first.
- `engine/*.blood` has each field with its default: `project` (scene, layer, event, edit), `talk`, `stands`, `counts`, `bags`, `clock`, `settings`, `stick`, `rain`, `tiles`, `steps`.

**A field the engine doesn't know is skipped without a word.** If a change does nothing, check its spelling there first. `check` finds ids that don't exist, missing files, letters the font lacks and wrong types.

## How a project fits together

- `scenes` are places or screens. Only an event changes the scene.
- A scene's `layers` are drawn in order, back to front. A layer can be a box, picture, text, button, a live 3D world (`view`) or an empty area to click. `parent` moves and hides it with another.
- `events` say what happens: `on` (`Click`, `KeyDown`, `Hover`, `After`, `Finish` and so on), then `set`, `state`, `scene` or `talk`. The first one that matches wins.
- `set` is a list of edits: show a layer, change text or a box, add to a count, play a sound, start a clip, save.
- `states` are modes inside a scene, such as playing and paused. `holds:true` stops the world.
- `counts`, `items` and `bags` last through every scene. `needs` tests them.
- `components` are UI pieces used more than once. Change the piece, not each copy.

The starter shows each of these working: a title, going on from a save, a count, a conversation with answers, a pause. Copy from it, then take out what the game doesn't need.

## Adding things

For skin that gives under pressure, author `NAKO_tissue` on the animated GLB. Include rigid and soft surfaces together. The player finds self-contact without scripted pairs. See “Optional soft tissue” in `PROJECTS.md` and test in motion, not with a still.

- **Picture, model or sound:** put the file in `assets/`, list it in `registry.json` under an id with three or more parts, like `ui.icon.coin`. PNG or JPEG, GLB or VRM, 16-bit WAV at 48000 Hz. Everything listed ships, so take out what isn't used.
- **Text in another font or language:** `python3 tools/font.py FONT.ttf SIZE "extra letters"`.
- **A screen:** build it from the boxes and components that are there. Give corner layers a `side` and backgrounds a `grow`, so they sit right in windows of other shapes.
- **Something to talk to, pick up or open in a world:** a drawing in `stands` with `uses`.
- **Anything for touch:** a `button` layer for each key and a `stick` for walking, with `only:"Touch"`.
- **Many similar scenes:** write a small script that makes `project.json`, and put it in `nako.json` as `build`, such as `["python3", "build.py"]`. From then on edit the script, never what it made.

## Saves

A save holds positions, stages, counts and bags by id. Renaming a scene, drawing, count or item loses what was saved for it. Once people play the game, keep ids or say what will be lost. Save only in scenes one can come back to, never in the title.

## When the engine can't do it

1. Search `PROJECTS.md` and the engine's open pull requests. It is often there under another word.
2. If not, build it in the engine so any game can switch it on from its own file, with a sensible default. Looks, wording, timing and feel are settings, not engine code.
3. Open that pull request against `develop`, with a test and a paragraph in `PROJECTS.md`, and nothing in it about this game.
4. When it is in, run `./nako update` and use it here. Don't keep a private copy of the engine.

`nako.json` follows `develop`. Before a release, put the full commit that was tested there instead, so the game can be built the same way again.
