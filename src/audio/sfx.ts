// Sound effects (SPEC §6.7, FR-28): a typed table from event type to a ZzFX sound, with at most
// eight sounding at once. Short and soft: it is a cosy game. Nothing here reads or changes the
// simulation; it only hears what happened.
import type { HazardKind } from '../core/balance/kitchen';
import type { BarKind } from '../core/balance/kneading';
import type { AttemptEndedEvent, SimEvent, TimeLostEvent } from '../core/framework/events';
import type { BoxTripEvent } from '../core/minigames/box-trip';
import type { CartRunEvent } from '../core/minigames/cart-run';
import type { CapGolfEvent } from '../core/minigames/cap-golf';
import type { HoistEvent } from '../core/minigames/hoist';
import type { HazardEvent, KitchenEvent } from '../core/minigames/kitchen';
import type { KittensEvent } from '../core/minigames/kittens';
import type { CushionStackEvent } from '../core/minigames/cushion-stack';
import type { KneadingEvent } from '../core/minigames/kneading';
import type { LibraryEvent } from '../core/minigames/library';
import type { MothEvent } from '../core/minigames/moth';
import type { PlushShopEvent } from '../core/minigames/plush-shop';
import type { RisingWaterEvent } from '../core/minigames/rising-water';
import type { VetEscapeEvent } from '../core/minigames/vet-escape';
import type { StreetEvent } from '../core/street/street';
import type { AudioOutput } from './output';
import { zz, type ZzfxParams } from './params';

export const MAX_VOICES = 8;
/** A hazard farther than this (px) from the player makes no sound: it is off the screen. */
export const HEARING_PX = 260;

