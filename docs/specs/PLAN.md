# Tabby Lane — Plan

Read `SPEC.md` first. Requirement IDs (`FR-n`, `NFR-n`) and sections (§n) refer to it.

## Model matrix

| Tier | Use for |
|---|---|
| T1 | Simulation rules, physics, stealth, minigame rules and their bots, the cat's art (quality matters most) |
| T2 | Standard features: rendering, screens, devices, audio, art for props and backgrounds |
| T3 | Configuration, CI and documentation following an existing pattern |

Single source of truth for models (probed with the user's accounts on 2026-12-17, DECISIONS #16):

```yaml
model_matrix:
  T1:
    claude-code: claude-opus-5-5
    codex: gpt-6.2-astra
    gemini: gemini-4-hydrogen
  T2:
    claude-code: claude-sonnet-5-5
    codex: gpt-6.2-sol
    gemini: gemini-3.8-flash
  T3:
    claude-code: claude-haiku-5-5
    codex: gpt-6-luna
    gemini: gemini-3.5-flash-lite
```

| Effort | Claude Code (`--effort`) | Codex (`model_reasoning_effort`) | Gemini CLI |
|---|---|---|---|
| low | low | low | set in Gemini settings (no per-run flag) |
| medium | medium | medium | ″ |
| high | high | high | ″ |
| max | max | xhigh | ″ |

## Conventions for every subtask

- Test names are written `file › test name`. Unit tests sit next to the code (`src/**/*.test.ts`); whole-attempt simulations are `*.int.test.ts`; those over 5 s are `*.slow.test.ts` (run at the gates); E2E tests are `e2e/*.spec.ts`.
- Reuse the builders and input scripts in `tests/support/` (`script()`, `runAttempt()`, created in P2.S1 and P2.S5). Extend them instead of writing big literals.
- Every balance number goes in `src/core/balance/`. Tests read numbers from there, so tuning does not break them.
- Every visible text exists in `src/i18n/en.ts` and `es.ts`.
- Every new sprite sheet, tileset or rig is registered in `src/art/index.ts`, passes the validator and appears in the art preview.
- `parallelizable_with` is informative: the orchestrator runs one subtask at a time.

### Minigame subtasks

Each minigame is built in two subtasks.

**Core** (`src/core/minigames/<id>/`, `src/core/balance/<id>.ts`, `tests/support/bots/<id>.ts`):
- Implements `MinigameDef` (SPEC §6.3) and registers it; rules exactly as in its FR.
- Balance with `relaxed`, `normal` and `challenge` tables.
- Bot with `perfect` and `reasonable` skills (SPEC §8).
- Tests, at least: one unit test per rule of its FR; `<id>.int.test.ts › a scripted run clears it`, `› a scripted run fails it`, `› mastery is detected`, `› the same seed and inputs give the same hash`; `<id>.slow.test.ts › difficulty ladder` (SPEC §8 thresholds, 40 seeds).
- Run `npm run sim:difficulty -- --minigame <id>` and paste the rates in the Notes of `PROGRESS.md`. If the ladder fails, tune the balance file, not the test.

**View** (`src/render/views/<id>.ts`, `src/art/...`, `src/audio/...`, i18n):
- Draws the minigame from its state and events: background (tiles + props), actors, telegraphs, meters, cans, effects; intro card text and input icons; sound for every event.
- The art follows SPEC §7.1 and the style of P1 (same palette, outline and shading rules).
- Wires the place in the street (removes its "Coming soon").
- Tests: `render/views/<id>.test.ts › maps every event to an effect or sound`; `e2e/<id>.spec.ts › clears with the perfect script and shows the results card` (via the hook, desktop Chromium and Firefox) and `› restart returns to the start in under 1 s`; a screenshot is taken and looked at.

---

## Phases overview

| Phase | Result | What the user does at the end |
|---|---|---|
| P0 — Scaffolding | Project that builds, with every test level and CI running | — |
| P1 — Art spike | Palette, art format, preview page, the cat, the base human and the lobby | **Reviews the art preview** and records "Art spike approved" in `DECISIONS.md` (FR-30) |
| P2 — Vertical slice | Street with 3 places, *The Travelling Box* complete, menus, touch, sound, saving | Can play and publish it |
| P3 — MVP | Five more minigames and a longer street | Can publish |
| P4 — Extras | Six extra minigames and the full street | Can publish |
| P5 — Den and finale | Den, *Vet Escape*, ending, final polish | Publishes the final version |

---

## P0 — Scaffolding

**Goal:** a project that builds, with unit tests, lint, E2E (desktop and mobile), CI and release checks running.

**Exit criteria:** on a clean clone, `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run e2e` and `npm run check:release` all pass.

**Phase-level tests:** `e2e/smoke.spec.ts` in desktop Chromium, desktop Firefox and mobile Chromium.

```mermaid
graph TD
  P0.S1 --> P0.S2
  P0.S2 --> P0.S3
```

#### P0.S1 — Workspace, layering and unit-test harness

```yaml
id: P0.S1
requirements: [NFR-1, NFR-2, NFR-9, NFR-10]
depends_on: []
parallelizable_with: []
tier: T2
effort: medium
```

**Goal:** create the Vite + TypeScript project with strict rules, so later subtasks cannot break the architecture unnoticed.

**Scope:** in: `package.json` (`"type": "module"`, `engines`, versions from SPEC §5), tsconfig files, Vite, Vitest with coverage thresholds, ESLint flat config, Prettier, `.editorconfig`, `.gitattributes` (`* text=auto eol=lf`), `LICENSE` (MIT), short `README.md`, `src/app/config.ts`, the folders of SPEC §6.2 this subtask needs. Out: Phaser, Playwright, CI.
**Files likely touched:** root configuration files, `src/app/config.ts`, `tests/layering.test.ts`.

**Implementation notes:**
- Keep the existing `docs/`, `tools/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `orchestrator.json` and `.gitignore`. Do not use a generator that empties the folder. Exclude them from ESLint and Prettier.
- Two type-check projects: `tsconfig.core.json` covers `src/core` and `src/art` with `lib: ["ES2024"]` and no DOM types; `tsconfig.json` covers the rest. `npm run typecheck` runs both.
- ESLint: `typescript-eslint` strict type-checked; `no-restricted-imports` per folder (SPEC §6.2); in `src/core` and `src/art`, `no-restricted-globals`/`no-restricted-properties` for `Math.random`, `Date`, `performance`, `setTimeout`, `setInterval`, `Math.sin/cos/tan/asin/acos/atan/atan2/exp/log/pow` (NFR-1). `npm run lint` uses `--max-warnings 0` and also runs `prettier --check`.
- Vitest includes `{src,tests,scripts}/**/*.test.ts`; `*.slow.test.ts` are left out of `npm test` and run by `npm run test:slow`, which passes when there are none.
- Vitest: `node` environment by default; DOM tests opt in with `// @vitest-environment jsdom`. Coverage ≥ 90 % lines for `src/core` and `src/art/format`, configured so missing folders do not fail.
- TypeScript 6.0.x, not 7 (DECISIONS #3).

**Tests:**
- Unit: `src/app/config.test.ts › exposes the product name` — `Tabby Lane`.
- Unit: `tests/layering.test.ts › rejects forbidden imports and globals in core and art` — runs the ESLint API on in-memory snippets (`import 'phaser'`, `Math.random()`, `Date.now()`, `Math.sin(1)`) as if in `src/core` and `src/art/format`, expects errors.
- Unit: `tests/layering.test.ts › accepts clean core code`.

**Acceptance criteria:**
- [ ] `npm ci && npm run lint && npm run typecheck && npm test && npm run test:coverage && npm run test:slow && npm run build` pass.
- [ ] Using `document` inside `src/core` makes `npm run typecheck` fail (checked, then removed).

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P0.S2 — Phaser canvas, pixel scaling, E2E harness and CSP

```yaml
id: P0.S2
requirements: [NFR-4, NFR-6, NFR-8, NFR-11]
depends_on: [P0.S1]
parallelizable_with: []
tier: T2
effort: high
```

**Goal:** show an empty 480×270 scene with Phaser 4 at an integer scale, and prove in real browsers (desktop and mobile emulation) that the production page renders under the CSP from a sub-path.

**Scope:** in: `phaser` 4.3, `index.html`, `src/main.ts`, an empty scene, `src/render/scaling.ts` (pure: largest integer scale that fits, letterbox offsets), base `styles.css`, CSP plugin, Playwright with projects `chromium`, `firefox` and `mobile-chromium` (Pixel 7 landscape, `hasTouch`), `src/app/e2e-hook.ts` exposing `{ ready: true }`. Out: game logic.
**Files likely touched:** `index.html`, `vite.config.ts`, `playwright.config.ts`, `e2e/smoke.spec.ts`, `e2e/support/page.ts`, `src/render/scaling.ts`.

**Implementation notes:**
- Read Phaser 4's types and `node_modules/phaser/skills`. Turn off physics, Phaser input and Phaser audio. `pixelArt: true`, `roundPixels: true`.
- `#app` holds the canvas, scaled by CSS to the integer scale and centred; HTML screens go in `#ui` over it.
- Vite `base: './'`. A second entry `art.html` (empty page for now) exists in `dev` and `e2e` builds only, never in production.
- CSP `<meta>` added only in builds: `default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'`. If Phaser needs more, add the minimum and log it; never `unsafe-eval` or script `unsafe-inline`.
- `npm run e2e` = `vite build --mode e2e --outDir dist-e2e` + `playwright test`. A small Node static server (no dependency) serves `dist-e2e` under `/tabby-lane/`. `retries: 0`, one worker.
- `e2e/support/page.ts` extends `test` with a fixture that fails on CSP violations, page errors, console errors or requests to another origin.
- Playwright pinned to 1.66.0 (browsers installed). Headless WebGL may need `--use-angle=swiftshader` (Chromium) or `webgl.force-enabled` (Firefox).

**Tests:**
- Unit: `src/render/scaling.test.ts › picks the largest integer scale and centres the field` — 1920×1080 → 4, 1366×768 → 2, 800×400 → 1.
- Unit: `src/app/csp.test.ts › builds a policy without unsafe script sources`.
- E2E: `smoke.spec.ts › renders a styled page with a canvas at an integer scale`.
- E2E: `smoke.spec.ts › runs under the CSP without violations or external requests`.
- E2E: `smoke.spec.ts › works from a sub-path`.
- E2E: `smoke.spec.ts › the production build has no art.html` (checks `dist/`, run after `npm run build`).

**Acceptance criteria:**
- [ ] `npm run e2e` passes in the three projects.
- [ ] An inline `<script>` added to the built page makes the CSP test fail (checked, then reverted).
- [ ] A screenshot was looked at: the scene is visible, not black, pixels crisp.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P0.S3 — CI, publishing workflow and release checks

```yaml
id: P0.S3
requirements: [NFR-3, NFR-8, NFR-9]
depends_on: [P0.S2]
parallelizable_with: []
tier: T3
effort: low
```

**Goal:** check every push automatically and leave publishing ready for the user to start.

**Scope:** in: `.github/workflows/ci.yml`, `.github/workflows/pages.yml`, `scripts/check-release.mjs`. Out: publishing, GitHub settings.
**Files likely touched:** those and `package.json`.

**Implementation notes:**
- `ci.yml`: push and pull request; Node 22, `npm ci`, lint, typecheck, `test:coverage`, `test:slow`, build, `npx playwright install --with-deps chromium firefox`, E2E, `check:release`.
- `pages.yml`: only `workflow_dispatch`; same checks, then the official Pages actions; minimal `permissions`.
- `check-release.mjs` (plain Node, exported functions): fails if initial JavaScript in `dist/` is over 650 KB gzip; `dist/` contains `__tabbylane` or `art.html`; a production dependency has a licence outside NFR-9; `dist/` contains image or audio files not produced by the build from repository sources (there should be none besides an optional generated favicon).

**Tests:**
- Unit: `scripts/check-release.test.ts › fails when the bundle is over budget`.
- Unit: `scripts/check-release.test.ts › fails when the E2E hook or the art preview is in the bundle`.
- Unit: `scripts/check-release.test.ts › fails on a licence that is not allowed`.

**Acceptance criteria:**
- [ ] `npm run build && npm run check:release` pass.
- [ ] No workflow publishes on push.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

---

## P1 — Art spike

**Goal:** prove that agents can produce coherent, readable, animated pixel art as data: the palette, the format and its validator, the preview page, the full cat, the base human with variants, and the lobby of *The Travelling Box*.

**Exit criteria:** `npm run art:check` passes; the art preview shows every sheet and animation; `docs/art-review.md` explains to the user what to look at.

**Phase-level tests:** `e2e/art-preview.spec.ts`, plus those of P0.

**Then the user reviews the art** (FR-30, DECISIONS #15). Requested changes become new P1 subtasks (`P1.S7`…), added with a `DECISIONS.md` entry.

```mermaid
graph TD
  P1.S1 --> P1.S2
  P1.S2 --> P1.S3
  P1.S3 --> P1.S4
  P1.S3 --> P1.S5
  P1.S4 --> P1.S6
  P1.S5 --> P1.S6
```

#### P1.S1 — Palette, sprite format and validator

```yaml
id: P1.S1
requirements: [FR-29, NFR-2, NFR-11]
depends_on: [P0.S3]
parallelizable_with: []
tier: T2
effort: high
```

**Goal:** define the closed 32-colour palette and the data format of sprites, tiles and rigs, with a validator that catches broken or inconsistent art before anyone looks at it.

**Scope:** in: `src/art/format/palette.ts`, `sheet.ts`, `tiles.ts`, `rig.ts`, `validate.ts`, `src/art/index.ts` (empty registry), `scripts/art-check.ts` and `npm run art:check`, `docs/art-style.md`. Out: textures, real art.
**Files likely touched:** those and their tests.

**Implementation notes:**
- Palette: 32 original colours, each with a name and a role range (SPEC §7.1). Design it for a warm, cosy street at day and a blue night; check that outline vs fill and the cat's furs vs every background range keep a contrast ratio ≥ 3:1 (compute it in a test). Do not copy a published palette.
- `docs/art-style.md`: the rules every later art subtask follows — outline colour and when to use it (1 px dark outline on characters and props, none on backgrounds), light from top-left, at most 3 shades per material, no single isolated pixels ("pillow" noise) in shading, how to draw eyes at 32×32, how humans' palette swaps work.
- Validator exactly as SPEC §7.1, including the consistency guard and readable error positions. It returns a list of problems; `art:check` prints them and exits 1 if any.
- Format helpers: `frameFromRows(rows)`, `flipFrame`, `overlay(base, part)` — so later art can reuse parts instead of redrawing.

**Tests:**
- Unit: `src/art/format/palette.test.ts › has 32 distinct colours with roles` and `› keeps the contrast pairs above 3:1`.
- Unit: `src/art/format/validate.test.ts › reports wrong frame size, illegal character, missing frames and empty frames with their position`.
- Unit: `src/art/format/validate.test.ts › flags inconsistent consecutive frames unless the animation is a transform`.
- Unit: `src/art/format/sheet.test.ts › overlay and flip keep sizes and transparency`.
- Unit: `src/art/registry.test.ts › every registered sheet, tileset and rig is valid` (passes with an empty registry).

**Acceptance criteria:**
- [ ] `npm run art:check` passes; a broken test sheet makes it fail with a readable position (checked, then removed).
- [ ] `docs/art-style.md` exists and is referenced from `README.md`.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P1.S2 — Textures from data and the rig player

```yaml
id: P1.S2
requirements: [FR-29, NFR-3, NFR-11]
depends_on: [P1.S1, P0.S2]
parallelizable_with: []
tier: T2
effort: high
```

**Goal:** turn every registered sheet, tileset and rig into Phaser textures and animations at start-up, fast and pixel-exact.

**Scope:** in: `src/render/textures.ts` (sheet → one texture with frames; tileset → texture + tilemap helper), `src/render/rig-player.ts` (plays a rig on a container of sprites), a boot step in `src/main.ts`. Out: game scenes, real art.
**Files likely touched:** those, `src/render/scene-base.ts`.

**Implementation notes:**
- Draw pixels into a canvas `ImageData` and add it as a Phaser texture with named frames; register Phaser animations from each sheet's animations (fps, loop).
- Rig player: keyframes of integer offsets, flips, frame swaps and squash/stretch (SPEC §7.2), interpolated per step and rounded to whole pixels.
- Boot builds every texture once; measure the time and log it in development builds only.
- Keep the pure parts (pixel buffer from frame, rig interpolation) in testable functions.

**Tests:**
- Unit: `src/render/textures.test.ts › converts a frame to RGBA exactly` (palette colours, transparency).
- Unit: `src/render/rig-player.test.ts › interpolates offsets to whole pixels and swaps frames on time`.
- E2E: `art-preview.spec.ts › boots textures from data without errors` (the preview page shows a test sheet; pixel check of one known pixel at ×4).

**Acceptance criteria:**
- [ ] Texture generation for the test registry takes < 100 ms in Chromium (logged).
- [ ] A pixel read from the canvas at ×4 equals the palette colour of the source pixel.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P1.S3 — Art preview page

```yaml
id: P1.S3
requirements: [FR-29, FR-30]
depends_on: [P1.S2]
parallelizable_with: []
tier: T2
effort: medium
```

**Goal:** the page where the user (and every agent) looks at the art: every sheet, animation, tileset, background and rig, animated, at ×1 and ×4.

**Scope:** in: `src/preview/art-preview.ts`, `art.html`, its styles; out: real art.
**Files likely touched:** those, `vite.config.ts`.

**Implementation notes:**
- As SPEC §7.3: grid grouped by sheet, each animation looping at ×1 and ×4, play/pause, step frame, background switch (light, dark, a scene background when one exists), the validator report at the top (green when empty).
- Each tile has a stable `data-art` attribute (`cat/walk`) so tests and agents can screenshot one animation.
- `?only=cat` filters; `?frame=n` freezes all animations on frame n (for screenshots).
- Works with keyboard and touch; it is a tool, but it must be easy to use for the user's review.

**Tests:**
- E2E: `art-preview.spec.ts › lists every registered animation` (count equals the registry).
- E2E: `art-preview.spec.ts › filters and freezes frames by query`.
- E2E: `art-preview.spec.ts › shows a clean validator report`.

**Acceptance criteria:**
- [ ] `npm run dev` serves the page at `/art.html`; it is absent from `dist/`.
- [ ] A screenshot of the page was looked at.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P1.S4 — The cat

```yaml
id: P1.S4
requirements: [FR-1, FR-5, FR-29]
depends_on: [P1.S3]
parallelizable_with: [P1.S5]
tier: T1
effort: high
```

**Goal:** the protagonist: an original tabby street cat, readable at 32×32, with every animation the vertical slice needs, drawn as data.

**Scope:** in: `src/art/sprites/cat.ts`, `src/art/rigs/cat-*.ts`. Animations: `idle` (4), `walk` (6), `sneak` (6, crouched), `jumpUp` (2), `fall` (2), `land` (2, may be a transform), `crouch` (3), `hideBox` (box with eyes peeking, 3), `paw` (3), `fail` (6: puffed fur and shake), `cheer` (4). Rigs: tail sway, ear twitch, breathing. Out: carry, climb and ride animations (later phases).
**Files likely touched:** those.

**Implementation notes:**
- Follow `docs/art-style.md`. A tabby with an orange-brown coat, darker stripes, a white chest and one distinctive feature (a notched ear) so it reads as *this* cat. It must not look like Alley Cat's cat or any famous cat character.
- Build frames from parts with the format helpers (body, head, tail, legs) so every frame is the same cat; draw walk cycles with contact, down, passing and up poses.
- Check the silhouette in the preview on light, dark and lobby backgrounds; check that facing left (flip) reads as well.
- Prefer rig movement (tail, ears, breathing) to extra frames.

**Tests:**
- Unit: `src/art/registry.test.ts` passes with the cat registered (validator and consistency guard).
- Unit: `src/art/sprites/cat.test.ts › has every animation listed in the plan with its frame count`.
- Unit: `src/art/sprites/cat.test.ts › frames share the anchor and the feet line`.
- E2E: `art-preview.spec.ts › shows every cat animation` (screenshots of `cat/*` at ×4 saved to `docs/art-review/` with `?frame=` for each frame of `walk`).

**Acceptance criteria:**
- [ ] The screenshots were looked at: same cat in every frame, no flicker of size or colour, clear facing, outline closed.
- [ ] No colour outside the palette (validator).

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P1.S5 — The base human and its variants

```yaml
id: P1.S5
requirements: [FR-10, FR-29]
depends_on: [P1.S3]
parallelizable_with: [P1.S4]
tier: T2
effort: high
```

**Goal:** one base human body (32×48) and the three watchers of the lobby made from it by palette swaps and overlays.

**Scope:** in: `src/art/sprites/human.ts` (base: `idle` 2, `walk` 4, `turn` 2, `notice` 2 with a "!" overlay, `carry` 2), variants `concierge` (uniform, cap), `neighbour` (cardigan, bun), `courier` (cap, jacket, parcel). Out: other humans (later phases reuse this base).
**Files likely touched:** that file and `src/art/format/` helpers if a swap helper is missing.

**Implementation notes:**
- Variants are produced by code: palette-range swaps for skin, hair and clothes, plus overlay parts (cap, bun, parcel). Do not copy frames by hand.
- Proportions slightly comic (big heads, short legs) so the cat at 32×32 reads at a good scale beside them.
- Skin tones vary across variants.

**Tests:**
- Unit: `src/art/sprites/human.test.ts › every variant has the base animations with the same frame counts`.
- Unit: `src/art/sprites/human.test.ts › variants differ only in swapped ranges and overlays`.
- E2E: `art-preview.spec.ts › shows every human variant` (screenshots to `docs/art-review/`).

**Acceptance criteria:**
- [ ] Screenshots looked at: the three watchers are told apart at ×1 by silhouette (hat, bun, parcel), not only by colour.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P1.S6 — The lobby and the review package

```yaml
id: P1.S6
requirements: [FR-10, FR-29, FR-30]
depends_on: [P1.S4, P1.S5]
parallelizable_with: []
tier: T2
effort: high
```

**Goal:** the lobby background (two screens wide) and its props, a moving demo scene in the preview, and the document that guides the user's review.

**Scope:** in: `src/art/tiles/lobby.ts` (tileset and three layers: back wall, middle, foreground), props (`desk`, `lift` with open/closed frames, `plant`, `laundryBasket`, `pram`, `cardboardBox`, `trolley`, `can`, `mailboxes`, `lamp`), a demo scene in the preview (`?scene=lobby`: background with parallax, the cat walking across in a loop, the neighbour crossing, the concierge turning), `docs/art-review.md`, screenshots in `docs/art-review/`. Out: gameplay.
**Files likely touched:** those, `src/preview/art-preview.ts`.

**Implementation notes:**
- Warm interior: tiled floor, mailboxes, a noticeboard, a doormat, the lift with a brass frame. The foreground layer has a few items the cat passes behind (a column, a plant).
- Hiding props must read as hiding spots: room for the cat, a clear opening.
- The demo scene moves sprites with tweens only (no simulation).
- `docs/art-review.md` (in Spanish, the user's language, as an exception to the English rule: it is addressed to the user): how to open the preview (`npm run dev`, URL), what to judge (cat identity and animation, humans, lobby, overall style), and how to approve (add "Art spike approved" to `DECISIONS.md`) or ask for changes.

**Tests:**
- Unit: `src/art/tiles/lobby.test.ts › the layers cover 960×270 and use only tiles of the tileset`.
- Unit: `src/art/registry.test.ts` passes with everything registered.
- E2E: `art-preview.spec.ts › the lobby demo scene renders and animates` (two screenshots 30 steps apart differ; saved to `docs/art-review/`).

**Acceptance criteria:**
- [ ] Screenshots looked at: the cat and humans read clearly against the lobby; foreground passes in front of the cat.
- [ ] `docs/art-review.md` exists and lists the screenshots.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

---

## P2 — Vertical slice

**Goal:** a short street with three places and one complete, polished minigame, *The Travelling Box*, with the frame every later minigame reuses: cat controller, difficulty, stars, cans, restart, menus, touch, sound and saving.

**Exit criteria:** from the title screen a player walks the street, enters the lobby, plays *The Travelling Box* on any difficulty with keyboard, gamepad or touch, sees the results, gets back to the street and finds the save after reloading. Difficulty ladder of `box-trip` within the SPEC §8 thresholds.

**Phase-level tests:** `e2e/street.spec.ts`, `e2e/box-trip.spec.ts`, `e2e/minigame-frame.spec.ts`, `e2e/touch.spec.ts`, `e2e/menus.spec.ts`, `e2e/save.spec.ts`, `e2e/a11y.spec.ts`, `e2e/determinism.spec.ts`, plus those of P0–P1.

```mermaid
graph TD
  P2.S1 --> P2.S2
  P2.S2 --> P2.S3
  P2.S1 --> P2.S4
  P2.S1 --> P2.S5
  P2.S2 --> P2.S6
  P2.S3 --> P2.S7
  P2.S5 --> P2.S7
  P2.S6 --> P2.S7
  P2.S7 --> P2.S8
  P2.S5 --> P2.S9
  P2.S8 --> P2.S10
  P2.S9 --> P2.S10
  P2.S4 --> P2.S11
  P2.S10 --> P2.S11
  P2.S11 --> P2.S12
  P2.S12 --> P2.S13
```

#### P2.S1 — Art approval check, maths, random generator and fixed-step loop

```yaml
id: P2.S1
requirements: [FR-30, FR-9, NFR-1]
depends_on: [P1.S6]
parallelizable_with: []
tier: T2
effort: medium
```

**Goal:** refuse to start the slice without the user's art approval, then lay the deterministic foundations.

**Scope:** in: `scripts/art-approval.ts` (exported `isArtApproved(decisionsText)`), `src/core/math/` (`vec.ts`, `rect.ts`, `rng.ts`, `fixed-step.ts`, `hash.ts`, `tables.ts`), `tests/support/script.ts` (input scripts: "hold right 30 steps, tap jump…"). Out: physics.
**Files likely touched:** those.

**Implementation notes:**
- **First action of this subtask:** read `docs/specs/DECISIONS.md`. If no heading contains "Art spike approved", write `docs/specs/STOP.md` ("The user has not approved the art spike yet: see docs/art-review.md") and exit without changing anything else. Never write the approval yourself.
- `isArtApproved` matches a `###` heading containing "Art spike approved" (case-insensitive).
- RNG: a small seeded generator (e.g. sfc32 or mulberry32) with `next()`, `int(min, max)`, `pick()`, `fork(label)` for independent streams.
- Fixed step: accumulator, 1/60 s, at most 5 steps per frame, returns the interpolation alpha.
- `hash.ts`: a stable hash of plain data (sorted keys, numbers rounded to 1e-6).
- `tables.ts`: helpers for constant curve tables (NFR-1), e.g. an easing table generated offline and checked in as numbers.

**Tests:**
- Unit: `scripts/art-approval.test.ts › detects the approval heading` and `› ignores the word in other text`.
- Unit: `src/core/math/rng.test.ts › same seed same sequence; forks are independent`.
- Unit: `src/core/math/fixed-step.test.ts › caps catch-up at 5 steps and returns alpha`.
- Unit: `src/core/math/rect.test.ts › overlap, containment and segment intersection`.
- Unit: `src/core/math/hash.test.ts › equal data gives equal hashes regardless of key order`.

**Acceptance criteria:**
- [ ] Without the approval entry, the run stops with `STOP.md` and no other change (by reading the code path; the orchestrator run proves it).
- [ ] Coverage of `src/core/math` ≥ 90 %.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S2 — Platform physics

```yaml
id: P2.S2
requirements: [FR-1, FR-9, NFR-1, NFR-3]
depends_on: [P2.S1]
parallelizable_with: [P2.S4, P2.S5]
tier: T1
effort: high
```

**Goal:** deterministic movement of rectangles against solids and one-way platforms (SPEC §6.4).

**Scope:** in: `src/core/physics/body.ts`, `solids.ts`, `collide.ts`; grounded, ceiling and wall contacts; landing events with fall height and surface; a `world builder` in `tests/support`. Out: moving platforms (P3.S10), pushable bodies (P4.S6).
**Files likely touched:** those.

**Implementation notes:**
- Move X then Y; resolve against solids sorted deterministically; never tunnel at speeds up to 12 px/step (sub-step if needed).
- One-way platforms block only from above and can be dropped through (down + jump).
- Each solid has a `surface` tag (tile, wood, carpet, metal, paper…) for sounds and noise.

**Tests:**
- Unit: `src/core/physics/collide.test.ts › stops on floors, walls and ceilings`.
- Unit: `src/core/physics/collide.test.ts › one-way platforms block only from above and allow drop-through`.
- Unit: `src/core/physics/collide.test.ts › reports landing with fall height and surface`.
- Integration: `src/core/physics/physics.int.test.ts › a body never ends inside a solid` (10,000 random seeded moves on 5 seeds).

**Acceptance criteria:**
- [ ] 100,000 body steps take < 200 ms in Node.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S3 — Cat controller

```yaml
id: P2.S3
requirements: [FR-1]
depends_on: [P2.S2]
parallelizable_with: [P2.S6]
tier: T1
effort: high
```

**Goal:** the cat's feel: quick, forgiving, the same in the street and in every minigame.

**Scope:** in: `src/core/cat/controller.ts`, `modes.ts` (`platform`, `sneak`), `src/core/balance/cat.ts`; events `jumped`, `landed`, `crouched`, `action`. Out: `carry`, `climb`, `ride` (added by the minigames that need them).
**Files likely touched:** those.

**Implementation notes:**
- Variable jump (cut on release), coyote 6 steps, buffer 6 steps, quick acceleration and braking, facing kept when idle.
- `crouch` lowers the hitbox; standing up is refused under a low ceiling.
- Expose state the renderer needs: `anim` (`idle|walk|sneak|jumpUp|fall|land|crouch`), facing, grounded.
- Numbers: start from walk 1.6 px/step, jump apex ≈ 40 px, full jump ≈ 28 steps of air; tune by playing the street later.

**Tests:**
- Unit: `src/core/cat/controller.test.ts › jumps within coyote time and not after`.
- Unit: `src/core/cat/controller.test.ts › buffers a jump pressed just before landing`.
- Unit: `src/core/cat/controller.test.ts › releasing jump early gives a lower jump`.
- Unit: `src/core/cat/controller.test.ts › sneaking halves speed and keeps the low hitbox`.
- Integration: `src/core/cat/controller.int.test.ts › a scripted run crosses a test course of gaps and ledges`.

**Acceptance criteria:**
- [ ] Every number is in `balance/cat.ts`.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S4 — Keyboard, gamepad and touch input

```yaml
id: P2.S4
requirements: [FR-2, NFR-6, NFR-7]
depends_on: [P2.S1, P0.S2]
parallelizable_with: [P2.S2, P2.S5]
tier: T2
effort: high
```

**Goal:** one `GameInput` per step from any device, plus menu presses, with on-screen touch buttons.

**Scope:** in: `src/input/keyboard.ts`, `gamepad.ts`, `touch.ts` (HTML buttons, multi-touch, pointer capture), `devices.ts` (merge, edges, last device used, menu navigation presses). Out: screens.
**Files likely touched:** those, `src/ui/styles.css`.

**Implementation notes:**
- Mapping exactly as FR-2. `KeyboardEvent.code`; ignore keys while typing in a field; release everything on blur.
- Gamepad: dead zone 0.4 with hysteresis; standard mapping, fallback for non-standard.
- Touch: left/right on the bottom-left, down under them, jump and action on the bottom-right, pause and restart top-right; ≥ 44×44 CSS px; slide between left and right without lifting the finger; `touch-action: none` on the controls only.
- `devices.lastKind` drives the visibility of touch buttons (setting `auto`).

**Tests:**
- Unit: `src/input/keyboard.test.ts › maps both layouts and produces edges once`.
- Unit: `src/input/gamepad.test.ts › applies the dead zone with hysteresis`.
- Unit (jsdom): `src/input/touch.test.ts › sliding from left to right switches direction without lifting`.
- Unit: `src/input/devices.test.ts › merges devices and remembers the last kind`.
- E2E: `touch.spec.ts › on-screen buttons move the cat and are 44 px or larger` (mobile Chromium; can use a test page until the street exists, then P2.S11 moves it to the game).

**Acceptance criteria:**
- [ ] Touch buttons never cover the middle 60 % of the field width.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S5 — Minigame framework: attempts, stars, difficulty and cans

```yaml
id: P2.S5
requirements: [FR-5, FR-6, FR-7, FR-8, FR-9]
depends_on: [P2.S1]
parallelizable_with: [P2.S2, P2.S4]
tier: T1
effort: high
```

**Goal:** the contract every minigame implements and the attempt logic around it (SPEC §6.3).

**Scope:** in: `src/core/framework/minigame.ts`, `attempt.ts` (time limit, status, restart with the same seed, result), `stars.ts`, `events.ts`, `registry.ts`; `src/core/balance/difficulty.ts`; `tests/support/run-attempt.ts` (`runAttempt(def, difficulty, seed, script)`); a tiny `test-minigame` used only by tests. Out: real minigames.
**Files likely touched:** those.

**Implementation notes:**
- Stars exactly as FR-6. Time out = fail unless the minigame defines "survive the time" (FR-12) as clear.
- Restart creates a new state from the same seed; the attempt counter increases.
- `difficulty.ts` holds the shared types and a helper `byDifficulty(table, d)`.

**Tests:**
- Unit: `src/core/framework/stars.test.ts › 1, 2 and 3 stars from cleared, cans and mastery`.
- Unit: `src/core/framework/attempt.test.ts › times out, clears, fails and restarts with the same seed`.
- Unit: `src/core/framework/attempt.test.ts › survival minigames clear on time out`.
- Unit: `src/core/balance/difficulty.test.ts › every registered minigame has the three tables`.

**Acceptance criteria:**
- [ ] Coverage of `src/core/framework` ≥ 95 %.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S6 — Stealth: vision cones, detection and hiding spots

```yaml
id: P2.S6
requirements: [FR-10, NFR-1]
depends_on: [P2.S2]
parallelizable_with: [P2.S3]
tier: T1
effort: high
```

**Goal:** the shared stealth core of SPEC §6.5, reused by three minigames.

**Scope:** in: `src/core/stealth/cone.ts`, `detection.ts`, `hides.ts` (static spots, movable spots that can be carried with their content). Out: `noise.ts` (P4.S2).
**Files likely touched:** those.

**Implementation notes:**
- Cone test with arithmetic only; occluders block the line from the eye to the nearest visible point of the cat's hitbox (test 3 points: head, centre, tail).
- Detection meter per watcher: fill by distance band, drain otherwise, events `noticed` (meter > 50 %) and `caught` (full).
- Hidden rule: inside a cover box, crouched and still; a box can be "worn" while sneaking (FR-10).
- Movable hiding spot: when carried, its content moves with it and stays hidden.

**Tests:**
- Unit: `src/core/stealth/cone.test.ts › inside, outside, behind and blocked points`.
- Unit: `src/core/stealth/detection.test.ts › fills faster when closer, drains when out of sight, emits noticed and caught once`.
- Unit: `src/core/stealth/hides.test.ts › a hidden cat is not seen; a moving box is seen only at close range`.
- Unit: `src/core/stealth/hides.test.ts › a carried basket moves the cat inside it`.

**Acceptance criteria:**
- [ ] No trigonometry (lint) and coverage ≥ 90 %.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S7 — The Travelling Box: rules, balance and bot

```yaml
id: P2.S7
requirements: [FR-10, FR-7, FR-9]
depends_on: [P2.S3, P2.S5, P2.S6]
parallelizable_with: []
tier: T1
effort: high
```

**Goal:** the core of `box-trip` exactly as FR-10, tuned so Normal is a real challenge, following "Minigame subtasks — Core".

**Scope:** in: `src/core/minigames/box-trip/`, `src/core/balance/box-trip.ts`, `tests/support/bots/box-trip.ts`, `scripts/sim-difficulty.ts` and `npm run sim:difficulty` (generic for every registered minigame with a bot). Out: drawing.
**Files likely touched:** those.

**Implementation notes:**
- Lobby geometry (960×270) matches the art of P1.S6: floor, desk, mailboxes, hiding spots, lift; checkpoints at ⅓ and ⅔.
- Watchers follow seeded schedules with telegraphed turns (the turn animation starts 20 steps before the cone flips).
- The neighbour's basket pick-up and the courier's trolley happen at seeded times within ranges, so attempts differ but stay fair.
- Bot: a planner that waits in hiding spots and crosses when cones are away; `reasonable` reacts 12 steps late.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `src/core/minigames/box-trip/box-trip.test.ts › caught returns the cat to the last checkpoint with the meter reset`.
- Unit: `src/core/minigames/box-trip/box-trip.test.ts › the courier wheels the box away with the cat inside`.
- Unit: `scripts/sim-difficulty.test.ts › prints the rates of a registered minigame`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates pasted in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S8 — Renderer and The Travelling Box view

```yaml
id: P2.S8
requirements: [FR-10, FR-5, NFR-3, NFR-7, NFR-11]
depends_on: [P2.S7]
parallelizable_with: [P2.S9]
tier: T2
effort: high
```

**Goal:** the shared renderer (scene base, camera, layers, actor sprites, effects) and the view of `box-trip`, following "Minigame subtasks — View" (except the street wiring, done in P2.S10).

**Scope:** in: `src/render/scene-base.ts`, `minigame-scene.ts`, `camera.ts`, `effects.ts`, `views/box-trip.ts`; art still missing for the lobby (cone overlay pattern, meter icons, the "caught" carry pose if not in P1). Out: HUD and screens (P2.S11).
**Files likely touched:** those, `src/art/sprites/*`.

**Implementation notes:**
- Interpolate actor positions with the fixed-step alpha; draw at whole pixels.
- Cones: translucent wedge with a hatched pattern (NFR-7: not by colour alone); turning watchers show the cone sweeping.
- Effects: dust on landing, puff on fail, sparkle on can; shake ≤ 4 px and ≤ 200 ms, off with reduced motion; ≤ 3 flashes per second.
- A temporary debug page or hook to play the minigame without menus (replaced in P2.S11).

**Tests:**
- Unit: `src/render/views/box-trip.test.ts › maps every event to an effect or sound`.
- Unit: `src/render/effects.test.ts › respects the shake and flash limits and reduced motion`.
- E2E: `box-trip.spec.ts › clears with the perfect script` (through the hook; the results card comes in P2.S11, so here check `state().status`).

**Acceptance criteria:**
- [ ] Screenshots looked at: cones readable, hiding spots readable, the cat visible in and out of hiding.
- [ ] 60 fps in desktop Chromium with the lobby (measured over 300 frames in E2E, logged).

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S9 — Storage, save, settings, progress and gates

```yaml
id: P2.S9
requirements: [FR-4, FR-6, FR-8, FR-25, FR-27, NFR-5, NFR-8]
depends_on: [P2.S5]
parallelizable_with: [P2.S8]
tier: T2
effort: medium
```

**Goal:** everything kept on the device, validated, plus the progress rules.

**Scope:** in: `src/platform/storage.ts`, `settings.ts`, `save-store.ts`; `src/core/progress/progress.ts` (record a result, bests per difficulty), `wallet.ts` (FR-8 count), `src/core/street/gates.ts` (place open?). Out: screens.
**Files likely touched:** those.

**Implementation notes:**
- Storage exactly as SPEC §7.5; every access in try/catch; results `saved | unavailable | full`.
- ESLint bans `localStorage`/`sessionStorage` outside `storage.ts`.
- Settings defaults: difficulty `normal`, music 60 %, effects 80 %, browser language, shake off under reduced motion, touch `auto`, full screen off.

**Tests:**
- Unit: `src/platform/storage.test.ts › prefixes keys and survives unavailable or full storage`.
- Unit: `src/platform/save-store.test.ts › rejects unknown fields and out-of-range values; a corrupt save gives a new game and a notice`.
- Unit: `src/platform/settings.test.ts › normalises and clamps`.
- Unit: `src/core/progress/wallet.test.ts › counts the best cans of cleared attempts per difficulty, never twice`.
- Unit: `src/core/street/gates.test.ts › opens places by distinct cleared minigames at any difficulty`.

**Acceptance criteria:**
- [ ] A probe file using `localStorage` outside `storage.ts` fails lint (checked, then removed).

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S10 — The street

```yaml
id: P2.S10
requirements: [FR-3, FR-4, FR-29]
depends_on: [P2.S8, P2.S9]
parallelizable_with: []
tier: T2
effort: high
```

**Goal:** the hub of the slice: 2 screens of street with the lobby door (open), the kitchen window and the manhole (locked, "Coming soon"), ambient life and parallax.

**Scope:** in: `src/core/street/street.ts`, `places.ts` (full table of SPEC §7.4, filtered by what exists), street art (`src/art/tiles/street.ts`: pavement, kerb, building fronts with doors and windows, lamp, bench, bins, pigeons sprite, laundry line rig, sky layers day/night), `src/render/street-scene.ts`. Out: place card and menus (P2.S11).
**Files likely touched:** those.

**Implementation notes:**
- No hazards (FR-3). Ambient actors seeded: pigeons that hop off as the cat approaches, laundry swaying, lit windows.
- Place markers: a small paw icon and a soft glow; locked places show a padlock (shape, not only colour).
- Entering returns `enterPlace` event; leaving a minigame puts the cat in front of its place.
- The street is a simulation like a minigame (deterministic, hashable).

**Tests:**
- Unit: `src/core/street/street.test.ts › action at a place emits enterPlace; nowhere else`.
- Unit: `src/core/street/street.test.ts › the cat cannot leave the street bounds`.
- Unit: `src/core/street/places.test.ts › every place of the table has a minigame id or den, a gate and a position`.
- E2E: `street.spec.ts › walks to the lobby door and enters` (hook; the card comes in P2.S11, so here check the event).

**Acceptance criteria:**
- [ ] Screenshots looked at: day street readable, places obvious, locked ones distinguishable without colour.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S11 — Screens, flow, HUD, languages and the E2E hook

```yaml
id: P2.S11
requirements: [FR-2, FR-3, FR-5, FR-24, FR-25, FR-26, FR-27, NFR-6, NFR-7]
depends_on: [P2.S4, P2.S10]
parallelizable_with: []
tier: T2
effort: high
```

**Goal:** the whole game flow of the slice, usable with keyboard alone, gamepad alone or touch alone.

**Scope:** in: `src/app/session.ts`, `app.ts`, full `e2e-hook.ts` (SPEC §8); `src/ui/screen-manager.ts`, `focus.ts`, `hud.ts`, screens: title, place card, intro card, pause (with fast travel), results, settings, credits, rotate notice, save notice; `src/i18n/` en/es. Out: sound (P2.S12).
**Files likely touched:** those, `src/main.ts`, `src/ui/styles.css`.

**Implementation notes:**
- Flow: title → street → place card → intro → minigame → results → street (cat in front of the place). Retry is the default focus on results.
- HUD (HTML): time, goal progress, cans, difficulty badge; readable at the smallest scale.
- Pause on blur and on portrait orientation; touch buttons follow the `touch` setting.
- `<html lang>` follows the language. Text only through `textContent`.
- The hook in `e2e` builds only.

**Tests:**
- Unit (jsdom): `src/ui/screen-manager.test.ts › moves focus and restores it on back`.
- Unit (jsdom): `src/ui/screens/place-card.test.ts › shows stars per difficulty and the gate of a locked place`.
- Unit (jsdom): `src/ui/screens/results.test.ts › focuses Retry and shows stars and best`.
- Unit: `src/i18n/i18n.test.ts › en and es have the same keys; browser language picks es`.
- E2E: `minigame-frame.spec.ts › intro, HUD, pause, restart and results work with the keyboard`.
- E2E: `menus.spec.ts › every screen is reachable with keyboard only and with a gamepad only` (gamepad via a mocked `navigator.getGamepads`).
- E2E: `touch.spec.ts › plays the slice with touch only, and asks to rotate in portrait` (mobile Chromium).
- E2E: `a11y.spec.ts › no serious axe violations on every screen, in both languages`.
- E2E: `street.spec.ts › a locked place shows its gate on the card`.

**Acceptance criteria:**
- [ ] Screenshots of each screen looked at, desktop and phone.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S12 — Sound effects and music

```yaml
id: P2.S12
requirements: [FR-28]
depends_on: [P2.S11]
parallelizable_with: []
tier: T2
effort: medium
```

**Goal:** every event has a sound; the street and the stealth minigame have music.

**Scope:** in: `src/audio/sfx.ts`, `sequencer.ts`, `output.ts`, `songs/street-day.ts`, `songs/stealth.ts`; volume settings wired. Out: other themes (later phases add their songs).
**Files likely touched:** those, `src/app/app.ts`.

**Implementation notes:**
- Sounds short and soft (it is a cosy game): paw taps, a "mrrp" on jump, a tin clink for cans, a comic "pfft" on fail, a bright arpeggio on clear.
- Sequencer as SPEC §6.7: patterns of 16 steps, a few ZzFX instruments (bass, pluck, soft lead, percussion); loops cleanly; the stealth theme slows when a meter passes 50 %.
- Audio starts on the first key, click or touch; nothing plays before.

**Tests:**
- Unit: `src/audio/sfx.test.ts › every event type has a sound; at most 8 at once`.
- Unit: `src/audio/sequencer.test.ts › emits the notes of a pattern on the right ticks and loops`.
- Unit: `src/audio/sfx.test.ts › the simulation hash is the same with sound on or off`.

**Acceptance criteria:**
- [ ] No audio before the first gesture (E2E checks the `AudioContext` state).

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P2.S13 — Slice polish and regression baseline

```yaml
id: P2.S13
requirements: [FR-9, NFR-1, NFR-3]
depends_on: [P2.S12]
parallelizable_with: []
tier: T2
effort: high
```

**Goal:** pin the slice with golden runs, determinism across browsers and performance checks; polish what the screenshots show.

**Scope:** in: `tests/golden/` (golden runs of `box-trip` on each difficulty and of the street), `scripts/golden-update.ts` and `npm run golden:update`, `tests/determinism.int.test.ts`, `tests/performance.int.test.ts`, `e2e/determinism.spec.ts`, `e2e/save.spec.ts`, README "How to play".
**Files likely touched:** those.

**Implementation notes:**
- A golden run = minigame, difficulty, seed, input script → final hash and result.
- Performance: one step of `box-trip` < 0.5 ms on average over 3,600 steps in Node (best of 3).
- Fix small visual issues found while taking the final screenshots; log anything bigger in `DECISIONS.md`.

**Tests:**
- Integration: `tests/golden/golden.int.test.ts › every golden run gives its recorded hash`.
- Integration: `tests/determinism.int.test.ts › two runs with the same inputs match step by step`.
- Integration: `tests/performance.int.test.ts › box-trip steps stay under budget`.
- E2E: `determinism.spec.ts › the golden hashes match in Chromium and Firefox`.
- E2E: `save.spec.ts › progress survives a reload; New game asks before erasing`.

**Acceptance criteria:**
- [ ] The phase exit criteria are met on a clean clone.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

---

## P3 — MVP

**Goal:** five more minigames, each with its own verb, and a street of 4 screens with the gates of SPEC §7.4.

**Exit criteria:** the six MVP minigames are playable from the street on every difficulty and device; every difficulty ladder passes; golden runs for all of them.

**Phase-level tests:** `e2e/<id>.spec.ts` for each new minigame, `e2e/street.spec.ts` (gates), plus those of P0–P2.

```mermaid
graph TD
  P3.S1
  P3.S2 --> P3.S3
  P3.S1 --> P3.S3
  P3.S4 --> P3.S5
  P3.S1 --> P3.S5
  P3.S6 --> P3.S7
  P3.S1 --> P3.S7
  P3.S8 --> P3.S9
  P3.S1 --> P3.S9
  P3.S10 --> P3.S11
  P3.S1 --> P3.S11
  P3.S3 --> P3.S12
  P3.S5 --> P3.S12
  P3.S7 --> P3.S12
  P3.S9 --> P3.S12
  P3.S11 --> P3.S12
```

#### P3.S1 — Longer street and new places

```yaml
id: P3.S1
requirements: [FR-3, FR-4, FR-29]
depends_on: [P2.S13]
parallelizable_with: [P3.S2, P3.S4, P3.S6, P3.S8, P3.S10]
tier: T2
effort: medium
```

**Goal:** the street grows to 4 screens with house 1 (kitchen window, hallway cat flap), the courtyard gate, house 2 (bedroom window) and the manhole, gated as SPEC §7.4.

**Scope:** in: street art and layout, places (shown "Coming soon" until their view subtask wires them), fast travel list, a `street-evening` variant of the music. Out: the minigames.
**Files likely touched:** `src/art/tiles/street.ts`, `src/core/street/*`, `src/render/street-scene.ts`, `src/audio/songs/`.

**Tests:**
- Unit: `src/core/street/places.test.ts › MVP places sit in order without overlap and inside 4 screens`.
- E2E: `street.spec.ts › clearing minigames opens places by count` (hook writes a save with N cleared).

**Acceptance criteria:**
- [ ] Screenshots looked at: each new place recognisable at ×1.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S2 — Kitchen Chaos: core

```yaml
id: P3.S2
requirements: [FR-11, FR-7, FR-9]
depends_on: [P2.S13]
parallelizable_with: [P3.S1, P3.S4, P3.S6, P3.S8, P3.S10]
tier: T1
effort: high
```

**Goal:** `kitchen` as FR-11, following "Minigame subtasks — Core".

**Scope:** in: `src/core/minigames/kitchen/`, balance, bot. Hazards with telegraph phases as data (`warn`, `active`, `cooldown`); knock-back setback.
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `kitchen.test.ts › every hazard warns for its warning time before it can hit`.
- Unit: `kitchen.test.ts › a hit knocks the cat back and costs 2 s`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S3 — Kitchen Chaos: view and art

```yaml
id: P3.S3
requirements: [FR-11, FR-29, FR-28]
depends_on: [P3.S2, P3.S1]
parallelizable_with: [P3.S5, P3.S7, P3.S9, P3.S11]
tier: T2
effort: high
```

**Goal:** draw and wire `kitchen`, following "Minigame subtasks — View".

**Scope:** in: kitchen tileset and props (counters, shelves, fridge, hob, pots, pans, steam, fish), the cook (from the base human: apron, chef hat, broom sweep 3 frames), shadows of falling pots, `songs/platform.ts`.
**Files likely touched:** `src/render/views/kitchen.ts`, `src/art/...`, `src/audio/songs/platform.ts`, i18n.

**Tests:** as "Minigame subtasks — View".

**Acceptance criteria:**
- [ ] Screenshots looked at: every telegraph visible before its hazard.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S4 — Kitten Daycare: core

```yaml
id: P3.S4
requirements: [FR-12, FR-1, FR-7, FR-9]
depends_on: [P2.S13]
parallelizable_with: [P3.S1, P3.S2, P3.S6, P3.S8, P3.S10]
tier: T1
effort: high
```

**Goal:** `kittens` as FR-12, following "Minigame subtasks — Core", and the cat's `carry` mode.

**Scope:** in: `src/core/minigames/kittens/`, `carry` in `src/core/cat/modes.ts`, balance, bot. Kittens: seeded wander towards points of interest with a curiosity weight for hazards.
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `kittens.test.ts › picks up one kitten at a time and drops it in the basket`.
- Unit: `kittens.test.ts › a kitten reaching a hazard is lost; the allowance per difficulty decides failure`.
- Unit: `src/core/cat/controller.test.ts › carry mode is slower with a lower jump`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S5 — Kitten Daycare: view and art

```yaml
id: P3.S5
requirements: [FR-12, FR-29, FR-28]
depends_on: [P3.S4, P3.S1]
parallelizable_with: [P3.S3, P3.S7, P3.S9, P3.S11]
tier: T2
effort: high
```

**Goal:** draw and wire `kittens`, following "Minigame subtasks — View".

**Scope:** in: courtyard tileset (flagstones, plant pots, puddle, gate, basket), kitten sheet 16×16 (`idle`, `walk`, `sniff`, `carried`, `lost`) in three coat patterns, cat `carry` animations (walk 6, idle 2), `songs/herding.ts`.
**Files likely touched:** view, art, songs, i18n.

**Tests:** as "Minigame subtasks — View".

**Acceptance criteria:**
- [ ] Screenshots looked at: kittens heading to a hazard are obvious (alert icon with shape).

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S6 — Biscuit Making: core

```yaml
id: P3.S6
requirements: [FR-13, FR-7, FR-9]
depends_on: [P2.S13]
parallelizable_with: [P3.S1, P3.S2, P3.S4, P3.S8, P3.S10]
tier: T1
effort: high
```

**Goal:** `kneading` as FR-13, following "Minigame subtasks — Core".

**Scope:** in: `src/core/minigames/kneading/`: beat charts as data in steps (bars of breathing, sighs, snores, tempo drift), hit judgement (perfect/good/miss by window), alternate-paw rule, stir meter, purr score; balance; bot (`reasonable`: timing noise ±window/2 from a seeded generator).
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `kneading.test.ts › judges hits by window and rejects the same paw twice`.
- Unit: `kneading.test.ts › a full stir meter wakes the owner`.
- Unit: `kneading.test.ts › charts never place two beats closer than the minimum gap`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S7 — Biscuit Making: view, art and beat

```yaml
id: P3.S7
requirements: [FR-13, FR-28, FR-29]
depends_on: [P3.S6, P3.S1]
parallelizable_with: [P3.S3, P3.S5, P3.S9, P3.S11]
tier: T2
effort: high
```

**Goal:** draw and wire `kneading`, following "Minigame subtasks — View", with music locked to the chart.

**Scope:** in: bedroom background, the sleeping owner (base human lying, breathing rig, stir poses), cat kneading frames (left/right paw, 2 each), beat guide (rising chest + ring that closes on the beat), dream bubbles, `songs/kneading.ts` driven by the chart's beats.
**Files likely touched:** view, art, audio, i18n.

**Implementation notes:** visual latency calibration is not needed: judgement uses simulation steps; the drawing and sound follow them. Keep a constant audio offset setting out of scope.

**Tests:** as "Minigame subtasks — View", plus:
- Unit: `src/audio/songs/kneading.test.ts › music notes land on chart beats`.

**Acceptance criteria:**
- [ ] Screenshots looked at: the next beat is readable without sound.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S8 — Bottle-Cap Golf: core

```yaml
id: P3.S8
requirements: [FR-14, FR-7, FR-9, NFR-1]
depends_on: [P2.S13]
parallelizable_with: [P3.S1, P3.S2, P3.S4, P3.S6, P3.S10]
tier: T1
effort: high
```

**Goal:** `cap-golf` as FR-14, following "Minigame subtasks — Core".

**Scope:** in: `src/core/minigames/cap-golf/`: cap body (slide with per-surface friction, bounce with restitution off walls, fall off steps, gravity), 5 angle presets as constant unit vectors, power bar oscillation, three hole layouts per difficulty, par, the crossing dog, cans hit by the cap; balance; bot (search over angle × power with a seeded noise for `reasonable`).
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `cap-golf.test.ts › a cap slows faster on rugs than on tiles and stops`.
- Unit: `cap-golf.test.ts › bounces keep the angle mirrored and lose energy`.
- Unit: `cap-golf.test.ts › every hole is reachable in par strokes by the perfect bot`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S9 — Bottle-Cap Golf: view and art

```yaml
id: P3.S9
requirements: [FR-14, FR-28, FR-29]
depends_on: [P3.S8, P3.S1]
parallelizable_with: [P3.S3, P3.S5, P3.S7, P3.S11]
tier: T2
effort: high
```

**Goal:** draw and wire `cap-golf`, following "Minigame subtasks — View".

**Scope:** in: hallway backgrounds for the three holes (tiles, rugs, steps, sofa and fridge gaps), bottle cap with a spin frame cycle, aim arrow with 5 positions, power bar, the dog (40×32: `walk` 6, `sniff` 2, `nudge` 2), cat `swat` frames, `songs/puzzle.ts`.
**Files likely touched:** view, art, audio, i18n.

**Tests:** as "Minigame subtasks — View".

**Acceptance criteria:**
- [ ] Screenshots looked at: aim and power readable on a phone.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S10 — Rising Water: core

```yaml
id: P3.S10
requirements: [FR-15, FR-1, FR-7, FR-9]
depends_on: [P2.S13]
parallelizable_with: [P3.S1, P3.S2, P3.S4, P3.S6, P3.S8]
tier: T1
effort: high
```

**Goal:** `rising-water` as FR-15, following "Minigame subtasks — Core", with moving platforms and the `climb` mode.

**Scope:** in: `src/core/physics/platforms.ts` (kinematic platforms that carry riders), `climb` mode (pipes and ladders), `src/core/minigames/rising-water/` (shaft layout per difficulty, waves, lifebuoy), balance, bot.
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `src/core/physics/platforms.test.ts › a rider moves with its platform and is never pushed into a solid`.
- Unit: `src/core/cat/controller.test.ts › climb mode grabs pipes and jumps off`.
- Unit: `rising-water.test.ts › waves rumble 60 steps before rising, rise and pause`.
- Unit: `rising-water.test.ts › water fails on Normal unless the lifebuoy is left; Relaxed tosses the cat to safety`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S11 — Rising Water: view and art

```yaml
id: P3.S11
requirements: [FR-15, FR-28, FR-29]
depends_on: [P3.S10, P3.S1]
parallelizable_with: [P3.S3, P3.S5, P3.S7, P3.S9]
tier: T2
effort: high
```

**Goal:** draw and wire `rising-water`, following "Minigame subtasks — View", with a vertical camera.

**Scope:** in: shaft tileset (brick, pipes, ladders, grates, hatch), crates on chains, water surface animation (top line + ripples), rumble telegraph, cat `climb` frames (4), lifebuoy, `songs/climb.ts` (speeds up with the water).
**Files likely touched:** view, art, audio, `src/render/camera.ts`, i18n.

**Tests:** as "Minigame subtasks — View".

**Acceptance criteria:**
- [ ] Screenshots looked at: the waterline and the next safe ledge are always on screen.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P3.S12 — MVP baseline

```yaml
id: P3.S12
requirements: [FR-7, FR-9, NFR-3, NFR-7]
depends_on: [P3.S3, P3.S5, P3.S7, P3.S9, P3.S11]
parallelizable_with: []
tier: T2
effort: medium
```

**Goal:** pin the MVP: golden runs and performance for every minigame, the difficulty report, accessibility on new screens.

**Scope:** in: golden runs for the five new minigames × 3 difficulties, performance test extended, `docs/difficulty.md` (output of `sim:difficulty`), a11y test over every intro and results card, README list of minigames.
**Files likely touched:** `tests/golden/`, `tests/performance.int.test.ts`, `e2e/a11y.spec.ts`, docs.

**Tests:**
- Integration: `tests/golden/golden.int.test.ts` (new runs).
- Integration: `tests/performance.int.test.ts › every minigame steps under budget`.
- E2E: `a11y.spec.ts › intro and results cards of every minigame`.
- E2E: `determinism.spec.ts` (new golden hashes in both browsers).

**Acceptance criteria:**
- [ ] The phase exit criteria are met on a clean clone.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

---

## P4 — Extras

**Goal:** six extra minigames and the full street of 7 screens with a night mode for the lamp.

**Exit criteria:** the twelve minigames are playable on every difficulty and device; every ladder passes; golden runs for all.

**Phase-level tests:** `e2e/<id>.spec.ts` of each extra, plus those of P0–P3.

```mermaid
graph TD
  P4.S1
  P4.S2 --> P4.S3
  P4.S1 --> P4.S3
  P4.S4 --> P4.S5
  P4.S1 --> P4.S5
  P4.S6 --> P4.S7
  P4.S1 --> P4.S7
  P4.S8 --> P4.S9
  P4.S1 --> P4.S9
  P4.S10 --> P4.S11
  P4.S1 --> P4.S11
  P4.S12 --> P4.S13
  P4.S1 --> P4.S13
  P4.S3 --> P4.S14
  P4.S5 --> P4.S14
  P4.S7 --> P4.S14
  P4.S9 --> P4.S14
  P4.S11 --> P4.S14
  P4.S13 --> P4.S14
```

#### P4.S1 — The full street and night

```yaml
id: P4.S1
requirements: [FR-3, FR-4, FR-29]
depends_on: [P3.S12]
parallelizable_with: [P4.S2, P4.S4, P4.S6, P4.S8, P4.S10, P4.S12]
tier: T2
effort: high
```

**Goal:** 7 screens: library, toy shop, house 3, car park, building site, street lamp, and the vet clinic at the end (locked, "Coming soon" until P5); a night look used by the lamp place and the moth minigame.

**Scope:** in: street art and layout, places and gates of SPEC §7.4, night palette layer (darker sky, lit windows, lamp light cone), fast-travel list grouped by area, `songs/street-night.ts`.
**Files likely touched:** street art, `src/core/street/*`, `src/render/street-scene.ts`, audio.

**Tests:**
- Unit: `src/core/street/places.test.ts › all places sit in order without overlap within 7 screens`.
- E2E: `street.spec.ts › fast travel reaches every unlocked place`.

**Acceptance criteria:**
- [ ] Screenshots looked at: day and night street.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S2 — Quiet, Please: core

```yaml
id: P4.S2
requirements: [FR-16, FR-7, FR-9]
depends_on: [P3.S12]
parallelizable_with: [P4.S1, P4.S4, P4.S6, P4.S8, P4.S10, P4.S12]
tier: T1
effort: high
```

**Goal:** `library` as FR-16, following "Minigame subtasks — Core", and `stealth/noise.ts`.

**Scope:** in: `src/core/stealth/noise.ts`, `src/core/minigames/library/`, balance, bot.
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `src/core/stealth/noise.test.ts › noise grows with fall height and surface; sneaking is silent`.
- Unit: `library.test.ts › a full hush meter sends the cat back to the checkpoint`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S3 — Quiet, Please: view and art

```yaml
id: P4.S3
requirements: [FR-16, FR-28, FR-29]
depends_on: [P4.S2, P4.S1]
parallelizable_with: [P4.S5, P4.S7, P4.S9, P4.S11, P4.S13]
tier: T2
effort: high
```

**Goal:** draw and wire `library`, following "Minigame subtasks — View".

**Scope:** in: library background (shelves, reading tables, lamps, book piles that wobble, radiator), the librarian (base human: glasses, cardigan, "shh" pose), noise rings on landing sized by noise, hush meter, `songs/quiet.ts` (very soft).
**Files likely touched:** view, art, audio, i18n.

**Tests:** as "Minigame subtasks — View".

**Acceptance criteria:**
- [ ] Screenshots looked at: surfaces tell their noise level by look (paper, wood, carpet).

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S4 — Strike a Pose: core

```yaml
id: P4.S4
requirements: [FR-17, FR-7, FR-9]
depends_on: [P3.S12]
parallelizable_with: [P4.S1, P4.S2, P4.S6, P4.S8, P4.S10, P4.S12]
tier: T1
effort: high
```

**Goal:** `plush-shop` as FR-17, following "Minigame subtasks — Core".

**Scope:** in: `src/core/minigames/plush-shop/`: clerk schedule (humming stops = warning), pose cues per look, pose input (up = sit, down = lie, action = paw), stillness check, suspicion; balance; bot.
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `plush-shop.test.ts › the right pose held still during a look adds no suspicion; a wrong one adds 1`.
- Unit: `plush-shop.test.ts › the humming stops for the warning time before every look`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S5 — Strike a Pose: view and art

```yaml
id: P4.S5
requirements: [FR-17, FR-28, FR-29]
depends_on: [P4.S4, P4.S1]
parallelizable_with: [P4.S3, P4.S7, P4.S9, P4.S11, P4.S13]
tier: T2
effort: high
```

**Goal:** draw and wire `plush-shop`, following "Minigame subtasks — View".

**Scope:** in: shop window background, plush cats in the three poses (clearly toys: button eyes, stitches), the clerk (base human), cat pose frames (sit, lie, paw raised), pose cue icons (shape-coded), suspicion marks, `songs/shop.ts` (the humming is part of it and stops before a look).
**Files likely touched:** view, art, audio, i18n.

**Tests:** as "Minigame subtasks — View", plus:
- Unit: `src/audio/songs/shop.test.ts › the humming stops exactly at the warning step`.

**Acceptance criteria:**
- [ ] Screenshots looked at: the real cat is distinguishable from the plushies on close look, but blends at a glance.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S6 — Cushion Tower: core

```yaml
id: P4.S6
requirements: [FR-18, FR-7, FR-9]
depends_on: [P3.S12]
parallelizable_with: [P4.S1, P4.S2, P4.S4, P4.S8, P4.S10, P4.S12]
tier: T1
effort: high
```

**Goal:** `cushion-stack` as FR-18, following "Minigame subtasks — Core", with pushable bodies.

**Scope:** in: pushable bodies in `src/core/physics/` (pushed by walking into them, weight slows the cat, fall off ledges, stack, cannot be pulled), the rolling ball, three hand-made layouts (one per difficulty) with par pushes, balance, bot (breadth-first search over push states).
**Files likely touched:** physics, `src/core/minigames/cushion-stack/`, bot.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `src/core/physics/push.test.ts › pushing moves one body, heavy bodies slow the cat, bodies stack after a drop`.
- Unit: `cushion-stack.test.ts › every layout is solvable in par pushes` (bot search).

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S7 — Cushion Tower: view and art

```yaml
id: P4.S7
requirements: [FR-18, FR-28, FR-29]
depends_on: [P4.S6, P4.S1]
parallelizable_with: [P4.S3, P4.S5, P4.S9, P4.S11, P4.S13]
tier: T2
effort: high
```

**Goal:** draw and wire `cushion-stack`, following "Minigame subtasks — View".

**Scope:** in: living-room background, cushions (three colours and patterns), basket, stool, ball, treat, cat `push` frames (4), owner-returning telegraph (keys in the door, footsteps), push counter, reuse `songs/puzzle.ts`.
**Files likely touched:** view, art, i18n.

**Tests:** as "Minigame subtasks — View".

**Acceptance criteria:**
- [ ] Screenshots looked at: which objects can be pushed and stacked is clear.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S8 — Moth and Lamp: core

```yaml
id: P4.S8
requirements: [FR-19, FR-7, FR-9, NFR-1]
depends_on: [P3.S12]
parallelizable_with: [P4.S1, P4.S2, P4.S4, P4.S6, P4.S10, P4.S12]
tier: T1
effort: high
```

**Goal:** `moth` as FR-19, following "Minigame subtasks — Core".

**Scope:** in: `src/core/minigames/moth/`: flight paths from constant tables (precomputed loops around the lamp, mixed with seeded jitter), decoy leaves, catch by hitbox overlap while airborne, combo timer; balance; bot.
**Files likely touched:** those, `src/core/math/tables.ts`.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `moth.test.ts › paths stay within the lamp area and never move more than the max speed per step`.
- Unit: `moth.test.ts › catches within 3 s chain a combo; a leaf breaks nothing but gives no catch`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S9 — Moth and Lamp: view and art

```yaml
id: P4.S9
requirements: [FR-19, FR-28, FR-29]
depends_on: [P4.S8, P4.S1]
parallelizable_with: [P4.S3, P4.S5, P4.S7, P4.S11, P4.S13]
tier: T2
effort: medium
```

**Goal:** draw and wire `moth`, following "Minigame subtasks — View", at night.

**Scope:** in: the night street around the lamp (from P4.S1), moth sprite (4-frame flutter, glow), leaves, catch sparkle, combo counter, `songs/night-chase.ts`.
**Files likely touched:** view, art, audio, i18n.

**Tests:** as "Minigame subtasks — View".

**Acceptance criteria:**
- [ ] Screenshots looked at: moths and leaves distinguishable in the dark.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S10 — Trolley Dash: core

```yaml
id: P4.S10
requirements: [FR-20, FR-1, FR-7, FR-9]
depends_on: [P3.S12]
parallelizable_with: [P4.S1, P4.S2, P4.S4, P4.S6, P4.S8, P4.S12]
tier: T1
effort: high
```

**Goal:** `cart-run` as FR-20, following "Minigame subtasks — Core", and the cat's `ride` mode.

**Scope:** in: `ride` mode, `src/core/minigames/cart-run/` (scrolling course from seeded segments, speed band, wobbles, obstacles with warnings), balance, bot.
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `cart-run.test.ts › reversing cars show lights for the warning time before moving`.
- Unit: `cart-run.test.ts › the third wobble tips the trolley`.
- Unit: `cart-run.test.ts › seeded courses always leave a passable line`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S11 — Trolley Dash: view and art

```yaml
id: P4.S11
requirements: [FR-20, FR-28, FR-29]
depends_on: [P4.S10, P4.S1]
parallelizable_with: [P4.S3, P4.S5, P4.S7, P4.S9, P4.S13]
tier: T2
effort: high
```

**Goal:** draw and wire `cart-run`, following "Minigame subtasks — View".

**Scope:** in: car park parallax (ramp, pillars, parked cars, trolleys bay), the trolley with the cat riding (ride frames: lean, duck, hop), cones, cars with reverse lights, puddles, wobble effect, `songs/dash.ts` (fast).
**Files likely touched:** view, art, audio, i18n.

**Tests:** as "Minigame subtasks — View".

**Acceptance criteria:**
- [ ] Screenshots looked at: obstacles readable at speed on a phone.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S12 — The Hoist: core

```yaml
id: P4.S12
requirements: [FR-21, FR-7, FR-9]
depends_on: [P3.S12]
parallelizable_with: [P4.S1, P4.S2, P4.S4, P4.S6, P4.S8, P4.S10]
tier: T1
effort: high
```

**Goal:** `hoist` as FR-21, following "Minigame subtasks — Core".

**Scope:** in: `src/core/minigames/hoist/`: scaffold layout per difficulty, the hoist as a moving platform with a cycle and stops, swinging planks, falling buckets with shadows; balance; bot.
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `hoist.test.ts › the hoist stops at each floor for the stop time and carries the cat`.
- Unit: `hoist.test.ts › buckets cast a shadow for the warning time before falling`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S13 — The Hoist: view and art

```yaml
id: P4.S13
requirements: [FR-21, FR-28, FR-29]
depends_on: [P4.S12, P4.S1]
parallelizable_with: [P4.S3, P4.S5, P4.S7, P4.S9, P4.S11]
tier: T2
effort: medium
```

**Goal:** draw and wire `hoist`, following "Minigame subtasks — View".

**Scope:** in: building-site background (scaffold, nets, crane in the distance), hoist cage, planks, buckets, a builder watching (base human: hard hat), reuse `songs/climb.ts`.
**Files likely touched:** view, art, i18n.

**Tests:** as "Minigame subtasks — View".

**Acceptance criteria:**
- [ ] Screenshots looked at: the hoist's position and next stop are always visible.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P4.S14 — Extras baseline

```yaml
id: P4.S14
requirements: [FR-7, FR-9, NFR-3, NFR-7]
depends_on: [P4.S3, P4.S5, P4.S7, P4.S9, P4.S11, P4.S13]
parallelizable_with: []
tier: T2
effort: medium
```

**Goal:** pin the extras like P3.S12 did for the MVP.

**Scope:** golden runs, performance, `docs/difficulty.md` updated, a11y of the new cards, bundle size check, README.
**Files likely touched:** `tests/golden/`, `tests/performance.int.test.ts`, `e2e/a11y.spec.ts`, docs.

**Tests:**
- Integration: `tests/golden/golden.int.test.ts` (new runs).
- Integration: `tests/performance.int.test.ts › every minigame steps under budget`.
- E2E: `a11y.spec.ts` and `determinism.spec.ts` (new cards and hashes).

**Acceptance criteria:**
- [ ] The phase exit criteria are met on a clean clone; initial JavaScript ≤ 650 KB gzip.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

---

## P5 — Den and finale

**Goal:** the den, *Vet Escape* with its ending, and a final polish of the whole game.

**Exit criteria:** a full game from title to ending works on every device; the final gate passes on a clean clone.

**Phase-level tests:** `e2e/den.spec.ts`, `e2e/ending.spec.ts`, `e2e/vet-escape.spec.ts`, plus those of P0–P4.

```mermaid
graph TD
  P5.S1 --> P5.S2
  P5.S3 --> P5.S4
  P5.S2 --> P5.S5
  P5.S4 --> P5.S5
```

#### P5.S1 — Den: catalogue, wallet and purchases

```yaml
id: P5.S1
requirements: [FR-23, FR-8, FR-27]
depends_on: [P4.S14]
parallelizable_with: [P5.S3]
tier: T2
effort: medium
```

**Goal:** the den rules: catalogue, prices, buying, showing and hiding, saved.

**Scope:** in: `src/core/den/catalogue.ts`, `den.ts`, `src/core/balance/den.ts` (prices ≈ 70 % of Normal cans, computed by a test from the registry), save fields.
**Files likely touched:** those, `src/platform/save-store.ts`.

**Tests:**
- Unit: `src/core/den/den.test.ts › buys only with enough cans; never twice; show and hide`.
- Unit: `src/core/balance/den.test.ts › prices add up to 60–80 % of the cans available on Normal`.
- Unit: `src/platform/save-store.test.ts › den fields are validated`.

**Acceptance criteria:**
- [ ] Old saves without den fields load with an empty den.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P5.S2 — Den: place, screen and art

```yaml
id: P5.S2
requirements: [FR-23, FR-24, FR-29]
depends_on: [P5.S1]
parallelizable_with: [P5.S4]
tier: T2
effort: high
```

**Goal:** the alley box at the start of the street and its screen.

**Scope:** in: alley art (box, wall, fixed slots), the 8 items as sprites, the den screen (wallet, catalogue with prices, buy, show/hide; keyboard, gamepad and touch), the cat curling up animation (rig), the place on the street (gate 0).
**Files likely touched:** `src/ui/screens/den.ts`, `src/render/...`, art, i18n.

**Tests:**
- Unit (jsdom): `src/ui/screens/den.test.ts › buy and show/hide work by keyboard; disabled when not affordable, with the reason`.
- E2E: `den.spec.ts › buys an item and sees it in the den after a reload`.

**Acceptance criteria:**
- [ ] Screenshots looked at: empty den and fully furnished den.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P5.S3 — Vet Escape: core

```yaml
id: P5.S3
requirements: [FR-22, FR-7, FR-9]
depends_on: [P4.S14]
parallelizable_with: [P5.S1]
tier: T1
effort: high
```

**Goal:** `vet-escape` as FR-22, following "Minigame subtasks — Core", reusing stealth, hazards and the runner.

**Scope:** in: `src/core/minigames/vet-escape/` with three sections and checkpoints, balance, bot that chains the section strategies.
**Files likely touched:** those.

**Tests:** as "Minigame subtasks — Core", plus:
- Unit: `vet-escape.test.ts › a failure in section 2 restarts section 2, not the whole attempt, until time runs out`.

**Acceptance criteria:**
- [ ] Difficulty ladder passes; rates in Notes.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P5.S4 — Vet Escape: view, art, ending and credits

```yaml
id: P5.S4
requirements: [FR-22, FR-24, FR-28, FR-29]
depends_on: [P5.S3]
parallelizable_with: [P5.S2]
tier: T2
effort: high
```

**Goal:** draw and wire `vet-escape`, following "Minigame subtasks — View", plus the ending.

**Scope:** in: waiting room, storeroom and corridor art, the receptionist and the vet (base human), other pets waiting (a parrot, a rabbit in a carrier), the ending scene (the cat back in the street at sunset, the den if furnished, the street's characters waving), credits screen with the generated-art note, `songs/finale.ts` and `songs/ending.ts`.
**Files likely touched:** view, art, audio, `src/ui/screens/ending.ts`, i18n.

**Tests:** as "Minigame subtasks — View", plus:
- E2E: `ending.spec.ts › the first clear plays the ending once; later clears go to results`.

**Acceptance criteria:**
- [ ] Screenshots looked at: each section and the ending.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).

#### P5.S5 — Final polish, documentation and regression

```yaml
id: P5.S5
requirements: [NFR-3, NFR-6, NFR-7, NFR-10, FR-24]
depends_on: [P5.S2, P5.S4]
parallelizable_with: []
tier: T2
effort: high
```

**Goal:** leave the game ready to publish.

**Scope:** in: golden runs for `vet-escape`; performance on mobile emulation (CPU throttling ×4: steady 60 fps on the street and the heaviest minigame, measured); a full-game E2E (save prepared with 10 cleared → vet → ending → den); a11y over every screen; README (how to play, controls per device, minigames, publishing), `CONTRIBUTING.md` (how to add a minigame, art rules, golden updates), `docs/art-style.md` updated; no `TODO`/`FIXME` left in `src`.
**Files likely touched:** tests, docs, small fixes.

**Tests:**
- Integration: `tests/golden/golden.int.test.ts` (vet runs).
- E2E: `full-game.spec.ts › from title to ending with the hook`.
- E2E: `performance.spec.ts › keeps 60 fps on mobile emulation` (Chromium, throttled).
- Unit: `tests/docs.test.ts › every file in the traceability table exists and contains a test` (paths starting with `e2e/`, `tests/` or `scripts/` are from the repository root, the others under `src/`; `*` patterns must match at least one file).

**Acceptance criteria:**
- [ ] `final_test_command` passes on a clean clone.

**Definition of done:**
- [ ] All tests listed above exist and pass.
- [ ] The full unit test suite of the whole project passes (no regressions).
- [ ] Build, lint and type check pass.
- [ ] Acceptance criteria met.
- [ ] PROGRESS.md updated; changes left in the working tree (the orchestrator commits, the agent never does).
