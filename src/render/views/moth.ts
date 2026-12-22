// The view of Moth and Lamp (FR-19): draws `MothState` and its events. The night street is two tile
// layers (480×270); the moths, their glow, the leaves, the cat, the cans and the sparkles are
// sprites; the pools of lamp light are drawn here. Nothing here changes the state.
//
// What the player has to read, in the dark:
//  - a moth is the lightest thing in the sky: white wings, a pulsing halo of lamp light, and it
//    flutters in place; a leaf is a mid brick-red blade with no halo that tumbles as it falls
//    (`art/sprites/moth.ts`), and a leaf that is touched is blown away with a puff, not a sparkle;
//  - a catch opens a star where the moth was; the catches are a row of pips towards the target
//    (a lit yellow disc each), and a chain is a row of stars with a bar that runs down for the 3 s
//    in which the next catch keeps it going.

import type Phaser from 'phaser';
import { COMBO_STEPS, MASTERY_COMBO } from '../../core/balance/moth';
import { catFeetX, catFeetY } from '../../core/cat/controller';
import type { Attempt, AttemptStatus } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  CANS,
  comboLeft,
  LAMP,
  NIGHT_W,
  tuningOf,
  type MothEvent,
  type MothState,
} from '../../core/minigames/moth';
import { NIGHT_MAP_ID } from '../../art/tiles/night-lamp';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { cue, endedCue, type Cue } from './cue';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = MothEvent['type'];

