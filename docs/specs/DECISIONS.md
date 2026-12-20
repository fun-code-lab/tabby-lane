# Tabby Lane — Decisions

Append-only. Each entry records the date, the decision, why, the alternatives considered, who decided and the affected subtasks. Agents append new entries during execution (`Who: agent (<tool>/<model>)`). To change a decision, add a new entry that supersedes it.

---

### #1 — Name: Tabby Lane
- **Date:** 2026-12-17 · **Who:** user
- **Context:** "Whisker Street" was rejected: *Escape From Whisker Street* (browser game, 2026) is a cat stealth game with rooftops. A web search found no game called "Tabby Lane"; the nearest are *Tabby Town* (iOS puzzle) and *Tabby Garden* (itch.io). Trademark registers were **not** checked.
- **Decision:** Tabby Lane. Product name only in `src/app/config.ts`; storage prefix `tabbylane.`.
- **Alternatives:** Whisker Street, Tomcat Row, Rooftop Paws, Callejero, Bigotes.
- **Affects:** all.

### #2 — Phases: art spike, vertical slice, MVP, extras, den and finale
- **Date:** 2026-12-17 · **Who:** user
- **Decision:** P0 scaffolding; P1 art spike (palette, art format, preview page, the cat, a base human, the lobby); P2 vertical slice (a short street with 3 places and one finished minigame, *The Travelling Box*); P3 the other five MVP minigames; P4 six extra minigames; P5 the den, the vet finale and final polish. Essentials first, accessories last.
- **Why:** prove the look and the controls with little work before building many minigames.
- **Alternatives:** six MVP minigames at once (higher risk: art and feel unproven).
- **Affects:** all.

### #3 — TypeScript, Phaser 4 and Vite; no UI framework
- **Date:** 2026-12-17 · **Who:** user (Phaser 4), agent (versions, same as TankForge)
- **Decision:** Phaser 4.3, Vite 8.4, Vitest 5.1, Playwright 1.66.0, TypeScript 6.0, ZzFX 1.4. Menus in plain HTML.
- **Why:** Phaser's own guidance is to start new projects on Phaser 4. TypeScript stays on 6.0 because `typescript-eslint` 8.75 supports only versions below 6.1. Playwright 1.66.0 browsers are already installed on the user's machine.
- **Alternatives:** Phaser 3 (more examples, no longer recommended for new projects).
- **Affects:** P0.

### #4 — Own deterministic simulation; Phaser only draws
- **Date:** 2026-12-17 · **Who:** agent (assumption, confirmed by the user in the discovery summary)
- **Decision:** `src/core` simulates at 60 fixed steps per second with seeded randomness and its own simple platform physics (rectangles, one-way and moving platforms). No Phaser physics.
- **Why:** agents can play whole attempts in milliseconds with bots, measure difficulty, and pin behaviour with golden runs. It worked on TankForge.
- **Alternatives:** Phaser Arcade Physics (quicker start, needs a browser to test, frame-rate dependent).
- **Affects:** P2 onwards.

