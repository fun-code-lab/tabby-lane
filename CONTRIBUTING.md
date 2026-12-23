# Contributing to Tabby Lane

The game is built in small, tested steps. Read `docs/specs/SPEC.md` (what to build),
`docs/specs/DECISIONS.md` (binding decisions) and `AGENTS.md` (the working protocol) first. This file is the short version for the three things people add most: a minigame, art, and a golden run.

## Setup and checks

Node 22.12 or newer.

```
npm ci
npm run lint && npm run typecheck && npm test      # every change
npm run test:slow                                    # difficulty ladders (bots over 40 seeds)
npm run build && npm run e2e && npm run check:release  # when something drawn or played changes
```

Rules that the lint and the tests enforce, so do not work around them:

- `src/core` and `src/art` are pure and deterministic: no Phaser, DOM, storage, `Math.random`,
  `Date`, timers or trigonometric/exponential functions. Randomness comes from the seeded generator
  in `src/core/math/rng.ts`; angles come from the tables in `src/core/math/tables.ts`.
- The renderer, audio and screens read the state and its events; they never change it.
- Balance numbers live only in `src/core/balance/`. The product name lives only in
  `src/app/config.ts`. Visible text lives only in `src/i18n/en.ts` and `es.ts`, both complete.
- Text goes into the page with `textContent`, never `innerHTML`. Stored data is untrusted.
- No requests to other origins, no analytics, no external fonts. Runtime dependencies are only
  `phaser` and `zzfx`; anything else needs a `DECISIONS.md` entry and an allowed licence.
- Tests are never deleted, skipped or weakened to get a green build. Every bug fix comes with a
  test that fails without the fix.

## Adding a minigame

A minigame is a pure definition in the core, a view that draws it, a bot that plays it, and a
place on the street. Take the smallest existing one that is close to yours
(`src/core/minigames/library` for a stealth walk, `cart-run` for a ride, `moth` for a chase) as the model.

1. **Core rules** in `src/core/minigames/<id>/`: `world.ts` (geometry), `step.ts` (one fixed step),
   `index.ts` (the `MinigameDef`: `id`, `create`, `step`, `verb`, time limits, cans, mastery). Rules
   emit events; they never draw. Add the id to `MINIGAME_IDS` in `src/core/framework/minigame.ts`
   and register the definition in `src/core/framework/registry.ts` (one line).
2. **Balance** in `src/core/balance/<id>.ts`, plus the per-difficulty tables (Relaxed, Normal,
   Challenge) that `src/core/balance/difficulty.ts` requires of every registered minigame. A warning
   before every hazard is part of the rules, not of the view.
3. **A bot** in `tests/support/bots/<id>.ts` with the skills `perfect` and `reasonable`, added to
   `BOTS` in `tests/support/bots/index.ts`.
4. **Tests**:
   - `<id>.test.ts`: one test per rule of the requirement.
   - `<id>.int.test.ts`: clears, fails, mastery is detected, same seed and inputs give the same hash.
   - `<id>.slow.test.ts`: the difficulty ladder. The perfect bot clears every level on every seed; the
     reasonable bot clears Relaxed ≥ 90 %, Normal 35–75 %, Challenge 5–40 %, never more on a harder level.
     Print the rates with `npm run sim:difficulty -- --minigame <id>`. **When the ladder fails, tune
     the balance file, never the thresholds.**
5. **Golden runs**: add `<id>-relaxed`, `-normal` and `-challenge` to `tests/golden/recipes.ts` and run
   `npm run golden:update` (see below).
6. **View and art**: `src/render/views/<id>.ts` registered in `src/render/views/index.ts`, art in
   `src/art/` (next section), a song or a verb in `src/audio/game-audio.ts` and sounds in
   `src/audio/sfx.ts` for every event (a test checks that every event has an effect or a sound).
   The view test `maps every event to an effect or sound` and a geometry test that checks the rules
   against the drawn tilemap (`tests/<id>-geometry.test.ts`) keep art and rules in step.
7. **Place and text**: a place in `src/core/street/places.ts` (gate, area, `x`), its name, goal and
   verb text in both `src/i18n/en.ts` and `es.ts`, its row in the README table, and an entry in
   `e2e/a11y.spec.ts` and `e2e/street.spec.ts` lists when it is a new place.
8. **E2E**: `e2e/<id>.spec.ts` plays the perfect script through the hook and checks the results card
   and the restart (under 1 s). `e2e/determinism.spec.ts` replays the golden runs by itself.

Everything in SPEC §1 "Out of scope" stays out.

## Art rules

Art is data written as code in `src/art/`. The full rules, with the 32-colour palette, are in
[`docs/art-style.md`](docs/art-style.md). In short:

- Only the 32 palette colours; sizes as the style guide says (cat 32×32, humans 32×48, kittens 16×16,
  dog 40×32, tiles 16×16, props a multiple of 8). **Never add image files, never download art, never
  use an image-generation service.**
- Reuse parts and the base human (palette swaps and overlays) instead of redrawing.
- Everything is registered in `src/art/index.ts` and must pass `npm run art:check`.
- Anything that is a hazard, a hiding place or a cue must read at ×1 against its background, and by
  shape as well as by colour. Backgrounds must keep their rules in step: the geometry tests compare
  the drawn tilemap with the ledges and walls of the rules.
- **Look at the result.** Take a screenshot with Playwright (the e2e specs write review images to
  `docs/art-review/` on desktop Chromium) and look at it. A green suite does not prove that
  anything is visible or readable.

The art preview is `npm run dev` and then `/tabby-lane/art.html`.

## Golden runs

Golden runs (`tests/golden/runs/*.json`) are recorded inputs of every minigame on every difficulty
and of a walk along the street, with the hash and result each must give. They catch any change of
behaviour, intended or not.

- A golden run changes only on purpose. Run `npm run golden:update`, read `git diff tests/golden`,
  and add a numbered entry to `docs/specs/DECISIONS.md` that says **why the new result is right**.
  `DECISIONS.md` is append-only.
- Never update a golden run to make a failing test pass without that reasoning. If a run fails after
  a change you did not mean to make to the behaviour, the change is the bug.

## Publishing

Pages are published by hand from GitHub: **Actions › Publish to GitHub Pages › Run workflow**. It runs
every check first and deploys the `dist/` folder only when they pass. See the README.
