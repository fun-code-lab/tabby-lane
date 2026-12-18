// Input scripts: "hold right 30 steps, tap jump, wait 10 steps…" as a per-step list of held buttons.

export type Button = string;
/** Buttons held during one simulation step. */
export type StepInput = ReadonlySet<Button>;

export interface Script {
  /** Holds `buttons` for `steps` steps. */
  hold(buttons: Button | readonly Button[], steps: number): Script;
  /** Presses `button` for one step, then releases it for `gap` steps (default 1). */
  tap(button: Button, gap?: number): Script;
  /** No input for `steps` steps. */
  wait(steps: number): Script;
  /** Appends another script. */
  then(other: Script): Script;
  /** The input of every step so far. */
  build(): readonly StepInput[];
  readonly length: number;
}

function make(steps: readonly StepInput[]): Script {
  const add = (more: readonly StepInput[]): Script => make([...steps, ...more]);
  return {
    hold(buttons, count) {
      const set: StepInput = new Set(typeof buttons === 'string' ? [buttons] : buttons);
      return add(Array.from({ length: count }, () => set));
    },
    tap(button, gap = 1) {
      const more: StepInput[] = [new Set([button])];
      for (let i = 0; i < gap; i++) more.push(new Set());
      return add(more);
    },
    wait(count) {
      return add(Array.from({ length: count }, () => new Set<Button>()));
    },
    then: (other) => add(other.build()),
    build: () => steps,
    length: steps.length,
  };
}

/** Starts an empty input script. */
export const script = (): Script => make([]);