/** Every sound of the game. The names match the cue names of the views (DECISIONS #41). */
export const SOUNDS = {
  // The cat: a "mrrp" on the way up, paw taps otherwise.
  jump: zz({
    volume: 0.5,
    frequency: 330,
    attack: 0.02,
    sustain: 0.05,
    release: 0.08,
    shape: 1,
    slide: 6,
    repeatTime: 0.03,
  }),
  land: zz({
    volume: 0.45,
    frequency: 110,
    sustain: 0.01,
    release: 0.05,
    shape: 4,
    noise: 0.3,
    filter: -900,
  }),
  crouch: zz({ volume: 0.3, frequency: 180, release: 0.05, shape: 1, slide: -3 }),
  paw: zz({ volume: 0.4, frequency: 240, release: 0.04, shape: 1, slide: -8 }),
  // The people of the lobby.
  creak: zz({
    volume: 0.3,
    frequency: 90,
    attack: 0.05,
    sustain: 0.1,
    release: 0.1,
    shape: 2,
    slide: 1,
    modulation: 8,
  }),
  turn: zz({ volume: 0.25, frequency: 200, release: 0.06, shape: 1, slide: 2 }),
  door: zz({ volume: 0.45, frequency: 70, sustain: 0.04, release: 0.12, shape: 1, noise: 0.5 }),
  rustle: zz({
    volume: 0.3,
    frequency: 800,
    attack: 0.02,
    sustain: 0.05,
    release: 0.08,
    shape: 4,
    noise: 1,
    filter: 1200,
  }),
  thud: zz({
    volume: 0.6,
    frequency: 80,
    sustain: 0.02,
    release: 0.1,
    shape: 4,
    slide: -1,
    filter: -600,
  }),
  notice: zz({
    volume: 0.45,
    frequency: 520,
    sustain: 0.06,
    release: 0.08,
    shape: 1,
    pitchJump: 260,
    pitchJumpTime: 0.05,
  }),
  caught: zz({
    volume: 0.6,
    frequency: 300,
    attack: 0.02,
    sustain: 0.15,
    release: 0.2,
    shape: 2,
    slide: -4,
    modulation: 20,
  }),
  setback: zz({ volume: 0.4, frequency: 220, sustain: 0.05, release: 0.12, shape: 1, slide: -5 }),
  // A tin clink.
  can: zz({
    volume: 0.5,
    frequency: 1500,
    sustain: 0.02,
    release: 0.18,
    pitchJump: 700,
    pitchJumpTime: 0.03,
  }),
  hide: zz({ volume: 0.3, frequency: 160, attack: 0.03, release: 0.12, shape: 1, slide: -2 }),
  lifted: zz({
    volume: 0.4,
    frequency: 260,
    attack: 0.03,
    sustain: 0.08,
    release: 0.1,
    shape: 1,
    slide: 3,
    modulation: 6,
  }),
  checkpoint: zz({
    volume: 0.4,
    frequency: 660,
    sustain: 0.06,
    release: 0.12,
    pitchJump: 220,
    pitchJumpTime: 0.07,
  }),
  lift: zz({ volume: 0.45, frequency: 880, sustain: 0.1, release: 0.3 }),
  // A bright arpeggio on a clear, a comic "pfft" on a fail.
  clear: zz({
    volume: 0.55,
    frequency: 523,
    sustain: 0.3,
    release: 0.25,
    shape: 1,
    pitchJump: 131,
    pitchJumpTime: 0.09,
    repeatTime: 0.3,
  }),
  fail: zz({
    volume: 0.55,
    frequency: 200,
    attack: 0.02,
    sustain: 0.12,
    release: 0.25,
    shape: 4,
    slide: -2,
    noise: 1,
    filter: -1500,
  }),
  quit: zz({ volume: 0.3, frequency: 300, release: 0.1, shape: 1, slide: -4 }),
  star: zz({
    volume: 0.5,
    frequency: 990,
    sustain: 0.04,
    release: 0.25,
    pitchJump: 330,
    pitchJumpTime: 0.05,
  }),
  // The street.
  enter: zz({
    volume: 0.4,
    frequency: 440,
    sustain: 0.05,
    release: 0.12,
    shape: 1,
    pitchJump: 220,
    pitchJumpTime: 0.05,
  }),
  flutter: zz({
    volume: 0.25,
    frequency: 500,
    sustain: 0.15,
    release: 0.1,
    shape: 4,
    noise: 1,
    repeatTime: 0.05,
    filter: 800,
  }),
  // The kitchen. Every hazard warns in its own voice before it strikes.
  // A pot: a falling whistle, then the crash.
  whistle: zz({ volume: 0.3, frequency: 900, attack: 0.05, sustain: 0.2, release: 0.1, slide: -3 }),
  smash: zz({
    volume: 0.45,
    frequency: 320,
    sustain: 0.03,
    release: 0.18,
    shape: 4,
    noise: 1,
    filter: 500,
  }),
  // A pan: the air it moves, then a dull ring.
  whoosh: zz({
    volume: 0.3,
    frequency: 250,
    attack: 0.12,
    sustain: 0.05,
    release: 0.12,
    shape: 4,
    noise: 1,
    slide: 4,
    filter: -900,
  }),
  clang: zz({ volume: 0.3, frequency: 620, release: 0.25, shape: 1, modulation: 40 }),
  // Steam: a hiss, then the jet; a last fizzle.
  hiss: zz({
    volume: 0.3,
    frequency: 1800,
    attack: 0.1,
    sustain: 0.25,
    release: 0.1,
    shape: 4,
    noise: 2,
    filter: 2400,
  }),
  steam: zz({
    volume: 0.4,
    frequency: 700,
    attack: 0.02,
    sustain: 0.3,
    release: 0.2,
    shape: 4,
    noise: 2,
    filter: 1200,
  }),
  fizzle: zz({
    volume: 0.12,
    frequency: 1400,
    release: 0.12,
    shape: 4,
    noise: 2,
    filter: 2400,
  }),
  // The cook's broom: a rising "hup", the swish, and it knocks back into place.
  windup: zz({ volume: 0.4, frequency: 150, attack: 0.05, sustain: 0.1, release: 0.1, slide: 3 }),
  sweep: zz({
    volume: 0.45,
    frequency: 180,
    attack: 0.03,
    sustain: 0.1,
    release: 0.15,
    shape: 4,
    noise: 1,
    filter: 700,
  }),
  settle: zz({ volume: 0.15, frequency: 140, release: 0.05, shape: 1, slide: -2 }),
  bonk: zz({ volume: 0.6, frequency: 210, sustain: 0.04, release: 0.15, shape: 2, slide: -6 }),
  munch: zz({
    volume: 0.45,
    frequency: 440,
    sustain: 0.12,
    release: 0.2,
    shape: 1,
    pitchJump: 220,
    pitchJumpTime: 0.08,
    repeatTime: 0.1,
  }),
  // The kittens: a small high "mew" when one gets curious, a yowl when one is gone.
  mew: zz({
    volume: 0.35,
    frequency: 880,
    attack: 0.03,
    sustain: 0.08,
    release: 0.1,
    shape: 1,
    slide: 3,
    pitchJump: -180,
    pitchJumpTime: 0.09,
  }),
  sniff: zz({
    volume: 0.1,
    frequency: 900,
    release: 0.05,
    shape: 4,
    noise: 1,
    filter: 1500,
    repeatTime: 0.07,
  }),
  hop: zz({ volume: 0.25, frequency: 420, release: 0.07, shape: 1, slide: 9 }),
  yowl: zz({
    volume: 0.5,
    frequency: 760,
    attack: 0.04,
    sustain: 0.18,
    release: 0.25,
    shape: 2,
    slide: -3,
    modulation: 14,
  }),
  pickup: zz({ volume: 0.35, frequency: 520, release: 0.08, shape: 1, slide: 7 }),
  putdown: zz({ volume: 0.3, frequency: 300, release: 0.07, shape: 1, slide: -6 }),
  purr: zz({
    volume: 0.45,
    frequency: 392,
    sustain: 0.12,
    release: 0.2,
    shape: 1,
    pitchJump: 196,
    pitchJumpTime: 0.06,
  }),
  home: zz({
    volume: 0.4,
    frequency: 587,
    sustain: 0.1,
    release: 0.25,
    pitchJump: -147,
    pitchJumpTime: 0.12,
  }),
  // Biscuit Making. The owner is heard breathing at the start of every bar.
  breathe: zz({
    volume: 0.14,
    frequency: 180,
    attack: 0.2,
    sustain: 0.1,
    release: 0.3,
    shape: 4,
    noise: 1,
    filter: -700,
  }),
  sigh: zz({
    volume: 0.3,
    frequency: 320,
    attack: 0.1,
    sustain: 0.2,
    release: 0.35,
    shape: 4,
    noise: 1,
    slide: -1,
    filter: -1200,
  }),
  snore: zz({
    volume: 0.3,
    frequency: 85,
    attack: 0.08,
    sustain: 0.2,
    release: 0.15,
    shape: 2,
    modulation: 30,
  }),
  murmur: zz({
    volume: 0.25,
    frequency: 210,
    attack: 0.05,
    sustain: 0.1,
    release: 0.12,
    shape: 1,
    slide: 2,
    modulation: 12,
  }),
  // The soft pulse of a beat.
  pulse: zz({ volume: 0.18, frequency: 120, release: 0.07, shape: 1, slide: -1 }),
  // A paw sinking into a soft top.
  knead: zz({
    volume: 0.4,
    frequency: 260,
    attack: 0.01,
    sustain: 0.03,
    release: 0.09,
    shape: 1,
    slide: -5,
    noise: 0.4,
  }),
  wrongPaw: zz({ volume: 0.4, frequency: 170, sustain: 0.05, release: 0.1, shape: 2, slide: -2 }),
  stray: zz({ volume: 0.25, frequency: 320, release: 0.06, shape: 2, slide: -6 }),
  miss: zz({ volume: 0.3, frequency: 200, sustain: 0.04, release: 0.14, shape: 1, slide: -3 }),
  stir: zz({
    volume: 0.45,
    frequency: 240,
    attack: 0.08,
    sustain: 0.15,
    release: 0.2,
    shape: 1,
    slide: 3,
    modulation: 9,
  }),
  wake: zz({
    volume: 0.6,
    frequency: 420,
    attack: 0.02,
    sustain: 0.2,
    release: 0.2,
    shape: 2,
    slide: 5,
    modulation: 25,
  }),
  // A dream bubble bursting.
  pop: zz({ volume: 0.3, frequency: 600, release: 0.04, shape: 4, noise: 1, slide: 20 }),
  // Bottle-Cap Golf: the small knocks of a tin cap, and the dog.
  tick: zz({ volume: 0.18, frequency: 1100, release: 0.02, shape: 1 }),
  shuffle: zz({ volume: 0.2, frequency: 500, release: 0.06, shape: 4, noise: 1, filter: -900 }),
  tee: zz({ volume: 0.3, frequency: 520, sustain: 0.03, release: 0.1, pitchJump: 260 }),
  charge: zz({ volume: 0.2, frequency: 200, attack: 0.05, release: 0.12, shape: 1, slide: 8 }),
  swat: zz({ volume: 0.55, frequency: 380, release: 0.07, shape: 4, noise: 0.6, slide: -10 }),
  tock: zz({ volume: 0.35, frequency: 760, release: 0.05, shape: 1, slide: -4 }),
  clink: zz({ volume: 0.25, frequency: 1300, release: 0.06, pitchJump: 300, pitchJumpTime: 0.02 }),
  drop: zz({ volume: 0.25, frequency: 700, sustain: 0.04, release: 0.1, shape: 1, slide: -9 }),
  // The cap slides home: a rising two-note jingle.
  holed: zz({
    volume: 0.5,
    frequency: 660,
    sustain: 0.1,
    release: 0.2,
    shape: 1,
    pitchJump: 330,
    pitchJumpTime: 0.07,
  }),
  bark: zz({
    volume: 0.4,
    frequency: 190,
    attack: 0.01,
    sustain: 0.05,
    release: 0.08,
    shape: 2,
    slide: -5,
    noise: 0.5,
    repeatTime: 0.11,
  }),
  boop: zz({ volume: 0.45, frequency: 260, release: 0.12, shape: 1, slide: 6 }),
  pant: zz({ volume: 0.15, frequency: 600, sustain: 0.08, release: 0.06, shape: 4, noise: 2 }),
  groan: zz({
    volume: 0.45,
    frequency: 240,
    attack: 0.05,
    sustain: 0.15,
    release: 0.25,
    slide: -2,
  }),
  // Rising Water: the shaft's metal, and the water that comes up it.
  grab: zz({
    volume: 0.35,
    frequency: 900,
    release: 0.05,
    shape: 1,
    pitchJump: 200,
    pitchJumpTime: 0.02,
  }),
  slip: zz({ volume: 0.2, frequency: 500, release: 0.06, shape: 1, slide: -7 }),
  // A low rumble in the pipes, then the gush of the rise, and a soft lap when it stops.
  rumble: zz({
    volume: 0.5,
    frequency: 55,
    attack: 0.15,
    sustain: 0.5,
    release: 0.3,
    shape: 4,
    noise: 1,
    modulation: 12,
    filter: -500,
  }),
  gush: zz({
    volume: 0.35,
    frequency: 300,
    attack: 0.1,
    sustain: 0.7,
    release: 0.4,
    shape: 4,
    noise: 2,
    slide: 1,
    filter: 900,
  }),
  lap: zz({
    volume: 0.15,
    frequency: 220,
    attack: 0.04,
    release: 0.2,
    shape: 4,
    noise: 1,
    filter: 600,
  }),
  splash: zz({
    volume: 0.55,
    frequency: 400,
    sustain: 0.05,
    release: 0.3,
    shape: 4,
    noise: 2,
    slide: -3,
    filter: 1200,
  }),
  // The lifebuoy: a rubber squeak and a "boing" as the cat is thrown clear.
  ring: zz({
    volume: 0.45,
    frequency: 380,
    sustain: 0.06,
    release: 0.2,
    shape: 1,
    slide: 8,
    pitchJump: -120,
    pitchJumpTime: 0.1,
  }),
  toss: zz({ volume: 0.4, frequency: 260, sustain: 0.08, release: 0.2, shape: 1, slide: 10 }),
  glug: zz({
    volume: 0.5,
    frequency: 180,
    attack: 0.02,
    sustain: 0.25,
    release: 0.3,
    shape: 2,
    slide: -6,
    modulation: 30,
    noise: 0.4,
  }),
  hatch: zz({
    volume: 0.5,
    frequency: 120,
    sustain: 0.1,
    release: 0.25,
    shape: 1,
    pitchJump: 90,
    pitchJumpTime: 0.12,
  }),
  // Quiet, Please: a soft knock for every landing that made noise, the librarian's "tsk" as the
  // meter passes half, and her long "shhh" when it is full.
  knock: zz({ volume: 0.2, frequency: 150, sustain: 0.01, release: 0.06, shape: 1, slide: -3 }),
  tsk: zz({
    volume: 0.3,
    frequency: 2400,
    release: 0.04,
    shape: 4,
    noise: 1,
    filter: 3000,
    repeatTime: 0.08,
  }),
  shh: zz({
    volume: 0.45,
    frequency: 1600,
    attack: 0.08,
    sustain: 0.35,
    release: 0.3,
    shape: 4,
    noise: 2,
    filter: 1800,
  }),
  // Strike a Pose: the humming breaks off with a falling "mm?", the clerk's quick glance, the
  // soft plop of a pose taken and a two-note "uh-oh" for her suspicion.
  hmStop: zz({ volume: 0.25, frequency: 330, release: 0.12, shape: 0, slide: -6 }),
  glance: zz({
    volume: 0.3,
    frequency: 700,
    attack: 0.01,
    release: 0.09,
    shape: 4,
    noise: 1,
    filter: 1800,
    slide: 4,
  }),
  plop: zz({ volume: 0.25, frequency: 260, release: 0.06, shape: 0, slide: 6 }),
  uhoh: zz({
    volume: 0.4,
    frequency: 392,
    sustain: 0.05,
    release: 0.1,
    shape: 1,
    pitchJump: -90,
    pitchJumpTime: 0.1,
  }),
  // Cushion Tower: a body dragged along the floor, a refused push, the owner's footsteps and keys.
  slide: zz({
    volume: 0.3,
    frequency: 180,
    attack: 0.03,
    sustain: 0.12,
    release: 0.1,
    shape: 4,
    noise: 1,
    filter: -700,
  }),
  nope: zz({ volume: 0.3, frequency: 120, sustain: 0.01, release: 0.07, shape: 1, slide: -4 }),
  footsteps: zz({
    volume: 0.3,
    frequency: 95,
    sustain: 0.01,
    release: 0.05,
    shape: 4,
    noise: 0.5,
    filter: -800,
    repeatTime: 0.2,
  }),
  keys: zz({
    volume: 0.3,
    frequency: 2200,
    sustain: 0.02,
    release: 0.1,
    shape: 0,
    pitchJump: 500,
    pitchJumpTime: 0.03,
    repeatTime: 0.07,
  }),
  // Moth and Lamp: a moth coming in, a catch, a leaf drifting, a chain ending, the target reached.
  mothWing: zz({
    volume: 0.12,
    frequency: 1400,
    sustain: 0.03,
    release: 0.05,
    shape: 0,
    slide: 2,
    repeatTime: 0.03,
  }),
  snatch: zz({
    volume: 0.4,
    frequency: 900,
    sustain: 0.03,
    release: 0.12,
    shape: 0,
    pitchJump: 450,
    pitchJumpTime: 0.04,
  }),
  drift: zz({
    volume: 0.08,
    frequency: 380,
    attack: 0.02,
    sustain: 0.04,
    release: 0.1,
    shape: 4,
    noise: 1,
    filter: -1200,
  }),
  comboEnd: zz({ volume: 0.2, frequency: 520, release: 0.12, shape: 1, slide: -5 }),
  goalChime: zz({
    volume: 0.4,
    frequency: 660,
    sustain: 0.06,
    release: 0.3,
    shape: 0,
    pitchJump: 330,
    pitchJumpTime: 0.08,
  }),
  // Trolley Dash: a reversing car's beeper, its engine, a trolley rattling and tipping over.
  beepBeep: zz({
    volume: 0.35,
    frequency: 1050,
    sustain: 0.05,
    release: 0.04,
    shape: 0,
    repeatTime: 0.1,
  }),
  engineBack: zz({
    volume: 0.3,
    frequency: 70,
    attack: 0.04,
    sustain: 0.2,
    release: 0.2,
    shape: 2,
    slide: 2,
    modulation: 14,
    noise: 0.2,
  }),
  rattle: zz({
    volume: 0.5,
    frequency: 260,
    sustain: 0.06,
    release: 0.18,
    shape: 4,
    noise: 1.2,
    slide: -4,
    filter: 900,
    repeatTime: 0.05,
  }),
  tipOver: zz({
    volume: 0.6,
    frequency: 150,
    sustain: 0.12,
    release: 0.45,
    shape: 4,
    noise: 1.6,
    slide: -6,
    filter: 600,
    repeatTime: 0.09,
  }),
  // The Hoist: the cage stopping with a clank, its winch starting, a bucket's warning and fall.
  clank: zz({
    volume: 0.45,
    frequency: 190,
    sustain: 0.04,
    release: 0.2,
    shape: 4,
    noise: 0.9,
    slide: -3,
    filter: 1400,
  }),
  winch: zz({
    volume: 0.3,
    frequency: 85,
    attack: 0.03,
    sustain: 0.2,
    release: 0.18,
    shape: 2,
    slide: 2,
    modulation: 18,
    noise: 0.15,
    repeatTime: 0.07,
  }),
  // The menus.
  move: zz({ volume: 0.25, frequency: 700, release: 0.035, shape: 1 }),
  confirm: zz({
    volume: 0.35,
    frequency: 600,
    sustain: 0.02,
    release: 0.07,
    shape: 1,
    pitchJump: 300,
    pitchJumpTime: 0.03,
  }),
} as const satisfies Readonly<Record<string, ZzfxParams>>;

