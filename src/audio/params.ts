// ZzFX takes twenty-one positional parameters; this names the ones the game sets.

export interface ZzfxSpec {
  readonly volume?: number;
  readonly frequency?: number;
  readonly attack?: number;
  readonly sustain?: number;
  readonly release?: number;
  /** 0 sine, 1 triangle, 2 saw, 3 tan, 4 noise, 5 square. */
  readonly shape?: number;
  readonly slide?: number;
  readonly pitchJump?: number;
  readonly pitchJumpTime?: number;
  readonly repeatTime?: number;
  readonly noise?: number;
  readonly modulation?: number;
  readonly decay?: number;
  readonly sustainVolume?: number;
  readonly filter?: number;
}

export type ZzfxParams = readonly (number | undefined)[];

/**
 * The positional list ZzFX takes. Randomness is always 0, so that a sound is built once and
 * reused; a parameter left `undefined` takes ZzFX's default.
 */
export function zz(s: ZzfxSpec): ZzfxParams {
  return [
    s.volume,
    0,
    s.frequency,
    s.attack,
    s.sustain,
    s.release,
    s.shape,
    undefined, // shape curve
    s.slide,
    undefined, // delta slide
    s.pitchJump,
    s.pitchJumpTime,
    s.repeatTime,
    s.noise,
    s.modulation,
    undefined, // bit crush
    undefined, // delay
    s.sustainVolume,
    s.decay,
    undefined, // tremolo
    s.filter,
  ];
}
