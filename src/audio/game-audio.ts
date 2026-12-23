// What the session talks to: the effects, the music that fits the moment and the gestures that
// let the browser play them.
import type { SimEvent } from '../core/framework/events';
import type { Difficulty } from '../core/balance/difficulty';
import type { Verb } from '../core/framework/minigame';
import { NIGHT_MUSIC_X } from '../core/balance/street';
import type { Chart } from '../core/minigames/kneading';
import { createMusicPlayer, createTrackPlayer } from './music';
import { createAudioOutput, type AudioOutput } from './output';
import type { Song } from './sequencer';
import { createSfxPlayer, type SoundName } from './sfx';
import { climb } from './songs/climb';
import { dash } from './songs/dash';
import { ending } from './songs/ending';
import { finale } from './songs/finale';
import { herding } from './songs/herding';
import { kneadingTrack, type Track } from './songs/kneading';
import { nightChase } from './songs/night-chase';
import { platform } from './songs/platform';
import { puzzle } from './songs/puzzle';
import { quiet } from './songs/quiet';
import { shopTrack } from './songs/shop';
import { stealth } from './songs/stealth';
import { streetDay } from './songs/street-day';
import { streetEvening } from './songs/street-evening';
import { streetNight } from './songs/street-night';

/** The music of each family of minigames; later phases add theirs. */
const VERB_SONGS: Readonly<Partial<Record<Verb, Song>>> = {
  sneak: stealth,
  jump: platform,
  herd: herding,
  aim: puzzle,
  climb,
  hush: quiet,
  stack: puzzle,
  chase: nightChase,
  dash,
  ride: climb,
  all: finale,
};

/** Above this tension the music slows down. */
export const TENSE_LEVEL = 0.5;
export const TENSE_TEMPO = 0.75;
/** The climb does the opposite: its music speeds up by up to 30 %, in steps of 10 %. */
export const CLIMB_SPEEDUP = 0.3;

/** The tempo scale of the music of `verb` at `tension` (0..1). */
export function tempoFor(verb: Verb, tension: number): number {
  if (verb === 'climb') {
    const level = Math.min(1, Math.max(0, tension));
    return 1 + Math.round(level * 3) * (CLIMB_SPEEDUP / 3);
  }
  return tension > TENSE_LEVEL ? TENSE_TEMPO : 1;
}
/**
 * East of this x (px) the street plays its evening variant, and east of `NIGHT_MUSIC_X` its night
 * one. The song changes only after the cat is the margin past a line (or the margin short of it, on
 * the way back), so standing on a line does not restart the music over and over.
 */
export const EVENING_X = 960;
export const EVENING_MARGIN = 48;
/** The street's songs from the west: day, evening, night, each starting at the line before it. */
const STREET_LINES = [EVENING_X, NIGHT_MUSIC_X] as const;
const STREET_SONGS = [streetDay, streetEvening, streetNight] as const;
/** Seconds between the star sounds of the results card. */
const STAR_GAP = 0.25;

const GESTURES = ['keydown', 'pointerdown', 'pointerup', 'touchend'] as const;

export type Scene =
  /** `catX` picks the variant; without it (the title screen) the day theme plays. */
  | { readonly kind: 'street'; readonly catX?: number }
  | { readonly kind: 'minigame'; readonly verb: Verb; readonly tension: number }
  /** Music locked to the attempt's beats (FR-13): `step` is the simulation's. */
  | { readonly kind: 'beats'; readonly chart: Chart; readonly step: number }
  /** Music locked to the clerk's timer (FR-17): her humming stops where her warning begins. */
  | {
      readonly kind: 'shop';
      readonly seed: number;
      readonly difficulty: Difficulty;
      readonly step: number;
    }
  /** The ending scene's tune. */
  | { readonly kind: 'ending' }
  | { readonly kind: 'silence' };

export interface GameAudio {
  play(name: SoundName): void;
  /** The sounds of one step; `focusX` leaves out what happens far from the player. */
  events(events: readonly SimEvent[], focusX?: number): void;
  stars(count: number): void;
  /** Every frame: which music sounds, and how fast. */
  update(scene: Scene): void;
  setVolumes(music: number, effects: number): void;
  suspend(): void;
  resume(): void;
  /** For tests. */
  summary(): {
    context: AudioOutput['state'];
    song:
      | 'street-day'
      | 'street-evening'
      | 'street-night'
      | 'stealth'
      | 'platform'
      | 'herding'
      | 'kneading'
      | 'puzzle'
      | 'climb'
      | 'quiet'
      | 'night-chase'
      | 'dash'
      | 'finale'
      | 'ending'
      | 'shop'
      | null;
  };
  dispose(): void;
}