export type SoundName = keyof typeof SOUNDS;

/** Event types with a single sound; how an attempt ended picks its own (`soundFor`). */
export type SoundedEventType =
  | BoxTripEvent['type']
  | CartRunEvent['type']
  | CapGolfEvent['type']
  | HoistEvent['type']
  | Exclude<KitchenEvent['type'], HazardEvent['type']>
  | KittensEvent['type']
  | Exclude<KneadingEvent['type'], 'barStart'>
  | LibraryEvent['type']
  | MothEvent['type']
  | CushionStackEvent['type']
  | PlushShopEvent['type']
  | RisingWaterEvent['type']
  | StreetEvent['type']
  | TimeLostEvent['type']
  | VetEscapeEvent['type'];

/** The kitchen's hazard events sound by the kind of hazard. */
export const HAZARD_SOUNDS: Readonly<
  Record<HazardEvent['type'], Readonly<Record<HazardKind, SoundName>>>
> = {
  hazardWarn: { pot: 'whistle', pan: 'whoosh', steam: 'hiss', broom: 'windup' },
  hazardStrike: { pot: 'smash', pan: 'clang', steam: 'steam', broom: 'sweep' },
  hazardCalm: { pot: 'settle', pan: 'creak', steam: 'fizzle', broom: 'settle' },
};

