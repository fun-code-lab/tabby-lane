# Tabby Lane — Specification

Version 1.0 · 2026-12-17

## 1. Overview

Tabby Lane is a free, open-source 2D side-view pixel-art game that runs in the browser and is published on GitHub Pages. The player is a street cat who wanders along Tabby Lane, a small neighbourhood street, and slips into its buildings, yards and drains. Every place holds a short minigame (30–60 s) built around **one verb**: sneaking, jumping, herding, keeping a rhythm, aiming, climbing. Clearing minigames opens more of the street; stars reward mastery; cans collected along the way decorate the cat's den.

**Goals**

- Playable within 10 seconds of opening the page, with keyboard, gamepad or touch.
- **Comfortable, never punishing:** instant restart, soft failures with a comic reaction, hazards announced before they hit.
- **Normal is a real challenge.** Relaxed lets anyone see everything; Normal asks for a few attempts per minigame; Challenge asks for practice. The game is not finished in one afternoon on Normal.
- The whole game logic is testable in Node, without a browser.
- All art and sound are produced by the agents as source code: no external art tools, no binary art sources.

**Out of scope** (do not build, do not prepare for): online play, backend, accounts, leaderboards, analytics, cloud saves, more than one save slot, a level editor, procedural levels, rooftop zone, the rival-cat race and the tightrope minigames (DECISIONS #12), multiplayer, achievements beyond stars, cutscenes beyond the final ending, voice, languages other than English and Spanish, portrait-mode play, PWA/offline install, control remapping, image files produced outside this repository's code.

**Identity:** Tabby Lane belongs to the genre of *Alley Cat* (1983) but must not copy it: not its name, its cat's look, its rooms (fishbowl, mice from holes in cheese, birdcage, sleeping dog's room, bookshelf, spider web, Cupid's room), its sounds, or its outdoor layout of a fence with bouncing bins and clotheslines leading to windows. No name, sprite or sound may come from any other game. The product name is written once, in `src/app/config.ts`.

## 2. Glossary

| Term | Meaning |
|---|---|
| World pixel | One pixel at the base resolution of 480×270. The screen shows an integer multiple of it |
| Step | One simulation tick, 1/60 s |
| Street | The hub: a side-scrolling street the cat walks along. It holds places |
| Place | A spot on the street (door, window, gate, manhole…) that opens one minigame |
| Minigame | A 30–60 s challenge with one verb, its own rules and one scene |
| Attempt | One play of a minigame, from its start to clear, fail or quit |
| Cleared | A minigame whose goal was met at least once, at any difficulty |
| Gate | The rule "N minigames cleared" that unlocks a place |
| Can | An optional collectible inside a minigame |
| Stars | 0–3 per minigame and difficulty (FR-6) |
| Setback | A soft failure: the cat loses time or position, the attempt continues |
| Difficulty | Relaxed, Normal or Challenge (FR-7) |
| Sprite sheet | Pixel art written as data: frames of palette characters (§7.1) |
| Rig | A part-based animation that moves sprite parts by code (§7.2) |
| Den | The cat's box in the alley, decorated with items bought with cans (FR-23) |

## 3. Functional requirements

### Cat and controls

**FR-1 — Cat movement.** The cat walks, jumps, crouches and acts.
- Horizontal acceleration and braking are quick; facing follows the last horizontal input.
- Jump height depends on how long jump is held (cut on release).
- **Coyote time:** jumping is allowed for 6 steps after leaving a ledge. **Jump buffer:** a jump pressed up to 6 steps before landing happens on landing.
- **Crouch** (down): lower hitbox; walking while crouched is **sneaking** (half speed, quieter, FR-16).
- **Action** is contextual: hide, pick up/drop, paw, pose, interact with a place.
- Movement modes tune these numbers per minigame (§6.4): `platform`, `sneak`, `carry`, `climb`, `ride`.
- Every number lives in `src/core/balance/cat.ts`.

**FR-2 — Inputs.** Every screen and minigame uses only five game inputs — left, right, up/jump, down, action — plus pause and restart.

| Device | Move | Jump | Down | Action | Restart | Pause / back |
|---|---|---|---|---|---|---|
| Keyboard | Arrows or `A`/`D` | `Space`, `↑` or `W` | `↓` or `S` | `E`, `Z` or `Enter` | `R` | `Escape` |
| Gamepad | D-pad or left stick | Bottom face button | D-pad/stick down | Left or right face button | Select/Back | Start |
| Touch | On-screen left/right | On-screen jump | On-screen down | On-screen action | On-screen restart | On-screen pause |

- Keys are positional (`KeyboardEvent.code`).
- Touch buttons appear when the last input came from touch (or always/never, by setting), sit over the edges of the field without hiding the cat's path, and are at least 44×44 CSS px.
- In portrait orientation on a touch device, the game pauses and asks to rotate the device.

### Street and progression

**FR-3 — The street.** A side-scrolling street with a camera that follows the cat, parallax layers and ambient life (pigeons, hanging laundry, lit windows). It has **no hazards**: nothing in the street can fail or hurt the cat.
- Each place has a visible marker. Pressing action at a place opens its **place card**: name, verb icon, stars per difficulty, best time and cans, and *Play*. A locked place shows its gate ("Clear 3 minigames — 1/3").
- After an attempt the cat reappears in front of the place it entered.
- The pause menu lists every unlocked place and moves the cat there (fast travel).
- The street grows by phase: 2 screens in P2, 4 in P3, 7 in P4–P5 (§7.4).

**FR-4 — Gates ("N of M").** Each place opens when the number of distinct cleared minigames, at any difficulty, reaches its threshold (§7.4). There is never a single minigame that blocks progress. A place whose minigame does not exist yet shows "Coming soon" (only in builds of an unfinished phase).

**FR-5 — Minigame frame.** Every minigame shares the same frame:
- **Intro card** (max. 2 s, skippable): the goal in one line and the inputs it uses, as icons.
- **HUD:** time left, goal progress, cans found/total, difficulty.
- **Instant restart:** restart puts the minigame back to its start in under 1 s, without screens.
- **Pause:** resume, restart, settings, back to the street.
- **End:** clear, fail (time out or a minigame's own failure) or quit. The results card shows the outcome, stars earned, best, and *Retry* / *Street*. Retry is the default focus.
- Every failure and setback plays a comic reaction of at most 1 s (shake, puffed fur, dust cloud) and its sound.

**FR-6 — Stars.** Per minigame and per difficulty: 1 star = cleared; 2 stars = cleared with every can; 3 stars = cleared with every can **and** the minigame's mastery condition (§FR-10 to FR-22). The best result per minigame and difficulty is kept.

**FR-7 — Difficulty.** Three levels: **Relaxed**, **Normal** (default) and **Challenge**. It can be changed at any time from settings or pause and applies from the next attempt. Each minigame has its own table of numbers for each level (`src/core/balance/<minigame>.ts`). Targets, checked with bots (§8):
- Relaxed: a reasonable player clears every minigame in 1–2 attempts.
- Normal: a reasonable player needs about 2–5 attempts; 3 stars need real practice.
- Challenge: clearing needs practice; 3 stars are for experts.
- Every level must be solvable: a perfect bot clears it on every seed.

**FR-8 — Cans.** Each minigame has 3–5 cans, some on riskier routes. Collecting is optional. The den wallet (FR-23) counts, per minigame and difficulty, the best number of cans of a cleared attempt: replaying does not farm cans.

**FR-9 — Determinism and seeds.** Every attempt starts from a seed. The same minigame, difficulty, seed and inputs give the same result in Node, Chromium and Firefox.

### MVP minigames

Each minigame lists: place · verb · duration on Normal · rules · clear · mastery · what changes with difficulty. Numbers not given here are chosen in the subtask and kept in its balance file.

**FR-10 — The Travelling Box** (`box-trip`, *La caja viajera*) · building lobby · **stealth by sight** · 60 s.
- The lobby is two screens wide. The cat enters on the left and must reach the open lift on the right.
- **Watchers:** the concierge patrols around the desk and turns on a timer; a neighbour crosses the lobby; a courier comes in and out. Each watcher has a **vision cone** (§6.5) drawn on screen.
- A **detection meter** per watcher fills while the cat is visible inside its cone (faster when closer) and drains otherwise. A full meter = **caught**: the concierge carries the cat back to the last checkpoint (setback) and the meter resets.
- **Hiding spots:** a cardboard box the cat can get under and walk in slowly (seen only if it moves inside a cone at close range), a plant, a laundry basket and a pram. Some move: a neighbour may pick up the laundry basket and carry it (with the cat inside) to another spot; the courier may load the box onto a trolley and wheel it away.
- Clear: reach the lift. Mastery: never caught and clear in ≤ 40 s. 3 cans.
- Difficulty: cone length and width, fill and drain rates, watchers' speed and turn timer, number of fixed hiding spots.

**FR-11 — Kitchen Chaos** (`kitchen`, *La cocina peligrosa*) · kitchen · **jump** · 45 s.
- Platform route over counters, shelves and the fridge to the fish on the far shelf.
- Hazards are always announced: falling pots (shadow 45 steps before), swinging pans (visible arc), steam jets (glow and hiss 40 steps before), the cook's broom sweep (wind-up 30 steps). A hit is a setback: knock-back and 2 s lost.
- Clear: reach the fish. Mastery: no hits and ≤ 30 s. 4 cans.
- Difficulty: warning times, hazard frequency, broom reach, time limit.

**FR-12 — Kitten Daycare** (`kittens`, *La guardería*) · courtyard · **herding** · 45 s.
- Three kittens (four on Challenge) wander towards hazards: the courtyard edge, a puddle, the street gate. Action picks a kitten up by the scruff (one at a time, `carry` mode) and drops it in the basket; kittens leave the basket again after a while.
- A kitten that reaches a hazard is **lost** (it runs off to a neighbour, comically). Too many lost = fail (Relaxed 2, Normal 1, Challenge 0 allowed).
- Clear: survive the time. Mastery: no kitten lost and ≥ 8 rescues. 3 cans.
- Difficulty: kitten speed and curiosity, time in the basket, number of hazards.

**FR-13 — Biscuit Making** (`kneading`, *Amasar*) · bedroom · **rhythm** · 40 s.
- The owner naps; the cat kneads the owner's belly following their breathing. Beats are shown by the rising chest and a soft pulse; left and right must alternate on each beat.
- A beat hit within the window adds purr; a miss or a wrong paw fills the **stir meter**. A full stir meter wakes the owner = fail.
- The pattern changes: sighs (pause), snores (double beat), tempo drifts.
- Clear: reach the end with the owner asleep and ≥ 70 % hits. Mastery: ≥ 95 % hits. Cans: 3 "dream bubbles" on harder bars.
- Difficulty: hit window (in steps), tempo range, pattern complexity, stir per miss.
- Beats are scheduled in simulation steps; the music clock follows the simulation, never the reverse.

**FR-14 — Bottle-Cap Golf** (`cap-golf`, *Golf de tapón*) · hallway · **aim with physics** · 60 s.
- Three short holes in a row: swat a bottle cap along the floor, over rugs and ramps, off skirting boards, into the gap under a sofa or fridge.
- Aim with up/down among 5 fixed angles; hold action to charge power (the bar rises and falls), release to swat. The cat walks to the cap between shots.
- The cap slides with friction (tiles slide, rugs brake), bounces off walls and drops off steps. A dog crosses now and then and nudges the cap.
- Clear: all 3 holes within par + allowance (Relaxed +6, Normal +3, Challenge +1) before the time ends. Mastery: total ≤ par. 3 cans hit by the cap on the way.
- Difficulty: allowance, power-bar speed, dog frequency.

**FR-15 — Rising Water** (`rising-water`, *El agua creciente*) · drain under the manhole · **timed climb** · 50 s.
- A vertical shaft: ledges, pipes, crates on chains and moving platforms. The camera follows upwards.
- Water rises in **waves**: a rumble and ripples announce each rise (60 steps), it rises for 2 s, then stops for 2 s.
- Water touching the cat: on Relaxed it is a setback (the cat is tossed onto the nearest ledge above the water and loses 2 s); on Normal and Challenge it is a fail, except that Normal gives one **lifebuoy** per attempt that turns the first touch into the Relaxed setback.
- Clear: reach the hatch at the top. Mastery: ≤ target time and no lifebuoy used. 4 cans.
- Difficulty: rise height per wave, pause length, lifebuoys.

### Extra minigames (P4)

**FR-16 — Quiet, Please** (`library`, *Silencio, por favor*) · library · **stealth by noise** · 60 s.
- Reach the warm radiator at the end by jumping along shelves and tables. Every landing makes noise according to fall height and surface (wood, carpet, paper stack, wobbly book pile); sneaking is silent, running is not.
- A **hush meter** fills with noise and drains slowly. Full: the librarian goes "shh!" and puts the cat back at the last checkpoint (setback).
- Clear: reach the radiator. Mastery: hush meter never above half. 4 cans.
- Difficulty: noise per surface, drain rate, number of noisy surfaces.

**FR-17 — Strike a Pose** (`plush-shop`, *El maniquí*) · toy shop window · **freeze in a pose** · 50 s.
- The cat crosses a shop window full of plush cats towards the stockroom. The clerk turns round on a timer, announced by her humming stopping.
- When she looks, a cue shows the pose of the nearby plushies: sitting (up), lying (down) or paw raised (action). The cat must be still in that pose within the window. Wrong pose or moving = **suspicion** +1; 3 = caught = fail.
- Clear: reach the stockroom. Mastery: no suspicion. 3 cans.
- Difficulty: warning time, pose window, how often she turns.

**FR-18 — Cushion Tower** (`cushion-stack`, *La escalera de cojines*) · living room · **push and stack** · 60 s.
- A treat sits on a high shelf. Push cushions, a basket and a stool (heavy, slow) along the floor, drop them off ledges to stack them, and climb. A ball rolls and cannot be stacked.
- One hand-made layout per difficulty. A *reset room* action is not needed: restart is instant.
- Clear: grab the treat before the owner returns (time). Mastery: ≤ par pushes. 3 cans on hard-to-reach furniture.

**FR-19 — Moth and Lamp** (`moth`, *La polilla de la farola*) · the street at night · **chase** · 45 s.
- Moths flutter around a street lamp on erratic but readable paths. Catch them by jumping into them from bins, a bench and a postbox. Falling leaves act as decoys.
- Combo: catches less than 3 s apart.
- Clear: catch 8 (Relaxed 5, Challenge 11). Mastery: 14 catches or a combo of 5. Cans: 3 on high spots.
- Difficulty: moth speed, decoys, number of moths at once.

**FR-20 — Trolley Dash** (`cart-run`, *Huida en el carrito*) · supermarket car park · **auto-runner** · 45 s.
- The cat rides a shopping trolley rolling down the car park ramp. Left/right brake or push (speed within a band); jump hops the trolley over bumps; down ducks under barriers.
- Obstacles: cones, reversing cars (reverse lights 60 steps before), puddles (slow down), kerbs. A hit is a **wobble**; the third wobble tips the trolley = fail.
- Clear: reach the bottom gate. Mastery: no wobble. 5 cans along the route.
- Difficulty: speed band, obstacle density, warning time.

**FR-21 — The Hoist** (`hoist`, *El montacargas*) · building site · **timed climb with a ride** · 60 s.
- Climb scaffolding to the top. A builders' hoist goes up and down on a cycle and stops briefly at each floor: riding it skips floors, missing it costs time. Planks swing; buckets fall (announced).
- Clear: reach the top. Mastery: ≤ target time. 4 cans.
- Difficulty: hoist cycle, stop length, hazard frequency.

### Final challenge and den (P5)

**FR-22 — Vet Escape** (`vet-escape`, *La huida del veterinario*) · vet clinic at the end of the street · **all verbs** · 120 s.
- Three chained sections with a checkpoint between them: (1) sneak through the waiting room past the receptionist and other pets (stealth by sight); (2) cross the storeroom over shelves while boxes fall (jump); (3) dash along the corridor to the front door as an auto-runner.
- Opens at 10 cleared minigames. Clearing it the first time plays the ending (a short scene in the street) and the credits.
- Mastery: never caught and ≤ target time. 5 cans.

**FR-23 — The den.** A cardboard box in the alley at the start of the street, open from the first moment it exists (P5).
- A catalogue of 8 cosmetic items (blanket, bowl, scratching post, lamp, plant, cushion, poster, toy mouse), each with a price in cans and one fixed slot.
- Wallet = cans counted by FR-8 − cans spent. Buying places the item; items can be shown or hidden. No gameplay effect.
- Prices add up to about 70 % of the cans available on Normal across all minigames.

### Platform

**FR-24 — Screens.** Title (Continue, New game, Settings, Credits), street, place card, intro card, HUD, pause, results, settings, credits, den, rotate notice, art preview (development builds only, §7.3). Every screen can be used with keyboard alone, gamepad alone or touch alone. The game pauses when the tab loses focus.

**FR-25 — Settings.** Difficulty, music volume, effects volume (0–100 %), language, screen shake on/off, touch buttons (auto/always/never), full screen. They persist on the device.

**FR-26 — Languages.** English and Spanish. The first visit uses the browser language (Spanish if it starts with `es`, English otherwise).

**FR-27 — Saving.** One save on the device, written after every attempt, purchase and setting change. "New game" asks for confirmation and erases it. A corrupt or unknown save is reported once and replaced by a new game; it never crashes the page.

**FR-28 — Sound and music.** Every jump, landing, catch, setback, failure, clear, star, can, menu move and confirmation has a sound effect synthesised at run time with ZzFX. Music is played by an in-house step sequencer with ZzFX instruments (§6.7): a street theme (day and night variants), a minigame theme per verb family, and the kneading beat. Audio starts after the first user gesture.

**FR-29 — Art as code.** Every sprite, tile and background is pixel art written as data in `src/art/` (§7.1), checked by a validator and turned into textures at start-up. Animations use frame sequences and rigs (§7.2). A development page shows every sprite and animation for review (§7.3).

**FR-30 — Art approval.** After the art spike (P1) the user reviews the art preview. P2 does not start until `DECISIONS.md` contains an entry titled "Art spike approved" (written by the user, or by an agent on the user's explicit instruction). Changes the user asks for are made as new subtasks before P2.

## 4. Non-functional requirements

**NFR-1 — Determinism.** `src/core` uses no `Math.random`, `Date`, `performance`, timers, or trigonometric, exponential or logarithmic functions (only `+ − × ÷`, `Math.sqrt`, `abs`, `min`, `max`, `floor`, `ceil`, `round`, `sign`, `trunc`, `imul`). Curves are tables of constants. The same inputs give the same world hash in Node, Chromium and Firefox.

**NFR-2 — Layering.** `src/core` is pure TypeScript with no Phaser, DOM or storage; `src/art` data and validator are pure too. Enforced by ESLint and by type-checking them without the `DOM` library.

**NFR-3 — Performance.** 60 fps on an integrated-GPU laptop and on a mid-range 2022 phone. One simulation step of any minigame takes < 0.5 ms on average in Node. Textures generated from data in < 500 ms. Initial JavaScript ≤ 650 KB gzip.

**NFR-4 — Privacy.** No request to another origin, no cookies, no telemetry, no external fonts. The production page carries a CSP with `default-src 'self'` and no `unsafe-eval` or script `unsafe-inline`.

**NFR-5 — Untrusted storage.** Stored data is validated against its schema; unknown fields and out-of-range values are rejected or clamped; nothing read from storage can crash or freeze the page.

**NFR-6 — Compatibility.** Current desktop Chromium and Firefox and mobile Chromium (Android, emulated in tests) are tested; Safari and iOS are best effort. Landscape only on phones. Minimum viewport 640×360 CSS px.

**NFR-7 — Accessibility.** Menus are semantic HTML with visible focus and WCAG AA contrast, without serious axe violations. Nothing is told by colour alone (cones, meters and stars also differ by shape or pattern). `prefers-reduced-motion` turns shake and flashes off by default. Nothing flashes more than 3 times per second. Touch targets ≥ 44×44 CSS px.

**NFR-8 — Hosting.** Static files served from a sub-path (`/<repository>/`). Storage keys start with `tabbylane.` because GitHub Pages shares one origin among all projects of a user.

**NFR-9 — Licences.** MIT for the code. Runtime dependencies only MIT, ISC, BSD, Apache-2.0 or 0BSD. All art and music are original, written in this repository.

**NFR-10 — Maintainability.** TypeScript `strict`; zero lint warnings; line coverage of `src/core` and of `src/art/format` ≥ 90 %. Balance numbers only in `src/core/balance/`.

**NFR-11 — Readability of the pixel art.** One world pixel is always drawn as a square of N×N screen pixels with integer N (letterboxed); no sprite is scaled by a non-integer factor; no smoothing.

## 5. Stack and commands

| Component | Version |
|---|---|
| Node.js | ≥ 22.12 (developed on 26) |
| TypeScript | 6.0.x (**not** 7: `typescript-eslint` 8.75 requires `< 6.1`) |
| Phaser | 4.3.x (**Phaser 4**: check its API in `node_modules/phaser/types` and `node_modules/phaser/skills`, not from memory of Phaser 3) |
| Vite | 8.4.x |
| Vitest + coverage-v8 | 5.1.x |
| jsdom | 31.x (DOM unit tests only) |
| Playwright + axe | 1.66.0 exact / 4.14.x |
| ESLint + typescript-eslint | 10.x / 8.75.x |
| Prettier | 3.10.x |
| ZzFX | 1.4.x |
| tsx | 4.x (scripts) |

Runtime dependencies: `phaser` and `zzfx`, nothing else.

The same commands work on Windows, Linux and macOS:

| Purpose | Command |
|---|---|
| Install | `npm ci` |
| Dev server | `npm run dev` (art preview at `/art.html`) |
| Full unit suite | `npm test` |
| Coverage with thresholds | `npm run test:coverage` |
| Slow simulations | `npm run test:slow` (`*.slow.test.ts`) |
| Type check | `npm run typecheck` |
| Lint and format check | `npm run lint` |
| Art validation | `npm run art:check` (part of `npm test` too) |
| Production build | `npm run build` (to `dist/`) |
| E2E | `npm run e2e` (builds in `e2e` mode to `dist-e2e/`, then Playwright: desktop Chromium, desktop Firefox, mobile Chromium) |
| Release checks | `npm run check:release` |
| Difficulty report | `npm run sim:difficulty` (from P2.S7) |
| Update golden runs | `npm run golden:update` (from P2.S13) |

## 6. Architecture

### 6.1 Principle

The simulation is a pure function of state and input. Everything else observes it.

```
input devices ─► GameInput ─► core step (street or minigame) ─► SimEvent[] ─► renderer (Phaser)
                                     │                                     ├─► audio (ZzFX + sequencer)
                                     └── state (read only) ────────────────┴─► HUD / screens (DOM)
```

Phaser only draws: no Phaser physics, input, audio or text. Menus, cards and HUD are HTML over the canvas, so they are accessible, translatable and testable. The renderer may interpolate between steps but never changes the state.

### 6.2 Source layout

```
src/
  core/                     pure TypeScript (NFR-1, NFR-2)
    balance/                cat.ts  difficulty.ts  <minigame>.ts  den.ts
    math/                   vec.ts  rect.ts  rng.ts  fixed-step.ts  hash.ts  tables.ts
    physics/                body.ts  solids.ts  collide.ts  platforms.ts
    cat/                    controller.ts  modes.ts
    stealth/                cone.ts  detection.ts  hides.ts  noise.ts
    framework/              minigame.ts  attempt.ts  stars.ts  events.ts  registry.ts
    minigames/<id>/         world.ts  step.ts  index.ts   (one folder per minigame)
    street/                 street.ts  places.ts  gates.ts
    progress/               progress.ts  wallet.ts
    den/                    catalogue.ts  den.ts
  art/
    format/                 palette.ts  sheet.ts  tiles.ts  rig.ts  validate.ts   (pure)
    sprites/                cat.ts  human.ts  kitten.ts  dog.ts  props/*.ts …
    tiles/                  lobby.ts  street.ts  kitchen.ts …
    rigs/                   cat-tail.ts …
    index.ts                registry of every sheet, tileset and rig
  render/                   textures.ts  scene-base.ts  street-scene.ts  minigame-scene.ts
                            views/<id>.ts  effects.ts  camera.ts  rig-player.ts
  audio/                    sfx.ts  sequencer.ts  songs/*.ts  output.ts
  input/                    keyboard.ts  gamepad.ts  touch.ts  devices.ts
  ui/                       screen-manager.ts  focus.ts  hud.ts  screens/*.ts  styles.css
  platform/                 storage.ts  settings.ts  save-store.ts
  i18n/                     index.ts  en.ts  es.ts
  app/                      config.ts  session.ts  app.ts  e2e-hook.ts
  preview/                  art-preview.ts   (art.html entry, dev and e2e builds only)
  main.ts
tests/support/              builders, input scripts, bots/<id>.ts
tests/golden/               golden runs
e2e/                        Playwright specs
scripts/                    check-release.mjs  sim-difficulty.ts  golden-update.ts  art-check.ts
```

Unit tests sit next to the code as `*.test.ts`; whole-attempt simulations are `*.int.test.ts`; those over 5 s are `*.slow.test.ts`; E2E tests are `e2e/*.spec.ts`.

Dependency rules, enforced by ESLint `no-restricted-imports`:
- `core` imports only `core`. `core/minigames/<id>` imports `core` but not another minigame's folder.
- `art/format` imports nothing outside itself; `art/sprites|tiles|rigs` import only `art/format`.
- `render`, `audio`, `ui` may read `core` and `art`; nothing imports `render`, `audio` or `ui` except `app` and `preview`.
- Only `platform/storage.ts` touches `localStorage`.

### 6.3 Core API

```ts
type Difficulty = 'relaxed' | 'normal' | 'challenge';

interface GameInput {            // one per step, already merged from every device
  left: boolean; right: boolean; up: boolean; down: boolean; action: boolean;
  jumpPressed: boolean; actionPressed: boolean;   // edges in this step
}

interface MinigameDef<S> {
  id: MinigameId; verb: Verb;
  create(seed: number, difficulty: Difficulty): S;
  step(state: S, input: GameInput): SimEvent[];     // mutates state, returns events
  status(state: S): 'running' | 'cleared' | 'failed';
  result(state: S): AttemptResult;                  // cleared, cans, cansTotal, mastery, steps, score
  hash(state: S): string;                           // for determinism and golden tests
}
```

- `framework/attempt.ts` wraps a `MinigameDef`: time limit, pause-free stepping, restart (= `create` with the same seed), final result and stars (`stars.ts`).
- `framework/registry.ts` lists every minigame; adding one is one line.
- Events are plain data (`{ type: 'landed', x, y, surface }`), the only way the renderer and audio learn what happened.
- The street is a simulation too (`street/street.ts`): the cat in `platform` mode, places, ambient actors (seeded) and the "enter place" event.

### 6.4 Physics and the cat

- Positions in world pixels as numbers; velocities in px/step. Axis-separated movement against solid rectangles, one-way platforms and kinematic moving platforms that carry what stands on them. No slopes, no rotation.
- `cat/controller.ts` turns `GameInput` into velocity using the numbers of the current mode (`modes.ts`): `platform` (default), `sneak` (crouched, half speed), `carry` (slower, lower jump), `climb` (grabs pipes and ladders with up/down), `ride` (on a vehicle: input changes the vehicle, not the cat).
- Coyote time and jump buffer (FR-1) are in the controller and work in every mode that can jump.

### 6.5 Stealth

- Side view, so a vision cone is a horizontal wedge: from the eye point, along the watcher's facing, up to range `R`, with half-height growing linearly from `h0` to `h1`. A point is inside if `0 < dx·facing ≤ R` and `|dy| ≤ h0 + (h1 − h0)·|dx|/R`. Line of sight is blocked by occluder rectangles (segment–rectangle test, arithmetic only).
- The cat is **hidden** when its hitbox is inside a hiding spot's cover box and it is crouched and still (or sneaking inside a box, FR-10). Visible cat inside a cone fills that watcher's meter at a rate scaled by distance.
- `noise.ts` (FR-16): each landing makes noise = table[surface] × fall-height factor; sneaking makes none.
- These modules are shared by `box-trip`, `library` and `vet-escape`.

### 6.6 Rendering

- Base resolution 480×270 world pixels, scaled by the largest integer that fits, letterboxed (NFR-11). Phaser `pixelArt: true`, no anti-aliasing, `roundPixels`.
- Layers: far background, middle, actors, foreground (passes in front of the cat), effects. Parallax for street layers.
- Every texture comes from `art/` data through `render/textures.ts` at boot. Rigs are played by `render/rig-player.ts`.
- One view module per minigame (`render/views/<id>.ts`) maps its state and events to sprites, cones, meters and effects.

### 6.7 Audio

- `audio/sfx.ts`: a typed table from event type to a ZzFX sound, with a cap of 8 at once.
- `audio/sequencer.ts`: a pure step sequencer — songs are patterns of notes (instrument, pitch, length) at a tempo; it outputs which notes start on each audio tick. `output.ts` plays them with ZzFX through one `AudioContext` started on the first gesture. Volumes per channel (music, effects).
- `kneading` takes its beats from its simulation state; the sequencer only decorates them.

### 6.8 Session and screens

- `app/session.ts` runs the fixed-step loop (accumulator, at most 5 steps per frame), pauses on blur, and switches between street and minigame states.
- `ui/screen-manager.ts` shows one screen at a time over the canvas and moves real DOM focus. Screens are listed in FR-24.
- `app/e2e-hook.ts` is bundled only in `e2e` mode and exposes `window.__tabbylane` (§8).

## 7. Data

### 7.1 Sprite sheets and tiles

```ts
export const cat: SpriteSheet = {
  id: 'cat', frameW: 32, frameH: 32, anchor: { x: 16, y: 31 },
  animations: {
    idle: { fps: 6, loop: true, frames: [ [ '................................', /* 32 rows */ ] ] },
    walk: { fps: 10, loop: true, frames: [ /* 6 frames */ ] },
  },
};
```

- One character per pixel: `.` transparent, `0`–`9` and `a`–`v` the 32 palette entries of `palette.ts`.
- **Palette:** one closed palette of 32 colours, designed for this game in P1.S1, with a fixed role per range (outlines, cat furs, skin tones, clothes, warm interiors, cool exteriors, highlights). No colour outside it, ever.
- **Tiles:** 16×16 tiles in tilesets with the same encoding; backgrounds are tilemaps (arrays of tile ids per layer) plus prop sprites.
- **Sizes:** cat 32×32; humans 32×48 (one base body, variants by palette swap of the clothes/hair/skin ranges and by overlay parts); kittens 16×16; dog 40×32; props free but multiples of 8.
- **Validator** (`art/format/validate.ts`, run by `npm run art:check` and by a unit test over the whole registry): exact frame sizes; only legal characters; anchor inside the frame; no empty frame; every animation has its declared frame count; tile ids in range; **consistency guard** between consecutive frames of the same animation — opaque-pixel count changes ≤ 20 % and bounding box moves ≤ 3 px per side, unless the animation is marked `transform: true` (e.g. a squash). Problems are reported with sheet, animation, frame, row and column.

### 7.2 Rigs

A rig moves parts (each a sprite frame with a pivot) over time with keyframes of integer pixel offsets, horizontal flip, frame swaps and squash/stretch scale. No free rotation. Used for the cat's tail and ears, breathing, landing squash and comic reactions, so fewer hand-drawn frames are needed.

### 7.3 Art preview

`art.html` (dev and e2e builds only, never in `dist/`): a grid of every sheet, animation, tileset, background and rig, each looping at ×1 and ×4, with play/pause, frame stepping, a background colour switch (light, dark, scene) and the validator's report. It is the page the user approves art on (FR-30).

### 7.4 Places and gates

| Place | Minigame | Gate (cleared) | Phase |
|---|---|---|---|
| Building lobby door | `box-trip` | 0 | P2 |
| Kitchen window (house 1) | `kitchen` | 1 | P3 (locked "Coming soon" in P2) |
| Manhole | `rising-water` | 2 | P3 (locked "Coming soon" in P2) |
| Courtyard gate | `kittens` | 1 | P3 |
| Bedroom window (house 2) | `kneading` | 2 | P3 |
| Hallway cat flap (house 1) | `cap-golf` | 3 | P3 |
| Street lamp (night) | `moth` | 3 | P4 |
| Library door | `library` | 4 | P4 |
| Toy shop window | `plush-shop` | 4 | P4 |
| Living-room window (house 3) | `cushion-stack` | 5 | P4 |
| Car park ramp | `cart-run` | 6 | P4 |
| Building site fence | `hoist` | 7 | P4 |
| Vet clinic door | `vet-escape` | 10 | P5 |
| Alley box | den | 0 | P5 |

The table lives in `src/core/street/places.ts`.

### 7.5 Storage

`platform/storage.ts` is the only user of `localStorage`. Keys: `tabbylane.save` and `tabbylane.settings`, each an envelope `{ version, data }`.

```ts
interface SaveV1 {
  results: Record<MinigameId, Partial<Record<Difficulty, {
    cleared: boolean; stars: 0|1|2|3; bestSteps: number | null; bestCans: number; attempts: number;
  }>>>;
  cansSpent: number;
  den: { owned: DenItemId[]; hidden: DenItemId[] };
  endingSeen: boolean;
  lastPlace: PlaceId | null;
}
```

Every read is validated (NFR-5); a failed read gives a new game and a one-time notice.

## 8. Test strategy

| Level | What | Tool and location | When | Command |
|---|---|---|---|---|
| Unit | One module; DOM modules with jsdom; art validator over every sheet | Vitest, `src/**/*.test.ts`, `scripts/**/*.test.ts`, `tests/*.test.ts` | After every subtask, the full suite | `npm test` |
| Integration | Whole attempts simulated in Node with scripted inputs: physics, cat, stealth and a minigame together | Vitest, `*.int.test.ts` | Same, they are fast | `npm test` |
| Slow simulation | Difficulty ladder and solvability with bots, over many seeds | Vitest, `*.slow.test.ts` | Phase gates | `npm run test:slow` |
| E2E | The built game in desktop Chromium, desktop Firefox and mobile Chromium (touch, landscape) | Playwright, `e2e/*.spec.ts` | Phase gates | `npm run e2e` |
| Regression | Everything above, plus golden runs per minigame and street (from P2.S13) | Vitest, `tests/golden/` | Every gate and the final one | gate commands in `orchestrator.json` |

**Bots** (`tests/support/bots/<id>.ts`): every minigame has a deterministic bot with a **skill** parameter (reaction delay in steps and aim noise from a seeded generator). The **difficulty ladder** test of each minigame checks over 40 seeds that:
- a perfect bot (skill `perfect`) clears Relaxed, Normal and Challenge on every seed (solvability);
- a `reasonable` bot (reaction 12 steps) clears Relaxed ≥ 90 %, Normal 35–75 %, Challenge 5–40 %;
- clear rates never increase with difficulty.
`npm run sim:difficulty` prints these rates for every minigame, so tuning is measured, not guessed.

**E2E hook:** `window.__tabbylane`, only in `e2e` builds: `ready`, `state()` (screen, place, minigame, difficulty, status, progress summary), `startMinigame({ id, difficulty, seed })`, `advance(steps)`, `input(partialGameInput, steps)`, `hash()`, `gotoPlace(id)`, `resetSave()`. E2E tests advance the game through it, never with sleeps.

Rules:
- **Non-regression:** the full unit suite runs after every subtask; each gate runs the tests of **all** phases so far.
- **Bugs:** every bug fixed gets a test, written first, that fails without the fix.
- **Golden files:** changing an approved golden run requires a `DECISIONS.md` entry explaining why the new result is right.
- **Determinism:** fixed seeds and fake clocks; no test depends on real time, order or network.
- **Flaky tests:** never skipped or silently retried (Playwright `retries: 0`). Fix it, or mark the subtask `BLOCKED`.
- **Test integrity:** tests are never deleted, skipped or weakened to get a green build.
- **Look at the result:** a subtask that changes what is drawn takes a Playwright screenshot and looks at it (or checks its pixels).
- **What tests cannot tell:** whether it looks good and is fun. The user approves the art after P1 (FR-30) and can ask for changes at any time through new subtasks.

### Traceability

| Requirement | Tests |
|---|---|
| FR-1 | `core/cat/controller.test.ts`, `core/cat/controller.int.test.ts` |
| FR-2 | `input/keyboard.test.ts`, `input/gamepad.test.ts`, `input/touch.test.ts`, `input/devices.test.ts`, `e2e/touch.spec.ts` |
| FR-3 | `core/street/street.test.ts`, `ui/screens/place-card.test.ts`, `e2e/street.spec.ts` |
| FR-4 | `core/street/gates.test.ts`, `e2e/street.spec.ts` |
| FR-5 | `core/framework/attempt.test.ts`, `ui/screens/results.test.ts`, `e2e/minigame-frame.spec.ts` |
| FR-6 | `core/framework/stars.test.ts` |
| FR-7 | `core/balance/difficulty.test.ts`, `core/minigames/*/*.slow.test.ts` |
| FR-8 | `core/progress/wallet.test.ts` |
| FR-9 | `tests/determinism.int.test.ts`, `e2e/determinism.spec.ts`, `tests/golden/golden.int.test.ts` |
| FR-10 | `core/minigames/box-trip/*.test.ts`, `e2e/box-trip.spec.ts` |
| FR-11 | `core/minigames/kitchen/*.test.ts` |
| FR-12 | `core/minigames/kittens/*.test.ts` |
| FR-13 | `core/minigames/kneading/*.test.ts` |
| FR-14 | `core/minigames/cap-golf/*.test.ts` |
| FR-15 | `core/minigames/rising-water/*.test.ts` |
| FR-16 | `core/minigames/library/*.test.ts`, `core/stealth/noise.test.ts` |
| FR-17 | `core/minigames/plush-shop/*.test.ts` |
| FR-18 | `core/minigames/cushion-stack/*.test.ts` |
| FR-19 | `core/minigames/moth/*.test.ts` |
| FR-20 | `core/minigames/cart-run/*.test.ts` |
| FR-21 | `core/minigames/hoist/*.test.ts` |
| FR-22 | `core/minigames/vet-escape/*.test.ts`, `e2e/ending.spec.ts` |
| FR-23 | `core/den/den.test.ts`, `ui/screens/den.test.ts`, `e2e/den.spec.ts` |
| FR-24 | `ui/screen-manager.test.ts`, `e2e/menus.spec.ts`, `e2e/a11y.spec.ts` |
| FR-25 | `platform/settings.test.ts`, `e2e/menus.spec.ts` |
| FR-26 | `i18n/i18n.test.ts` |
| FR-27 | `platform/save-store.test.ts`, `e2e/save.spec.ts` |
| FR-28 | `audio/sfx.test.ts`, `audio/sequencer.test.ts` |
| FR-29 | `art/format/validate.test.ts`, `art/registry.test.ts`, `e2e/art-preview.spec.ts` |
| FR-30 | `scripts/art-approval.test.ts` |
| NFR-1 | `tests/layering.test.ts`, `tests/determinism.int.test.ts` |
| NFR-2 | `tests/layering.test.ts` |
| NFR-3 | `tests/performance.int.test.ts`, `scripts/check-release.test.ts` |
| NFR-4 | `e2e/smoke.spec.ts`, `app/csp.test.ts` |
| NFR-5 | `platform/storage.test.ts`, `platform/save-store.test.ts` |
| NFR-6 | `e2e/smoke.spec.ts`, `e2e/touch.spec.ts` |
| NFR-7 | `e2e/a11y.spec.ts`, `render/effects.test.ts` |
| NFR-8 | `e2e/smoke.spec.ts`, `platform/storage.test.ts` |
| NFR-9 | `scripts/check-release.test.ts` |
| NFR-10 | coverage thresholds in `vitest.config.ts` |
| NFR-11 | `render/scaling.test.ts`, `e2e/smoke.spec.ts` |

## 9. Overridden defaults

| Default | Here | Reason |
|---|---|---|
| Angular front end | TypeScript + Phaser, menus in plain HTML | It is a game; a UI framework adds weight and no value (DECISIONS #3) |
| Java / Maven | Not applicable | No backend |
| All text in i18n files | Kept, with `en` and `es` | — |
