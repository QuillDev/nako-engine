# New game

A game on [Nako Engine](https://github.com/QuillDev/nako-engine). It is data: `project.json` says what happens, and `assets/registry.json` lists the files it uses. There is no game code.

Read `GAME.md` first. It holds what the game is and what was decided.

- `./nako check` after every edit. It takes a second and opens nothing.
- `./nako live start`, then `./nako live '[{"press":"e"}]'`, to play it yourself and look at `build/live/now.jpg`. End with `./nako live end`.
- `./nako test` plays every list of steps in `tests/`. Run it before you say something works.
- `./nako web` packs the game into one page for a browser.

Skills, in `.agents/skills`:

- `make-the-game`: how scenes, layers, events and worlds fit together, how to add things, and what to do when the engine can't do something. Read it before changing `project.json`.
- `play-the-game`: how to play, test and film. Read it before testing.

`./nako update` replaces both skills and `./nako` itself with the newest ones, so keep what is special to this game here, in `GAME.md` or in a skill with another name.

## Rules

- What the player sees, hears and reads belongs here. What any game could use belongs in the engine, switched on from `project.json`.
- The engine is public. Put no names, art or story of this game in it, and none in its commits or pull requests.
- Write a decision into `GAME.md` when it is made. Keep ideas apart from decisions.
- Keep the source of every asset, and its licence if it isn't ours.
- A new thing one can do gets a test in `tests/`. A bug gets one that fails before the fix.
