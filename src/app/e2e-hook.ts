/**
 * Test hook, bundled only in `e2e` builds and the dev server (SPEC §6.7, §8). It plays a minigame
 * or walks the street without menus: `startMinigame` or `startStreet`, then `advance` or `input`
 * step the simulation by hand, so E2E tests never depend on sleeps. P2.S11 grows it with the
 * screens and the save.
 *
 * Also in these builds: `?play=<minigame>&difficulty=<level>&seed=<n>` starts that minigame in real
 * time with the keyboard, and `?street&seed=<n>` does the same for the street, to look at and play
 * them without the menus (temporary, replaced by the screens in P2.S11).
 */
import type Phaser from 'phaser';
import { DEFAULT_DIFFICULTY, isDifficulty, type Difficulty } from '../core/balance/difficulty';
import { attemptResult, createAttempt, hashAttempt } from '../core/framework/attempt';
import type { FinalResult } from '../core/framework/attempt';
import { isMinigameId, type MinigameId } from '../core/framework/minigame';
import { registry } from '../core/framework/registry';
import { NO_INPUT, type GameInput } from '../core/game-input';
import type { BoxTripState } from '../core/minigames/box-trip';
import { catFeetX, catFeetY } from '../core/cat/controller';
import { newSave } from '../core/progress/progress';
import { placeStatus } from '../core/street/gates';
import type { PlaceId } from '../core/street/places';
import { isPlaceId } from '../core/street/places';
import { createStreet, hashStreet } from '../core/street/street';
import { createDevices } from '../input/devices';
import { createKeyboard } from '../input/keyboard';
import { MINIGAME_SCENE_KEY, MinigameScene } from '../render/minigame-scene';
import { STREET_SCENE_KEY, StreetScene } from '../render/street-scene';
import { viewFor } from '../render/views';

export interface HookState {
  /** `boot` until something starts (the menus come in P2.S11). */
  screen: 'boot' | 'street' | 'minigame';
  minigame: MinigameId | null;
  difficulty: Difficulty | null;
  seed: number | null;
  /** `running`, `cleared`, `failed` or `quit`; `null` outside a minigame. */
  status: string | null;
  /** Attempts played in this run (1 for the first, +1 for each restart). */
  attempts: number;
  result: FinalResult | null;
  /** What a test may want to know about a running `box-trip` (positions, phase, cover). */
  boxTrip: {
    catX: number;
    catY: number;
    phase: string;
    checkpoint: number;
    catches: number;
    cover: string;
    steps: number;
  } | null;
  /** What a test may want to know about the street (cat, nearest place, entered places). */
  street: {
    catX: number;
    catY: number;
    steps: number;
    nearPlace: PlaceId | null;
    /** `enterPlace` events so far, oldest first. */
    entered: PlaceId[];
  } | null;
}

export interface StartOptions {
  id: MinigameId;
  difficulty?: Difficulty;
  seed?: number;
  /** Real-time play with the keyboard instead of waiting for `advance`. */
  live?: boolean;
}

export interface StartStreetOptions {
  seed?: number;
  /** Put the cat in front of this place, as after leaving its minigame. */
  at?: PlaceId;
  /** Real-time play with the keyboard instead of waiting for `advance`. */
  live?: boolean;
}

export interface E2eHook {
  ready: boolean;
  state(): HookState;
  startMinigame(options: StartOptions): void;
  startStreet(options?: StartStreetOptions): void;
  /** Steps the current minigame or street `steps` times with no input. */
  advance(steps: number): void;
  /** Steps `steps` times holding `partial`; a press (`jumpPressed`, `actionPressed`) counts on the first step only. */
  input(partial: Partial<GameInput>, steps: number): void;
  /** Stable hash of the attempt (FR-9). */
  hash(): string;
  /** Instant restart: same seed, new attempt. */
  restart(): void;
}

declare global {
  interface Window {
    __tabbylane?: E2eHook;
  }
}

function boxTripDetail(s: BoxTripState): NonNullable<HookState['boxTrip']> {
  return {
    catX: s.cat.body.x + s.cat.body.w / 2,
    catY: s.cat.body.y + s.cat.body.h,
    phase: s.phase,
    checkpoint: s.checkpoint,
    catches: s.catches,
    cover: s.cover,
    steps: s.steps,
  };
}

function streetDetail(
  scene: StreetScene,
  entered: readonly PlaceId[],
): NonNullable<HookState['street']> {
  const street = scene.street;
  return {
    catX: catFeetX(street.cat),
    catY: catFeetY(street.cat),
    steps: street.steps,
    nearPlace: street.nearPlace,
    entered: [...entered],
  };
}