/** A bar of Biscuit Making sounds by the way the owner breathes through it. */
export const BAR_SOUNDS: Readonly<Record<BarKind, SoundName>> = {
  breath: 'breathe',
  sigh: 'sigh',
  snore: 'snore',
  drift: 'murmur',
};

/** The compiler refuses this table while any event type of the game has no sound. */
export const EVENT_SOUNDS: Readonly<Record<SoundedEventType, SoundName>> = {
  jumped: 'jump',
  landed: 'land',
  crouched: 'crouch',
  action: 'paw',
  turnStart: 'creak',
  turned: 'turn',
  watcherEnter: 'door',
  watcherLeave: 'door',
  spotPicked: 'rustle',
  spotDropped: 'thud',
  noticed: 'notice',
  caught: 'caught',
  setback: 'setback',
  canCollected: 'can',
  hid: 'hide',
  carryStart: 'lifted',
  catDropped: 'thud',
  checkpoint: 'checkpoint',
  liftReached: 'lift',
  hit: 'bonk',
  fishReached: 'munch',
  timeLost: 'setback',
  enterPlace: 'enter',
  pigeonFlew: 'flutter',
  kittenCurious: 'mew',
  kittenSniff: 'sniff',
  kittenHopOut: 'hop',
  kittenReturned: 'home',
  kittenLost: 'yowl',
  kittenPicked: 'pickup',
  kittenPutDown: 'putdown',
  kittenRescued: 'purr',
  beat: 'pulse',
  pawHit: 'knead',
  pawWrong: 'wrongPaw',
  pawStray: 'stray',
  beatMissed: 'miss',
  ownerStirs: 'stir',
  ownerWoke: 'wake',
  bubbleLost: 'pop',
  chartEnded: 'settle',
  holeStart: 'tee',
  angleChanged: 'tick',
  facingChanged: 'shuffle',
  chargeStart: 'charge',
  swat: 'swat',
  capBounce: 'tock',
  capLand: 'clink',
  capDrop: 'drop',
  capStop: 'settle',
  catReady: 'paw',
  capHoled: 'holed',
  dogEnter: 'bark',
  dogSniff: 'sniff',
  dogNudge: 'boop',
  dogLeave: 'pant',
  outOfStrokes: 'groan',
  grabbed: 'grab',
  letGo: 'slip',
  waveRumble: 'rumble',
  waveRise: 'gush',
  wavePause: 'lap',
  splash: 'splash',
  lifebuoyUsed: 'ring',
  catTossed: 'toss',
  soaked: 'glug',
  hatchReached: 'hatch',
  noise: 'knock',
  heard: 'tsk',
  hushed: 'shh',
  putBack: 'toss',
  radiatorReached: 'purr',
  humStop: 'hmStop',
  look: 'glance',
  lookEnd: 'turn',
  posed: 'plop',
  suspicion: 'uhoh',
  stockroomReached: 'hatch',
  pushed: 'slide',
  pushRefused: 'nope',
  bodyFell: 'drop',
  bodyLanded: 'thud',
  ballKicked: 'boop',
  ballBounced: 'tock',
  ownerFootsteps: 'footsteps',
  ownerKeys: 'keys',
  treatGrabbed: 'munch',
  mothArrived: 'mothWing',
  mothCaught: 'snatch',
  leafFell: 'drift',
  leafSwiped: 'rustle',
  leafLanded: 'drift',
  comboEnded: 'comboEnd',
  goalReached: 'goalChime',
  carLights: 'beepBeep',
  carReversing: 'engineBack',
  carReturning: 'engineBack',
  carParked: 'settle',
  splashed: 'splash',
  wobbled: 'rattle',
  tipped: 'tipOver',
  gateReached: 'goalChime',
  hoistArrived: 'clank',
  hoistDeparted: 'winch',
  boarded: 'thud',
  alighted: 'land',
  bucketShadow: 'whistle',
  bucketFall: 'whoosh',
  bucketLanded: 'clang',
  topReached: 'goalChime',
  dozed: 'sigh',
  stirred: 'sniff',
  woke: 'glance',
  boxWobble: 'rattle',
  boxFall: 'whoosh',
  boxLanded: 'clang',
  doorReached: 'door',
  sectionFailed: 'uhoh',
  sectionRestart: 'settle',
  sectionCleared: 'lift',
  escaped: 'goalChime',
};

