// Sound effects (SPEC §6.7, FR-28): a typed table from event type to a ZzFX sound, with at most
// eight sounding at once. Short and soft: it is a cosy game. Nothing here reads or changes the
// simulation; it only hears what happened.
import type { AttemptEndedEvent, SimEvent, TimeLostEvent } from '../core/framework/events';
import type { BoxTripEvent } from '../core/minigames/box-trip';
import type { StreetEvent } from '../core/street/street';
import type { AudioOutput } from './output';
import { zz, type ZzfxParams } from './params';

export const MAX_VOICES = 8;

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
export type SoundedEventType = BoxTripEvent['type'] | StreetEvent['type'] | TimeLostEvent['type'];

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
  timeLost: 'setback',
  enterPlace: 'enter',
  pigeonFlew: 'flutter',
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
  return Object.hasOwn(EVENT_SOUNDS, event.type)
    ? EVENT_SOUNDS[event.type as SoundedEventType]
    : null;
}

export interface SfxPlayer {
  /** Plays `name` now, or `delay` seconds from now. False when it was dropped. */
  play(name: SoundName, delay?: number): boolean;
  /** The sounds of the events of one step, each name once. */
  events(events: readonly SimEvent[]): void;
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
    events(events) {
      const names = new Set<SoundName>();
      for (const event of events) {
        const name = soundFor(event);
        if (name !== null) names.add(name);
      }
      for (const name of names) play(name);
    },
  };
}
