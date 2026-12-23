# Tabby Lane — art style

The rules every art subtask follows (SPEC §7.1, DECISIONS #6 and #7). The validator
(`npm run art:check`) enforces the mechanical ones; the rest is on the author. Art is data: a
character grid per frame, in `src/art/`, registered in `src/art/index.ts`.

## Format

- One character per pixel. `.` is transparent; `0`–`9` and `a`–`v` are the 32 palette colours below,
  defined in `src/art/format/palette.ts`. No other colour, ever.
- Frame sizes: cat 32×32, humans 32×48, kittens 16×16, dog 40×32, tiles 16×16, props any size that
  is a multiple of 8. Every row of a frame has exactly `frameW` characters and every frame exactly
  `frameH` rows.
- The anchor is the point that is placed on the ground position (for characters: between the feet).
  It must be inside the frame.
- Build with the helpers in `src/art/format/sheet.ts` instead of redrawing: `frameFromRows`,
  `flipFrame` (mirror), `overlay(base, part, dx, dy)` (draw a part over a body), `swapColours`
  (palette swap) and `outlineFrame(frame, ink)` (a closed 1 px outline around the opaque pixels,
  so parts can be drawn as fills and outlined once as one silhouette; see `src/art/sprites/cat.ts`).
- The validator reports problems with the sheet, animation, frame, row and column (all 0-based).

## Palette

| Char | Name | Hex | Role |
|---|---|---|---|
| `0` | ink | #1b1420 | outline |
| `1` | night-ink | #151d3a | outline |
| `2` | cocoa-ink | #2a1a1c | outline |
| `3` | fur-shade | #8a4a22 | fur (shade) |
| `4` | fur | #e07b2a | fur |
| `5` | fur-light | #f4a850 | fur |
| `6` | cream | #f8e3b8 | fur |
| `7` | ash-shade | #5d6272 | fur (shade) |
| `8` | ash | #9aa1b0 | fur |
| `9` | ash-light | #d4d8e0 | fur |
| `a` | skin-deep | #98633f | skin |
| `b` | skin-warm | #b87a4e | skin |
| `c` | skin-tan | #dca172 | skin |
| `d` | skin-fair | #f4cfa4 | skin |
| `e` | brick-red | #d2564a | clothes |
| `f` | mustard | #e0b030 | clothes |
| `g` | teal | #34a89f | clothes |
| `h` | periwinkle | #6577d6 | clothes |
| `i` | orchid | #b266b4 | clothes |
| `j` | leaf | #6aac48 | clothes |
| `k` | wall-deep | #46292a | warm interiors |
| `l` | wall-plum | #573429 | warm interiors |
| `m` | wood-dark | #61392b | warm interiors |
| `n` | floor-olive | #594428 | warm interiors |
| `o` | dusk-deep | #232b4d | cool exteriors |
| `p` | dusk-blue | #2f3f66 | cool exteriors |
| `q` | pavement | #324669 | cool exteriors |
| `r` | slate-teal | #2e4a55 | cool exteriors |
| `s` | sky | #8fb8d8 | cool exteriors (far layer only) |
| `t` | haze | #c4dce8 | cool exteriors (far layer only) |
| `u` | white | #fff6e0 | highlight |
| `v` | lamp | #ffd75a | highlight |

Why the backgrounds are dark: the cat's fur colours must stand out from every near background
colour with a contrast ratio of at least 3:1, and every outline colour from every fill (checked in
`src/art/format/palette.test.ts`). The warm and cool near-layer colours are therefore deep and
muted, and the light comes from the highlights (`u`, `v`) and from the characters. The two far-layer
colours (`s`, `t`: day sky and haze) are lighter and are used only behind the street, never in the
layer the cat walks or jumps in front of. Night uses `o`, `p`, `1` and the highlights.

Using the roles:

- Hair comes from the darker entries (`0`, `2`, `3`, `7`, `f`) or `8`/`9` for grey; hats and
  scarves from the clothes range.
- Each material gets at most 3 shades, taken from its own range (e.g. cat: `3` `4` `5`, with `6`
  for belly and muzzle).

## Outlines

- Characters and props (anything that can be in front of a background) have a **1 px outline** in
  `0` (ink). Use `1` (night-ink) in night scenes and `2` (cocoa-ink) for warm wooden props when ink
  would feel too hard.
- **Backgrounds and tiles have no outline.** Separate shapes with a darker neighbour tone instead.
- Inner lines (a leg in front of the body, the ear's fold) use the darkest tone of the material, not
  the outline colour, so the outer silhouette stays the strongest line.
- Outlines are exactly 1 px and 4-connected (no diagonal gaps).

## Light and shading

- Light comes from the **top-left**: highlights on the top-left edges, shade on the bottom-right.
- At most **3 shades per material** (shade, base, light). More makes the sprite noisy at 32×32.
- **No single isolated pixels in shading ("pillow noise").** A shade or highlight pixel must touch
  another pixel of the same tone (side by side, not only diagonally). Single pixels are allowed only
  for eyes, glints and deliberate details such as a nose.
- Shapes are built from clean runs: prefer straight lines, 2:1 or 1:1 diagonals, and consistent
  curves; avoid jaggies (a line that changes step length for no reason).
- Large flat areas are fine. Do not add dithering to fill space.

## Eyes at 32×32

- The cat's eyes are 2 px wide and 2 px tall at most: a lamp-yellow (`v`) or leaf (`j`) 2×1 or 2×2
  block with a 1 px ink (`0`) pupil that can move or close. Closed eyes are a 2 px ink line.
- A 1 px white (`u`) glint at the top-left of an eye is allowed, only when the eye is 2×2.
- Humans' eyes (32×48) are single ink pixels, or 1×2 when facing the camera. Nothing smaller than
  one pixel, nothing larger than 2×2.
- Keep eyes inside the outline of the head; never let them touch it.

## Animation

- Consecutive frames of one animation keep the same body: the opaque-pixel count changes by at
  most 20 % and each side of the bounding box moves by at most 3 px. A deliberate shape change
  (squash on landing, a pop) is marked `transform: true`.
- Every animation declares `fps` and `loop`. Idle loops are slow (4–6 fps), walks 8–12 fps.
- No frame is empty. Reuse parts through rigs (SPEC §7.2) instead of hand-drawing every combination.

## Humans: palette swaps and overlays

- There is **one base human** (32×48). Variants are made by:
  1. **Palette swap** of three ranges: skin (`a`–`d`), hair (dark entries) and clothes (`e`–`j`).
     Draw the base using one canonical colour per material; `swapColours(frame, { c: 'a', e: 'g' })`
     turns it into a deep-skinned person in teal.
  2. **Overlay parts** (hats, glasses, aprons, bags) drawn as separate frames of the same size or
     smaller, placed with `overlay(base, part, dx, dy)`.
- The outline stays `0` in every variant. Swapped colours must keep the 3:1 outline contrast, which
  is why every skin, fur and clothes entry that is not a shade passes that test.
- Do not redraw the body for a new character; add a swap, an overlay or a new accessory part.

## Props and backgrounds written as code

- Props and background pieces may be drawn as code with the `Painter` of `src/art/format/paint.ts`
  (`rect`, `box`, `hline`, `vline`, `ellipse`, `stamp`) instead of typed rows. The result is an
  ordinary frame, so the validator and every rule above apply unchanged. Use integer arithmetic only.
- A prop is a sheet whose size is a multiple of 8 and whose anchor is the middle of its bottom row.
  Props that stand in front of a background get the 1 px outline (`outlineFrame`); wall pieces
  (windows, door, wainscot, columns, pictures) are tiles and have none.
- Backgrounds are cut from larger pieces into 16×16 tiles (`src/art/tiles/lobby.ts`); identical
  tiles are shared. Tiles of a layer in front may be transparent; a middle-layer tile that replaces
  a floor tile must include the floor under it.
- A hiding spot (cardboard box, plant, laundry basket, pram) has a clear dark opening, at least
  20 px wide and 10 px high, so that it reads as a place the cat fits in.

## Tilemaps, rigs and sheets that grew with the game

- A **tilemap** is cut from a larger painted piece into 16×16 tiles of one tileset per place
  (`src/art/tiles/<place>.ts`). Rooms are 480×270 (one screen) or 960×270 (the lobby, the library, the
  toy shop, the vet's waiting room); the street is 3360 px wide in several layers; the shaft and the
  building site are 480×832 and 480×976 and scroll vertically. Layers are `back`, `middle` and
  `front`; `front` may be transparent and passes in front of the cat. Backgrounds that repeat
  (the car park) must join at their edges.
- The **rules and the drawing agree**: every ledge, wall, hiding spot and hazard of a minigame is
  also in its tilemap at the same place, and a geometry test (`tests/*-geometry.test.ts`) compares
  them. When you move one, move the other.
- Cat variants are **separate sheets with the same body** (`cat-carry`, `cat-knead`, `cat-swat`,
  `cat-climb`, `cat-push`, `cat-ride`, `cat-pose`, `cat-curl`): same palette, same outline, same
  feet line. Build them from the shared parts in `catKit` (`src/art/sprites/cat.ts`) so that the cat
  is the same cat everywhere.
- **Rigs** (`src/art/rigs/`) move parts of a sprite by integer offsets for loops that would be
  tedious to draw by hand (the cat's idle and curl-up, laundry, breathing). Offsets are 1 px steps;
  no sub-pixel movement.
- Humans stay on the base 32×48 body: the neighbour, courier, cook, librarian, clerk, builder,
  receptionist and vet are palette swaps and overlays, not new bodies. Each must be told apart from
  the others by **silhouette**, not only by colour (a test compares them).

## Readable cues

- Anything the player must react to is drawn with **shape as well as colour**: a warning triangle, a
  hatched lane, a bracket, an arrow, a number of pips. Colour alone fails for colour-blind players.
- A warning appears before the hazard can hit and stays for at least its warning time; the view
  draws it from the same state the rules use, never from a timer of its own.
- Furniture that is only scenery is **dim and has no outline**; things the cat can push, climb or be
  hurt by are **bright and outlined**.
- Text is never part of a sprite: visible words come from `src/i18n/en.ts` and `es.ts`.
- Flashes, shakes and flicker respect the limits in `src/render/effects.ts` and are off with
  reduced motion (NFR-7).
- Check at **×1** (the smallest size a phone shows) and look at the screenshot: a green suite does
  not prove that something is visible.

