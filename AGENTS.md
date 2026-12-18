# AGENTS.md — Tabby Lane execution protocol

Single source of truth for every agent (Codex, Gemini CLI, Claude Code) working on this repository.

## Project in one paragraph

Tabby Lane is a static browser game: a street cat walks along a side-scrolling street and enters places, each holding a 30–60 s minigame with one verb (sneak, jump, herd, rhythm, aim, climb…). Pixel art written as data by the agents, keyboard + gamepad + touch, English and Spanish, three difficulty levels, saved on the device. TypeScript, Phaser 4 (drawing only), Vite, GitHub Pages, no backend. Read `docs/specs/SPEC.md` (what to build), `docs/specs/PLAN.md` (subtasks and their conventions), `docs/specs/DECISIONS.md` (binding decisions) and `docs/specs/PROGRESS.md` (state).

## Mode

Work **autonomously**. Do not ask the user anything, except under the stop conditions below.

## Orchestrated mode

When launched by `tools/orchestrate.py` with a subtask ID, execute **only that subtask** and exit. If it is already `IN_PROGRESS`, read its handoff in the Notes column of `PROGRESS.md` and continue from the working tree instead of starting over: it may have been started by another tool.

## Manual mode loop (no orchestrator)

1. Read `PROGRESS.md`; resume an `IN_PROGRESS` subtask if there is one, else pick the next `TODO` subtask whose dependencies are all `DONE` (lowest phase first, then ID order).
2. Mark it `IN_PROGRESS`.
3. Read its section in `PLAN.md` (and "Conventions for every subtask" / "Minigame subtasks" when it refers to them), the referenced requirements and sections in `SPEC.md`, and `DECISIONS.md`.
4. Implement it and write every listed test.
5. Run `npm run lint`, `npm run typecheck` and `npm test` (the full suite). If the subtask lists E2E or slow tests, or completes its phase, also run `npm run test:slow`, `npm run build`, `npm run e2e` and `npm run check:release`.
6. If everything is green and the acceptance criteria are met: mark it `DONE`, fill in `Tests (pass/total)` and update the phase row in `PROGRESS.md`. Leave the changes in the working tree.
7. Repeat, but **stop at the end of P1**: the user reviews the art before P2 (FR-30, DECISIONS #15).

## Art approval gate

P2.S1 begins by checking `DECISIONS.md` for a `###` heading containing "Art spike approved". Without it, write `docs/specs/STOP.md` and exit. **Never write that entry yourself** unless the user, in this session, explicitly tells you to.

## Handoff, E2E and reviews

- **Handoff:** tools may run out of quota at any moment. Update the subtask's Notes after each meaningful step: what is done, what is left, what was tried.
- **E2E in a sandbox:** if E2E tests cannot start because of sandbox restrictions (the browser does not launch), implement them, mark the subtask `VERIFY_E2E` and exit. The orchestrator runs them on the host. A failing E2E test is not a sandbox restriction.
- **Reviews:** when `docs/specs/reviews/<ID>.md` requests changes, fix every real defect and, under each finding, add a line saying what changed or why it is not a defect.

## Engineering rules

- **Layers** (SPEC §6.2): `src/core` and `src/art` are pure and deterministic. No Phaser, DOM, storage, `Math.random`, `Date`, timers or trigonometric/exponential functions (NFR-1). Never relax the lint rules that enforce it.
- The renderer, audio and screens read the state and its events; they never change it.
- **Phaser 4, not 3.** Check the API in `node_modules/phaser/types` and the guides in `node_modules/phaser/skills`. Much of what you remember, and most examples on the web, are for Phaser 3.
- TypeScript stays on 6.0.x (DECISIONS #3). No `any`; no `eslint-disable` without a comment that explains it.
- Runtime dependencies: only `phaser` and `zzfx`. Any other one needs a `DECISIONS.md` entry and a licence allowed by NFR-9. Development dependencies are free, under the same licences.
- Balance numbers only in `src/core/balance/`. The product name only in `src/app/config.ts`.
- Code, comments and documentation in **English** (except `docs/art-review.md`, addressed to the user in Spanish). Visible text only in `src/i18n/en.ts` and `es.ts`, both always complete.
- Write text with `textContent`, never `innerHTML`. Stored data is untrusted (NFR-5).
- No requests to other origins, no analytics, no external fonts.
- **Art** is data in `src/art/` following SPEC §7.1 and `docs/art-style.md` (from P1.S1): only the 32 palette colours, sizes as specified, registered in `src/art/index.ts`, passing `npm run art:check`. Never add image files, never download art, never use an image-generation service. Reuse parts and the base human instead of redrawing.
- **Identity:** never copy names, sprites, rooms, layouts or sounds from *Alley Cat* or any other game (SPEC §1).
- **Difficulty is measured:** every minigame has a bot and a difficulty-ladder test. When it fails, tune the balance file, never the thresholds.
- All files are UTF-8 without BOM. On Windows, do not rewrite files with PowerShell 5.1 `Get-Content`/`Set-Content`: it misreads UTF-8 and corrupts accents. Use your editing tool, or Node.
- **Look at the result.** When a subtask changes what is drawn, take a screenshot with Playwright and look at it, or check its pixels if you cannot view images. A green unit suite does not prove that anything is visible or readable.

## Test integrity

Never delete, skip, disable (`.skip`, `.only`, `.fixme`, `xit`, `fit`) or weaken existing tests or acceptance criteria to get a green build. Never update a golden run without a `DECISIONS.md` entry explaining why the new result is right. Every bug you fix gets a test that fails without the fix. If an existing test looks wrong, mark the subtask `BLOCKED` and explain why. The orchestrator counts tests and skip markers before and after each run.

## Retry limit

At most 3 fix attempts per failure. Then mark the subtask `BLOCKED`, log the reason in `DECISIONS.md`, and continue with another subtask that does not depend on it (manual mode) or exit (orchestrated mode).

## Ambiguity

Pick the option most consistent with `SPEC.md` and `DECISIONS.md`, log it as a new numbered entry in `DECISIONS.md` (`Who: agent (<tool>/<model>)`), and continue.

## Scope

Implement only what the subtask asks. No unrequested features, and no refactors outside it. Everything in SPEC §1 "Out of scope" stays out, including hooks "for later".

## Protected files

Never edit `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `orchestrator.json` or `tools/`. `DECISIONS.md` is append-only. Do not change requirements in `SPEC.md`; you may correct a plain mistake in `PLAN.md` (a wrong file or test name), logging it in `DECISIONS.md`. The orchestrator rejects runs that break this.

## Git: hands off

Never run a git command that changes the repository (`add`, `commit`, `stash`, `reset`, `checkout`, `switch`, `merge`, `rebase`, `push`, `tag`, `clean`, `config`). `status`, `diff` and `log` are allowed. The orchestrator commits your work after verifying it; in manual mode nothing commits automatically.

## Stop conditions

These are the only reasons to interrupt the user. Write the reason, what was tried and what is needed to `docs/specs/STOP.md`, and exit:
- the art spike has not been approved (P2.S1);
- credentials, secrets or paid or external accounts are needed;
- an irreversible or destructive operation is required (deleting data outside the project, git history changes, publishing);
- a contradiction in the spec affects more than one subtask;
- a required local tool is missing and cannot be installed with `npm` or `npx playwright install`;
- every remaining subtask is `BLOCKED`.

## Commands

The same on Windows, Linux and macOS. P0 creates them.

| Purpose | Command |
|---|---|
| Install | `npm ci` |
| Dev server (art preview at `/art.html`) | `npm run dev` |
| Full unit suite | `npm test` |
| One test file | `npx vitest run <path>` |
| Coverage | `npm run test:coverage` |
| Slow simulations (gates) | `npm run test:slow` |
| Type check | `npm run typecheck` |
| Lint and format check | `npm run lint` |
| Art validation | `npm run art:check` |
| Build | `npm run build` |
| E2E (desktop Chromium and Firefox, mobile Chromium) | `npm run e2e` |
| Release checks | `npm run check:release` |
| Difficulty report (from P2.S7) | `npm run sim:difficulty [-- --minigame <id>]` |
| Update golden runs (from P2.S13) | `npm run golden:update` |

## How to run the orchestrator

- `python tools/orchestrate.py --phase P0 --phase P1` runs up to the art review. Then the user reviews the art preview (`docs/art-review.md`) and adds "Art spike approved" to `DECISIONS.md` (or asks for changes).
- `python tools/orchestrate.py` then runs P2 to P5.
- Tools are used in the order of `provider_order` (Codex, Gemini, Claude Code). When one reaches its usage limit, the next continues the same subtask. `--provider gemini` uses only that one.
- `--only P2.S3` runs one subtask; `--dry-run` shows order, models and reviewers; `--status` prints progress; `--no-review` skips reviews.
- After a stop, resolve the issue, delete `docs/specs/STOP.md` and run it again. It resumes from `PROGRESS.md`.
- Full guide: `tools/usage_orchestrate.md`. Unattended runs give the agents broad permissions: prefer a container or a disposable VM.