export const MOTH_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  mothArrived: cue('mothWing'),
  mothCaught: cue('snatch', 'sparkle'),
  leafFell: cue('drift'),
  leafSwiped: cue('rustle', 'puff'),
  leafLanded: cue('drift', 'dust'),
  comboEnded: cue('comboEnd'),
  goalReached: cue('goalChime', 'sparkle'),
  canCollected: cue('can', 'sparkle'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(MOTH_CUES, event.type) ? MOTH_CUES[event.type as CuedType] : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

export type PipKind = 'left' | 'caught';

/** One pip for each catch of the target: lit while caught. */
export function catchPips(state: MothState): PipKind[] {
  const target = tuningOf(state).catchTarget;
  return Array.from({ length: target }, (_v, i) => (i < state.catches ? 'caught' : 'left'));
}

export interface ComboLook {
  /** Stars shown, and how many of them are lit. */
  readonly stars: number;
  readonly lit: number;
  /** Share (0..1) of the 3 s still left to extend the chain. */
  readonly left: number;
}

/** The most stars the chain row shows. */
export const MAX_STARS = 8;

export function comboLook(state: MothState): ComboLook {
  const lit = Math.min(MAX_STARS, comboLeft(state) > 0 ? state.combo : 0);
  return {
    stars: Math.min(MAX_STARS, Math.max(MASTERY_COMBO, lit)),
    lit,
    left: lit === 0 ? 0 : comboLeft(state) / COMBO_STEPS,
  };
}

export const HUD = { catchY: 38, comboY: 52, gap: 10 } as const;
export const BAR_W = 40;

/** The x of the middle of item `i` of `count`, centred on the screen. */
export const rowX = (i: number, count: number): number =>
  Math.round(NIGHT_W / 2 + (i - (count - 1) / 2) * HUD.gap);

/** How long (steps) the sparkle of a catch stays. */
export const SPARKLE_STEPS = 16;

/** The frame of a tumbling leaf: each has its own phase, so that they do not turn in step. */
export const leafFrame = (id: number, age: number): number =>
  (Math.floor(age / LEAF_TURN_STEPS) + id) % LEAF_FRAMES;
export const LEAF_TURN_STEPS = 12;
export const LEAF_FRAMES = 4;

/** The cat's animation: the end of the attempt wins over the cat's own. */
export function catAnim(state: MothState, status: AttemptStatus): string {
  if (state.phase === 'cleared' || status === 'cleared') return 'cheer';
  if (status === 'failed') return 'fail';
  return state.cat.anim;
}

// ---------------------------------------------------------------------------------------------

const TELEPORT = 24;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

/** The most leaves and sparkles on screen at once (a busier sky shows no more than this). */
export const MAX_LEAVES = 24;
export const MAX_SPARKLES = 6;

const DEPTH_LIGHT = DEPTH.middle + 1;
const DEPTH_CAN = DEPTH.floor + 20;
const DEPTH_LEAF = DEPTH.overlay - 120;
const DEPTH_GLOW = DEPTH.overlay - 110;
const DEPTH_MOTH = DEPTH.overlay - 100;
const DEPTH_SPARKLE = DEPTH.overlay - 90;
const DEPTH_HUD = DEPTH.overlay;

interface Prev {
  readonly moths: readonly { readonly x: number; readonly y: number }[];
  readonly cat: { readonly x: number; readonly y: number };
}

interface Sparkle {
  readonly actor: Actor;
  until: number;
}

export class MothView implements MinigameView<MothState> {
  readonly worldWidth = NIGHT_W;

  private readonly cat: Actor;
  private readonly moths: Actor[] = [];
  private readonly glows: Actor[] = [];
  private readonly leaves: Actor[] = [];
  private readonly sparkles: Sparkle[] = [];
  private readonly cans: Actor[] = [];
  private readonly catchPips: Actor[] = [];
  private readonly stars: Actor[] = [];
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly hud: Phaser.GameObjects.Graphics;
  private readonly images: Phaser.GameObjects.Image[];
  private prev: Prev;
  private nextSparkle = 0;

  constructor(
    private readonly scene: MinigameScene<MothState>,
    private readonly attempt: Attempt<MothState>,
  ) {
    const state = attempt.state;
    this.images = [
      scene.addMapLayer(NIGHT_MAP_ID, 0, DEPTH.far),
      scene.addMapLayer(NIGHT_MAP_ID, 1, DEPTH.middle),
    ];
    this.light = scene.add.graphics().setDepth(DEPTH_LIGHT);
    this.drawLight();

    CANS.forEach((can) => {
      this.cans.push(scene.addActor('can', 'shine').place(can.x, can.y - 1, DEPTH_CAN));
    });
    this.cat = scene.addActor('cat', 'idle');
    state.flight.moths.forEach(() => {
      this.glows.push(scene.addActor('mothGlow', 'pulse').setVisible(false));
      this.moths.push(scene.addActor('moth', 'flutter').setVisible(false));
    });
    for (let i = 0; i < MAX_LEAVES; i++) {
      this.leaves.push(scene.addActor('leaf', 'fall').setVisible(false));
    }
    for (let i = 0; i < MAX_SPARKLES; i++) {
      this.sparkles.push({
        actor: scene.addActor('catchSparkle', 'pop').setVisible(false),
        until: 0,
      });
    }
    const target = tuningOf(state).catchTarget;
    for (let i = 0; i < target; i++) this.catchPips.push(this.fixed('catchPip', 'left'));
    for (let i = 0; i < MAX_STARS; i++) this.stars.push(this.fixed('comboStar', 'dim'));
    this.hud = scene.add
      .graphics()
      .setDepth(DEPTH_HUD - 1)
      .setScrollFactor(0);

    this.prev = this.snapshot(state);
    this.render(state, 1);
  }

  private fixed(sheet: string, animation: string): Actor {
    const actor = this.scene.addActor(sheet, animation).setVisible(false);
    actor.sprite.setScrollFactor(0);
    return actor;
  }

  /** The pools of light: faint discs round the bulb, and a wide pool on the pavement under it. */
  private drawLight(): void {
    const g = this.light;
    g.fillStyle(paletteColour('v'), 0.05);
    for (const r of [96, 72, 52, 36, 22]) g.fillCircle(LAMP.x, LAMP.y, r);
    g.fillStyle(paletteColour('v'), 0.07);
    for (const [w, h] of [
      [240, 14],
      [170, 10],
      [100, 6],
    ] as const) {
      g.fillEllipse(LAMP.x, 246, w, h);
    }
  }

  private snapshot(state: MothState): Prev {
    return {
      moths: state.flight.moths.map((m) => ({ x: m.x, y: m.y })),
      cat: { x: catFeetX(state.cat), y: catFeetY(state.cat) },
    };
  }

  capture(state: MothState): void {
    this.prev = this.snapshot(state);
  }

  handle(events: readonly SimEvent[], state: MothState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      if (event.type === 'mothCaught') {
        const e = event as Extract<MothEvent, { type: 'mothCaught' }>;
        this.startSparkle(e.x, e.y, state.steps);
      }
      const found = cueFor(event);
      if (found === null) continue;
      const at = burstAt(event, state);
      for (const effect of found.effects) {
        if (effect === 'shake') this.scene.startShake(2, 200, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  private startSparkle(x: number, y: number, steps: number): void {
    const spot = this.sparkles[this.nextSparkle++ % this.sparkles.length];
    if (spot === undefined) return;
    spot.until = steps + SPARKLE_STEPS;
    spot.actor.setVisible(true).place(x, y, DEPTH_SPARKLE);
    spot.actor.play('pop', true);
  }

  render(state: MothState, alpha: number): number {
    const { status } = this.attempt;
    const a = status === 'running' ? alpha : 1;
    this.drawCat(state, status, a);
    this.drawMoths(state, a);
    this.drawLeaves(state);
    this.drawSparkles(state);
    this.drawProps(state);
    this.drawHud(state);
    return NIGHT_W / 2;
  }

  private drawCat(state: MothState, status: AttemptStatus, alpha: number): void {
    this.cat.face(state.cat.facing);
    this.cat.place(
      lerpPx(this.prev.cat.x, catFeetX(state.cat), alpha),
      lerpPx(this.prev.cat.y, catFeetY(state.cat), alpha),
    );
    this.cat.play(catAnim(state, status));
  }

  private drawMoths(state: MothState, alpha: number): void {
    state.flight.moths.forEach((m, i) => {
      const moth = this.moths[i];
      const glow = this.glows[i];
      if (moth === undefined || glow === undefined) return;
      moth.setVisible(m.flying);
      glow.setVisible(m.flying);
      if (!m.flying) return;
      const before = this.prev.moths[i] ?? m;
      const x = lerpPx(before.x, m.x, alpha);
      const y = lerpPx(before.y, m.y, alpha);
      moth.place(x, y, DEPTH_MOTH);
      glow.place(x, y, DEPTH_GLOW);
    });
  }

  private drawLeaves(state: MothState): void {
    this.leaves.forEach((actor, i) => {
      const leaf = state.flight.leaves[i];
      actor.setVisible(leaf !== undefined);
      if (leaf === undefined) return;
      actor.place(leaf.x, leaf.y, DEPTH_LEAF);
      actor.show('fall', leafFrame(leaf.id, leaf.age));
    });
  }

  private drawSparkles(state: MothState): void {
    for (const spot of this.sparkles) {
      if (spot.actor.sprite.visible && state.steps >= spot.until) spot.actor.setVisible(false);
    }
  }

  private drawProps(state: MothState): void {
    this.cans.forEach((can, i) => {
      can.setVisible(state.cans[i] !== true);
    });
  }

  /** The counters, screen-fixed at the top: catches towards the target, then the chain. */
  private drawHud(state: MothState): void {
    const pips = catchPips(state);
    this.catchPips.forEach((pip, i) => {
      const kind = pips[i];
      pip.setVisible(kind !== undefined);
      if (kind === undefined) return;
      pip.play(kind);
      pip.place(rowX(i, pips.length), HUD.catchY, DEPTH_HUD);
    });
    const combo = comboLook(state);
    this.stars.forEach((star, i) => {
      star.setVisible(i < combo.stars);
      if (i >= combo.stars) return;
      star.play(i < combo.lit ? 'lit' : 'dim');
      star.place(rowX(i, combo.stars), HUD.comboY, DEPTH_HUD);
    });
    // A dark plate under both rows, so that they read over the sky, and the chain's time bar.
    const g = this.hud.clear();
    const catchHalf = (pips.length * HUD.gap) / 2 + 3;
    const starHalf = (combo.stars * HUD.gap) / 2 + 3;
    g.fillStyle(paletteColour('1'), 0.7);
    g.fillRect(NIGHT_W / 2 - catchHalf, HUD.catchY - 7, catchHalf * 2, 14);
    g.fillRect(NIGHT_W / 2 - starHalf, HUD.comboY - 7, starHalf * 2, 14);
    if (combo.lit > 0) {
      g.fillStyle(paletteColour('f'), 1);
      g.fillRect(
        NIGHT_W / 2 - BAR_W / 2,
        HUD.comboY + 8,
        Math.max(1, Math.round(BAR_W * combo.left)),
        2,
      );
    }
  }

  destroy(): void {
    this.light.destroy();
    this.hud.destroy();
    for (const image of this.images) image.destroy();
    for (const actor of [
      this.cat,
      ...this.moths,
      ...this.glows,
      ...this.leaves,
      ...this.sparkles.map((s) => s.actor),
      ...this.cans,
      ...this.catchPips,
      ...this.stars,
    ]) {
      actor.destroy();
    }
  }
}

/** Where an event's effect starts: at the moth, the leaf, the can or the cat. */
function burstAt(event: SimEvent, state: MothState): { x: number; y: number } {
  const e = event as Partial<{ x: number; y: number }>;
  if (event.type === 'canCollected') return { x: e.x ?? 0, y: (e.y ?? 0) - 4 };
  if (e.x !== undefined && e.y !== undefined) return { x: e.x, y: e.y };
  return { x: catFeetX(state.cat), y: catFeetY(state.cat) - 2 };
}

export function createMothView(
  scene: MinigameScene<MothState>,
  attempt: Attempt<MothState>,
): MothView {
  return new MothView(scene, attempt);
}
