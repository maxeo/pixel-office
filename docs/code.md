# How the code is laid out

*[Italiano](codice.md)*

JavaScript with no libraries and no build step, plus a reader in Python. The drawings are rectangles of pixels written in the code: no images to load.

## The files

| File | Job |
|---|---|
| `server.mjs` | the start |
| `collector.mjs` | gathers the data and prepares the state |
| `check.mjs` | checks the types in `settings.json` and `workers.json` |
| `history.mjs` | finished things and durations, on disk |
| `serve.mjs` | serves the page and checks where a request comes from |
| `parsers.mjs`, `team.mjs` | turn the text they are given into data; pure functions |
| `running.mjs` | the Windows process lists: which builds and emulators are running and whose they are |
| `registry.py` | reads the T3 Code database |
| `registry.mjs` | from the database rows to floors, people and events |
| `lang/` | every text, in Italian and English, and the name of the project |
| `pushes.mjs` | when a push to GitHub went out, from the git logs |
| `cards.mjs` | the written pieces of the cards |
| `office.html` | structure and style of the page |

In the `office/` folder:

| File | Job |
|---|---|
| `office.mjs` | the centre: takes the state, moves the people, answers mouse and keyboard |
| `scene.mjs` | from the state to who is where, doing what |
| `feed.mjs` | the round of the data, which goes on even after an error |
| `events.mjs` | what changed between two states |
| `boss.mjs` | the scenes between the boss, the agents, the courier and whoever leads a floor born from another |
| `entrance.mjs` | the empty room: who leaves, when, and the ways whoever leads the floor runs back in |
| `switches.mjs` | the scene of whoever switches provider or subscription: who waits for a turn and which tag shows meanwhile |
| `parcel.mjs` | the parcel that leaves when a project publishes to GitHub |
| `grades.mjs` | the table of model grades: the only place to update |
| `actors.mjs`, `path.mjs` | walks, poses and routes |
| `plan.mjs` | the floor plan: sizes, furniture, places, passages |
| `view.mjs` | one frame: what goes in front and what behind |
| `furniture.mjs`, `sprites.mjs`, `font.mjs` | the drawings |
| `blocks.mjs` | how the room fits the page: whole, or in two halves on a narrow screen; which page is needed |
| `canvas.mjs` | the drawings kept aside: where they live and when they are redone |
| `overlay.mjs`, `bubbles.mjs`, `phrases.mjs` | cards, bubbles and list; the words |
| `schedule.mjs` | the automations in words |
| `tower.mjs` | the tower: rows, ladders, rides in the lift |
| `works.mjs` | the works on the tower: floors that open and close, ladders that are built and taken down, windows that light up |
| `wreck.mjs`, `crane.mjs` | the dismantling of a floor: what happens at every moment, and the drawings |
| `order.mjs` | the order of the floors: from scratch when the page opens, then only a floor that is called goes up |
| `hoist.mjs` | a floor going up on the winch: timings and drawings |
| `resting.mjs`, `parcels.mjs` | idle floors: which ones, after how long (`REST_HOURS`), and the porter's scene, forwards and backwards |
| `demo.mjs` | the made-up data of the demo |

The road of a piece of data: `collector.mjs` → `/state.json` → `translate` (from codes to words) → `floorView` (one floor) → `placeBodies` (a place for everyone) → `drawScene`.

The canvas is 640×296 pixels, on a grid of 8. There are two plans, chosen by `usePlan`: with the builds and without; this PC is in both. The files of the page are read again at every request: just reload. After a change to the server files run `start.ps1`.

**Narrow screen.** Up to 700 pixels wide, or with the phone turned (`viewOf` in `blocks.mjs`), `office.mjs` gives the page the class `phone`: all its style is under that name in `office.html`. `inside` tells whether the room or the tower is shown, and the address decides it (`floor=`). The room is drawn aside and copied to two canvases, cut at `CUT`: a new piece of furniture must not sit across that line. When the room is not on the screen nothing is drawn.

**Small screen.** If the page is low and wide and the tower does not fit beside the room, the class is `compact`: the room is whole and nothing scrolls. The tower opens with `palazzo` in the address. At a whole scale the pixels stay sharp, even by dropping up to 10 of them at the sides: no writing goes there. Otherwise the room is drawn aside and brought to the size of the screen by mixing the neighbouring pixels (`mixPixels`).

## The texts

They live only in `lang/it.mjs` and `lang/en.mjs`, with the same keys. The server sends codes, not sentences, for example `['steps', 3, 9]`, and the page translates them: two open tabs can have different languages. `T` changes with the language, so read it when you use it, never in a constant at the top of a file. `?lang=it` in the address chooses the language for that tab.

Whoever writes to the agents may have a name (`person`) or not: every sentence must work in both cases, without assuming a gender.

The writing on the canvas uses a font drawn in `font.mjs`. A new sign has to be added there; a test checks that they are all present and that the plates are wide enough.

## Adding an object

1. **Place**: a constant in `plan.mjs`; if it is in the way, in `obstacles` too.
2. **Drawing**: a function in `furniture.mjs`, made of `box`, `frame` and `label`.
3. **On stage**: `add(ground line, [x, y, width, height], drawing)` in `drawStill` (`view.mjs`), and `light(...)` to light it up.
4. **Click**: an entry in `targets()` (`office.mjs`) with the same id used in `light`.
5. **Card and list**: a case in `cardOf` and a line in `renderList` (`overlay.mjs`).
6. An example in `demo.mjs` and a line in [symbols.md](symbols.md).

## Adding a scene

1. **Fact**: an event in `events.mjs` (from the state) or in `eventsOf` of `registry.mjs` (from the messages). It needs a stable id, so that it does not repeat.
2. **Acting**: for the boss and the courier, a method of `BossScenes` with the same name as the type of the event; for the others, a case in `direct` (`office.mjs`). Moves are given with `actor.act([{ go }, { pose, ms, run }])`.
3. **Words**: a joke and the fact in `lang/`, used by `phrases.mjs`.
4. A moment in `demo.mjs`, and a test with the fake stage of `office.test.mjs`.

Style rules: no flashing, no overlaps, no text that changes quickly. A joke must not look like data; if something is not known, say so.

## The tests

```powershell
node --test
```

They take about fifteen seconds and touch no real data: the database is a small fake one made on the spot. Without Python or Git for Windows the tests that need them are skipped and say why; on GitHub they must all run.

To look at the page without opening it:

```powershell
node tools/screenshot.mjs "http://localhost:8790/office?demo&lang=en&from=12" 1920x1080 .data/test.png 4000
```

`390x844@3` instead of the size pretends to be a phone. `from` starts the demo from that second. The last argument, optional, is JavaScript to run before the picture. Pictures for the documentation come **only** from the demo.

To try a change next to the real page use other settings and another port, from Git Bash: `SETTINGS=.data/test.json PORT=8791 node server.mjs`.
