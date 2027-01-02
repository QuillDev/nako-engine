---
name: play-the-game
description: Use to play, test, film or look at a Nako Engine game, to find a bug in one, or before saying that a change to it works.
---

# Play the game

The engine boots the game with a mouse and keyboard of its own and films it at 30 frames a second. It doesn't follow the real clock, so the same steps always play the same. It never touches anyone's saved games: saving and going on works within one run.

## Find your way: live

```sh
./nako live start
./nako live '[{"click":"new","until":{"scene":"room"}}]'
./nako live '[{"hold":["w"],"seconds":2},{"press":"e"}]'
./nako live end
```

Each answer says where you are, what is near, the counts and what you can do now (`can`). Look at `build/live/now.jpg` too: a button can work and still be drawn wrong. The game stands still between orders and ends by itself two minutes after the last one. Always `end` it. `build/live/live.mp4` is the film, and `build/live/steps.json` plays it all again.

## Keep it: tests

A test is a list of steps in `tests/NAME.json`. Start from `build/live/steps.json`, cut what isn't needed and add an `until` wherever something has to be true.

```json
[{"click": "new", "until": {"scene": "room"}},
 {"press": "e", "until": {"needs": [{"count": "stars", "least": 1}]}},
 {"press": "f", "until": {"talk": true}}]
```

| Step | |
|---|---|
| `press` | tap a key, such as `"e"`, `"Enter"`, `"Escape"`, `"ArrowUp"` or `" "` |
| `hold` | keep keys down for `seconds`, such as `["w","d"]` |
| `click` | a layer, or something standing in the world, by its id. Or use `at:{x,y}` |
| `drag`, `to` | take a layer to another, or to `at` |
| `look` | turn in first person, in pixels of mouse movement |
| `seconds` | how long it takes, or how long to wait for `until`. Half a second, or ten with `until` |
| `until` | `scene`, `state`, `shows` (a layer), `can` (part of what one can do), `talk`, `needs` |

- `until` is the only thing that fails a test. Steps without one only show that nothing broke on the way.
- **A misspelled field is skipped without a word** in a test. `./nako live` does say so, so try new steps there first.
- Wait for what should happen, not for a number of seconds.
- A click or key that comes while someone is still busy, or a line is still typing, is ignored. Wait with `can` until the game offers it, then do it. At the end, check something that is only true if all of it worked, like a plant that grew.
- In first person, turn with `look`, then `hold` the walking key `until` the prompt is in `can`.
- Saving and going on can be tested within one run, as in `tests/pause-and-go-on.json` of the starter. That a save from an older version still loads can't: try that by hand, in the browser too.
- Test what one can do, not how it looks. For looks, watch the film.

`./nako test` leaves `build/test/NAME.mp4` and a log beside it. With `engine-render` there is also `NAME-0.jpg` and so on, how each step ended. `./nako film steps.json` films something that isn't a test.

## Before you say it works

1. `./nako test` passes.
2. You looked at the pictures of what changed.
3. The opening still works from a fresh start.
4. For a release, `./nako web`, then play that page in a real browser: sound starts at the first click, and try a narrow window and touch.

Say what you didn't try. The film runs at a fixed speed, so it says nothing about how fast the game runs for a player.