export const ENDED_SOUNDS: Readonly<Record<AttemptEndedEvent['status'], SoundName>> = {
  cleared: 'clear',
  failed: 'fail',
  quit: 'quit',
};

/** The sound of an event, or `null` for an event the game does not know. */
export function soundFor(event: SimEvent): SoundName | null {
  if (event.type === 'attemptEnded') {
    const { status } = event as AttemptEndedEvent;
    return Object.hasOwn(ENDED_SOUNDS, status) ? ENDED_SOUNDS[status] : null;
  }
  if (event.type === 'barStart') {
    const { kind } = event as { kind?: BarKind };
    return kind !== undefined && Object.hasOwn(BAR_SOUNDS, kind) ? BAR_SOUNDS[kind] : null;
  }
  if (Object.hasOwn(HAZARD_SOUNDS, event.type)) {
    const byKind = HAZARD_SOUNDS[event.type as HazardEvent['type']];
    const { kind } = event as Partial<HazardEvent>;
    return kind !== undefined && Object.hasOwn(byKind, kind) ? byKind[kind] : null;
  }
  return Object.hasOwn(EVENT_SOUNDS, event.type)
    ? EVENT_SOUNDS[event.type as SoundedEventType]
    : null;
}

export interface SfxPlayer {
  /** Plays `name` now, or `delay` seconds from now. False when it was dropped. */
  play(name: SoundName, delay?: number): boolean;
  /**
   * The sounds of the events of one step, each name once. With `focusX`, hazards farther than
   * `HEARING_PX` from it are silent.
   */
  events(events: readonly SimEvent[], focusX?: number): void;
}

export function createSfxPlayer(output: AudioOutput): SfxPlayer {
  /** When each sounding voice ends, in the output's clock. */
  let voices: number[] = [];

  const play = (name: SoundName, delay = 0): boolean => {
    if (!output.running) return false;
    const now = output.now();
    voices = voices.filter((end) => end > now);
    if (voices.length >= MAX_VOICES) return false;
    const seconds = output.play(SOUNDS[name], 'effects', now + delay);
    if (seconds <= 0) return false;
    voices.push(now + delay + seconds);
    return true;
  };

  return {
    play,
    events(events, focusX) {
      const names = new Set<SoundName>();
      for (const event of events) {
        if (focusX !== undefined && Object.hasOwn(HAZARD_SOUNDS, event.type)) {
          const { x } = event as Partial<HazardEvent>;
          if (x !== undefined && Math.abs(x - focusX) > HEARING_PX) continue;
        }
        const name = soundFor(event);
        if (name !== null) names.add(name);
      }
      for (const name of names) play(name);
    },
  };
}
