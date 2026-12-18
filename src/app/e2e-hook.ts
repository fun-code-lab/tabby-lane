/**
 * Test hook, bundled only in `e2e` builds and the dev server (SPEC §6.7, §8). It plays a minigame
 * without menus: `startMinigame`, then `advance` or `input` step the simulation by hand, so E2E
 * tests never depend on sleeps. P2.S11 grows it with the screens, the street and the save.
 *
 * Also in these builds: `?play=<minigame>&difficulty=<level>&seed=<n>` starts that minigame in real
 * time with the keyboard, to look at and play it without the menus (temporary, replaced by the
 * street in P2.S10).
 */
import type Phaser from 'phaser';
import { DEFAULT_DIFFICULTY, isDifficulty, type Difficulty } from '../core/balance/difficulty';
import { attemptResult, createAttempt, hashAttempt } from '../core/framework/attempt';
import type { FinalResult } from '../core/framework/attempt';
import { isMinigameId, type MinigameId } from '../core/framework/minigame';
import { registry } from '../core/framework/registry';
import { NO_INPUT, type GameInput } from '../core/game-input';
import type { BoxTripState } from '../core/minigames/box-trip';
import { createDevices } from '../input/devices';
import { createKeyboard } from '../input/keyboard';
import { MINIGAME_SCENE_KEY, MinigameScene } from '../render/minigame-scene';
import { viewFor } from '../render/views';

export interface HookState {
  /** `boot` until a minigame starts (the street and the menus come in P2.S10 and P2.S11). */
  screen: 'boot' | 'minigame';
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
}

export interface StartOptions {
  id: MinigameId;
  difficulty?: Difficulty;
  seed?: number;
  /** Real-time play with the keyboard instead of waiting for `advance`. */
  live?: boolean;
}

export interface E2eHook {
  ready: boolean;
  state(): HookState;
  startMinigame(options: StartOptions): void;
  /** Steps the current minigame `steps` times with no input. */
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

export function installE2eHook(game: Phaser.Game): void {
  game.scene.add(MINIGAME_SCENE_KEY, MinigameScene);

  const scene = (): MinigameScene | null => {
    const found = game.scene.getScene(MINIGAME_SCENE_KEY) as MinigameScene | null;
    return found !== null && game.scene.isActive(MINIGAME_SCENE_KEY) ? found : null;
  };
  const need = (): MinigameScene => {
    const current = scene();
    if (current === null) throw new Error('No minigame is running: call startMinigame first');
    return current;
  };

  const hook: E2eHook = {
    ready: true,
    state() {
      const current = scene();
      if (current === null) {
        return {
          screen: 'boot',
          minigame: null,
          difficulty: null,
          seed: null,
          status: null,
          attempts: 0,
          result: null,
          boxTrip: null,
        };
      }
      const attempt = current.attempt;
      return {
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
      game.scene.start(MINIGAME_SCENE_KEY, {
        attempt,
        view: viewFor(id),
        mode: live ? 'live' : 'manual',
        source: devices ? () => devices.sample().input : undefined,
      });
    },
    advance(steps) {
      need().advance(steps);
    },
    input(partial, steps) {
      need().advance(steps, (i) => ({
        ...NO_INPUT,
        ...partial,
        jumpPressed: i === 0 && partial.jumpPressed === true,
        actionPressed: i === 0 && partial.actionPressed === true,
      }));
    },
    hash: () => hashAttempt(need().attempt),
    restart() {
      need().restart();
    },
  };
  window.__tabbylane = hook;

  // `?play=box-trip&difficulty=normal&seed=1`: real-time play without menus.
  const params = new URLSearchParams(window.location.search);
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
