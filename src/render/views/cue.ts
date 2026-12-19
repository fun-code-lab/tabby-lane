// What an event of a minigame shows and sounds like. Each view has its own table; how an attempt
// ends is the same for all of them.

import type { BurstKind } from '../effects';

/** A visual effect an event can start. */
export type EffectCue = BurstKind | 'shake' | 'flash';

export interface Cue {
  readonly effects: readonly EffectCue[];
  /** A sound name for the audio layer (P2.S12 plays it); `null` when the event is silent. */
  readonly sound: string | null;
}

export const EFFECT_CUES: readonly EffectCue[] = [
  'dust',
  'puff',
  'sparkle',
  'exclaim',
  'shake',
  'flash',
];

export const cue = (sound: string | null, ...effects: EffectCue[]): Cue => ({ effects, sound });

/** What the end of the attempt shows: a clear sparkles, a fail puffs, quitting is only a sound. */
export const ENDED_CUES: Readonly<Record<'cleared' | 'failed' | 'quit', Cue>> = {
  cleared: cue('clear', 'sparkle'),
  failed: cue('fail', 'puff'),
  quit: cue('quit'),
};

/** The cue of an `attemptEnded` event's status, or `null` for a status that does not exist. */
export function endedCue(status: unknown): Cue | null {
  return status === 'cleared' || status === 'failed' || status === 'quit'
    ? ENDED_CUES[status]
    : null;
}
