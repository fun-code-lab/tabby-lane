// Simulation events (SPEC §6.3): plain data, the only way the renderer, audio and HUD learn what
// happened in a step. Each minigame adds its own event types; the shared ones live here.

/** Every event is plain data with a `type`. */
export interface SimEvent {
  readonly type: string;
}

/** The cat picked up can number `index` (0-based) at `x`, `y` (FR-8). */
export interface CanCollectedEvent extends SimEvent {
  readonly type: 'canCollected';
  readonly index: number;
  readonly x: number;
  readonly y: number;
}

/** A setback such as being caught or hit (FR-5: a comic reaction of at most 1 s). */
export interface SetbackEvent extends SimEvent {
  readonly type: 'setback';
  readonly x: number;
  readonly y: number;
}

/** The minigame takes `steps` off the time left (e.g. "a hit … 2 s lost", FR-11). */
export interface TimeLostEvent extends SimEvent {
  readonly type: 'timeLost';
  readonly steps: number;
}

/** Why an attempt ended. */
export type EndReason =
  /** The minigame's own clear condition. */
  | 'goal'
  /** The minigame's own failure (caught for good, owner woke up…). */
  | 'failure'
  /** Time ran out in a minigame that must be cleared before it does. */
  | 'timeOut'
  /** Time ran out in a "survive the time" minigame (FR-12): a clear. */
  | 'survived'
  /** The player left from the pause menu. */
  | 'quit';

/** Emitted by the attempt (`attempt.ts`) on the step it ends; never by a minigame. */
export interface AttemptEndedEvent extends SimEvent {
  readonly type: 'attemptEnded';
  readonly status: 'cleared' | 'failed' | 'quit';
  readonly reason: EndReason;
}

/** Narrows an event to one type: `events.filter(isEvent<TimeLostEvent>('timeLost'))`. */
export const isEvent =
  <E extends SimEvent>(type: E['type']) =>
  (event: SimEvent): event is E =>
    event.type === type;
