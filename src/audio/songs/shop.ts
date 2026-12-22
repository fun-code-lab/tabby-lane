// The music of Strike a Pose (FR-17): a soft music-box tune with the clerk's humming over it. Like
// the kneading lullaby it has no tempo of its own: its notes are placed in simulation steps and
// played as the simulation reaches them (`music.ts`, `createTrackPlayer`), so that the humming
// stops exactly on the step the clerk's warning begins (the `humStop` event) and does not come
// back until she has looked and turned away. The warning and the look are only a clock ticking.
// Pitches are semitones from A4.
import type { Difficulty } from '../../core/balance/difficulty';
import { byDifficulty } from '../../core/balance/difficulty';
import { PLUSH_SHOP_BALANCE } from '../../core/balance/plush-shop';
import { clerkSchedule } from '../../core/minigames/plush-shop';
import type { ZzfxSpec } from '../params';
import { STEP_TEMPO, type TimedNote, type Track } from './kneading';

/** The instrument of the humming: the one that must be silent from the warning on. */
export const HUM = 'hum';

const INSTRUMENTS: Readonly<Record<string, ZzfxSpec>> = {
  // A low, round "mm-hm": a sine with a little vibrato.
  hum: { volume: 0.3, attack: 0.03, release: 0.04, shape: 0, modulation: 3 },
  pad: { volume: 0.07, attack: 0.2, release: 0.25, shape: 0 },
  tick: { volume: 0.12, attack: 0.002, release: 0.02, shape: 4, filter: 2600 },
};

/** One phrase of the humming: pitch, length and the rest after it, all in steps. */
const PHRASE: readonly (readonly [pitch: number, length: number, rest: number])[] = [
  [-5, 12, 4],
  [-2, 12, 4],
  [0, 12, 4],
  [-2, 24, 8],
  [-5, 12, 4],
  [-9, 24, 12],
];

/** A hum note shorter than this is not heard as a note: the one before it is held instead. */
export const MIN_HUM_STEPS = 6;
/** A gap this short before the warning is filled by holding the last note. */
const HOLD_MAX_STEPS = 12;
/** The pad changes every so many steps while she hums. */
const PAD_STEPS = 96;
const PAD_PITCHES = [-21, -14, -17, -14] as const;
/** The clock ticks this often while she watches (warning and look). */
export const TICK_STEPS = 20;

/** A little more steps than the longest attempt lasts, so that the track never ends early. */
const SPARE_STEPS = 600;

export function shopTrack(seed: number, difficulty: Difficulty): Track {
  const tuning = byDifficulty(PLUSH_SHOP_BALANCE, difficulty);
  const slots = clerkSchedule(seed, tuning, tuning.timeLimitSteps + SPARE_STEPS);
  const notes: TimedNote[] = [];
  const add = (at: number, instrument: string, pitch: number, length: number): void => {
    notes.push({ at, note: { instrument, pitch, length } });
  };
  for (const slot of slots) {
    // The humming, phrase after phrase, the last note ending exactly where she stops.
    const hums: TimedNote[] = [];
    let cursor = slot.humStart;
    for (let i = 0; cursor < slot.humStop; i++) {
      const [pitch, length, rest] = PHRASE[i % PHRASE.length] ?? [0, 12, 4];
      const room = slot.humStop - cursor;
      if (room < MIN_HUM_STEPS) break;
      hums.push({ at: cursor, note: { instrument: HUM, pitch, length: Math.min(length, room) } });
      cursor += length + rest;
    }
    const last = hums[hums.length - 1];
    if (last === undefined) {
      hums.push({
        at: slot.humStart,
        note: { instrument: HUM, pitch: -5, length: slot.humStop - slot.humStart },
      });
    } else if (last.at + last.note.length < slot.humStop) {
      // Held on (a short gap) or one more note (a long one), so that she stops where the warning is.
      const gap = slot.humStop - (last.at + last.note.length);
      if (gap <= HOLD_MAX_STEPS) {
        hums[hums.length - 1] = {
          at: last.at,
          note: { ...last.note, length: slot.humStop - last.at },
        };
      } else {
        const at = slot.humStop - 12;
        hums.push({ at, note: { instrument: HUM, pitch: -9, length: 12 } });
      }
    }
    notes.push(...hums);
    // The pad under the humming, cut where it stops.
    for (let at = slot.humStart, i = 0; at < slot.humStop; at += PAD_STEPS, i++) {
      const length = Math.min(PAD_STEPS, slot.humStop - at);
      if (length >= MIN_HUM_STEPS)
        add(at, 'pad', PAD_PITCHES[i % PAD_PITCHES.length] ?? -21, length);
    }
    // Only the clock while she watches.
    for (let at = slot.humStop; at < slot.lookEnd; at += TICK_STEPS) add(at, 'tick', 0, 3);
  }
  notes.sort((a, b) => a.at - b.at);
  return { tempo: STEP_TEMPO, instruments: INSTRUMENTS, notes };
}