export function installE2eHook(game: Phaser.Game): void {
  game.scene.add(MINIGAME_SCENE_KEY, MinigameScene);
  game.scene.add(STREET_SCENE_KEY, StreetScene);
  /** `enterPlace` events of the street run in progress, for `state().street.entered`. */
  let entered: PlaceId[] = [];

  const active = (key: string): Phaser.Scene | null => {
    const found = game.scene.getScene(key) as Phaser.Scene | null;
    return found !== null && game.scene.isActive(key) ? found : null;
  };
  const scene = (): MinigameScene | null => active(MINIGAME_SCENE_KEY) as MinigameScene | null;
  const streetScene = (): StreetScene | null => active(STREET_SCENE_KEY) as StreetScene | null;
  const need = (): MinigameScene => {
    const current = scene();
    if (current === null) throw new Error('No minigame is running: call startMinigame first');
    return current;
  };
  /** Whatever is running that can be stepped: the street or a minigame. */
  const steppable = (): { advance: MinigameScene['advance'] } => {
    const street = streetScene();
    if (street !== null) return street;
    return need();
  };

  const hook: E2eHook = {
    ready: true,
    state() {
      const street = streetScene();
      const current = scene();
      const idle: HookState = {
        screen: 'boot',
        minigame: null,
        difficulty: null,
        seed: null,
        status: null,
        attempts: 0,
        result: null,
        boxTrip: null,
        street: null,
      };
      if (street !== null) {
        return {
          ...idle,
          screen: 'street',
          seed: street.street.seed,
          street: streetDetail(street, entered),
        };
      }
      if (current === null) return idle;
      const attempt = current.attempt;
      return {
        ...idle,
        screen: 'minigame',
        minigame: attempt.def.id as MinigameId,
        difficulty: attempt.difficulty,
        seed: attempt.seed,
        status: attempt.status,
        attempts: attempt.attempts,
        result: attemptResult(attempt),
        boxTrip:
          attempt.def.id === 'box-trip' ? boxTripDetail(attempt.state as BoxTripState) : null,
      };
    },
    startMinigame({ id, difficulty = DEFAULT_DIFFICULTY, seed = 1, live = false }) {
      const attempt = createAttempt(registry.get(id), difficulty, seed);
      const devices = live ? createDevices({ keyboard: createKeyboard(window) }) : null;
      game.scene.stop('boot');
      game.scene.stop(STREET_SCENE_KEY);
      game.scene.start(MINIGAME_SCENE_KEY, {
        attempt,
        view: viewFor(id),
        mode: live ? 'live' : 'manual',
        source: devices ? () => devices.sample().input : undefined,
      });
    },
    startStreet({ seed = 1, at, live = false } = {}) {
      const street = createStreet({ seed, at });
      const devices = live ? createDevices({ keyboard: createKeyboard(window) }) : null;
      const save = newSave();
      entered = [];
      game.scene.stop('boot');
      game.scene.stop(MINIGAME_SCENE_KEY);
      game.scene.start(STREET_SCENE_KEY, {
        street,
        status: (place: PlaceId) => placeStatus(save, place, (id) => registry.has(id)),
        mode: live ? 'live' : 'manual',
        source: devices ? () => devices.sample().input : undefined,
        onEvent: (event: { type: string; place?: PlaceId }) => {
          if (event.type === 'enterPlace' && event.place !== undefined) entered.push(event.place);
        },
      });
    },
    advance(steps) {
      steppable().advance(steps);
    },
    input(partial, steps) {
      steppable().advance(steps, (i) => ({
        ...NO_INPUT,
        ...partial,
        jumpPressed: i === 0 && partial.jumpPressed === true,
        actionPressed: i === 0 && partial.actionPressed === true,
      }));
    },
    hash() {
      const street = streetScene();
      return street !== null ? hashStreet(street.street) : hashAttempt(need().attempt);
    },
    restart() {
      need().restart();
    },
  };
  window.__tabbylane = hook;

  // `?play=box-trip&difficulty=normal&seed=1` or `?street&seed=1`: real-time play without menus.
  const params = new URLSearchParams(window.location.search);
  if (params.has('street')) {
    const seed = Number(params.get('seed') ?? 1);
    const at = params.get('at');
    const walk = (): void => {
      hook.startStreet({
        seed: Number.isFinite(seed) ? seed : 1,
        at: isPlaceId(at) ? at : undefined,
        live: true,
      });
    };
    if (game.isBooted) walk();
    else game.events.once('ready', walk);
  }
  const id = params.get('play');
  if (id !== null && isMinigameId(id)) {
    const level = params.get('difficulty');
    const seed = Number(params.get('seed') ?? 1);
    const play = (): void => {
      hook.startMinigame({
        id,
        difficulty: isDifficulty(level) ? level : DEFAULT_DIFFICULTY,
        seed: Number.isFinite(seed) ? seed : 1,
        live: true,
      });
    };
    // The minigame scene builds the textures it needs itself, so it only waits for Phaser to boot.
    if (game.isBooted) play();
    else game.events.once('ready', play);
  }
}
