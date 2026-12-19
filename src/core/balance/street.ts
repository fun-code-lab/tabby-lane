// Every number of the street (FR-3): its size, where the cat starts, how close a place must be
// and how the ambient life behaves. Distances in px, times in steps of 1/60 s.

/** One screen of the street, in px (the canvas is 480 × 270). */
export const SCREEN_W = 480;
export const STREET_H = 270;

/** Screens of street in this build: 2 in P2, 4 in P3, 7 in P4–P5 (SPEC §7.4). */
export const STREET_SCREENS = 4;
export const STREET_W = STREET_SCREENS * SCREEN_W;

/** The feet line of the cat on the pavement (the same line as the lobby floor). */
export const GROUND_Y = 244;
/** Where a new game starts: a few steps left of the lobby door. */
export const START_X = 48;

/** The cat can enter a place when its feet are within this many px of the place's x. */
export const PLACE_REACH = 20;

/** Pigeons on the pavement. They hop off when the cat comes this close. */
export const PIGEON_COUNT = 12;
export const PIGEON_SCARE_RADIUS = 56;
/** Steps a flight lasts and how high it peaks. */
export const PIGEON_FLY_STEPS = 36;
export const PIGEON_FLY_PEAK = 20;
/** A flight covers at least this far and at most this much further. */
export const PIGEON_FLY_MIN = 80;
export const PIGEON_FLY_RANGE = 80;
/** Pigeons keep this far from the ends of the street. */
export const PIGEON_MARGIN = 24;
/** Pigeons stand on the pavement between these two feet lines (nearer the kerb than the cat). */
export const PIGEON_LINE_MIN = 238;
export const PIGEON_LINE_STEP = 6;
export const PIGEON_LINES = 3;

/** Windows that switch their light now and then (their places are in the street art). */
export const LIT_WINDOWS = 12;
/** A window keeps its light on or off for this many steps, plus up to the range. */
export const WINDOW_TOGGLE_MIN = 600;
export const WINDOW_TOGGLE_RANGE = 1800;
