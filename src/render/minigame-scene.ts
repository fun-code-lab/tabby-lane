// The scene that plays one minigame attempt (SPEC §6.6, §6.8): it owns the fixed-step loop, hands
// the events of every step to the minigame's view and draws the state between two steps by
// interpolation. It reads the state through the view and never changes it, except by stepping the
// attempt with the input it is given.
//
// Two ways to run: `live` (the loop steps the attempt from real time and `source`, the player's
// input) and `manual` (nothing moves until `advance` is called: the E2E hook and screenshots).
// P2.S11 puts the menus, the HUD and the session around this scene.

import { artRegistry } from '../art';
import type { Difficulty } from '../core/balance/difficulty';
import type { Attempt } from '../core/framework/attempt';
import { restartAttempt, stepAttempt } from '../core/framework/attempt';
import type { SimEvent } from '../core/framework/events';
import type { GameInput } from '../core/game-input';
import { NO_INPUT } from '../core/game-input';
import { createFixedStep, type FixedStep } from '../core/math/fixed-step';
import { followScroll } from './camera';
import type { MotionSettings } from './effects';
import { SceneBase } from './scene-base';
import { BASE_WIDTH } from './scaling';
import { buildTextures } from './textures';

/** What the scene needs from a minigame's view (`render/views/<id>.ts`). */
export interface MinigameView<S> {
  /** Width of the world in px, for the camera. */
  readonly worldWidth: number;
  /** Height of the world in px when it is taller than the screen. */
  readonly worldHeight?: number;
  /**
   * A view taller than the screen scrolls vertically: `scrollY` gives the scroll (the top of the
   * view, in world px) for `state`, from the `current` one. Without it the view stays at the top.
   */
  scrollY?(state: S, current: number): number;
  /** Called before every step: remember where things are, so `render` can interpolate. */
  capture(state: S): void;
  /** Called after every step with what happened in it. `nowMs` is the scene clock. */
  handle(events: readonly SimEvent[], state: S, nowMs: number): void;
  /**
   * Draws the state `alpha` (0..1) of the way from the last captured step to the current one.
   * Returns the world x the camera follows.
   */
  render(state: S, alpha: number, deltaMs: number): number;
  destroy(): void;
}

export type ViewFactory<S> = (scene: MinigameScene<S>, attempt: Attempt<S>) => MinigameView<S>;

export interface MinigameSceneData<S> {
  readonly attempt: Attempt<S>;
  readonly view: ViewFactory<S>;
  /** `live` steps by real time from `source`; `manual` waits for `advance`. */
  readonly mode: 'live' | 'manual';
  /** The player's input for one step (live mode). */
  readonly source?: () => GameInput;
  readonly motion?: MotionSettings;
  /** Told what happened in every step (the audio, through the session). */
  readonly onEvents?: (events: readonly SimEvent[]) => void;
}

export const MINIGAME_SCENE_KEY = 'minigame';

export class MinigameScene<S = unknown> extends SceneBase {
  private config: MinigameSceneData<S> | null = null;
  private view: MinigameView<S> | null = null;
  private fixed: FixedStep = createFixedStep();
  private scroll = 0;
  private scrollY = 0;
  private clockMs = 0;
  /** Events of the most recent step (for tests and the debug state). */
  lastEvents: readonly SimEvent[] = [];
  /** The session holds the simulation still (a card or the pause menu is open); drawing goes on. */
  paused = false;

  constructor() {
    super(MINIGAME_SCENE_KEY);
  }

  init(data: MinigameSceneData<S>): void {
    this.config = data;
  }

  /** The attempt being played. */
  get attempt(): Attempt<S> {
    if (this.config === null) throw new Error('MinigameScene: started without data');
    return this.config.attempt;
  }

  get mode(): 'live' | 'manual' {
    return this.config?.mode ?? 'manual';
  }

  create(): void {
    const data = this.config;
    if (data === null) throw new Error('MinigameScene: started without data');
    // Idempotent: a second start builds nothing (textures that exist are left alone).
    buildTextures(this.textures, this.anims, artRegistry);

    this.initBase(data.motion);
    this.clockMs = 0;
    this.fixed = createFixedStep();
    this.view = data.view(this, data.attempt);
    this.scroll = 0;
    this.scrollY = 0;
    this.cameras.main.setBackgroundColor('#000000').setRoundPixels(true);
    this.drawFrame(1, 0);
    this.events.once('shutdown', () => {
      this.view?.destroy();
      this.view = null;
    });
  }

  override update(_time: number, deltaMs: number): void {
    const data = this.config;
    if (this.view === null || data === null) return;
    this.clockMs += deltaMs;
    let alpha = 1;
    if (data.mode === 'live' && data.attempt.status === 'running' && !this.paused) {
      const source = data.source;
      alpha = this.fixed.advance(deltaMs / 1000, () => {
        this.stepOnce(source ? source() : NO_INPUT);
      });
    }
    this.drawFrame(alpha, deltaMs);
  }

  /** One simulation step with `input`; the view sees the events. */
  stepOnce(input: GameInput): readonly SimEvent[] {
    const attempt = this.attempt;
    this.view?.capture(attempt.state);
    const events = stepAttempt(attempt, input);
    this.lastEvents = events;
    this.view?.handle(events, attempt.state, this.clockMs);
    this.config?.onEvents?.(events);
    return events;
  }

  /** Manual mode: `steps` steps, each with `input(i)`. Draws the result once. */
  advance(steps: number, input: (index: number) => GameInput = () => NO_INPUT): void {
    for (let i = 0; i < steps && this.attempt.status === 'running'; i++) this.stepOnce(input(i));
    this.drawFrame(1, 0);
  }

  /**
   * Instant restart (FR-5): same seed, new state; the view is rebuilt around it. A `difficulty`
   * chosen meanwhile applies from this attempt (FR-7).
   */
  restart(difficulty?: Difficulty): void {
    const data = this.config;
    if (data === null) return;
    restartAttempt(data.attempt, difficulty);
    this.scene.restart(data);
  }

  private drawFrame(alpha: number, deltaMs: number): void {
    const attempt = this.attempt;
    if (this.view === null) return;
    const target = this.view.render(attempt.state, alpha, deltaMs);
    this.scroll = followScroll(this.scroll, target, BASE_WIDTH, this.view.worldWidth);
    const shake = this.currentShake(this.clockMs);
    this.scrollY = this.view.scrollY?.(attempt.state, this.scrollY) ?? 0;
    this.cameras.main.setScroll(this.scroll + shake.x, this.scrollY + shake.y);
    this.effects.update(deltaMs);
  }
}
