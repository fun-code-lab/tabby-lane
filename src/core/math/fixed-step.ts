// Fixed-step accumulator: 1/60 s steps, at most 5 per frame (FR-9, NFR-1).

export const STEP_SECONDS = 1 / 60;
export const MAX_STEPS_PER_FRAME = 5;

export interface FixedStep {
  /** Adds `dtSeconds`, calls `step` for each whole step due (capped) and returns alpha in [0, 1). */
  advance(dtSeconds: number, step: () => void): number;
  /** Interpolation alpha of the current remainder. */
  alpha(): number;
  reset(): void;
}

export function createFixedStep(
  stepSeconds: number = STEP_SECONDS,
  maxSteps: number = MAX_STEPS_PER_FRAME,
): FixedStep {
  let acc = 0;
  const alpha = (): number => acc / stepSeconds;
  return {
    advance(dtSeconds, step) {
      acc += Math.max(0, dtSeconds);
      let n = 0;
      // Small epsilon so 3 × (1/60) is three steps, not two plus a hair.
      while (acc >= stepSeconds - 1e-9 && n < maxSteps) {
        acc = Math.max(0, acc - stepSeconds);
        step();
        n++;
      }
      // Time beyond the cap is dropped instead of piling up (no spiral of death).
      if (acc >= stepSeconds) acc = acc % stepSeconds;
      return alpha();
    },
    alpha,
    reset() {
      acc = 0;
    },
  };
}
