# File-driven games

Put `project.json` next to `assets/registry.json`. Use the existing registry format with `Texture`, `Model` and `Sound` assets. Sounds are 16-bit WAV at 48000 Hz. In a browser, sound starts after the first click or key press. Layers and world objects refer to ids, not paths. Use `{"assets":[]}` for an input-only project. Keep the game and its assets in their own repository.

```json
{
  "width": 320, "height": 180, "start": "a",
  "scenes": [
    {"id":"a", "layers":[{"id":"area", "w":80, "h":60}],
     "events":[{"on":"Click", "target":"area", "scene":"b"}]},
    {"id":"b", "layers":[], "events":[{"on":"KeyDown", "key":"Enter", "scene":"a"}]}
  ]
}
```

After the [native build](README.md#try-it):

```sh
build/editor --check-project DIR
build/editor --trace DIR inputs.json
build/editor --play DIR
./build-player.sh DIR output.html
```

`--check-project` resolves ids, loads the registry, checks clip ranges and font coverage, then composes the first frame without opening a window. `--trace` also prints one JSON snapshot after each input, including the active scene and state, layer values and positions, camera, animation and turns. No renderer is started. Add `--reduced` to any native command for reduced motion. The browser package contains every registry entry, not just the starting scene. Only package trusted folders with assets meant to ship.

The browser player shows a moving bar until the first frame, or “Loading…” with reduced motion. To customize it, add `"loading": {"image":"ui.brand.logo", "background":"#101020", "color":"#ffaabb"}` to `project.json`. All three fields are optional. Use a small registered PNG or JPEG texture: the packer embeds it in the page so it appears before the game downloads.

For the example above, this `inputs.json` visits `a`, `b`, then `a`:

```json
[{"phase":"Down","x":10,"y":10},{"phase":"Up","x":10,"y":10},{"phase":"KeyDown","key":"Enter"}]
```

### Playing from a list of steps

`build/editor --record DIR steps.json OUT 1280 720` plays a project without a window, with its own mouse and keyboard, and films it at 30 frames a second. It doesn't follow the real clock, so the same steps give the same film.

```json
[{"click":"start", "until":{"scene":"yard"}},
 {"hold":["w"], "seconds":2},
 {"press":"e", "until":{"talk":true}},
 {"drag":"flask", "to":"pot", "seconds":1}]
```

A step can `press` a key, `hold` some, `click` a layer or something standing in the world by its id, `drag` a layer, `look` around in first person, or only wait for `seconds`. `until` waits for a `scene`, `state`, visible layer (`shows`), conversation (`talk`), counts (`needs`) or something to do (`can`, part of its text in the log), and the run ends there, with an `error` in its log, if that doesn't happen in time. See [Step](engine/steps.blood).

`OUT` gets `film.mjpeg`, `sound.wav` and `log.json`. The log has the scene, state, counts and last frame of every step, and `can`: each key and layer that did something at that point. In a world it also has `at`, where the player stood, and `things`, what there was to walk to. `bags` has what is carried. Start with `[]` to see what the opening scene offers, then add steps. To make a video: `ffmpeg -framerate 30 -i film.mjpeg -i sound.wav -pix_fmt yuv420p film.mp4`. Saved games aren't read or written.

To steer a game while it runs, use `build/editor --live DIR INBOX OUT 1280 720`. Put steps in the folder `INBOX` as `1.json`, such as `{"steps":[{"press":"e"}]}`, then `2.json` and so on. Write each under another name first and then rename it, so it is never read half done. Each is answered with `1.reply.json`, a log of those steps, and `1.jpg`, what it looks like now. `0.reply.json` is how it begins. Between orders the game stands still, so the same orders play the same again. A step that can't be done is an `error` in the answer and the game goes on. `{"end":true}` finishes the film, and so do two minutes without an order.

## Authoring

[Project, Scene, Layer, Event and Edit](engine/project.blood) define the fields and defaults. Coordinates are top left, in logical pixels. Times are seconds. A scene has an ordered `layers` array, back to front. Omit content for an invisible hit region. Images default to natural size; specify `w,h` for hit testing or scaling. `parent` inherits visibility and position from an earlier layer. `enabled:false` turns off that layer's pointer handling without hiding it. `camera:{x,y,follow}` scrolls the world, optionally centering on a named layer. Put `screen:true` on a root to ignore scrolling. `crop` clips to a screen rectangle.

For dialogue, layer a panel, portrait and `text` over a running world, or put them in a separate scene. Supply `font:{image,chars,columns,w,h,advance}`: a white transparent bitmap sheet of equal cells in `chars` order, left to right, then down. With `detail:2` the sheet is drawn at twice those sizes, so letters stay sharp in a larger window. `color` is a decimal RGB integer. Use explicit newlines. The frame budget is 1024 images including glyphs.

`boxes` describe panels and buttons without a picture. Each has an `id`, a `fill`, a `border` width in `ink`, and `round` corners. A layer names one in `box`, and it fills that layer beneath its image and text. `color` on a box replaces the layer's, so a highlight can recolor a white label too. Leave out `fill` for only a border, or for nothing until it changes. `pad:{x,y}` moves the layer's text in from the corner. Set `box` in an edit to change it. For hand-drawn UI, use `image` as before.

```json
"boxes":[{"id":"card", "fill":16777215, "ink":0, "border":6, "round":20},
         {"id":"row"}, {"id":"row-over", "fill":14737632, "round":12}]
```

`around` lists later layers that a layer grows and shrinks to fit, leaving `pad` on each side. It counts only the ones showing, and hides when there are none. Nothing can use such a layer as its `parent` or `beside`.

A layer with `view:{world,actor,...}` places a live 3D world at `x,y,w,h`. Use model objects, not editor cubes. There is one such view per scene, with one animated object named by `actor`. The sky is transparent unless specified. `span` selects orthographic height; zero uses perspective. `play:{clip,from,to}` selects a named GLB animation range. `looping` repeats it. `still` and `hold` select a reduced motion sample and duration. For pointer tracking, `look` names a layer whose center is the origin, `source` a draggable layer. `aim` and `sway` name nodes in the view, `basis` a joint for reorienting the axes, `gain` radians per pixel, `limit` maximum rotations. `blend` is a second sample time in the clip; `weight` controls how much to mix in on focus, hover or drag.

### Optional jiggle physics

An animated actor can give soft parts their own follow-through. Weight a region to a helper joint that follows its support at rest. Add `NAKO_jiggle` to the GLB's `extensionsUsed` and put this entry in its top-level `extensions`:

```json
"NAKO_jiggle": {"springs": [
  {"joint": 7, "point": {"x": 0, "y": 1.2, "z": 0.1}, "hz": 3, "damping": 0.4, "limit": 0.02, "gain": {"x": 0.6, "y": 1, "z": 0.6}}
]}
```

`joint` is a skin joint index, once per helper. `point` is the point to follow in mesh bind space, in metres. The engine tracks its animated position after blending and before cloth simulation. It offsets only that joint's skinning matrix, not its children. Use a leaf joint and blend its weights back into the support at the edges. `hz` is the natural frequency (0.1 to 60), `damping` the damping ratio (0.01 to 1, where 1 removes oscillation), `limit` the maximum travel in metres (positive). Optional `gain` scales each model axis from 0 to 1 after limiting; omit the whole vector for full motion, or give only the axes that should move. Stills and reduced motion use the authored pose. Hidden actors and clip changes start fresh; loops keep their momentum.

### Optional soft tissue

For self-contact on an animated actor, put `NAKO_tissue` in the GLB's top-level `extensions` and list it in `extensionsUsed`. Include both the pressing surface and the surface that yields. The player finds opposing surfaces after posing the skin, without named collision pairs or animation events. Other actors, world objects and cloth are separate. Stills and reduced motion use the ordinary skin.

```json
{"root":0,"radius":0.01,"regions":[{"material":{"softness":0.8,"elasticity":0.5}},{"material":{"softness":0}}],
 "panels":[{"part":0,"rows":12}],"zones":13,"influence":14}
```

* `root` is a uniformly scaled skin joint. Work in bind-space metres. `radius` is the radius of an inward contact sample at each vertex. Use outward triangle winding and enough vertices to resolve a dent. Keep vertex spacing smaller than the radius and penetration well below two radii. This is sampled contact, not continuous collision detection.
* `panels` select skinned triangle parts by zero-based index. Each `rows` points to an unsigned SCALAR accessor with a row per vertex. Share a row across a seam only for identical positions, joint indices and weights. Use every row. Normals are recomputed across seams. Don't also assign these parts to cloth.
* `zones` is an unsigned SCALAR accessor of region indices, one per row. `influence` is a float SCALAR accessor of the same length, from 0 (rigid, ordinary skin) to 1 (full response). Rigid rows still press into soft ones.
* Each region has a `material` with controls from 0 to 1. `softness` sets its share of compression against other soft surfaces, zero for hard. `spread` and `bulge` control how far the dent travels and how much the rim rises. `elasticity` controls recovery speed; zero keeps the dent. `bounce` controls spring damping. Defaults are 0.5 except `softness` (required) and `bounce` (0). The simulation resets on clip changes or when hidden, not at loop boundaries.
* For a knee, a region can also specify `bend:{upper,lower,start,pivot,end,center,radius}`. Give the two skin joint indices, bind-space `{x,y,z}` points at the proximal joint, rotation pivot, distal joint and soft center, and the joint radius in metres. The straight limb runs down Y with the front toward positive Z. Fade `influence` out along both ends. This supports the front and folds the back before surface contact. No bend is needed for contact itself.

### Optional cloth

For an animated actor, put `NAKO_cloth` in the GLB's top-level `extensions` and list it in `extensionsUsed`. Keep the usual skin as the fallback for still instances and reduced motion. The simulation uses metres in bind space, relative to the uniformly scaled `root` joint. Use the model's joint order and triangle part order. Set `gravity:{x,y,z}`, `drag` per second and `iterations` (1 to 32 constraint passes per step). `substeps` (1 to 8, default 1) multiplies the 120 Hz simulation rate for stiffer fabric at higher cost. Optional `bumpers` are joint-driven capsules: `{joint,a:{x,y,z},b:{x,y,z},radius}`. Optional `friction` is a nonnegative coefficient of sliding resistance at body and cloth contacts, zero by default.

The following fields reference binary accessors. Indices are unsigned integers, all other values are floats.

* `points` (VEC4) holds cage positions and attraction to the skin in s⁻². Negative pins the point, zero lets it hang. `joints` and `weights` are VEC4s per point. Weights sum to one.
* `links` (VEC2) pairs cage indices. `compliance` (SCALAR) gives each pair's softness, zero for a fixed length. Optional `lengths` (SCALAR) gives each link’s unstretched length in metres, for example from a flat pattern. Without it the starting positions set the lengths. Include diagonals for shear and softer links across folds for bending.
* For self-contact, supply `faces` (VEC3 of cage indices per triangle) and a positive `thickness` in metres. Start without intersections and use a thickness smaller than the narrowest triangle altitude. Points resist crossing nearby faces, not edge against edge. Use more substeps for fast motion or fine folds.
* `indices` and `influence` (SCALAR) map cage displacements to the detailed surface. `ends` (SCALAR) gives each row's exclusive end in those arrays, starting the first row at zero. Row weights sum to one. For a one-to-one map use consecutive indices, weights of one and ends starting at one.
* `panels` lists `{part,rows,smooth}`. `part` is the zero-based part number. `rows` references one SCALAR row index per mesh vertex. Reuse a row across a seam to share motion and normals. Set `smooth:false` to keep original normals on trim.

## First person

On a perspective `view`, add `first_person` instead of `follow`. `at` is the starting point on a level floor. `height` raises the eye above it. The view's `yaw` and `pitch` are radians, initially facing negative Z at zero. `lens` is the tangent of half the vertical field of view. The camera stays put across state changes, even when a state `holds`. Disable the view layer to return the pointer for a menu. In the browser click to capture the mouse, Escape to release it. A `Look` signal carries relative pixel motion in `x,y`.

```json
{"first_person":{"at":{"z":3},"speed":2,"reach":1.5,"solids":[{"min":{"x":-1,"z":-1},"max":{"x":1,"y":2}}]}}
```

Set `forward`, `left`, `back`, `right` (default `w`, `a`, `s`, `d`), `sensitivity` in radians per pixel, `speed` in metres per second and `radius` for clearance. `solids` are explicit world boxes for both walking and sight, independent of model geometry. An optional `sound` plays every `stride` metres at `loud` volume.

Give each prompt layer a `focus` box in the same coordinates. Only the nearest enabled prompt under the centre of the view within `reach` shows, including its children. Bind `{"on":"Use","target":"lever","key":"e","state":"pulled"}` to use the focused `lever` layer. Use ordinary layer edits to change a prompt or hide it when the action is no longer available.

## Components

Define reusable groups in `components` alongside `scenes`. An instance is a layer. It draws its own content first, then its parts, then the next layer. Definitions can nest earlier definitions. A part without a parent follows its instance; `parent` and `beside` inside a definition refer to earlier local parts.

```json
{
  "width":320, "height":180, "start":"menu",
  "components":[
    {"id":"strip", "layers":[{"id":"button", "right":2, "y":2, "w":16, "h":16, "image":"ui.action.ok"}]},
    {"id":"panel", "layers":[{"id":"footer", "component":"strip", "right":0, "bottom":0, "h":20}]}
  ],
  "scenes":[{"id":"menu", "layers":[
    {"id":"left", "component":"panel", "w":90, "h":70},
    {"id":"right", "component":"panel", "x":100, "w":180, "h":110,
     "parts":[{"id":"footer.button", "image":"ui.action.cancel"}]}
  ], "events":[{"on":"Click", "target":"right.footer.button", "set":[{"id":"right", "visible":false}]}]}]
}
```

On a child, `right` with a fixed `w` pins its right edge that many pixels from its parent's right edge, ignoring `x`. Without `w`, it stretches from `x` to that inset. `bottom` works the same way with `h` and `y`. Give the parent a size on that axis. For a resizable frame, pin fixed corners and stretch only the strips between them.

Use `parts` to override `box`, `image`, `text`, `color` or `visible` on an instance. At load, parts become ordinary layers with dotted ids for input, edits and traces. Keep these ids unique. Expansion allows up to 4096 added layers across definitions and scenes. The frame budget still applies.

## Sprites, standing drawings and talks

A layer can hold a tile map in `tiles` and animated `sprites` that walk with held keys and stop at solid tiles and each other's `body`. See [TileMap and Sprite](engine/tiles.blood). `camera.follow` can name a sprite.

In a `view`, `stands` puts flat drawings upright in the 3D world. They walk on its solid models and cast shadows. `follow` names the one the camera keeps to, and `uses` says what it can do beside another. `soft:true` blends their edges, and `detail:2` draws the view at twice the window's pixels. Each one can set its `girth`, the `step` it climbs, and how far `ahead` and how much higher or lower (`rise`) it can use things. The view's `pull` is how quickly the camera catches up. A drawing's `mark` is a model shown at its feet while it can be used, such as an outline on the ground. See [Standee and Use](engine/stands.blood).

A use with a `scene` is a door. It can also say where to `arrive:{at,face,clip,flip}`. Without that, one stands where one was last. Events with a `scene` take `arrive` too. A use with `by_itself:true` needs no key and happens as soon as the followed drawing comes within reach, like a road that leads out of sight. It doesn't happen again before one has left it, so the way back can be right where one arrives.

Without a `scene`, `arrive` only moves the one who uses it, such as onto a bench. In a clip with `rests:true` a drawing uses nothing else until it walks again, so a bench and a chair need no state of their own.

By default the followed drawing uses what it faces. Give the view an `arm` in metres and the mouse chooses instead: what it points at within that distance, or farther out, whatever lies that way. What is faced still counts when there is nothing there, and once one has walked that far from where the mouse last moved. Put `Mouse` in a use's `keys` to use it with a press on the world. A finger only uses what it lands on.

`counts` are whole numbers kept through every scene. Edits add to them with `count` and `by`, `needs` tests them, `{id}` in text shows one and `meter` fills a picture by it. See [Count and Need](engine/counts.blood).

To carry things, list `items:[{id,name,image,most}]` and `bags:[{id,slots,hand,start:[{item,n}]}]`. The first `hand` slots of the first bag can be held, one at a time. Needs, edits and text name an item like a count, which is how many are in the first bag. A need with `held:true` wants it in hand, `room` wants space for that many, and `from` and `until` are the hours a shop is open. What doesn't fit in the bag is lost, so ask for `room` first. An edit with `hold` takes the slot with that number in hand, and `hold_by` goes that many further and around. See [Item, Bag and Pocket](engine/bags.blood).

A layer with `pocket:{bag,at,shows}` shows a slot, from 1, or the one in hand at 0. `shows` is `Slot`, `Picture`, `Count` or `Name`. Pressing a `Slot` holds it, and `on` is the box it wears then. With `to` naming another bag, like a chest, what is in it goes there. With `to` naming its own bag, it changes places with what is in hand.

`talks` are conversations with lines that type out, and choices that change counts or lead to another talk. `talk_box` names the layers, buttons, keys and voices they use. Its highlights (`over` and `on`) name boxes for layers that have a `box`, and images otherwise. A key or button that does `Leave` lets the player back out at any point. A choice with a `state` ends the talk and puts the scene in that state. See [Talk and TalkBox](engine/talk.blood).

`talk_box` also sets the pacing: `pauses` after chosen letters, `auto_wait`, `auto_letter` and `skip_wait`. `bob` moves the waiting mark, `name_side` places the name, and `remembers` limits the log. When there are fewer answers than `choices`, they use the last ones, or the first with `from_first`. `ask` names a layer that only shows while there are answers, such as a heading.

## World time and saves

Every sprite, standing drawing and count is an entity that lasts for the whole run, so a scene is as it was left when someone comes back. Give a drawing `stages:[{id,clip,seconds,next}]` for anything that changes over time, such as a plant or a lamp. It starts in the first, and an edit with `stage` moves it to another. A clip with a `model` shows that 3D model instead of its cells, with its own light and shadow, so a plant can grow as drawings and ripen into a model. The drawing's `turn` is how many degrees such models turn. The model needs no joints, and nobody stands on it or bumps into it beyond the drawing's `radius`. Stages run on world time, also in scenes nobody is in. World time stops during a conversation and in a state with `holds:true`.

What is in each bag and which slot is in hand are saved too. When a count becomes an item, an older save puts that many in the first bag.

To save, give the project a `save` folder name and put `saves:true` on the scenes to save in. An event with `resume:true` goes on from the saved game, and a layer with `saved:true` only shows while there is one. A save holds only positions, clips, stages and counts that changed, by id, so art and text can change under it. Layers, 3D model animation and the conversation log aren't saved. Renaming a scene, drawing or count loses what was saved for it.

An event with `fresh:true` and a `scene` begins a new game, with everything as at the start. With `slots` on the project, someone can keep that many games side by side. Put a `slot` from 1 on the events that begin or resume one. Saving goes to the one being played. A new game only takes the place of an old one in its slot once it is saved, so ask before that. A layer with a `slot` only shows while that slot has a saved game, and its text shows the counts, `{day}` and `{time}` of it. Without a `slot`, `resume` goes on with the one played last. To save and leave, put `{"save":true}` in the `set` of the event that leads to the title.

Both players save every `save_every` seconds of play (180 unless set) and on closing. The native one writes under `nako-games` in the local application data folder, one file for each slot, the browser one to local storage. A save that can't be used is moved aside.

A game written in code gets the same file handling. Implement `save` and `resume` on its `engine.native.Program` and call `play(state, "My game", "scene.json", false, SavePlan { folder: "my-game" })`. What the text holds is up to the game.

## Days

Give the project a `clock:{seconds,start,minutes,twelve}` for days of 24 hours. One lasts `seconds`, and the first begins at hour `start`. `{day}` and `{time}` in text show it, moving on every `minutes`. World time drives it, so it also stops in conversations and in states with `holds:true`, and it is saved.

A world's `hours` say how the light looks at certain hours, and it changes evenly between them: `sky`, `sun`, `light`, `light_color`, `dark`, `dark_color`, `bloom`, `drawings` for the colour standing drawings are seen in, and `lamps` for how strongly lamps shine. Put lamps in the world's `lamps:[{at,size,color}]`, with `shadows:true` and `surface_lamps:true` so they light the ground. In a `soft` view they light standing drawings too. The four that count most near the camera are used. A standing drawing's `glow` names a second sheet, laid out like its own, of only what gives off light.

A stage with `at` instead of `seconds` goes on to `next` at that hour. An edit with `until` skips to the next time it is that hour, with everything that happens on the way, and one with `save:true` saves the game. Together they make sleeping. See [Clock and Hour](engine/clock.blood).

With `surface_lamps:true`, a world's `lamp_shadows` from 0 to 1 has the two strongest lamps near the camera cast shadows that dark. Under a lamp a standing drawing's shadow is at most as long as the drawing is tall, times the `long` of the world's `shadow`, and one with a `glow` has none. While they shine, the sun's shadows only reach as far as its two nearest views: about 24 metres from the camera in the corners of a wide picture, and about 40 straight ahead. An hour's `shadows`, also from 0 to 1, is how much of the sun's shadows is left then, so they can fade at night.

## Rain

A world's `rain:{amount}` makes it rain, from 0 to 1. `light`, `shadows`, `tint`, `sky`, `lamps` and `bloom` say how full rain changes the light, and less rain changes it less. `color`, `cover`, `long`, `wide`, `many`, `speed` and `wind` shape the drops. Rain goes on through conversations. It makes no sound and waters nothing by itself.

Level ground gets wet where its glTF material has `"extensions":{"NAKO_wet":{"amount":0.5,"dark":0.35}}`. `amount` is how much of it stands under water in full rain, and `dark` is how much darker rain makes the rest. `puddles` is the colour of the water, and `layout` is a whole number that picks where the puddles lie. Drops leave rings in them. They mirror lit lamps, and with `shadows:true` on the world and some `bloom` also what stands around them, as clearly as `mirror` says.

A standing drawing that walks through a puddle sends waves out every `stride` metres and kicks up `splash` drops. The waves stay in their own puddle and come back off its shore once. With reduced motion the rain stands still and steps make no waves. See [Rain](engine/rain.blood).

## Window size and touch

Without more, a project keeps its shape and a window of another shape gets bars. With `fills:true` on the project the window has more room instead. Each `screen` layer takes up as much of it as its `grow:{x,y}` says, from 0 to 1, and `side:{x,y}` says how much of the rest lies left of and above it. Give a world and full-screen covers `grow` 1, and a clock in the top right corner `side:{"x":1,"y":0}`. Left out, a layer keeps its size and stays in the middle. A world shows as much as before, in the window's shape. A `crop` moves with its layer.

On a phone held upright a wide project gets tiny. Give it `small:{w,h,least}`. Where one of its pixels would be smaller than `least` of the page's, they get larger, as long as `w` by `h` of them still fit. With `{"w":720,"h":720,"least":0.65}` a 1280 by 720 project shows as 720 by about 1600 on such a phone. Layers give up what is missing in the same shares in which they take extra room, or as `shrink:{x,y}` says, from 0 to 1. Keep menus within `w`, and let wide panels shrink. Talk text wraps to the width its layer has then.

For a map, put a layer with `pin:{stand,left,top,right,bottom}` in the layer with its picture. It stays where that drawing stands. The four numbers are the metres of the world at the edges of the picture.

A layer with a size and a `stick:{base,knob,reach,dead}` is a thumbstick for touch screens. A finger that lands on it walks whoever the `walk` keys do, whichever way it is from the middle of `base`. `base` and `knob` name the layers that show it, where you put them. The knob follows the finger up to `reach` pixels, and walking starts `dead` of the way there, from 0 to 1. Make the layer somewhat larger than `base`, so a thumb needn't be exact. Another finger can press other things meanwhile. It only shows to fingers, never to a mouse.

In `first_person`, push the stick up to walk where you face. Drag with another finger to turn at the view’s `sensitivity` per project pixel. Start the drag away from buttons and other interactive layers. A `Press` without a target uses the background instead of letting a drag turn the view.

A layer with a size and a `button:{key,near}` taps that key when it is pressed. Give a touch screen one for each key a game needs. While the followed drawing is beside something it can use with the key, the button wears the box `near` and shows the picture that use names in `button`. In first person, `near` lights the button when the prompt in sight has a `Use` for that key. Otherwise it looks as the layer says. Buttons hide while a conversation or a state with `holds:true` stops the world. `only:"Touch"` on any layer shows it just to fingers, and `only:"Mouse"` just to a mouse and keyboard, such as a hint that names a key. In the browser each finger counts. In native windows touch still works as one mouse. See [Stick](engine/stick.blood).

## Live settings

A world's `shadow:{dark,soft,long,turn,hue,tint}` says how the sun's shadows look at every hour. Without it they look as they always did.

A layer with a size and a `slider:{sets,least,most,step}` changes a setting while the game runs. Its box and picture show from the left up to where it is, so put a second layer behind it for the empty part. Settings last across scenes for this run, not in a save. Name the ones to remember for the next run in the project's `keeps`, such as `["Volume"]`. They are kept beside the saves, for every slot.

`sets: "Volume"` scales the loudness of new sound cues from 0 (mute) to 100. `sets: "MouseSensitivity"` scales each first-person view's `sensitivity` by a positive percentage, and `sets: "TextSpeed"` how fast conversations type. All start at 100. For example, `{"sets":"MouseSensitivity","least":25,"most":200,"step":5}` lets players turn at a quarter to twice the usual speed. Use `{MouseSensitivity}%` to show the value.

For lighting, use `ShadowDark`, `ShadowSoft`, `ShadowLong`, `ShadowTurn`, `ShadowHue`, `ShadowTint` or `Hour`. `Hour` needs a `clock` and only moves the light: nothing grows on the way and the day stays the same.

`sets: "Rain"` sets how hard it rains, from 0 to 1, in a world that has `rain`. Give it `amount:0` to start dry.

Text shows a setting where it has its name, as in `{ShadowDark}`. An edit with `copy` puts text on the clipboard, with the same names filled in, and one with `reset:true` puts back what the sliders changed, except the hour. A state with `stops_clock:true` keeps the hour still while everyone goes on walking. Linux windows can't copy yet. See [ShadowStyle and Slider](engine/settings.blood).

## Events

The first `states` entry runs its `set` on arrival. An event applies `set` edits in order, then enters `state` (preserve layers and playback) or `scene` (fresh layers and clocks). Only explicit links change scenes. Edits name a layer by `id`; missing fields stay unchanged. Use `x,y` to place or `dx,dy` to move, `text` for dialogue, `image` to swap assets, `box` to restyle a panel, `visible` to reveal a group, `play` to start an animation. Local bindings take priority over scene bindings. For the same input and target the first matching binding wins.

Scenes change at once unless the project has a `passage:{color,out,wait,back}`. Then every one fades into `color` within `out` seconds, stays so for `wait` and the next comes up within `back`. Whoever walks out keeps walking meanwhile, and nothing else can be done until the other scene is there.

In any `set`, `{"sound":"sound.ui.click","loud":0.6}` plays a registered sound once in both ears, even if the event changes scenes. `loud` ranges from 0 (silent) to 1 (default). Give the edit an `id` to change a layer at the same time, for example `{"id":"status","text":"Ready","sound":"sound.ui.ready"}`. The player queues up to eight sounds between audio updates, including talk voices.

`Down` sends `Press` to the top interactive target or an untargeted background binding. `Up` on the same target sends `Click` unless dragged. `Move` updates `Hover` and `Leave`. Hits default to the layer bounds or use local rectangles in `hit`, with optional `ellipse:true`. A `drag` specifies left/top/right/bottom limits on the layer origin. `Drag` fires when movement first passes `threshold`, `Drop` on release. For a positive `loop_area` in square pixels, `Cross` fires once when the path encloses enough area and returns within `closure` times its length of the start. `Loop` overrides `Drop` on that release. `Exit` clears uncaptured pointers; `Cancel` also abandons capture.

`KeyDown` and `KeyUp` match `key`. A key binding with a `target` only applies while that layer is visible and enabled. List several bindings for one key in preference order to skip unavailable choices, or put an untargeted fallback last. When a targeted key enters a state, a resting pointer won't change the selection until it moves again.

The mouse wheel is a key as well: `WheelUp` and `WheelDown`, once for each notch.

`Tick` advances `seconds` (up to 60 per input). `After` fires once after `seconds` from state or scene entry. `Hover` can wait until a minimum state age in seconds. `Finish` fires once at the end of non-looping playback. An idle player sleeps until the next input.