### #5 — Menus, cards and HUD in HTML; input and audio outside Phaser
- **Date:** 2026-12-17 · **Who:** agent (assumption, consistent with #4)
- **Decision:** screens are HTML/CSS over the canvas; keyboard uses DOM events, gamepads the Gamepad API, touch DOM pointer events on HTML buttons; sound uses ZzFX.
- **Why:** accessible, translatable, testable by role with Playwright.
- **Affects:** P2.S4, P2.S11, P2.S12.

### #6 — All art written by the agents as data
- **Date:** 2026-12-17 · **Who:** user
- **Decision:** sprites, tiles and backgrounds are pixel art written as character grids in TypeScript (SPEC §7.1), turned into textures at start-up, animated by frames and part-based rigs. No external image tools, no paid services, no AI image APIs, no downloaded art packs.
- **Why:** agents run unattended and cannot use the user's accounts; data is versionable, testable and consistent by construction. On TankForge the user preferred code-drawn art to a sprite pack (TankForge DECISIONS #53).
- **Alternatives:** the user generating images with PixelLab or Retro Diffusion for the agents to clean up (better finish, needs manual work per sprite and stops the run); a mix (possible later through a new decision).
- **Affects:** P1 and every subtask that adds art.

### #7 — Pixel-art rules
- **Date:** 2026-12-17 · **Who:** user (pixel art for everything), agent (numbers)
- **Decision:** pixel art for characters **and** backgrounds; base resolution 480×270 with integer scaling; one closed palette of 32 original colours; cat 32×32, humans 32×48 from one base body, kittens 16×16, tiles 16×16.
- **Why:** mixing pixel art with painted backgrounds looks pasted on ("mixels"); one pixel size and one palette keep the style coherent even with many authors.
- **Affects:** P1, NFR-11.

### #8 — Devices: keyboard, gamepad and touch
- **Date:** 2026-12-17 · **Who:** user
- **Decision:** all three, from the vertical slice. Phones in landscape only. Every minigame uses only left, right, up/jump, down and action.
- **Why:** many players will open the link on a phone; designing every minigame for five inputs from the start avoids redesign.
- **Affects:** FR-2, P2.S4, every minigame.

### #9 — Languages: English and Spanish
- **Date:** 2026-12-17 · **Who:** user
- **Decision:** interface in `en` and `es`, first visit by browser language. Code and docs in English.
- **Affects:** all screens.

### #10 — Difficulty, stars and what counts
- **Date:** 2026-12-17 · **Who:** user
- **Decision:** Relaxed / Normal / Challenge, changeable at any time. Clearing at any level counts for gates. Stars and bests are kept per level. Normal must be a real challenge (SPEC FR-7 targets, checked with bots).
- **Why:** comfortable for everyone, but the game is not finished in one afternoon on Normal.
- **Alternatives:** Relaxed not counting for gates; difficulty fixed per save.
- **Affects:** FR-6, FR-7, every minigame.

### #11 — Gates "N of M", never a chain
- **Date:** 2026-12-17 · **Who:** user (rule), agent (thresholds in SPEC §7.4)
- **Decision:** a place opens when the number of distinct cleared minigames reaches its threshold. No place depends on one specific minigame.
- **Why:** a player stuck on one minigame can always try another.
- **Affects:** P2.S10, P3.S1, P4.S1, P5.

### #12 — One verb per minigame; the list
- **Date:** 2026-12-17 · **Who:** user
- **Decision:** MVP: The Travelling Box (stealth by sight, the user's idea), Kitchen Chaos (jump), Kitten Daycare (herding), Biscuit Making (rhythm), Bottle-Cap Golf (physics aim), Rising Water (timed climb). Extras: Quiet, Please (stealth by noise), Strike a Pose (freeze), Cushion Tower (push and stack), Moth and Lamp (chase), Trolley Dash (auto-runner), The Hoist (climb with a ride). Finale: Vet Escape. **Dropped:** the rival-cat race and the tightrope (balance) minigames, and the rooftop zone.
- **Why:** variety of verbs keeps the game fresh; the dropped ones needed route-finding AI or tend to frustrate.
- **Affects:** P2–P5.

### #13 — Audio: ZzFX effects and an in-house sequencer
- **Date:** 2026-12-17 · **Who:** user (effects and synthesised music), agent (how)
- **Decision:** effects with ZzFX; music with a small step sequencer written in this repository that plays ZzFX instruments.
- **Why:** there is no ZzFXM package on npm (checked 2026-12-17: 404), and the runtime dependencies stay `phaser` and `zzfx`.
- **Alternatives:** vendoring ZzFXM's source (licence and maintenance to check), no music.
- **Affects:** P2.S12 and the music of later phases.

### #14 — Cans early, den late
- **Date:** 2026-12-17 · **Who:** user
- **Decision:** every minigame has cans from the vertical slice; the den (spending cans on cosmetics) comes in P5. Cans count per minigame and difficulty as the best of a cleared attempt.
- **Affects:** FR-8, FR-23, P5.S1–S2.

### #15 — The user's only stop is the art review
- **Date:** 2026-12-17 · **Who:** user
- **Decision:** the user reviews the art preview after P1. P2.S1 stops the run (writes `docs/specs/STOP.md`) unless this file contains an entry titled "Art spike approved". Requested art changes become new P1 subtasks. After that the orchestrator runs P2 to P5 without planned stops.
- **Why:** the art route is the main risk of the project; everything else is checked by tests and bots.
- **Affects:** P1, P2.S1.

### #16 — Tools, models and reviews
- **Date:** 2026-12-17 · **Who:** user (order), agent (models)
- **Decision:** provider order Codex → Gemini → Claude Code; T1 subtasks are reviewed by a second tool. Model matrix in `PLAN.md`; every model was probed on 2026-12-17 with the user's accounts and answered (gemini-3.8-flash after a transient 503). Gemini Pro-class models are not used (free tier, limit 0).
- **Affects:** all.

### #17 — Identity: genre yes, copy no
- **Date:** 2026-12-17 · **Who:** user (agent's recommendation)
- **Decision:** the game belongs to the *Alley Cat* genre (a street hub and rooms with short challenges) but copies none of its name, cat, rooms, sounds or outdoor layout (SPEC §1).
- **Affects:** all art and minigames.

### #18 — Git
- **Date:** 2026-12-17 · **Who:** skill default
- **Decision:** agents never run git commands that change the repository. The orchestrator commits each verified subtask (Conventional Commits, no `Co-Authored-By`); it never pushes. Publishing to GitHub Pages is a manual `workflow_dispatch`.
- **Affects:** all.

### #19 — Fast travel and the street without hazards
- **Date:** 2026-12-17 · **Who:** agent (assumption)
- **Decision:** the street has no hazards; the pause menu lists unlocked places and moves the cat there; the cat reappears in front of the place it entered.
- **Why:** with a street of 7 screens, walking back and forth would become dead time.
- **Affects:** FR-3, P2.S10, P3.S1, P4.S1.

### #20 — Mobile E2E only in Chromium
- **Date:** 2026-12-17 · **Who:** agent (assumption)
- **Decision:** touch and landscape tests run in Playwright's mobile Chromium emulation; Firefox runs desktop only; Safari/iOS best effort.
- **Why:** Playwright's Firefox does not emulate mobile touch devices.
- **Affects:** P0.S2, P2.S4, NFR-6.

### #21 — `npm run e2e` also builds the production `dist/`
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P0.S2 defines `npm run e2e` as `vite build --mode e2e --outDir dist-e2e` + `playwright test`, and also requires the test `the production build has no art.html`, which reads `dist/` "after `npm run build`". Run alone, `npm run e2e` would fail on a clean checkout, and skipping the test is forbidden.
- **Decision:** the script is `vite build --mode e2e --outDir dist-e2e && vite build && playwright test`. It uses `vite build` rather than `npm run build` so the type check is not repeated (`npm run typecheck` covers it).
- **Alternatives:** a test that skips when `dist/` is missing (hides a real check); building `dist/` inside the test (slow, side effects in a test).
- **Affects:** P0.S2, P0.S3 (CI order).

### #22 — The integer scale is computed in CSS pixels, not device pixels
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** `computeFieldLayout` (PLAN: 1920×1080 → 4, 1366×768 → 2, 800×400 → 1) takes the viewport in CSS pixels. On a phone with a fractional `devicePixelRatio` (Pixel 7: 2.625) one world pixel at CSS scale 1 covers 2.625 device pixels, which `image-rendering: pixelated` draws as 2 or 3 device pixels unevenly. NFR-11 speaks of "screen pixels".
- **Decision:** keep the PLAN behaviour for P0.S2 (it is what the listed tests and acceptance criteria pin). The E2E crispness check runs only when the device scale is an integer. If the phone screenshots of a later phase show uneven pixels, a new subtask can add a `pixelRatio` parameter to `computeFieldLayout` (scale in device pixels, CSS size = base × scale / ratio).
- **Affects:** P0.S2, P2.S4, P2.S13, NFR-11.

### #23 — Release check and workflows (P0.S3)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-haiku-5-5)
- **Context:** PLAN P0.S3 asks for `check-release.mjs` (bundle budget, no E2E hook or art preview, licences, no images or audio) and two workflows. Some rules needed a concrete reading.
- **Decision:**
  - "Initial JavaScript" = the `.js` files that `dist/index.html` loads with `<script src>` or `modulepreload`, summed as gzip (level 9) against 650 × 1024 bytes. Lazy chunks are not counted.
  - "Not produced by the build" for images and audio: the only binary file allowed in `dist/` is a root `favicon.*`. The build has no other source of binaries, so any other image or audio file fails.
  - Licences: runtime dependencies are read from `node_modules/<name>/package.json`; an `A OR B` expression passes if one part is allowed, `A AND B` needs all parts. A missing dependency fails, so the check cannot pass on a clean checkout without `npm ci`.
  - `ci.yml` runs on push and pull request and never deploys. `pages.yml` is `workflow_dispatch` only, runs the same checks, then uploads `dist/` and deploys with the official Pages actions. Actions are pinned to major versions.
  - The workflows run `npm run build` before `check:release`, so `dist/` is current even though `npm run e2e` also builds it (#21).
- **Alternatives:** a Vite plugin for the checks (would run in every build, including dev-only paths); reading the licence from `package-lock.json` (more brittle for nested packages).
- **Affects:** P0.S3, NFR-3, NFR-8, NFR-9.

### #24 — Palette contrast rules and the `format/tiles.ts` lint pattern (P1.S1)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P1.S1 asks that outline vs fill and the cat's furs vs "every background range" keep a contrast ratio ≥ 3:1. A literal reading is impossible with one palette: a bright day sky cannot contrast 3:1 with an orange fur, and a dark fur shade cannot contrast with a dark wall. Also, the layering rule for `src/art/format` banned the pattern `**/tiles`, which matched the planned file `src/art/format/tiles.ts` itself, and `src/art` may not use `Math.pow` (NFR-1) which the WCAG formula needs.
- **Decision:**
  - Palette entries may carry `shade: true` (a darker shading tone) or `far: true` (a far-layer colour: day sky and haze). The test checks (a) every outline colour (`0`, `1`, `2`) against every non-shade fur, skin, clothes and highlight colour, and (b) every non-shade fur against every non-far colour of the warm and cool ranges, at ≥ 3:1. Consequence for art: near-layer backgrounds are deep and muted; light comes from highlights and characters; `s` and `t` appear only in the far layer, never behind the cat's play area (documented in `docs/art-style.md`).
  - The contrast ratio is implemented in `src/art/format/contrast.ts` with arithmetic only (Newton fifth root for x^2.4), checked against WCAG reference values and `Math.pow`.
  - `eslint.layering.js`: in the `src/art/format` block the content-folder patterns are now anchored (`**/art/sprites`, `**/art/tiles`, `**/art/rigs` and their subfolders) instead of `**/tiles` etc. The `../*` pattern in the same block still bans every parent-relative import. Nothing is relaxed: the same folders stay forbidden.
  - Optional `Animation.frameCount` carries the "declared frame count" the validator checks. Problem positions are 0-based.
- **Alternatives:** moving the fur/background test to a subset by hand in the test (hides the rule); a lookup table for the sRGB curve (larger, less clear); renaming `tiles.ts` (contradicts PLAN and SPEC §6.2 file names).
- **Affects:** P1.S1, every art subtask (P1.S4–S6, P2+), the lint config.

### #25 — Textures, rig player and the minimal preview page (P1.S2)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P1.S2 asks for an E2E test on "the preview page", but the page itself is P1.S3. Rigs also allow `sx`/`sy` squash/stretch, while NFR-11 forbids non-integer sprite scaling. `src/render/scene-base.ts` listed as "likely touched" does not exist and nothing needed it.
- **Decision:**
  - `art.html` now loads `src/preview/art-preview.ts`, a minimal page (a Phaser scene that builds the registry plus `src/preview/test-registry.ts` and draws the test sheet at ×1 and ×4, plus a tileset). P1.S3 replaces it with the full review page. The test registry lives under `src/preview/`, so it is never in the production bundle (`check:release` passes).
  - `createGame(parent, scenes = [BootScene])` takes the scenes so the preview reuses the same Phaser configuration.
  - Texture layout: one texture per sheet (key = sheet id; one row per animation, frame names `anim/index`) and one per tileset (16 tiles per row, frame name = tile id); Phaser animations are keyed `sheet/animation`. `textures.ts` and `rig-player.ts` import Phaser only as types, so their pure functions run in Node tests.
  - Rig sampling: offsets are linearly interpolated and rounded to whole pixels; flips and frame swaps are steps; before the first key a part is at rest and after the last it holds the last key. Squash/stretch is applied by the player as a display size rounded to whole pixels (`round(frameSize × scale)`), never a fractional scale.
  - The ×4 pixel E2E check asserts block edges only when device pixels per block are whole (same caveat as #22).
- **Affects:** P1.S2, P1.S3, P1.S4.

### #26 — Art preview page layout (P1.S3)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** the P1.S2 E2E test (kept unchanged) reads pixels from the Phaser canvas of `art.html`, while SPEC §7.3 asks for a scrolling grid with controls.
- **Decision:**
  - `art.html` keeps the Phaser canvas at the top (fixed zoom ×1 via a new optional `createGame(parent, scenes, fixedZoom)` argument) as the "real textures" pixel check. Below it a DOM page draws every sheet animation, tileset, tilemap and rig on 2D canvases (×1 and ×4, CSS integer scale; tilesets and rigs ×1 and ×2) using the same `frameToRgba` and `sampleRig` functions.
  - Tiles carry `data-art` = `sheet/animation`, `tileset/<id>`, `tilemap/<id>` or `rig/<id>/<animation>`. `?only=<asset or key prefix>` filters; `?frame=n` freezes animations on frame n (rigs at n × 100 ms). Keys: Space play/pause, `,` `.` step, 1/2/3 backgrounds. The scene background is the first tilemap when one exists, else a flat blue.
  - The page always includes the test registry (`testpat`), so it is never empty; the E2E count compares tiles with `window.__artPreview.animations`.
- **Alternatives:** a pure-Phaser grid (needs scrolling and DOM controls Phaser does not give); changing the P1.S2 test (forbidden).
- **Affects:** P1.S3, P1.S4–S6.

### #27 — The cat: parts, outline helper, rig parts and the preview counts (P1.S4)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** PLAN P1.S4 asks for the cat built from parts with the format helpers, rigs for tail sway, ear twitch and breathing, and an E2E test that saves screenshots. Drawing parts with their own outlines leaves ink lines inside the body; a rig needs separately drawn parts; and the P1.S2 E2E test pinned the texture and animation counts of an empty real registry (`2` and `1`).
- **Decision:**
  - New format helper `outlineFrame(frame, ink)` (8-neighbour rule, so the outline is 4-connected), tested in `sheet.test.ts` and listed in `docs/art-style.md`. Cat parts (tail, torso, head, legs from per-row strokes) are drawn as fills; a frame is two outlined layers: the tail, then the body (legs, torso, head) as one silhouette. An `n` marker in the head is the ear notch (ink, with the outline pixel above cleared).
  - Identity: orange-brown coat (`3` `4` `5`), thin fur-shade stripes, cream chest and muzzle (`6`), lamp-yellow eye with a slit pupil, and a notched front ear (two prongs with a V) as the distinctive feature.
  - The rig `cat` (`src/art/rigs/cat-idle.ts`; animations `tailSway`, `earTwitch`, `breathe`) plays the parts of a second sheet `cat-parts` (`tail`, `legs`, `upper`), all 32×32 at the cat's anchor. The `upper` part leaves its outline out where the legs cover it, so at rest the rig draws exactly `cat/idle` frame 0 (unit-tested); breathing lifts the upper body and tail by 1 px and never moves the legs. Ear twitch and blink are frame swaps of `upper`.
  - `hideBox` uses the tan skin range (`b` `c` `d`) for cardboard with `k` inside the box; the lobby's `cardboardBox` prop (P1.S6) should match it.
  - The P1.S2 test `boots textures from data without errors` keeps exact counts, now derived from the registry the page shows (real registry plus test registry) instead of the literals `2` and `1`, which were only true while the real registry was empty. Not weakened: the check stays an exact equality.
  - Review screenshots: `docs/art-review/cat-<animation>.png` (frame 0, ×4) and `cat-walk-<n>.png` for every walk frame, written by desktop Chromium only.
  - Risk for P1.S5/S6: texture build time in mobile-chromium was 92 ms (limit 100, also asserted there because its `browserName` is `chromium`); desktop Chromium was 37.5 ms, Firefox 16 ms.
- **Alternatives:** an outline per part (ink lines across the neck and belly); hand-writing all 41 frames (inconsistent by construction); breathing by squash (duplicates a row through the eye).
- **Affects:** P1.S4, P1.S5 (may reuse `outlineFrame`), P1.S6 (box colours, review document), the P1.S2 E2E test.

### #28 — The human: swaps and overlays, and textures as data textures (P1.S5)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P1.S5 asks for one 32×48 base human and three variants made by palette swaps and overlays. Adding four sheets to the real registry pushed the P1.S2 E2E check `texture generation < 100 ms` over its limit in mobile-chromium (104–125 ms with the human sheets, 92 ms before; the P1.S4 notes had flagged it). Measured in the page: the first `textures.addCanvas` call costs 70–95 ms whatever its size (a 1×1 canvas costs 72 ms) and every later sheet 2–4 ms, so the time was a fixed GPU read-back cost, not the art.
- **Decision:**
  - `src/art/sprites/human.ts`: the base is painted from parts (head, torso, arms, legs, "!" mark) and outlined as two layers, like the cat. Canonical colours: skin `b`/`c`/`d`, hair `2`/`3` (the eyebrow too), coat `k`/`e`, trousers `p`/`h`; shoes `m`/`l`, the notice mark `v` and an open mouth `l` are never swapped. Animations: `idle` 2, `walk` 4, `turn` 2 (square on, then the idle pose mirrored; marked `transform: true`), `notice` 2 (raised arm, open mouth, "!"), `carry` 2 (forearms forward).
  - A variant is `swapColours` of those ranges over every base frame, then overlay parts with their own ink outline, anchored to the head or the torso of each frame: concierge (tall peaked cap, gold braid and buttons, dark hair), neighbour (grey bun, fair skin, orchid cardigan, teal skirt), courier (low red cap with a short bill, deep skin, teal jacket, a parcel held at the hip that moves to the chest in `carry`). The silhouette differs by cap, bun and parcel, not only by colour (unit-tested: at least 40 px of silhouette differ between any two watchers). `overlayBoxes()` exports the box of each overlay per frame so a test proves that a variant differs from the swapped base only inside them.
  - Frames of an overlay are clipped by the frame: the part must start at row 0 or below (the notice frames lift the head 1 px). The unit test for a closed outline caught two clipped caps.
  - `render/textures.ts` now builds each atlas as a Phaser data texture (`textures.addUint8Array` with the RGBA bytes that `packSheet` already produced) instead of drawing it on a 2D canvas for `addCanvas`. Pixels are identical (the E2E pixel check at ×4 still reads the exact palette colours); building every sheet takes a few milliseconds. The GPU upload is no longer forced to wait for a canvas read-back at boot, so the cost moves to the first frame that draws a texture, where it belongs. The test and its 100 ms limit are unchanged.
  - Review screenshots: `docs/art-review/human-<sheet>-<animation>.png` (frame 0 at ×4), `human-<sheet>-idle-x1.png` (×1) and `human-human-walk-<n>.png`, written by desktop Chromium only.
- **Alternatives:** warming the renderer with a throw-away texture before the timer (moves the cost out of the measurement without removing it); one shared atlas for all sheets (saves only the 2–4 ms per sheet); raising the 100 ms limit (not allowed).
- **Affects:** P1.S5, P1.S6 (the lobby demo scene uses the watchers), every later sheet (texture build time), the P1.S2 E2E test (unchanged).

### #29 — The lobby: tiles cut from painted pieces, layer textures and the demo scene (P1.S6)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P1.S6 asks for a 960×270 lobby of three tile layers, eleven props, a moving demo in the preview and a review document. Typing hundreds of rows by hand would be error-prone, and the 0.85 parallax of the back layer means the back layer cannot hold anything that must line up with the world.
- **Decision:**
  - New format helper `src/art/format/paint.ts` (`Painter`: `rect`, `box`, `hline`, `vline`, `ellipse`, `stamp`; `paintFrame`, `cropFrame`), pure integer arithmetic and unit-tested. Props (`src/art/sprites/props.ts`) and background pieces (`src/art/tiles/lobby.ts`) are drawn with it; the output is ordinary frames, so the validator and the palette rules apply unchanged. Pieces (window, door, wainscot, noticeboard, pictures, columns, plant, doormat) are cut into 16×16 tiles and identical tiles are shared (65 tiles). A test checks that no tile is unused.
  - The tilemap is 60×17 tiles (960×272, the screen crops the last 2 px). Layers: back (ceiling, cornice, wallpaper, six windows with the far sky colours `s`/`t`, which stay at the top of the wall where the cat never stands), middle (wainscot, door, noticeboard, pictures, floor, doormat) and foreground (two columns and a potted plant). The floor is only in the middle layer, so parallax never exposes a hole; a test checks that back and middle together leave no cell empty. Wall decoration sits at tile rows 7–8, windows at rows 2–5, so they never overlap at any scroll.
  - Props: `desk` 64×24, `lift` 48×64 (`closed`, `opening` 4 frames, `open`), `plant` 40×40, `laundryBasket` 40×32, `pram` 48×40, `cardboardBox` 32×24 (same `b` `c` `d` and `k` as the cat's `hideBox`), `trolley` 40×32, `can` 8×8 (3-frame glint), `mailboxes` 48×32, `lamp` 16×40 (2-frame glow). Hiding props have a dark opening of at least 20×10 px (unit-tested). `LOBBY_PROPS` in `lobby.ts` says where each stands (the four hiding spots are marked, the lift is at the right end) and `LOBBY_CHECKPOINTS` holds ⅓ and ⅔ of the width, for the geometry P2 builds on. The desk is 24 px tall so that the 48 px concierge shows head and shoulders over it.
  - `render/textures.ts` gets `packTilemapLayer` and `buildTilemapTextures`: one data texture per layer (`lobby/layer0..2`), so the demo draws three images instead of about 3,000 tile images.
  - `?scene=lobby` replaces the pixel-check sprites by `src/preview/lobby-demo.ts` and shows the canvas at ×2. Characters and the camera follow tween chains only; `window.__artPreview.lobby` exposes the step counter and positions, and `lobbyControl.pause()/resume()` holds the scene still so the E2E test can take "cat behind the column" screenshots deterministically. The preview's tilemap drawing now blends tiles with `drawImage`; `putImageData` replaced pixels, so a transparent foreground layer erased what was behind it. The "scene" background switch shows the lobby bottom-aligned behind each tile.
  - `docs/art-review.md` (Spanish, addressed to the user) explains how to open the preview, what to judge, the screenshot list and how to approve (`### … Art spike approved` in this file) or ask for changes. Nothing in this subtask writes the approval.
- **Alternatives:** typing every tile row by hand (large, easy to get inconsistent); windows in the middle layer (no parallax, but they would line up with the wall decoration for free); one Phaser image per tile (about 3,000 game objects for a static background).
- **Affects:** P1.S6, P2.S1 (art approval gate), P2.S6–S10 (lobby geometry and props), every later place that reuses `Painter`.

### #30 — Art spike approved
- **Date:** 2026-12-18 · **Who:** user (written by Claude Code on the user's explicit instruction)
- **Decision:** the P1 art is approved; P2 may start.
- **Affects:** P2.S1.

### #31 — Platform physics: swept axes, contacts, drop-through and the timing test (P2.S2)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** PLAN P2.S2 asks for deterministic rectangle movement against solids and one-way platforms, no tunnelling up to 12 px/step, landing events with fall height and surface, and "100,000 body steps < 200 ms in Node". `src/core` may not use `performance` (lint, NFR-1), and the gates and CI run `npm run test:coverage`, where V8 coverage made the same 100,000 steps take about 1,050 ms instead of about 75 ms.
- **Decision:**
  - `moveBody` moves X then Y and **sweeps** each axis: the body stops at the first solid edge between its old and new position, so it never tunnels at any speed (no sub-steps needed). Overlap is strict (touching edges do not overlap); a body that starts outside every solid ends outside every solid. Exact contact positions stay exact with fractional edges (`before()` nudges by one ulp when `edge − size + size > edge`).
  - Physics has no gravity or speed caps: the controller (P2.S3) sets `vx`/`vy`; `moveBody` zeroes a blocked component. Contacts (`grounded`, `ground` surface, `ceiling`, `wallLeft`, `wallRight`) are probed after each move within `CONTACT_EPS = 1e-6`; a body that moved up this step is never grounded.
  - One-way platforms block only a falling body whose bottom was at or above their top; a body already partly inside a plank keeps falling (unit-tested). `dropThrough(body, solids)` (the controller calls it on down + jump) is refused in the air or when any support is a full solid; while dropping, one-way platforms whose top is at or above the drop line are ignored, until the body stands on something again.
  - Landing: on the step a body goes from airborne to grounded, `moveBody` returns `{ type: 'landed', x, y, surface, fallHeight }`, where `x`/`y` is the centre of the bottom edge and `fallHeight` is measured from the highest point since leaving the ground. Across two supports, the wider one names the surface (the first in solid order on a tie).
  - Surfaces: `tile`, `wood`, `carpet`, `metal`, `paper`, `cardboard`, `fabric`, `stone` (`SURFACES` in `solids.ts`; later subtasks may add more). `createSolids` validates and sorts by top, left, size, kind and surface, so results never depend on how a level lists its solids.
  - Speed: one broad-phase pass collects the solids touching the swept box into a reused scratch list; the X, Y and contact passes run on those only (about 75 ms per 100,000 steps on this machine, 32 solids).
  - The timing check lives in `tests/performance.int.test.ts` (the NFR-3 file in SPEC §8 traceability), best of 3 runs after a warm-up. `vitest.config.ts` leaves it out of `--coverage` runs only: instrumented code cannot meet a wall-clock budget. `npm test` (a gate command) still runs it; CI, which runs only `test:coverage`, does not. No existing test is excluded.
- **Alternatives:** fixed sub-steps of ≤ 1 px (slower, still needs the same contact rules); a spatial grid (unneeded at lobby size, can be added behind the same `moveBody` later); raising the budget under coverage (weakens the criterion).
- **Affects:** P2.S2, P2.S3 (controller drives `vx`/`vy`, `dropThrough`, `isFree` for standing up), P2.S6 and FR-16 noise (landing `surface` and `fallHeight`), P3.S10 (moving platforms), P4.S6 (pushable bodies), every later timing test in `tests/performance.int.test.ts`.

### #32 — Cat controller: step order, coyote and buffer counting, crouch and `GameInput` (P2.S3)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** PLAN P2.S3 asks for coyote time and a jump buffer of 6 steps, a variable jump, crouch/sneak with a lower hitbox, and the events `jumped`, `landed`, `crouched`, `action`. SPEC §6.3 defines `GameInput` but no file holds it yet, and "6 steps before landing" can be counted in more than one way.
- **Decision:**
  - `GameInput` and `NO_INPUT` live in `src/core/game-input.ts` (not `input.ts`: the layering lint bans any `**/input` import from `src/core`, since `src/input` is the device layer). Later subtasks import it from there.
  - One step of `stepCat(cat, input, solids)`: buffer and air counters → crouch/stand → mode → horizontal speed → jump or drop-through → jump cut → gravity (skipped on the take-off step) → `moveBody` → `action` event → `anim`. Jumps use the contacts of the previous move.
  - Counting: if the move of step k takes the cat off a ledge, a jump pressed in steps k+1 … k+6 happens (coyote). If step g is the first that starts on the ground (the `landed` event comes from the move of g−1), a press in steps g−6 … g jumps in step g (buffer). Coyote is off after a jump or a drop-through until the next landing.
  - Jump: take-off 5.4 px/step, gravity 0.4, fall cap 6: apex 39.2 px, 28 steps in the air. Releasing jump while rising faster than 2 px/step cuts the rise to 2 (a one-step tap rises ≈ 12 px).
  - Crouch is down while grounded; the hitbox shrinks from 20×16 to 20×10 keeping its bottom edge. Standing up (when down is released, also in the air after a drop) waits until `isFree` finds room. Crouched, the controller uses the `sneak` mode (half the `platform` speed, `jump: null`), so under a low ceiling the cat cannot jump; the press stays buffered. Down + jump on the ground always means drop-through (refused on a full solid: nothing happens).
  - `createCat(x, y, solids)` places the feet (centre of the bottom edge) at `x`, `y` and probes the contacts at once, so a cat placed on a floor starts grounded without a landing event. Minigames choose the standing mode with `baseMode` (`StandingMode` excludes `sneak`); `carry`, `climb` and `ride` will be added to `modes.ts` and `balance/cat.ts` by the subtasks that need them.
  - `anim`: in the air `jumpUp` (rising) or `fall`; crouched `sneak` (moving) or `crouch`; else `walk` when moving, `land` for 8 steps after a landing, `idle`. A cat pushing into a wall shows `idle` (its speed is zeroed by the wall).
  - Test support: `tests/support/game-input.ts` (`gameInputs(script)` adds the press edges; `jump` and `up` are the same button) and `tests/support/cat.ts` (`runCat`, `stepsWith`). The course in `controller.int.test.ts` is a literal script; each jump press there succeeds within at least ±7 steps of its time, so moderate tuning of `balance/cat.ts` should not break it.
- **Alternatives:** counting the buffer from the `landed` step (one step longer than the stated rule); a separate `crouched` hitbox body (more state to keep in sync); allowing a jump straight from a crouch (would let the cat pop up under a low ceiling).
- **Affects:** P2.S3, P2.S4 (produces `GameInput`), P2.S6 (hidden rule reads `crouched` and the hitbox), P2.S7, P2.S10, every minigame that moves the cat.

### #33 — Input devices: latched edges, button set, touch hit-testing and the test page (P2.S4)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** PLAN P2.S4 asks for keyboard, gamepad and touch sources merged into one `GameInput` per step, plus menu presses and on-screen buttons, and an E2E test "on a test page until the street exists". Several details were open: how edges survive taps shorter than a step, what the gamepad's up means, how a sliding finger is tracked, and how `auto` can ever show the buttons.
- **Decision:**
  - Shared types in `src/input/buttons.ts`: seven buttons (`left right up down action pause restart`; `up` is also jump). Every device is a `DeviceSource` whose `poll()` returns `held` and `pressed`; `pressed` is **latched** until the next poll, so a key or tap released before the step still gives one edge.
  - `devices.sample()` is called once per simulation step (or per frame in menus). It ORs the devices, adds the latched presses to `held` for that sample, and reports an edge only when no device was already holding the button. `InputFrame.presses` lists the new presses in button order: this is the menu navigation, pause and restart channel (`GameInput` has no pause/restart, SPEC §6.3). `lastKind` is the device of the most recent press (touch counts a finger anywhere on the page, via `DevicePoll.active`, so `auto` can show the buttons on the first touch). `touchVisible(setting, lastKind)` is the pure rule; wiring to the settings screen is P2.S11.
  - Keyboard: `KeyboardEvent.code` bindings exactly as FR-2 (plus `NumpadEnter`). Ignored in input/textarea/select/contenteditable and with Ctrl/Meta/Alt. `preventDefault` only when the target is not a button/link, so menus keep Space/Enter. Everything is released on `blur` and when the page is hidden.
  - Gamepad: engage at 0.4, release at 0.3 (the "0.4 dead zone with hysteresis"). Standard mapping: button 0 = jump (`up`), 1 and 2 = action, 8 = restart, 9 = pause, 12–15 D-pad. D-pad up and stick up both mean `up`, as the keyboard's ↑ does (FR-2 lists a jump button only; `up` also drives climbing later). Non-standard pads keep the same buttons and also take 6/7 as Select/Start. Several pads are merged.
  - Touch: HTML `<button>`s (7), glyphs as shapes, names from a `labels` argument (the caller supplies them from the i18n files, so no visible text lives here). Pointers are hit-tested against the buttons' rectangles on every move, so a finger can slide from left to right without lifting; each pointer holds at most one button, buttons can be held by several fingers. `touch-action: none` is only on the buttons. Sizes: 52 px (jump 64 px), never below 44; clusters sit at the screen edges (CSS `src/ui/styles.css`), which keeps them out of the middle 60 % of the field at 640×360 and above (E2E checks it).
  - Test page: `touch.html` + `src/preview/touch-test.ts` (dev and e2e builds only, like `art.html`; `check-release` now also forbids `touch.html`). It runs the real cat controller on a flat floor, driven by the real sources. `e2e/touch.spec.ts` uses real touch events through CDP and runs in mobile Chromium only: `playwright.config.ts` gives the two desktop projects `testIgnore` for that file instead of a `skip`. P2.S11 moves the test to the game.
- **Alternatives:** edges by comparing held states (loses short taps); `elementFromPoint` hit-testing (not in jsdom, ignores the gap between buttons); a game-level `up` that excludes the stick (diverges from the keyboard).
- **Affects:** P2.S4, P2.S11 (screens, pause, settings), P2.S12, every minigame (reads `GameInput`).

### #34 — Minigame framework: time owned by the attempt, survival, time lost, quit, verbs and the test minigame (P2.S5)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** PLAN P2.S5 asks for the `MinigameDef` contract, attempts (time limit, status, restart with the same seed, result), stars, events, the registry, `balance/difficulty.ts` and `runAttempt`. SPEC §6.3 leaves open where the time limit lives, how a minigame takes time off the clock ("2 s lost", FR-11, FR-15), how a survival clear is reported, how quitting ends an attempt (FR-5), the `Verb` names, and how a test-only minigame fits the `MinigameId` type.
- **Decision:**
  - `MinigameDef` (`framework/minigame.ts`) adds three members to SPEC §6.3: `balance` (its `DifficultyTable`, each entry at least `{ timeLimitSteps }`, a positive integer of 1/60 s steps), `survival` (FR-12: time out = clear) and an `Id` type parameter defaulting to `MinigameId`. `MINIGAME_IDS` lists the 13 ids of SPEC §3. Verbs: `sneak` (box-trip), `jump`, `herd`, `rhythm`, `aim`, `climb`, `hush` (library), `freeze`, `stack`, `chase`, `dash` (cart-run), `ride` (hoist), `all` (vet-escape).
  - The attempt owns time. `stepAttempt` steps the minigame, adds up `timeLost` events, then checks in this order: the minigame's `cleared` (reason `goal`), its `failed` (`failure`), and only then time out (`survived` clear or `timeOut` fail). So a clear or fail on the last step keeps its own outcome. The step it ends, it appends `{ type: 'attemptEnded', status, reason }`; once ended it does nothing. `quitAttempt` ends a running attempt with status and reason `quit` (FR-5's third ending).
  - `attemptResult` takes cans, mastery and score from the minigame, but `cleared` and `steps` from the attempt (a survival clear, a time out), and adds `status`, `endReason` and `stars`. `starsFor` follows FR-6 exactly: not cleared 0; missing a can 1 (even with mastery); every can 2; every can and mastery 3.
  - `restartAttempt(a, difficulty = a.difficulty)` creates a new state from the same seed, increments `attempts` and resets time; a difficulty chosen meanwhile applies there (FR-7). A balance table without a valid time limit throws before anything changes.
  - Shared events in `framework/events.ts`: `canCollected`, `setback`, `timeLost`, `attemptEnded`; minigames add their own types (every event is `{ type: string, … }`). `isEvent(type)` narrows.
  - `registry.ts`: `createRegistry` (refuses duplicate ids) and the game `registry`, empty until P2.S7 adds `box-trip` in one line. It accepts real ids only.
  - The test minigame (`tests/support/test-minigame.ts`, id `test-minigame`) is a 1-D track with 3 cans, a seeded goal, a stumble (setback, 60 steps lost) and a pit (own failure), plus a survival variant. Its numbers live in that test file, not in `src/core/balance/`, because it is not part of the game. `runAttempt(def, difficulty, seed, script, { untilEnd })` and `playAttempt(attempt, …)` (to continue after a restart) are in `tests/support/run-attempt.ts`.
  - `difficulty.test.ts › every registered minigame has the three tables` checks each registered minigame's `balance` for the three levels and a valid time limit, and checks the check itself on the test minigame and two broken copies (the registry is still empty).
  - Note for P2.S7: restarting keeps the seed (this subtask's rule), so attempts differ across visits to the place (a new seed per entry, chosen by the session), not across restarts.
- **Alternatives:** the time limit inside each minigame's state (every minigame would repeat the clock); a `penaltySteps(state)` method instead of `timeLost` events (the HUD needs the event anyway); widening `MinigameId` with a test id (would leak into saves).
- **Affects:** P2.S7 and every minigame core, P2.S8 (events), P2.S9 (results, stars, `isDifficulty`, `isMinigameId`), P2.S11 (HUD time left, pause quit, restart), `sim:difficulty`.

### #35 — Stealth core: sight points, distance, meter re-arm, worn and carried spots (P2.S6)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** PLAN P2.S6 asks for cones with occluders tested on three points (head, centre, tail), a meter per watcher filled by distance band that emits `noticed` (> 50 %) and `caught` (full) once, the hidden rule, a box worn while sneaking (seen only at close range, FR-10) and movable spots that carry their content. It leaves open where the three points sit, what "distance" means, when `noticed` may repeat, what a caught meter does, and how a worn box follows the cat.
- **Decision:**
  - `cone.ts`: exactly SPEC §6.5 (`0 < dx·facing ≤ range`, `|dy| ≤ nearHalf + (farHalf − nearHalf)·|dx|/range`). Sight points of a hitbox, given the cat's facing: head = front edge, a quarter of the height from the top; centre; tail = back edge at half height. A watcher sees the **nearest** point (smallest depth) that is inside the cone with a clear line from the eye (`segmentIntersectsRect`; grazing an occluder's edge or a point inside one counts as blocked). `Sight.distance` is that depth along the cone (`dx·facing`), the same axis as `range`, and is what the distance bands measure.
  - `detection.ts`: `DetectionTuning` = distance bands (`upTo`, `fill` per step, nearest first; beyond the last band its rate applies) and `drain` per step, as fractions of a full meter. Each stealth minigame keeps one per difficulty in its balance file; `checkDetectionTuning` validates it. `noticed` is emitted when the level goes above `NOTICE_LEVEL` (0.5) and can be emitted again only after draining to `NOTICE_REARM_LEVEL` (0.25), so a meter wobbling around half does not repeat it. `caught` is emitted when the level reaches 1 (within 1e-9, so sums of fractional rates count); a caught meter then holds, full and silent, until the minigame calls `resetMeter` (FR-10 resets it after the carry-back). Events carry the watcher id. `observe(cone, hider, cover, occluders)` combines cone, occluders and concealment.
  - `hides.ts`: spots are `cover` (plant, pram, basket) or `box` (can be worn), optionally `movable`. A cat is `hidden` when its whole hitbox is inside a cover box and it is crouched and still, or crouched inside a **carried** spot (moving or not). A crouched cat moving inside a **worn** box is `closeOnly`: seen only when its nearest visible point is within `BOX_SEEN_RANGE` (40 px). Anything else is `exposed`. `updateWornBox` puts a box on a crouched cat inside it, keeps the box's offset from the hitbox while worn (no snap), and takes it off when the cat stands up or the box is picked up; the box stays where it was left. `moveSpot` moves a movable spot and, if the passenger body's hitbox was inside, moves it by the same amount (its `airTop` too, so being carried is never a fall).
  - Shared numbers (`NOTICE_LEVEL`, `NOTICE_REARM_LEVEL`, `BOX_SEEN_RANGE`) are in `src/core/balance/stealth.ts`; cone shapes and rates per difficulty belong to each minigame's balance file. The stealth modules take a plain `Hider` (`rect`, `facing`, `crouched`, `moving`); `hiderFromBody` builds one from a physics body (moving = any velocity), so stealth does not depend on the cat controller.
- **Alternatives:** Euclidean distance to the point (the cone and its range are measured along x, so bands would not line up with the drawn cone); re-arming `noticed` at 0 (a cat seen again at 40 % would never get the warning) or at 50 % (repeats every step around half); re-centring a worn box on the cat (snaps a few px when put on).
- **Affects:** P2.S6, P2.S7 (box-trip watchers, meters, hiding spots, carry-back reset, basket and trolley), P2.S8 (`noticed`/`caught` effects), P4.S2 (`noise.ts` alongside), P5.S3 (vet-escape stealth section).

### #36 — The Travelling Box: lobby, watcher schedules, catch, cans, bots and tuning (P2.S7)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** PLAN P2.S7 asks for the `box-trip` core exactly as FR-10, balance tables, a bot with `perfect` and `reasonable` skills, a generic `sim:difficulty`, and a ladder inside SPEC §8. Several details were open: how a minigame may import core under the layering lint, the watchers' schedules, what a catch costs, where cans and the tall plant stand, what the reasonable bot knows, and which numbers change with difficulty.
- **Decision:**
  - **Lint:** the minigame block of `eslint.layering.js` banned `../*`, which (gitignore-style) also matched `../../math/rng`, so no minigame could import core. A sibling minigame is now banned by the regex `^\.\./(?!\.\.(?:/|$))` plus `**/minigames/**`; `tests/layering.test.ts` checks both the bans and that core and own-folder imports pass. No rule was relaxed.
  - **Lobby (`world.ts`):** 960×270, floor at y 244 (art `WALK_Y`); door at x 32, lift at 912 (cleared when the cat's centre reaches 896); checkpoints at the door, 320 and 640; concierge posts 424 and 568 around the desk (448–512). Cover boxes 24 px high on the floor: box 256 (movable, wearable), basket 420 (movable), plant 350, tall plant 584 (the foreground plant of the art) and pram 780. Three cans: 332 and 612 on the floor (as drawn) and one at 500 over the desk, reached with a full jump. Nothing is solid but the floor and end walls, and there are no occluders. `tests/box-trip-geometry.test.ts` checks this against `src/art/tiles/lobby.ts`.
  - **Watchers (`watchers.ts`):** each follows a queue of legs rolled from the seed (`fork('<id>:<n>')`), never reacting to the cat. The concierge stands (the first look cut at a seeded point), turns, stands, walks to the other post. The neighbour and the courier come in at the door, with chance `moveChance` carry their spot (basket → 700, box on the trolley → 860) if it is still in its place, go out by the lift, come back from the lift and go out by the door. A turn shows `turnStart`, keeps the old cone for exactly 20 steps, then flips (`turned`). A carried spot moves its passenger (`riding`); the cat's input is ignored until it is put down.
  - **Catch:** a full meter ends the step with `caught` + `setback`; 40 steps of reaction, the concierge hurries over (2 px/step), carries the cat to the last checkpoint at 1 px/step (the walk back is the cost of a catch), then every meter resets, the cat stands at the checkpoint and the concierge walks back to where it was. Score = catches. Mastery: cleared, no catch, ≤ 2400 steps.
  - **Difficulty:** cone length and width, fill and drain, the concierge's speed and look time, walker speeds and timing, fixed spots (relaxed: plant, tall plant, pram; normal: plant, pram; challenge: pram) and the time limit (90 / 60 / 40 s). Normal keeps FR-10's 60 s. Relaxed keeps a cone that passes over a cat right at a watcher's feet; normal and challenge cones reach the floor close by.
  - **Bots (`tests/support/bots/box-trip.ts`):** both plan a dash (to a spot, to the lift, or — wearing the box — sneaking to a spot, the lift or a floor stop 48–192 px ahead) on a copy of the state, and commit only if it ends hidden with every meter under a limit. `perfect` plans on the true state (limit 0.5, else 0.95). `reasonable` plans on what a player knows: the watchers as they were 12 steps ago, each frozen in what it was doing (a turn being animated counts as done); a seeded risk per dash (meter limit 0.35–0.8) and a seeded hesitation (0–24 steps) are its aim noise; when a meter it sees (12 steps late) rises over 0.3 it runs to the nearest spot. A first version judged cones by a static floor span that included the watcher's own position and could never pass the concierge (it deadlocked at the basket), so it was replaced.
  - **Ladder (40 seeds, `npm run sim:difficulty`):** perfect 100 / 100 / 100 %; reasonable relaxed 100 %, normal 57 %, challenge 35 %.
  - **Support:** `tests/support/ladder.ts` (`playBot`, `clearRate`, `ladderRates`, `ladderProblems`, thresholds of SPEC §8) and `tests/support/bots/index.ts` (`botFor`), used by every `<id>.slow.test.ts` and by `scripts/sim-difficulty.ts` (`--minigame <id>`, `--seeds <n>`, exit 1 when a ladder fails).
- **Alternatives:** a reasonable bot judging static cone spans (deadlocks, or with margins tuned to pass would model no player); keeping the 3/2 px/step carry-back (catches cost about 3 s, so normal was cleared ~90 % even with many catches); shorter turn telegraphs (contradicts PLAN); occluders at the desk (the desk stands off the walk line in the art).
- **Affects:** P2.S7, P2.S8 (events: `turnStart`, `turned`, `watcherEnter`, `watcherLeave`, `spotPicked`, `spotDropped`, `hid`, `carryStart`, `catDropped`, `checkpoint`, `liftReached`, plus cat, detection and framework events; `BOX_TRIP_EVENT_TYPES` lists them), P2.S13 (golden run), every later minigame core (ladder, bots registry, `sim:difficulty`).

### #37 — Renderer, the box-trip view, the no-menus hook and E2E without traces (P2.S8)
- **Date:** 2026-12-18 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P2.S8 asks for the shared renderer (scene base, camera, layers, actors, effects), the view of `box-trip`, "a temporary debug page or hook to play the minigame without menus" and an E2E test that clears the minigame with the perfect script. Several details were open: how interpolation sees the previous step, how a turn is drawn without lying about what the cone sees, what is drawn for art the lobby lacks (cones, meters), how a hidden cat stays visible, and why the new E2E tests were 10–30 times slower in desktop Chromium.
- **Decision:**
  - **Loop and interpolation:** `MinigameScene` (`render/minigame-scene.ts`) owns the fixed-step loop (`createFixedStep`). Before every step it calls `view.capture(state)` (the view stores the previous positions), steps the attempt, gives the events to `view.handle`, and every frame calls `view.render(state, alpha)`. A position that moved more than 12 px in a step (a catch's carry-back arrival, a restart) is drawn without interpolation. Actors are placed at whole pixels (`Actor.place`). `live` mode steps from real time and a `source`; `manual` mode steps only through `advance` (the hook, screenshots). The camera (`render/camera.ts`) follows the cat with a 20 % dead zone, in whole pixels, clamped to the lobby; the back wall scrolls at 0.85.
  - **Layers** (`render/layers.ts`, no Phaser import): far −300, middle −200, props at the floor line, actors at `y` of the floor (watchers 244, cat 245, carried things 246), overlay (cones, meters) 900, foreground 1000, effects 2000. Everything stands at the floor line instead of sorting by the feet's current `y`, so a cat jumping over the desk is not drawn behind it, and a standing cat is always in front of a hiding prop: hiding is told by being inside the opening, crouched, with a darker tint (`ash`), and the same cat is never lost behind an opaque prop.
  - **Cones** (`render/cone-art.ts`): a texture per cone shape, built from pure pixel code: a solid 1 px edge, a solid far cap, diagonal hatch lines over a light fill (alpha 230 / 120 / 40, palette `lamp`), so a cone is not told by colour alone (NFR-7). The cone is drawn exactly where the simulation sees (same wedge as `halfHeightAt`, unit-tested). A turning watcher keeps its real cone for the whole telegraph (that is what detects) and shows a dotted outline "ghost" of the cone it will have, so the view never shows a cone that does not see.
  - **Meters:** an 8-segment bar over each watcher's head (frame ink, lamp-yellow segments), a tick at the "noticed" level, and from 50 % red segments with a bright cap pixel plus a "!" beside the bar. Drawn with `Graphics` and palette colours.
  - **Props and difficulty:** spots are drawn from the state, so a difficulty with fewer fixed spots has fewer props (`plant`, `pram`); the lobby's foreground potted plant (the `tallPlant` spot) is removed from the foreground layer texture when the difficulty has no such spot (`FOREGROUND_PLANT_*` exported from `art/tiles/lobby.ts`; `addImageTexture` added to `render/textures.ts`). Cans are drawn where the rules put them (feet at the can's `y`), not at the art's `y + 8`. The lift is always open (FR-10: "the open lift"); the trolley stays at its art position until the box is carried or dropped, then follows the box. The worn box is the cat's own `hideBox` animation (the box prop is hidden while worn). Caught and fetched: `fail`; carried back: `fail` lifted 14 px; cleared or time up: `cheer` / `fail`. No new sprites were needed.
  - **Effects** (`render/effects.ts`): fixed (non-random) particle patterns for dust, puff, sparkle and the "!" lines; shake ≤ 4 px and ≤ 200 ms and only if the shake setting is on and motion is not reduced; flash (a 90 ms translucent white overlay) ≤ 3 per second and never under reduced motion. `defaultMotion(reduced)` is the setting's default (shake off under reduced motion, NFR-7). The rules are pure (`createMotionLimiter`, `shakeOffset`) and unit-tested.
  - **Cues:** `BOX_TRIP_CUES` maps every event type of `BOX_TRIP_EVENT_TYPES` (plus `timeLost` and the three `attemptEnded` statuses) to effects and a sound name. The view emits `scene.events.emit('cue', name)` for each sound; P2.S12 plays them (the audio layer may not import render, so the names are plain strings).
  - **Hook:** `app/e2e-hook.ts` (e2e builds and the dev server only; `main.ts` loads it behind `MODE === 'e2e' || DEV`, so it is not in `dist/`; `MinigameScene` is added to the game by the hook, so it is not in the production bundle either) offers `state()` (adds `boxTrip` details), `startMinigame({ id, difficulty, seed, live })`, `advance(n)`, `input(partial, steps)` (a press counts on the first step only), `hash()` and `restart()`. `?play=box-trip&difficulty=…&seed=…` starts that minigame in real time with the keyboard. P2.S11 replaces this with the street and the menus.
  - **E2E:** `e2e/box-trip.spec.ts` replays the perfect bot's inputs (computed in Node) through the hook and checks `status`, the result and that the browser's `hash()` equals Node's; a restart test (< 1 s) and a frame-rate test (desktop Chromium, 300 frames, logged: about 59 fps, median 16.7 ms, p95 16.8 ms; asserts median < 20 ms and average > 50 fps). The file sets `trace: 'off'`: Playwright's trace recording screenshots a moving WebGL canvas continuously, and in software GL it made each test take 30–60 s (timeouts) instead of 1–6 s. Failure screenshots stay on. `playwright.config.ts` is unchanged.
- **Alternatives:** a pure-Phaser tween for the cone sweep (would show a cone that does not detect); sorting actors by their feet's `y` (a jumping cat vanishes behind the desk, a passing cat vanishes behind a plant); a flat-colour cone (fails NFR-7); lowering the frame-rate check or raising timeouts for every spec (hides the cause).
- **Affects:** P2.S8, P2.S10 (street wiring, `viewFor`), P2.S11 (HUD, pause, restart and the hook grow around `MinigameScene`), P2.S12 (the `cue` events), P2.S13 (screenshots), every later view subtask (`MinigameView`, `Actor`, `EffectsLayer`).

### #38 — The street: a simulation with places by x, ambient life, lazy map layers (P2.S10)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Decision:**
  - **Simulation** (`core/street/street.ts`, numbers in `core/balance/street.ts`): `createStreet({ seed, at?, width? })`, `stepStreet(state, input)` → events, `hashStreet`. The cat is the platform controller of P2.S3 on a flat ground and a wall at each end (it cannot leave the street, and nothing in the street can end, hurt or reset it: FR-3). Pressing action within `PLACE_REACH` (20 px) of a place's `x` emits `enterPlace { place, x, y }`. It is emitted for **every** place, locked or not: the street never judges; the place card (P2.S11) shows "Clear N minigames — have/need" or "Coming soon" from `placeStatus` (`core/street/gates.ts`: `soon` when the minigame is not registered, else `locked` by gate, else `open`). `createStreet({ at })` puts the cat on a place's `x` (after leaving its minigame); a place not on this street falls back to the start.
  - **Places by position:** `PLACES` (SPEC §7.4) gained `x`, the position on the full 7-screen street (3360 px), and `placesOnStreet(width)` filters by the street of the build ("filtered by what exists"). The P2 street is 2 screens (960 px): `lobby-door` 144, `kitchen-window` 416, `manhole` 736. The later x values are placeholders in phase order (P3: 1100–1740, P4: 2060–3100, den 3220, vet 3320) that P3.S1 and P4.S1 may move when they draw those screens; a test only requires them to be unique, 40 px apart and inside the street.
  - **Ambient life, deterministic:** 6 pigeons (`peck`, `fly`), seeded by `rng.fork('pigeons')` at creation. A pecking pigeon within 56 px of the cat takes off for 36 steps along a parabola (peak 20 px) and lands 80–160 px away, away from the cat (the other way if the end of the street is in the way); the landing spot comes from `hashString(seed:id:flights)`, so the step does not consume a shared random stream. 8 windows switch their light on and off every 600–2400 steps (also hash-seeded). The laundry swaying (a rig, `art/rigs/laundry.ts`) and the marker bob are cosmetic only (render time, not state, and still under reduced motion).
  - **Art** (`art/tiles/street.ts`, `art/sprites/street.ts`): one 960×270 tilemap of five layers (sky day, sky night, skyline, world, foreground: two lamp poles), the tileset, sprites (pigeon, bench, bins, place marker with a paw and a padlock of different silhouettes, glow, lit window, laundry cloths) and the laundry rig. The dark window is a tile and the lit window a sprite of the same 32×32 piece placed over it. Buildings use only the near warm and cool colours; the awning's red is above the cat's reach. The night sky layer exists and the scene can show it (`time: 'night'`), but nothing uses it before P4.S1.
  - **Scene** (`render/street-scene.ts`, cues in the Phaser-free `render/street-cues.ts`): the same loop as `MinigameScene` (`live` / `manual`, `advance`), the camera of P2.S8, interpolated whole-pixel actors, events to `onEvent` and to the effects (`cue` sound names for P2.S12). Markers: open places a paw and a glow (brighter with the cat near), others a padlock and no glow. P2.S11 sets `data.status` from the save.
  - **Lazy tilemap textures:** `SceneBase.addMapLayer` now builds the layer's texture the first time it is asked for, and `MinigameScene` no longer builds every tilemap at start, so a scene pays only for the layers it draws (the street has 5 layers of 960×272, NFR-3).
  - **Hook:** `startStreet({ seed, at, live })`, and `advance`, `input` and `hash` act on whichever scene runs; `state()` gains `screen: 'street'` and `street { catX, catY, steps, nearPlace, entered[] }`. `?street&seed=…&at=…` walks the street in real time.
- **Alternatives:** emitting `enterPlace` only for open places (the card could not explain a locked one); solid benches and bins (a cat blocked on its way to a place); drawing the lit windows into a second tilemap layer (a lit and dark copy of 8 windows in the tileset); building all tilemap layers at boot (about 8 MB of RGBA before the first frame).
- **Affects:** P2.S10, P2.S11 (place card, pause fast-travel, hook), P2.S12 (`cue` names `enter`, `flutter`), P3.S1 and P4.S1 (longer street: `STREET_SCREENS`, `x` of later places, night), P2.S13.

### #39 — Screens, session flow, HUD, languages and the full E2E hook (P2.S11)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P2.S11 asks for the whole flow (title, street, place card, intro, minigame, results, back to the street), usable with keyboard, gamepad or touch alone, in English and Spanish.
- **Decision:**
  - **Session** (`app/session.ts`, `app/app.ts`): one object owns the flow, the save, the settings and the scenes. Screens are HTML (`ui/screens/*`, text only through `textContent`) managed by `ui/screen-manager.ts` (focus moves into a screen and is restored on back, `focus.ts`). The renderer reads state; the session decides what to show.
  - **Scenes:** `paused` flag and `restart(difficulty)` on the street and minigame scenes; `MinigameDef` gained an optional `progress?` (goal progress for the HUD), implemented by `box-trip`.
  - **Pause:** on Escape, on window blur and on portrait orientation (rotate notice). Pausing a minigame and leaving it does not record the attempt.
  - **i18n:** `src/i18n/en.ts` and `es.ts` with identical keys (tested); the browser language picks Spanish; `<html lang>` follows the setting.
  - **Hook:** `e2e-hook.ts` now takes the `Session` (e2e and dev builds only) and exposes `holdIntro`, `state().ui` and the earlier calls.
  - **Dev dependency:** `@axe-core/playwright` for the accessibility spec (free licence, dev only).
- **Alternatives:** a framework for the DOM screens (a runtime dependency not allowed by AGENTS.md); a scene per screen inside Phaser (no text accessibility, no axe audit).
- **Affects:** P2.S12 (sound cues from the session), P2.S13 (screenshots, golden runs), later minigames (`progress?` for the HUD).

### #40 — Fixes found while verifying P2.S11
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** the partial P2.S11 work passed its tests, but reading it against FR-5, FR-24, FR-25 and NFR-6, and looking at every screen at 640×360, on a phone and on desktop, showed five defects. Each now has an E2E test that failed before the fix.
- **Decision:**
  - Losing focus during the intro card opens the pause menu over it (it used to be ignored, and the attempt started by itself two seconds later).
  - The intro card's two seconds do not run while the rotate notice is up.
  - A browser grants full screen only from a user gesture: a stored "full screen" is applied at the first accepted key press or tap, and a refused request puts the setting back to off.
  - Settings uses two columns in windows up to 560 px high (it was cut off at 640×360); a card taller than the window scrolls instead of being clipped.
  - The rotate notice stays opaque on the title screen.
- **Affects:** P2.S12 and later screens: the a11y spec now also checks that every card fits 640×360.

### #41 — Sound: events in, ZzFX samples on the audio clock (P2.S12)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P2.S12 and SPEC §6.7 ask for a table from event type to sound, a pure step sequencer and one `AudioContext` started on the first gesture. Importing `zzfx` creates an `AudioContext` at once, and its `play` cannot schedule a sound for later.
- **Decision:**
  - **Events, not cue names:** the session hands the simulation events of the street and the minigame to `audio/sfx.ts`, whose table is typed over every event type (the compiler refuses a missing one), as SPEC §6.7 says. The views' `cue` sound names of #37 and #38 stay; `tests/audio-cues.test.ts` pins that both say the same.
  - **ZzFX only builds samples:** `zzfx` is imported dynamically at the first key, click or touch (so no context exists before it); `audio/output.ts` puts the samples in its own buffers, with a gain per channel (music, effects, both at ZzFX's 0.3 master) and a start time. Music is scheduled 0.15 s ahead on the audio clock. Randomness is 0 so that samples are built once. A sound asked for before the context runs is dropped. A gamepad press is not a gesture to a browser, so a pad-only player hears nothing until a key, click or touch.
  - **Music:** the street theme also plays on the title; none after an attempt ends (the clear or fail jingle is heard); the stealth theme runs at 75 % tempo while the fullest meter is above 50 % (`MinigameDef.tension?`). The page losing focus or being hidden suspends the context. The night variant and other themes come with their phases.
  - **Menus:** a tick when a key, pad or `Tab` moves the focus or changes a value, a confirm sound for any screen button however pressed, and one "star" sound per star on the results card.
- **Alternatives:** `ZZFX.play` for everything (no scheduling, no per-channel volume); a static import (a context before any gesture); playing the views' `cue` events (two sources of truth for what each event sounds like, and no typed check).
- **Affects:** P2.S12, the views and songs of later phases (a sound in `EVENT_SOUNDS` per new event type; a song per verb in `game-audio.ts`).

### #42 — Golden runs: recorded inputs, replayed in Node and in the browsers (P2.S13)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P2.S13 asks for golden runs of `box-trip` on each difficulty and of the street (minigame, difficulty, seed, input script → final hash and result), `npm run golden:update`, and the same hashes in Chromium and Firefox. It does not say where the input scripts come from or what a street "result" is.
- **Decision:**
  - A run is a JSON file in `tests/golden/runs/` holding its own inputs, run-length encoded. Tests only replay those inputs, so a change to a bot or to a script changes no golden run until it is recorded again with `npm run golden:update`.
  - `tests/golden/recipes.ts` says how each one is recorded: seed 1, the `perfect` bot on relaxed and normal, the `reasonable` bot on challenge (it is caught once and still clears, so the carry-back is covered), and a written walk for the street that enters the three places. The update refuses a minigame run that does not clear.
  - The street result is steps, cat position, nearest place, places entered and pigeon take-offs.
  - `e2e/determinism.spec.ts` replays the same files through the e2e hook and compares hash and result.
- **Alternatives:** recording from the bot at test time (a bot change would silently move the baseline); hand-written minigame scripts (long, and they break with any balance change).
- **Affects:** P2.S13, every later minigame (a recipe per difficulty; `golden.int.test.ts` fails while one is missing), P3.S1 (a longer street changes the street run: record it again and log it here).

### #43 — Longer test timeout in coverage runs (P2.S13)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** with the golden and determinism tests added, `npm run test:coverage` on a clean clone failed two tests on Vitest's 5 s timeout (`sim-difficulty` and `determinism`, 1.7 s and 2.4 s when run alone): V8 coverage and 16 parallel workers slow the simulation several times over.
- **Decision:** `vitest.config.ts` sets `testTimeout: 30_000` for coverage runs only. `npm test` keeps 5 s; no assertion or budget changes.
- **Alternatives:** fewer seeds or fewer compared steps (weaker tests); a timeout on each slow test (every later minigame would need it again).
- **Affects:** P2.S13 and every later coverage gate (see #31 for the timing test).

### #44 — The four-screen street: positions, evening music, re-recorded walk (P3.S1)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P3.S1 grows the street to 4 screens. #38 left the P3 positions as placeholders (the cat flap at 1740, although PLAN puts it on house 1, on screen 2), and no document says when `street-evening` plays.
- **Decision:**
  - Positions: `hallway-cat-flap` 544 (house 1's door), `courtyard-gate` 1120, `bedroom-window` 1608; the other places stay. Left to right: lobby, kitchen window, cat flap, manhole, courtyard, bedroom.
  - `street-evening` (the day tune a fourth lower and slower) plays on screens 3–4, from x 960 with 48 px of hysteresis (`audio/game-audio.ts`); the title and screens 1–2 keep `street-day`. P4.S1 adds the night song.
  - 12 pigeons and 12 lit windows, so the new screens are as lively as the old ones.
  - The e2e hook gained `writeSave(cleared)` (`Session.writeCleared`): it stores a save with those minigames cleared.
  - Expectations that described the 2-screen street now describe 4 screens: the places of a 960 px street (the cat flap joins them), the list of fronts and the background width in the art test, the art/rules geometry check (same pairs, any order) and the far end in `e2e/street.spec.ts`.
  - The golden street walk now visits all six places (the old one needed the wall at 960 px to get back); `tests/golden/runs/street.json` was recorded again, as #42 foresaw. The `box-trip` runs did not change.
- **Alternatives:** the cat flap at x ≥ 960 (not on house 1); the evening song by progress (a new player would not hear it).
- **Affects:** P3.S1, P3.S3, P3.S5, P3.S7, P3.S9, P3.S11 (place positions), P4.S1.

### #45 — Kitchen Chaos: hazard cycles, knock-back, bot, and what registering a core changes (P3.S2)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** FR-11 gives the four hazards, the warning times on Normal, "knock-back and 2 s lost" and the mastery rule; the hazard frequency, the knock-back itself, the route and the bot are left to the subtask. Registering a second minigame also touched code that assumed "registered = playable", and the replay tests that grow with every golden run.
- **Decision:**
  - The kitchen is two screens (960 px), a switchback: low route left to right over the window counter, the floor by the cook, the hob, a shelf and the fridge; high route right to left over the top, kettle and far shelves to the fish. 11 hazards (4 pots, 3 pans, 3 steam jets, the broom) and 4 cans, geometry in `minigames/kitchen/world.ts`.
  - Every hazard runs `idle → warn → active → cooldown` with lengths from `balance/kitchen.ts`; idle gaps are rolled per hazard and cycle from the seed (`fork('<id>:<cycle>')`), never from the cat. It hits only while `active`, after a full `warnSteps` (never 0, checked at creation). The pan's warning is its visible swing into the bottom of the arc.
  - A hit: knock-back of 2.4 px/step away from the hazard (the broom always towards the window) and 3 px/step up, 24 steps without control (FR-5: ≤ 1 s), 60 steps of invulnerability, and a `timeLost` of 120 steps through the attempt frame. `score` is the number of hits.
  - Bot: both skills wait at safe waypoints and commit to a dash only after playing it on a copy of the state without a hit. `perfect` plans on the true state; `reasonable` on the hazards as seen 12 steps ago, assuming quiet hazards stay quiet, with a seeded hesitation of 0–24 steps before each dash (its aim noise).
  - Rates over 40 seeds (`sim:difficulty`): perfect 100/100/100 %; reasonable relaxed 100 %, normal 73 %, challenge 13 %.
  - Golden runs `kitchen-relaxed`, `kitchen-normal` (perfect, seed 1) and `kitchen-challenge` (reasonable, seed 10: hit five times and still clears, so the knock-back is covered) were recorded, as #42 requires for every registered minigame.
  - The street and place card ask `isPlayable(id)` (`render/views/index.ts`: registered rules **and** a view) instead of `registry.has(id)`, so the kitchen window stays "Coming soon" until P3.S3 draws it, instead of offering a Play that throws in `viewFor`. Tested in `render/views/index.test.ts`.
  - `tests/determinism.int.test.ts` gets a 30 s timeout on its one test: it replays every golden run three times with a hash per step, ~2 s alone now, and with the three kitchen runs it went past the 5 s default when the full suite runs in parallel (5.25 s). No assertion changed; the alternative of fewer runs or fewer compared steps would weaken it.
- **Alternatives:** fixed hazard timetables (learnable but identical on every seed, against FR-9's seeds having a purpose); a bot that reads hazard timers it could not see (it would not model a player); registering the core only in P3.S3 (PLAN says the core registers it).
- **Affects:** P3.S3 (view: the events listed in `KITCHEN_EVENT_TYPES`; `e2e/determinism.spec.ts` replays the kitchen golden runs through `startMinigame`, which needs the kitchen view, so that spec passes again once P3.S3 adds it; `box-trip.test.ts` uses `kitchen` as its example of a minigame without a view), every later core (same `isPlayable` gate and golden-run recipes).

### #46 — Kitchen Chaos: view, art, sounds and what adding the second view changes (P3.S3)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P3.S3 asks for the kitchen art, view and song, and wires the place. Left open: how each telegraph is drawn, how the broom shows a reach that depends on the difficulty, what eleven hazards cycling at once sound like, and the tests that used the kitchen as their example of a minigame without a view.
- **Decision:**
  - **Art:** `art/tiles/kitchen.ts` paints two whole layers (wall; floor and platforms) at the rules' pixel positions and cuts them into shared tiles; `tests/kitchen-geometry.test.ts` pins them to the rules. Only surfaces the cat can stand on have the bright two-pixel lip. `art/sprites/kitchen.ts` has the fish, pot, pot shadow, pan, steam, burner glow, kettle and broom head. The cook is the base human with a chef hat, an apron and a three-frame `sweep`; it is in `humanSheets` but not in `HUMAN_VARIANTS` (those are the lobby's watchers, which share one set of animations).
  - **Telegraphs**, drawn from the hazard's phase: a pot hangs on its chain, rocks and casts a growing shadow while it warns, then falls with streaks over its whole column; a pan comes in along a dotted arc that lights up, and stays outside its box until it can hit; steam has a flickering glow and a small hiss, then a full column; the cook winds the broom up behind them while dashes on the floor mark its reach. The broom's handle is a line drawn by the view, so it reaches as far as the difficulty says.
  - **Sound:** every hazard event sounds by its kind (`HAZARD_SOUNDS`, `HAZARD_CUES`). Hazards more than 260 px from the cat are silent (they are off the screen), through a new optional `MinigameDef.focusX`, which is not part of the simulation or its hash. `songs/platform.ts` is the theme of the `jump` verb.
  - **Shared code:** `Cue`, `EffectCue` and the cues of an ended attempt moved to `render/views/cue.ts`; `Actor` gained `show(animation, frame)`. Fixed: `Actor.play` did not stop the running animation when it switched to a single-frame one, so the old one drew over it (broken-pot shards in mid-air; test `render/scene-base.test.ts`).
  - **Updated expectations**, now that the kitchen exists: `box-trip.test.ts` uses `kittens` as the minigame without a view; in `e2e/street.spec.ts` the kitchen window is locked or playable instead of "Coming soon" (the other places are still checked for it, and the Play button is now checked for all of them); `e2e/menus.spec.ts` and `e2e/a11y.spec.ts` look at the courtyard gate for the "Coming soon" card.
- **Alternatives:** rigs for the pan and broom (no free rotation, and the positions come from the rules' phases anyway); playing every hazard at once (about eight sounds a second); filtering by the camera in the session (the audio layer may not read the renderer).
- **Affects:** P3.S3, later views (`render/views/cue.ts`, `focusX`, `Actor.show`), P3.S5 (`e2e/menus.spec.ts` and `a11y.spec.ts` use the courtyard gate as the unbuilt place: they need another one when the kittens are drawn), P3.S12.

### #47 — Timing tests run after the rest of the suite (P3.S3)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** the orchestrator's `npm test` failed on `100,000 body steps take < 200 ms` with 233 ms. The file passes alone, and P3.S3 changes no physics code: the budget was timed while the other 83 test files (three of them new) competed for the same cores.
- **Decision:** `vitest.config.ts` has two projects: `unit` (every other test) and `timing` (`TIMING_TESTS`, `sequence.groupOrder: 1`), which starts when `unit` has finished. Coverage runs still leave the timing file out (#31). The tests and their budgets are unchanged. `scripts/vitest-config.test.ts` pins the order.
- **Alternatives:** a larger budget or more retries (weakens NFR-3); `fileParallelism: false` for the whole suite (several times slower); optimising `moveBody` (nothing shows it got slower, and it is outside this subtask).
- **Affects:** every later timing test: add it to `TIMING_TESTS`.

### #48 — Kitten Daycare: courtyard, kittens' choices, carry mode, returning kittens, bot and tuning (P3.S4)
- **Date:** 2026-12-19 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** FR-12 gives three kittens (four on Challenge) wandering towards the courtyard edge, a puddle and the street gate, pick up by the scruff in `carry` mode, the basket they leave after a while, the loss allowance (2 / 1 / 0), survival as the clear and the mastery rule; PLAN adds "seeded wander towards points of interest with a curiosity weight for hazards". The courtyard, what a set-down kitten does, what happens to a lost kitten, the numbers and the bot were left to the subtask.
- **Decision:**
  - **Courtyard (`minigames/kittens/world.ts`):** one screen (480 px), so every kitten is always in view. Floor at y 244; the courtyard edge (x 0–24) on the left, the open street gate (456–480) on the right, the puddle (72–104, Normal and Challenge only). Harmless spots: flower pot 44, flower bed 176, ball of yarn 312, watering can 376. Basket in the middle (228–252). A one-way bench (288–352, 20 px up) and a plant shelf above its end (344–392, 52 px up). Three cans: by the edge, on the shelf (two jumps; not while carrying) and by the gate. Kittens walk on the floor only (x), as 12×10 boxes.
  - **Kittens (`kittens.ts`):** a kitten picks its next point of interest from every harmless spot (weight 1, never the one it stands at) and every hazard of the level (weight `curiosity`), rolled from `fork('kitten<i>:<n>')`, so where it goes never depends on the cat. It walks there and sniffs for a rolled time, or is lost on entering a hazard. `threat` is the first hazard on its way (the target, or one it must cross); choosing such a way emits `kittenCurious` (what the view warns about, P3.S5). All kittens start in the basket and leap out one by one (`firstOut`); out of the basket a kitten lands 40–64 px to a rolled side, out of reach of a cat waiting at the basket (otherwise waiting there and dropping each kitten straight back was the whole game).
  - **Cat:** action picks up the nearest free kitten whose box overlaps the cat's hitbox widened by 6 px; while carrying, action drops it in the basket (hitbox overlapping the basket widened by 4 px: a rescue) or sets it down in front of the cat. A set-down kitten carries on to where it was going (picking up and setting down cannot re-roll its mind, which would let a player cancel any danger with two taps). The cat acts before the kittens move, so a kitten picked up on the edge of a hazard is saved; a carried kitten is safe; one set down inside a hazard is lost. `carry` mode (`balance/cat.ts`): walk 1.2 px/step (1.6 standing), jump 4.4 (≈ 26 px: onto the bench, not the shelf); crouching still sneaks. The minigame switches `baseMode` on pick-up and drop.
  - **Losses:** a lost kitten runs off to a neighbour, who brings it back to the basket after 300 steps; the loss stays counted (`lost` counts losses, not absent kittens). Without the return, the first loss on Normal left two kittens and made the second loss rare (the reasonable bot cleared Normal 92 % at numbers that kept Challenge solvable). One loss more than allowed fails the attempt. Score = rescues; mastery = not failed, no loss, ≥ 8 rescues. No `progress` (the HUD shows the time share, which is the survival goal) and no `tension` yet.
  - **Numbers (`balance/kittens.ts`):** 45 s on every level (FR-12 lists no time change). Relaxed: speed 0.35, curiosity 1, basket 540–780, edge and gate. Normal: speed 0.65, curiosity 3, basket 240–360, all three hazards. Challenge: four kittens and no loss allowed carry its difficulty; its kittens are slower (0.5) and stay longer in the basket (330–450) than on Normal, because at Normal's per-kitten numbers no plan saved every kitten on some seeds (three kittens leaping out on the same side together), and FR-7 requires a perfect clear on every seed. Curiosity 3 and the three hazards stay. Tests check relaxed < normal for speed, curiosity, basket and hazards, and normal ≤ challenge for curiosity and hazards only.
  - **Bot (`tests/support/bots/kittens.ts`):** fetch one kitten at a time to the basket. `perfect` plays out on copies, for each kitten it could fetch next (also one still in the basket: wait for it), every second and third fetch after it, then the most urgent kitten (least slack = forecast loss step − walk time), and takes the first fetch of a plan that loses nobody, else fewest and latest; it re-plans when a kitten leaps out, is picked up, rescued or lost. `reasonable` sees the kittens as 12 steps ago, also when it grabs (a miss costs another 12 steps), ranks by the hazard each kitten is heading for, hesitates 0–24 steps per fetch and goes for the nearest kitten instead of the most urgent one 25 % of the time.
  - **Rates (40 seeds, `sim:difficulty`):** perfect 100 / 100 / 100 %; reasonable relaxed 100 %, normal 55 %, challenge 25 %.
  - **Golden runs** `kittens-relaxed` and `kittens-challenge` (perfect, seed 1) and `kittens-normal` (reasonable, seed 3: a kitten is lost and brought back, and it still survives) were recorded (#42). The other runs did not change.
  - `scripts/golden-update.test.ts` gets a 30 s timeout on its one test, as #45 did for the determinism test: it records every recipe with its bot, 1.75 s alone, past the 5 s default when the full suite runs in parallel. No assertion changed.
- **Alternatives:** kittens starting out of the basket (two of them could reach the puddle before the cat could act); a kitten choosing again when set down (an exploit, above); lost kittens gone for good (Normal too easy, above); per-kitten numbers rising on every level (Challenge unsolvable on some seeds, or Normal outside its band); a perfect bot that only checked the next fetch (it waited at the basket while a kitten walked past it to the gate).
- **Affects:** P3.S5 (view: `KITTENS_EVENT_TYPES`, `Kitten.mode`/`threat`/`lostTo`, the courtyard geometry, `carry` animations; `e2e/determinism.spec.ts` replays the kittens golden runs through `startMinigame`, which needs the kittens view, so that spec passes again once P3.S5 adds it, as in #45), P3.S12, later minigames that carry (`carry` mode).

### #49 — Kitten Daycare: view, art, warnings and what adding the third view changes (P3.S5)
- **Date:** 2026-12-20 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P3.S5 asks for the courtyard art, the kitten sheet in three coats, the cat's `carry` animations, a song and the view, with kittens heading to a hazard made obvious. Left open: what the warning looks like, how losses are shown, where the `carry` frames live, and the tests that used the courtyard or `kittens` as the example of something not built.
- **Decision:**
  - **Art:** `art/tiles/courtyard.ts` paints two layers (sky, roofs, walls, cellar door and street gate; flagstones, stairwell, bench and shelf) at the rules' positions (`tests/courtyard-geometry.test.ts`). `art/sprites/kitten.ts` draws every coat from the same frames with material letters: an orange tabby, a grey one with a white bib and a patched cream one (different markings, not only colours; the fourth kitten of Challenge wears the first coat). `art/sprites/courtyard.ts` has the basket (back and front, so rescued kittens sit inside), puddle, sniffing spots, warning triangle, arrows and kitten tags. The `carry` animations are their own sheet, `cat-carry` (walk 6, idle 2), because the `cat` sheet's animation list is pinned by the P1.S4 test; in the air and crouched the cat keeps its `cat` poses.
  - **Warnings:** over a kitten walking a way that leads into a hazard, a triangle with "!" and an arrow towards the danger; red, taller and quicker in its last 2 s. The hazard's floor marks blink and get posts. A kitten about to leap out of the basket bounces for 1 s.
  - **Losses:** a small board on the wall has one kitten face per kitten that may still be lost before the fail (allowance + 1), crossed out when lost. The HUD is unchanged. A lost kitten runs off (down the stairs, along the street, or out of the puddle up to a neighbour's lit window) while the rules keep it away.
  - **Sound:** eight new sounds, one per kitten event, and `songs/herding.ts` for the `herd` verb. The intro line now says to carry the kittens to the basket.
  - **Updated expectations**, now that the courtyard exists (as #46 foresaw): `box-trip.test.ts` uses `kneading` as the minigame without a view; `e2e/menus.spec.ts` and `e2e/a11y.spec.ts` look at the bedroom window for the "Coming soon" card; in `e2e/street.spec.ts` the courtyard gate is locked or playable instead of "Coming soon".
- **Alternatives:** adding the carry animations to the `cat` sheet (means changing the P1.S4 test); telling danger by colour alone (NFR-7); a losses counter in the HTML HUD (a change to the shared HUD for one minigame).
- **Affects:** P3.S5, P3.S7 (the bedroom window is the unbuilt place in three specs: they need another one when it is drawn), P3.S12.

### #50 — Biscuit Making: charts in steps, judging presses, stir, bubbles, bot and tuning (P3.S6)
- **Date:** 2026-12-20 · **Who:** agent (claude-code/claude-opus-5-5)
- **Context:** FR-13 gives the rules (alternate paws on each beat, purr for hits, stir for misses and wrong paws, a full meter wakes the owner, sighs, snores and drifts, ≥ 70 % hits to clear, ≥ 95 % for mastery, 3 dream bubbles on harder bars) and the difficulty axes; PLAN P3.S6 adds beat charts as data in steps, perfect/good/miss windows, and a `reasonable` bot with "timing noise ±window/2 from a seeded generator". Left open: the bar shapes, what a press that hits no beat does, both paws at once, what ends the chart, how a bubble is caught, and the bot's noise (±window/2 of the level would hit every beat on every level).
- **Decision:**
  - **Charts (`minigames/kneading/chart.ts`):** built once from the seed (`fork('kneading:chart')`) and kept in the state (left out of the hash: it follows from seed and difficulty). Bars of 4 slots at the current tempo: `breath` (4 even beats; always the first bar), `sigh` (2 beats, then 2 slots of pause), `snore` (4 beats plus a double after the third, at max(`minGap`, half a slot)), `drift` (each of the 4 intervals moves a quarter of the way to a new tempo rolled in the range, at least `driftMin` away). Kinds are picked by the level's `barWeights` ("pattern complexity"). The first beat lands after a 90-step lead-in; bars are added while they end by `chartSteps` (38 s; the limit is 40 s on every level, FR-13 lists no time change). `minGap` > 2 × good window (windows never overlap, so a press is judged against one beat at most) and the slowest tempo ≥ 2 × `minGap`; `checkKneadingTuning` refuses anything else.
  - **Dream bubbles (cans):** the first bar starting after 20 %, 45 % and 70 % of the chart is forced to a `snore` or `drift` and carries bubble 0, 1, 2. A bubble is caught (`canCollected`, x and y 0: it has no place in the world) when every beat of its bar is hit, and lost (`bubbleLost`) by the first beat of that bar that is not.
  - **Judging (`step.ts`):** left and right are the paws; a press is the step a paw goes down (held paws are remembered). On step t: bar and beat cues first, then beats whose window closed are missed (`beatMissed`, + `stirPerMiss`), then the press. A press inside an open beat's good window is a hit (perfect within `perfectWindow`, else good; purr 2 or 1) if it uses the other paw from the last **hit** (the first hit may use either); the same paw again, or both paws in the same step, spoils that beat (`pawWrong`, + `stirPerMiss`) and the expected paw does not change. A press with no open beat in reach is a stray press (`pawStray`, + `stirPerStray`), so mashing wakes the owner; a mistimed press therefore costs a stray and later a miss. `ownerStirs` once when the meter passes 0.5; at 1 (with 1e-9 of slack) `ownerWoke` and the minigame fails. When every beat is judged (on the last hit, or one step after the last window), `chartEnded`: cleared with ≥ 70 % hits, else failed (the attempt's reason is then `failure`). Score = purr; mastery = cleared and ≥ 95 % hits. `progress` = beats judged; `tension` = stir.
  - **Bot (`tests/support/bots/kneading.ts`):** `perfect` presses the expected paw on every beat's step. `reasonable` aims at every beat with a seeded noise of ±9 steps (two uniform rolls added), ±14 on a beat whose gap from the one before changes by 4 steps or more (a drift, a snore's double, the beat after a sigh or a double), and on a snore's double uses the same paw again 10 % of the time. The spread is a player's timing, which does not shrink when the game gets harder; the levels differ by their windows, tempos, bars and stir.
  - **Numbers (`balance/kneading.ts`):** windows (perfect/good) 4/10, 3/7, 2/6; tempo 48–56, 38–52, 30–48 steps per beat; minimum gap 24, 18, 14; breath share of the bar weights 60 %, 33 %, 20 %; stir per miss 0.08, 0.15, 0.15 and per stray press 0.03, 0.05, 0.04. Challenge keeps Normal's stir per miss (and a lower stray stir): with 0.16 or more on top of its narrower window, the reasonable bot cleared 10 % or less (one mistimed press more and the owner wakes). Tests check relaxed > normal > challenge for both windows and the slowest tempo, the tempo range and the share of bars other than breaths rising, and relaxed < normal ≤ challenge for stir per miss.
  - **Rates (40 seeds, `sim:difficulty`):** perfect 100 / 100 / 100 %; reasonable relaxed 100 %, normal 68 %, challenge 18 %.
  - **Golden runs** `kneading-relaxed` and `kneading-challenge` (perfect, seed 1) and `kneading-normal` (reasonable, seed 11: three mistimed presses, the owner stirs, one bubble lost, still cleared) were recorded (#42). The other runs did not change.
- **Alternatives:** the bot's noise at ±window/2 of each level (every beat hit, every level cleared: the ladder would measure nothing); a press just outside a window spoiling that beat instead of counting as stray (one more rule for the same outcome); a stir meter that drains on hits (FR-13 does not ask for it, and the number of mistakes allowed would depend on when they happen); tempo drifts as a jump between bars (a drift is a change the player can follow).
- **Affects:** P3.S7 (view and music: `KNEADING_EVENT_TYPES`, `Chart.bars/beats` in steps, `judged`, `stir`, `lastPaw`/`expectedPaw`, bubbles by bar; `e2e/determinism.spec.ts` replays the kneading golden runs through `startMinigame`, which needs the kneading view, so that spec passes again once P3.S7 adds it, as in #45 and #48), P3.S12.

### #51 — Biscuit Making: the close-up, how the beat is read, music in simulation steps (P3.S7)
- **Date:** 2026-12-20 · **Who:** agent (claude-code/claude-sonnet-5-5)
- **Context:** PLAN P3.S7 asks for the bedroom, the owner lying down with a breathing rig and stir poses, the cat's kneading frames, a beat guide (rising chest and a ring that closes on the beat), dream bubbles and a song driven by the chart. Left open: the scale and layout, where the frames live, how the paw to press is shown, how music follows a chart with its own tempos, and the tests that used `kneading` or the bedroom window as the example of something not built.
- **Decision:**
  - **Close-up:** the bedroom is painted at 240×135 (`art/tiles/bedroom.ts`) and drawn at twice the size, with the owner on the bed and the cat on their chest facing the player (`tests/bedroom-geometry.test.ts`). The cat is its own sheet, `cat-knead` (sit, left and right with 2 frames each, happy), because the `cat` sheet's animation list is pinned by the P1.S4 test; a failed attempt shows the `cat` fail pose. The owner is the base human turned a quarter (`layDown`) with their own colours and three heads (eyes shut, mumbling, wide awake); the chest is a separate sprite on the `breathing` rig.
  - **Reading the beat without sound** (all from the chart's steps): the chest is full exactly on each beat (the rig is sampled at the breath's phase, not by the clock); a ring closes on a target round the cat, the dotted circles round it being the good window; the ring carries a paw print on the side of the paw it wants, and that paw's pad at the bottom lights up with an arrow. Rings of a bubble bar have their own colour. Presses earn a mark that differs by shape (star, heart, cross, barred ring), and the stir meter has an eye that opens and a tick where the owner starts to stir.
  - **Music (`audio/songs/kneading.ts`):** a track written from the chart, its notes placed in simulation steps and scheduled by a player of its own (`createTrackPlayer`) that takes the simulation's step as the clock. It replaces the verb's song while the attempt runs, schedules nothing new while the step stands still (a pause) and starts over on a restart. There is no audio offset setting (PLAN: out of scope).
  - **Text:** the intro line now says to knead on each breath, left and right in turn.
  - **Updated expectations**, now that the bedroom exists (as #49 foresaw): `box-trip.test.ts` uses `cap-golf` as the minigame without a view; `e2e/menus.spec.ts` and `e2e/a11y.spec.ts` look at the manhole for the "Coming soon" card; in `e2e/street.spec.ts` the bedroom window is locked or playable instead of "Coming soon".
  - `scripts/sim-difficulty.test.ts › prints the rates of a registered minigame` got a 30 s timeout: it simulates beside the rest of the suite (as #46 and #48 did for other simulating tests). Its assertions are unchanged.
- **Alternatives:** drawing the bedroom at ×1 (the owner and the cat would be too small to read); falling notes on a lane (the plan asks for the chest and a closing ring); a looping song at a fixed tempo (it could not follow sighs, snores and drifts); scheduling the whole track on the audio clock at the start (a pause or a slow frame would part it from the judgement).
- **Affects:** P3.S7, P3.S9 (`box-trip.test.ts` will need another minigame without a view), P3.S11 (the manhole is the unbuilt place in two E2E specs: they will need another one), P3.S12.
