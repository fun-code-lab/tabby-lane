# Progress

Last updated: 2026-12-18 by Claude Code (claude-opus-5-5), P2.S6 done

## Phases
| Phase | Status | Done / Total |
|---|---|---|
| P0 Scaffolding | DONE | 3/3 |
| P1 Art spike | DONE | 6/6 |
| P2 Vertical slice | IN_PROGRESS | 6/13 |
| P3 MVP | TODO | 0/12 |
| P4 Extras | TODO | 0/14 |
| P5 Den and finale | TODO | 0/5 |

## Subtasks
| ID | Title | Status | Depends on | Tests (pass/total) | Notes |
|---|---|---|---|---|---|
| P0.S1 | Workspace, layering and unit-test harness | DONE | — | 4/4 | Verified: npm ci, lint, typecheck, test, test:coverage, test:slow (passes with none), build; `document` in src/core fails typecheck (checked, removed). Layering rules live in eslint.layering.js (shared with tests/layering.test.ts). Phaser/zzfx not installed yet (out of scope). |
| P0.S2 | Phaser canvas, pixel scaling, E2E harness and CSP | DONE | P0.S1 | 22/22 | Unit 10/10 (scaling 4, csp 2, P0.S1 4) + E2E 12/12 (4 specs × chromium, firefox, mobile-chromium). Verified: lint, typecheck, test, test:coverage, test:slow, build, npm run e2e (also builds dist/, DECISIONS #21). Inline <script> in dist-e2e/index.html made the CSP test fail (reverted). Screenshot at 1366x768 viewed: x2, crisp, not black. CSP needed no extra sources. DPR caveat: DECISIONS #22. |
| P0.S3 | CI, publishing workflow and release checks | DONE | P0.S2 | 7/7 | Unit 7/7 (scripts/check-release.test.ts: 3 required + 4 extra for the pure helpers). Verified: lint, typecheck, test (17/17 total), test:coverage, test:slow (none), build, check:release (passes on the built dist/). Workflows (ci.yml, pages.yml) are written but not run on GitHub; pages.yml is workflow_dispatch only. E2E not re-run: no E2E or browser code changed. Choices logged in DECISIONS #23. |
| P1.S1 | Palette, sprite format and validator | DONE | P0.S3 | 16/16 | Unit 16/16 new (33/33 whole suite): palette 2, contrast 1, sheet 3, validate 7, registry 1, scripts/art-check 2. Verified: lint, typecheck, test, test:coverage (art/format 92 % lines), test:slow (none), build, check:release, art:check (a broken sheet printed `sheet broken › idle › frame 0 › row 0, col 1: illegal character "?"` and failed; reverted). E2E not run: no browser code changed. Choices in DECISIONS #24 (contrast subsets, anchored layering patterns for art/format, pure contrast maths). Palette has 32 colours; near backgrounds are deliberately dark. |
| P1.S2 | Textures from data and the rig player | DONE | P1.S1, P0.S2 | 10/10 | New: unit 7 (textures 4, rig-player 3; whole suite 40/40) + E2E 3 (art-preview.spec.ts × chromium, firefox, mobile-chromium; whole E2E 15/15). Verified: lint, typecheck, test, test:coverage, test:slow (none), build, check:release, art:check, npm run e2e. Texture generation of the test registry: 20 ms Chromium, 5 ms Firefox (limit 100). Screenshot of the preview viewed: swatch row, swatch, tiles crisp at x1/x4. Choices in DECISIONS #25 (minimal art.html page, ahead of P1.S3). |
| P1.S3 | Art preview page | DONE | P1.S2 | 7/7 | New: unit 4 (src/preview/art-model.test.ts; whole suite 44/44) + E2E 3 × 3 browsers (whole E2E 24/24). Verified: lint, typecheck, test, build (dist/ has no art.html), check:release, art:check, npm run e2e. Screenshot viewed: Phaser pixel-check canvas, toolbar, green validator, testpat/swatch at x1/x4, tileset. Choices in DECISIONS #26. |
| P1.S4 | The cat | DONE | P1.S3 | 12/12 | New: unit 9 (cat.test.ts 4, rigs/cat-idle.test.ts 4, sheet.test.ts outline 1; registry.test.ts passes with the cat; whole suite 53/53) + E2E `shows every cat animation` × 3 browsers (whole E2E 27/27). Verified: lint, typecheck, test, test:coverage (art/format 97.6 % lines), test:slow (none), build, check:release, art:check, npm run e2e. Screenshots in docs/art-review/ (cat-<anim>.png, cat-walk-0..5.png) and scratch renders (light, dark, flipped) viewed: same cat in every frame, closed outline, clear facing both ways, notched front ear visible. The feet-line test caught crouch/land/cheer frames 1 px above the ground (fixed). The P1.S2 E2E count assertions are now derived from the registry (DECISIONS #27). Texture build was 92 ms in mobile-chromium (limit 100): a risk for P1.S5/S6. |
| P1.S5 | The base human and its variants | DONE | P1.S3 | 9/9 | New: unit 6 (human.test.ts: animations and counts, variants keep the base animations, variants differ only in swaps and overlays, silhouettes differ, feet line, closed outline; whole suite 59/59) + E2E `shows every human variant` × 3 browsers (whole E2E 30/30). Verified: lint, typecheck, test, test:coverage (art/format 97.6 % lines), test:slow (none), build, check:release, art:check, npm run e2e. Screenshots in docs/art-review/ (human-<sheet>-<anim>.png, -idle-x1.png, human-human-walk-0..3.png) and a contact sheet of all 48 frames viewed: concierge (tall peaked cap, braid), neighbour (grey bun), courier (low cap, parcel) differ by silhouette. Texture build in mobile-chromium rose to 104-125 ms with the human sheets (limit 100); fixed by building atlases as Phaser data textures instead of canvases (now 17-38 ms, DECISIONS #28). Test and limit unchanged. |
| P1.S6 | The lobby and the review package | DONE | P1.S4, P1.S5 | 13/13 | New: unit 11 (lobby.test.ts 7: layers cover 960×270 and use only tileset tiles, no unused tile, no hole in back+middle, foreground items, props placed with registered sheets, every prop and the lift's states, hiding-spot openings, box colours; paint.test.ts 3; textures.test.ts layer packing 1; whole suite 70/70) + E2E `the lobby demo scene renders and animates` and `shows the lobby background and every prop` × 3 browsers (whole E2E 36/36). Verified: lint, typecheck, test, test:slow (none), build, check:release, art:check (16 sheets, 1 tileset, 1 tilemap), npm run e2e. Screenshots in docs/art-review/ (lobby-background, lobby-demo-1/2/column/lift, prop-*) viewed: cat and humans read against the lobby, the column passes in front of the cat, hiding spots have clear openings. Texture build 19–22 ms. Choices in DECISIONS #29. Fixed on the way: preview tilemap drawing used putImageData (erased what a transparent front layer should leave). `docs/art-review.md` (Spanish) written; the art spike is NOT approved: the user reviews it before P2 (AGENTS.md: stop at the end of P1). |
| P2.S1 | Art approval check, maths, random generator and fixed-step loop | DONE | P1.S6 | 12/12 | New: art-approval (scripts), src/core/math (vec, rect, rng, fixed-step, hash, tables) and tests/support/script.ts, each with tests; whole suite 82/82. Verified: lint, typecheck, test; coverage of src/core/math 100 % lines. Art approval found (DECISIONS #30). |
| P2.S2 | Platform physics | DONE | P2.S1 | 7/7 | New: src/core/physics (solids, body, collide, index), tests/support/world.ts (world builder + simulate), collide.test.ts 4, physics.int.test.ts 2 (50,000 seeded random moves never inside a solid; same seed same run), tests/performance.int.test.ts 1 (100,000 body steps ≈ 75 ms, limit 200); whole suite 89/89. Verified: lint, typecheck, test, test:coverage (core/physics 100 % lines; timing test left out of coverage runs, DECISIONS #31), test:slow (none), build, check:release. Mutations checked: a non-swept wall check fails the int test; a one-way plank blocking from below fails the unit test (that case was added after it first passed). E2E not run: no browser code changed. Choices in DECISIONS #31. |
| P2.S3 | Cat controller | DONE | P2.S2 | 8/8 | New: src/core/cat (controller, modes), src/core/balance/cat.ts, src/core/game-input.ts (`GameInput`, SPEC §6.3), tests/support/game-input.ts and cat.ts; controller.test.ts 7 (the 4 listed + facing, drop-through, action/air animations), controller.int.test.ts 1 (course of two gaps, two ledges up and two drops; the same run without jumps ends in the pit; same inputs same hash); whole suite 97/97. Verified: lint, typecheck, test, test:coverage (core/cat 100 % lines), test:slow (none), build. Mutations checked: no coyote limit, no buffer, no jump cut, no crouch, standing up under a low ceiling each fail a test. Every number in balance/cat.ts (apex 39.2 px, 28 air steps). E2E not run: no browser code changed. Choices in DECISIONS #32 (`input.ts` would break the layering lint, so `game-input.ts`). |
| P2.S4 | Keyboard, gamepad and touch input | DONE | P2.S1, P0.S2 | 27/27 | New: src/input (buttons, keyboard, gamepad, touch, devices), touch styles in src/ui/styles.css, test page touch.html + src/preview/touch-test.ts. Unit 25 (keyboard 6, gamepad 5, devices 6, touch 8 incl. the 4 listed; whole suite 122/122) + E2E 2 in mobile Chromium (touch.spec.ts: buttons move, slide, jump, crouch, two fingers, all >= 44 px, none over the middle 60 % of the field; auto mode shows them at the first touch). Verified: lint, typecheck, test, test:slow (none), build, check:release, npm run e2e (37/38 first run: art-preview `shows every cat animation` timed out at 30 s under load, passes alone in 22 s; no change there). Screenshot at 640x360 viewed: clusters at the edges, field clear. Running E2E rewrites docs/art-review/lobby-demo-*.png (pre-existing side effect). Choices in DECISIONS #33. |
| P2.S5 | Minigame framework: attempts, stars, difficulty and cans | DONE | P2.S1 | 20/20 | New: src/core/framework (minigame, attempt, stars, events, registry, index), src/core/balance/difficulty.ts, tests/support/test-minigame.ts (test-only, never registered) and run-attempt.ts (`runAttempt`, `playAttempt`, `allEvents`). Unit 20: stars 1, attempt 10 (incl. the 2 listed: time out/clear/fail/restart with the same seed, survival clears on time out; plus time lost, clear on the last step, difficulty change on restart, quit, running result, hash, bad time limit), difficulty 5 (incl. `every registered minigame has the three tables`, which also checks the check on broken copies: the registry is empty until P2.S7), registry 4; whole suite 142/142. Verified: lint, typecheck, test, test:coverage (141/141, timing test excluded by design; src/core/framework 100 % lines and branches), test:slow (none), build. E2E not run: no browser code changed. Choices in DECISIONS #34. |
| P2.S6 | Stealth: vision cones, detection and hiding spots | DONE | P2.S2 | 9/9 | New: src/core/stealth (cone, detection, hides, index), src/core/balance/stealth.ts. Unit 9: cone 3 (incl. `inside, outside, behind and blocked points`; nearest of head/centre/tail; broken shapes), detection 3 (incl. `fills faster when closer, drains when out of sight, emits noticed and caught once`; noticed+caught in one step; tuning checks), hides 3 (incl. `a hidden cat is not seen; a moving box is seen only at close range` and `a carried basket moves the cat inside it`; builders and errors); whole suite 151/151. Verified: lint (no trigonometry), typecheck, test, test:coverage (src/core/stealth 100 % lines and branches), build. 8 mutations checked (hidden ignores stillness, passenger not moved vertically, no re-arm hysteresis, no box range, caught not held, occluders ignored, farthest point, no wedge height): each fails a test. E2E not run: no browser code changed. Choices in DECISIONS #35. |
| P2.S7 | The Travelling Box: rules, balance and bot | TODO | P2.S3, P2.S5, P2.S6 | — | |
| P2.S8 | Renderer and The Travelling Box view | TODO | P2.S7 | — | |
| P2.S9 | Storage, save, settings, progress and gates | TODO | P2.S5 | — | |
| P2.S10 | The street | TODO | P2.S8, P2.S9 | — | |
| P2.S11 | Screens, flow, HUD, languages and the E2E hook | TODO | P2.S4, P2.S10 | — | |
| P2.S12 | Sound effects and music | TODO | P2.S11 | — | |
| P2.S13 | Slice polish and regression baseline | TODO | P2.S12 | — | |
| P3.S1 | Longer street and new places | TODO | P2.S13 | — | |
| P3.S2 | Kitchen Chaos: core | TODO | P2.S13 | — | |
| P3.S3 | Kitchen Chaos: view and art | TODO | P3.S2, P3.S1 | — | |
| P3.S4 | Kitten Daycare: core | TODO | P2.S13 | — | |
| P3.S5 | Kitten Daycare: view and art | TODO | P3.S4, P3.S1 | — | |
| P3.S6 | Biscuit Making: core | TODO | P2.S13 | — | |
| P3.S7 | Biscuit Making: view, art and beat | TODO | P3.S6, P3.S1 | — | |
| P3.S8 | Bottle-Cap Golf: core | TODO | P2.S13 | — | |
| P3.S9 | Bottle-Cap Golf: view and art | TODO | P3.S8, P3.S1 | — | |
| P3.S10 | Rising Water: core | TODO | P2.S13 | — | |
| P3.S11 | Rising Water: view and art | TODO | P3.S10, P3.S1 | — | |
| P3.S12 | MVP baseline | TODO | P3.S3, P3.S5, P3.S7, P3.S9, P3.S11 | — | |
| P4.S1 | The full street and night | TODO | P3.S12 | — | |
| P4.S2 | Quiet, Please: core | TODO | P3.S12 | — | |
| P4.S3 | Quiet, Please: view and art | TODO | P4.S2, P4.S1 | — | |
| P4.S4 | Strike a Pose: core | TODO | P3.S12 | — | |
| P4.S5 | Strike a Pose: view and art | TODO | P4.S4, P4.S1 | — | |
| P4.S6 | Cushion Tower: core | TODO | P3.S12 | — | |
| P4.S7 | Cushion Tower: view and art | TODO | P4.S6, P4.S1 | — | |
| P4.S8 | Moth and Lamp: core | TODO | P3.S12 | — | |
| P4.S9 | Moth and Lamp: view and art | TODO | P4.S8, P4.S1 | — | |
| P4.S10 | Trolley Dash: core | TODO | P3.S12 | — | |
| P4.S11 | Trolley Dash: view and art | TODO | P4.S10, P4.S1 | — | |
| P4.S12 | The Hoist: core | TODO | P3.S12 | — | |
| P4.S13 | The Hoist: view and art | TODO | P4.S12, P4.S1 | — | |
| P4.S14 | Extras baseline | TODO | P4.S3, P4.S5, P4.S7, P4.S9, P4.S11, P4.S13 | — | |
| P5.S1 | Den: catalogue, wallet and purchases | TODO | P4.S14 | — | |
| P5.S2 | Den: place, screen and art | TODO | P5.S1 | — | |
| P5.S3 | Vet Escape: core | TODO | P4.S14 | — | |
| P5.S4 | Vet Escape: view, art, ending and credits | TODO | P5.S3 | — | |
| P5.S5 | Final polish, documentation and regression | TODO | P5.S2, P5.S4 | — | |

Status legend: TODO · IN_PROGRESS · VERIFY_E2E (E2E pending host verification) · DONE · BLOCKED