export function createGameAudio(win: Window, output = createAudioOutput()): GameAudio {
  const sfx = createSfxPlayer(output);
  const music = createMusicPlayer(output);
  const beats = createTrackPlayer(output);
  const tracks = new WeakMap<Chart, Track>();
  const trackOf = (chart: Chart): Track => {
    let track = tracks.get(chart);
    if (track === undefined) {
      track = kneadingTrack(chart);
      tracks.set(chart, track);
    }
    return track;
  };
  /** The track of the attempt being played: its clerk's timer comes from its seed alone. */
  let shop: { readonly key: string; readonly track: Track } | null = null;
  const shopOf = (seed: number, difficulty: Difficulty): Track => {
    const key = `${String(seed)}:${difficulty}`;
    if (shop?.key !== key) shop = { key, track: shopTrack(seed, difficulty) };
    return shop.track;
  };
  const unlock = (): void => {
    output.unlock();
  };
  for (const type of GESTURES) win.addEventListener(type, unlock, true);
  /** 0 day, 1 evening, 2 night: the line it is on only moves once the cat is clear of it. */
  let part = 0;
  const streetSong = (catX: number | undefined): Song => {
    if (catX === undefined) part = 0;
    else {
      STREET_LINES.forEach((line, i) => {
        if (catX > line + EVENING_MARGIN && part < i + 1) part = i + 1;
      });
      [...STREET_LINES].reverse().forEach((line, j) => {
        const i = STREET_LINES.length - 1 - j;
        if (catX < line - EVENING_MARGIN && part > i) part = i;
      });
    }
    return STREET_SONGS[part] ?? streetDay;
  };

  return {
    play(name) {
      sfx.play(name);
    },
    events(events, focusX) {
      sfx.events(events, focusX);
    },
    stars(count) {
      for (let i = 0; i < count; i++) sfx.play('star', STAR_GAP * (i + 1));
    },
    update(scene) {
      if (scene.kind === 'beats') {
        // The song stops first, so that it does not silence the track's first notes.
        music.update(null);
        beats.update(trackOf(scene.chart), scene.step);
        return;
      }
      if (scene.kind === 'shop') {
        music.update(null);
        beats.update(shopOf(scene.seed, scene.difficulty), scene.step);
        return;
      }
      beats.update(null, 0);
      if (scene.kind === 'silence') music.update(null);
      else if (scene.kind === 'ending') music.update(ending);
      else if (scene.kind === 'street') music.update(streetSong(scene.catX));
      else {
        music.update(VERB_SONGS[scene.verb] ?? null, tempoFor(scene.verb, scene.tension));
      }
    },
    setVolumes(musicVolume, effects) {
      output.setVolumes(musicVolume, effects);
    },
    suspend() {
      output.suspend();
    },
    resume() {
      output.resume();
    },
    summary() {
      const { song } = music;
      return {
        context: output.state,
        song:
          beats.track !== null
            ? shop !== null && beats.track === shop.track
              ? 'shop'
              : 'kneading'
            : song === streetDay
              ? 'street-day'
              : song === streetEvening
                ? 'street-evening'
                : song === streetNight
                  ? 'street-night'
                  : song === stealth
                    ? 'stealth'
                    : song === platform
                      ? 'platform'
                      : song === herding
                        ? 'herding'
                        : song === puzzle
                          ? 'puzzle'
                          : song === climb
                            ? 'climb'
                            : song === quiet
                              ? 'quiet'
                              : song === nightChase
                                ? 'night-chase'
                                : song === dash
                                  ? 'dash'
                                  : song === finale
                                    ? 'finale'
                                    : song === ending
                                      ? 'ending'
                                      : null,
      };
    },
    dispose() {
      for (const type of GESTURES) win.removeEventListener(type, unlock, true);
      beats.update(null, 0);
      music.update(null);
    },
  };
}
