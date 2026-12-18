# Tabby Lane

A static browser game: a street cat walks a side-scrolling street and enters places, each holding a
short minigame. TypeScript, Phaser 4 (drawing only), Vite. No backend.

- `npm ci` — install
- `npm run dev` — dev server
- `npm test` — unit tests; `npm run lint`, `npm run typecheck`, `npm run build`
- `npm run art:check` — validates the palette and every sprite, tileset and rig; art rules in
  [`docs/art-style.md`](docs/art-style.md)
- Art preview: `npm run dev`, then `/tabby-lane/art.html` (`?scene=lobby` for the lobby demo); the
  review guide is [`docs/art-review.md`](docs/art-review.md) (in Spanish)

Specification and plan: `docs/specs/`. Agent protocol: `AGENTS.md`. Code is MIT licensed.
