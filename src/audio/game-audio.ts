// What the session talks to: the effects, the music that fits the moment and the gestures that
// let the browser play them.
import type { SimEvent } from '../core/framework/events';
import type { Verb } from '../core/framework/minigame';
import { createMusicPlayer } from './music';
import { createAudioOutput, type AudioOutput } from './output';
import type { Song } from './sequencer';
import { createSfxPlayer, type SoundName } from './sfx';
import { stealth } from './songs/stealth';
import { streetDay } from './songs/street-day';

/** The music of each family of minigames; later phases add theirs. */
const VERB_SONGS: Readonly<Partial<Record<Verb, Song>>> = { sneak: stealth };

/** Above this tension the music slows down. */
export const TENSE_LEVEL = 0.5;
export const TENSE_TEMPO = 0.75;
/** Seconds between the star sounds of the results card. */
const STAR_GAP = 0.25;

const GESTURES = ['keydown', 'pointerdown', 'pointerup', 'touchend'] as const;

export type Scene =
  | { readonly kind: 'street' }
  | { readonly kind: 'minigame'; readonly verb: Verb; readonly tension: number }
  | { readonly kind: 'silence' };

export interface GameAudio {
  play(name: SoundName): void;
  events(events: readonly SimEvent[]): void;
  stars(count: number): void;
  /** Every frame: which music sounds, and how fast. */
  update(scene: Scene): void;
  setVolumes(music: number, effects: number): void;
  suspend(): void;
  resume(): void;
  /** For tests. */
  summary(): { context: AudioOutput['state']; song: 'street-day' | 'stealth' | null };
  dispose(): void;
}

export function createGameAudio(win: Window, output = createAudioOutput()): GameAudio {
  const sfx = createSfxPlayer(output);
  const music = createMusicPlayer(output);
  const unlock = (): void => {
    output.unlock();
  };
  for (const type of GESTURES) win.addEventListener(type, unlock, true);

  return {
    play(name) {
      sfx.play(name);
    },
    events(events) {
      sfx.events(events);
    },
    stars(count) {
      for (let i = 0; i < count; i++) sfx.play('star', STAR_GAP * (i + 1));
    },
    update(scene) {
      if (scene.kind === 'silence') music.update(null);
      else if (scene.kind === 'street') music.update(streetDay);
      else {
        const tempo = scene.tension > TENSE_LEVEL ? TENSE_TEMPO : 1;
        music.update(VERB_SONGS[scene.verb] ?? null, tempo);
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
        song: song === streetDay ? 'street-day' : song === stealth ? 'stealth' : null,
      };
    },
    dispose() {
      for (const type of GESTURES) win.removeEventListener(type, unlock, true);
      music.update(null);
    },
  };
}
