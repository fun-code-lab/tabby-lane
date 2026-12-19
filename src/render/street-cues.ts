// What the street shows and sounds like for each event, and which sprite each ambient actor and
// marker uses (FR-3). Plain functions with no Phaser import, so Node tests can read them; the
// scene (`street-scene.ts`) only draws what they say.

import type { PlaceStatus } from '../core/street/gates';
import type { Pigeon, StreetEvent } from '../core/street/street';
import type { BurstKind } from './effects';

export interface StreetCue {
  readonly effects: readonly BurstKind[];
  /** A sound name for the audio layer (P2.S12 plays it); `null` when the event is silent. */
  readonly sound: string | null;
}

const cue = (sound: string | null, ...effects: BurstKind[]): StreetCue => ({ effects, sound });

/** Every event of the street, each with an effect, a sound or both (a test pins this). */
export const STREET_CUES: Readonly<Record<StreetEvent['type'], StreetCue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  enterPlace: cue('enter', 'sparkle'),
  pigeonFlew: cue('flutter'),
};

/** The cue of an event, or `null` for one the street does not know. */
export function streetCueFor(event: { readonly type: string }): StreetCue | null {
  return (STREET_CUES as Readonly<Record<string, StreetCue | undefined>>)[event.type] ?? null;
}

/** The marker sprite animation of a place: a paw where the cat may go in, a padlock otherwise. */
export const markerAnimation = (status: PlaceStatus): 'open' | 'locked' =>
  status === 'open' ? 'open' : 'locked';

/** How visible the glow under a place is: none when it is not open, brighter when the cat is there. */
export function glowAlpha(status: PlaceStatus, near: boolean): number {
  if (status !== 'open') return 0;
  return near ? 0.5 : 0.28;
}

/** How far above its rest height the marker floats (0, −1, −2, −1 px), a slow bob. */
export function markerBob(clockMs: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  const phase = Math.floor(clockMs / 250) % 4;
  return [0, -1, -2, -1][phase] ?? 0;
}

/** Steps a pigeon pecks and looks up for, in turn. */
const PECK_STEPS = 150;

/** The pigeon sprite animation: it flies, pecks, or stands and looks around. */
export function pigeonAnimation(pigeon: Pigeon, steps: number): 'fly' | 'peck' | 'still' {
  if (pigeon.phase === 'fly') return 'fly';
  return Math.floor((steps + pigeon.id * 47) / PECK_STEPS) % 3 === 2 ? 'still' : 'peck';
}
