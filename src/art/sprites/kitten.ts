// The kittens of Kitten Daycare (FR-12, FR-29): 16×16 frames facing right, in three coat patterns
// that differ by their markings and not only by their colours: an orange tabby with stripes, a grey
// one with a white bib and socks, and a cream one with patches. Every coat is drawn from the same
// frames, written with material letters that each coat paints in its own palette colours, then
// outlined in ink (docs/art-style.md).

import {
  frameFromRows,
  outlineFrame,
  overlay,
  type Animation,
  type Frame,
  type SpriteSheet,
} from '../format';

export const KITTEN_SIZE = 16;
/** Between the feet, on the bottom row: the ground position. */
export const KITTEN_ANCHOR = { x: 8, y: 15 } as const;

const INK = '0';

// Materials: B coat, S stripe (or the first patch), P second patch, C chest and muzzle, W paws,
// E eye, N nose.
type Material = 'B' | 'S' | 'P' | 'C' | 'W' | 'E' | 'N';
export type Coat = 'tabby' | 'ash' | 'patch';

const COATS: Readonly<Record<Coat, Readonly<Record<Material, string>>>> = {
  tabby: { B: '4', S: '3', P: '4', C: '6', W: '5', E: INK, N: 'e' },
  ash: { B: '8', S: '8', P: '8', C: 'u', W: 'u', E: INK, N: 'e' },
  patch: { B: '6', S: '4', P: '7', C: 'u', W: 'u', E: INK, N: 'e' },
};

export const COAT_IDS: readonly Coat[] = ['tabby', 'ash', 'patch'];
export const kittenSheetId = (coat: Coat): string => `kitten-${coat}`;

// ---------------------------------------------------------------------------------------------
// Frames (materials). Row 15 is left free for the outline under the feet.

const SIT = [
  '................',
  '................',
  '................',
  '................',
  '........B....B..',
  '........BB..BB..',
  '........BBSBBB..',
  '.......BBSBSBSB.',
  '.......PBBEBBEB.',
  '..B....PPBBBCNC.',
  '..B.....BBBCCC..',
  '..B...BSPPCCC...',
  '..S..BBSPPCC....',
  '..BB.BSBSBCC....',
  '...BBBBBBBCWW...',
  '................',
];

/** The tail flicks while it sits. */
const SIT_FLICK = [
  ...SIT.slice(0, 8),
  '.B.....PBBEBBEB.',
  '.B.....PPBBBCNC.',
  '..B.....BBBCCC..',
  ...SIT.slice(11),
];

const STAND_BODY = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '........B....B..',
  '..B.....BB..BB..',
  '..S.....BBSBBB..',
  '..B....BBSBSBSB.',
  '..BB...PBBEBBEB.',
  '...BSBSPPBBBCNC.',
  '...BSBSPPBBCCC..',
  '...BBBBBBBCCC...',
];

/** Four leg positions of a walk: the two rows under the body. */
const LEGS: readonly (readonly [string, string])[] = [
  ['...B.B...B.B....', '..WW.W...W.WW...'],
  ['....BB....BB....', '....WW....WW....'],
  ['...B.B...B.B....', '...W..W.W...W...'],
  ['....BB....BB....', '....WW....WW....'],
];

const walk = ([near, far]: readonly [string, string]): string[] => [
  ...STAND_BODY,
  near,
  far,
  '................',
];

const SNIFF = [
  '................',
  '................',
  '................',
  '................',
  '..B.............',
  '..S.............',
  '..B.............',
  '..BB............',
  '...BBSBBB..B..B.',
  '...BSBSBBB.BBBB.',
  '...BSPPBBBBBSBS.',
  '...BSPPBBBBBEBB.',
  '...BBBBBBBBBBCC.',
  '...B.B..BB.CCCN.',
  '..WW.W..WW..CC..',
  '................',
];

/** Its nose twitches: the head comes up a touch. */
const SNIFF_UP = [
  ...SNIFF.slice(0, 7),
  '..BB.......B..B.',
  '...BBSBBB..BBBB.',
  '...BSBSBBBBBSBS.',
  '...BSPPBBBBBEBB.',
  '...BSPPBBBBBBCN.',
  '...BBBBBBB.CCC..',
  '...B.B..BB......',
  '..WW.W..WW......',
  '................',
];

/** Held by the scruff: it hangs still, facing the player, legs dangling. */
const HANG = [
  '................',
  '.......BB.......',
  '....B..BB..B....',
  '....BBBSSBBB....',
  '....BSBSSBSB....',
  '....BEEBBEEP....',
  '....BBCCNCPP....',
  '.....BCCCCP.....',
  '....BBBCCBBB....',
  '....W.BCCB.W....',
  '......BCCB......',
  '.....BBCCPP.....',
  '.....BBBBPP.....',
  '.....WW..WW.....',
  '................',
  '................',
];

const HANG_SWING = [
  ...HANG.slice(0, 11),
  '.....BBCCPP..B..',
  '.....BBBBPPBB...',
  '....WW....WW....',
  '................',
  '................',
];

/** Running off: stretched out, all four paws flying. */
const RUN = [
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '........B....B..',
    '........BB..BB..',
    '.B......BBSBBB..',
    '.BB....BBSBSBSB.',
    '..BBSBSPBBEBBEB.',
    '...BSBSPPBBBCNC.',
    '...BBBBBBBBCCC..',
    '..BB......BB....',
    '.WW........WW...',
    '................',
  ],
  [
    '................',
    '................',
    '................',
    '................',
    '................',
    '........B....B..',
    '........BB..BB..',
    '..B.....BBSBBB..',
    '..S....BBSBSBSB.',
    '..BB...PBBEBBEB.',
    '...BSBSPPBBBCNC.',
    '...BSBSPPBBCCC..',
    '...BBBBBBBCCC...',
    '....BB...BB.....',
    '.....WW.WW......',
    '................',
  ],
];

// ---------------------------------------------------------------------------------------------

function paint(coat: Coat, rows: readonly string[]): Frame {
  const colours: Readonly<Record<string, string>> = COATS[coat];
  return outlineFrame(
    frameFromRows(rows.map((row) => Array.from(row, (c) => colours[c] ?? c).join(''))),
    INK,
  );
}

/** Speed lines behind a running kitten, drawn over the outlined frame so they stay thin. */
const SPEED = frameFromRows([
  ...Array.from({ length: 4 }, () => '................'),
  '999.............',
  '................',
  '99..............',
  ...Array.from({ length: 9 }, () => '................'),
]);

const anim = (
  fps: number,
  loop: boolean,
  frames: readonly Frame[],
  transform = false,
): Animation => ({
  fps,
  loop,
  frames,
  frameCount: frames.length,
  ...(transform ? { transform: true as const } : {}),
});

function kittenSheet(coat: Coat): SpriteSheet {
  const of = (rows: readonly string[]): Frame => paint(coat, rows);
  return {
    id: kittenSheetId(coat),
    frameW: KITTEN_SIZE,
    frameH: KITTEN_SIZE,
    anchor: KITTEN_ANCHOR,
    animations: {
      idle: anim(3, true, [of(SIT), of(SIT_FLICK)]),
      walk: anim(8, true, LEGS.map(walk).map(of)),
      sniff: anim(4, true, [of(SNIFF), of(SNIFF_UP)]),
      carried: anim(3, true, [of(HANG), of(HANG_SWING)]),
      lost: anim(
        10,
        true,
        RUN.map((rows) => overlay(of(rows), SPEED)),
        true,
      ),
    },
  };
}

export const kittenSheets: readonly SpriteSheet[] = COAT_IDS.map(kittenSheet);
