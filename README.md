# Tabby Lane

A static browser game: a street cat walks a side-scrolling street and enters places, each holding a
short minigame. TypeScript, Phaser 4 (drawing only), Vite. No backend.

## How to play

Walk the cat along the street. A paw above a door or a window means you can go in; a padlock means
it is still shut. Stand there and press **Action** to open the place's card, then **Play**. Each place
opens when you have cleared enough minigames; the vet clinic at the far end of the street opens
last. Clear Vet Escape for the first time to see how the story ends.

The cardboard box in the first alley is the cat's **den**. It is always open: press **Action** there
to spend the cans you have collected on eight things for it (a blanket, a bowl, a scratching post, a
lamp, a plant, a cushion, a poster and a toy mouse). They only decorate the den, and each can be
shown or hidden.

### Controls

|                     | Keyboard            | Gamepad                   | Touch            |
| ------------------- | ------------------- | ------------------------- | ---------------- |
| Walk                | `←` `→` or `A` `D`  | D-pad or left stick       | on-screen arrows |
| Jump                | `Space`, `↑` or `W` | bottom face button, or up | Jump button      |
| Sneak, duck         | `↓` or `S`          | down                      | Down button      |
| Action              | `E`, `Z` or `Enter` | left or right face button | Action button    |
| Pause               | `Esc`               | Start                     | Pause button     |
| Restart the attempt | `R`                 | Select / Back             | Restart button   |

Menus work with the arrows and `Enter`, the D-pad, or a tap. A browser does not count a gamepad
press as a gesture, so with only a pad there is no sound until a key, click or tap.

### The minigames

| Place               | Minigame           | One verb | What to do                                                         |
| ------------------- | ------------------ | -------- | ------------------------------------------------------------------ |
| Lobby door          | The Travelling Box | sneak    | Reach the lift without being seen: hide, or use a box or a basket. |
| Kitchen window      | Kitchen Chaos      | jump     | Cross the kitchen; every hazard warns before it strikes.           |
| Courtyard gate      | Kitten Daycare     | herd     | Carry the kittens, one at a time, to the basket.                   |
| Bedroom window      | Biscuit Making     | rhythm   | Knead to the beat without waking the owner.                        |
| Hallway cat flap    | Bottle-Cap Golf    | aim      | Flick the cap into the holes in as few strokes as you can.         |
| Manhole             | Rising Water       | climb    | Climb the shaft before the water reaches you.                      |
| Library door        | Quiet, Please      | hush     | Cross the bookcases to the radiator; every landing makes noise.    |
| Toy shop window     | Strike a Pose      | freeze   | Freeze in the pose of the plush cats when the clerk looks.         |
| Living-room window  | Cushion Tower      | stack    | Push cushions, a basket and a stool into a stair to the treat.     |
| Street lamp         | Moth and Lamp      | chase    | Jump from the street furniture to catch the moths round the lamp.  |
| Car park ramp       | Trolley Dash       | dash     | Ride the trolley down the ramp: hop, duck, brake for cars.         |
| Building site fence | The Hoist          | ride     | Climb the scaffold by ladder or hoist; duck planks, dodge buckets. |
| Vet clinic door     | Vet Escape         | all      | Sneak, jump and ride out of the clinic; a catch restarts the room. |

More places open as you clear minigames. Measured clear rates per difficulty are in
[`docs/difficulty.md`](docs/difficulty.md).

### Stars, cans and difficulty

- 1 star: clear it. 2 stars: clear it with every can. 3 stars: every can, never caught, in 40
  seconds or less.
- Pick **Relaxed**, **Normal** or **Challenge** in Settings; each keeps its own stars and best time.
- Progress and settings are saved on this device. **New game** asks before it erases them.
- The game is in English and Spanish, and follows the browser's language at first.

## Development

Needs Node 22.12 or newer.

- `npm ci` — install
- `npm run dev` — dev server
- `npm test` — unit tests; `npm run lint`, `npm run typecheck`, `npm run build`
- `npm run test:slow` — difficulty simulations; `npm run e2e` — browser tests
- `npm run golden:update` — records the golden runs (`tests/golden/`) again; only with a
  `docs/specs/DECISIONS.md` entry saying why the new result is right
- `npm run art:check` — validates the palette and every sprite, tileset and rig; art rules in
  [`docs/art-style.md`](docs/art-style.md)
- Art preview: `npm run dev`, then `/tabby-lane/art.html` (`?scene=lobby` for the lobby demo); the
  review guide is [`docs/art-review.md`](docs/art-review.md) (in Spanish)

Layers: `src/core` (rules and balance, pure and deterministic), `src/art` (pixel art as data),
`src/render` (Phaser, drawing only), `src/audio`, `src/ui` (menus in plain HTML), `src/i18n`,
`src/app` (the session that joins them). To add a minigame, art or a golden run, read
[`CONTRIBUTING.md`](CONTRIBUTING.md).

## Publishing

The game is a static site: `npm run build` writes `dist/`, which any static host can serve from any
folder (the build uses relative paths). The GitHub Pages workflow
(`.github/workflows/pages.yml`) is started by hand (**Actions › Publish to GitHub Pages › Run
workflow**): it runs lint, type check, tests with coverage, the slow simulations, the end-to-end
tests and `npm run check:release` (bundle size, no e2e hook, art preview or media files in the build, licences) and deploys `dist/`
only when all pass. Enable Pages with the source set to "GitHub Actions" in the repository
settings first. Nothing is sent anywhere: no backend, no analytics, no external fonts; saves stay
in the browser's local storage.

Specification and plan: `docs/specs/`. Agent protocol: `AGENTS.md`. Code is MIT licensed.
