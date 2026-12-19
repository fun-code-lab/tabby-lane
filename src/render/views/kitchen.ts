// The view of Kitchen Chaos (FR-11): draws `KitchenState` and its events. The room is two tile
// layers; the cat, the cook, the fish, the cans and the hazards are sprites. Every hazard is drawn
// from its phase, so what the player sees is what the rules do: a warning shows for the whole
// `warn` phase (a growing shadow, a pan coming along its dotted arc, a glowing burner with a hiss
// of steam, the cook's wind-up and the marks of the broom's reach) and while a hazard is `active`
// its whole zone is visibly busy. Nothing here changes the state.

import type Phaser from 'phaser';
import type { HazardKind } from '../../core/balance/kitchen';
import type { Attempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  CANS,
  catCentreX,
  COOK_X,
  FISH,
  FISH_X,
  FLOOR_Y,
  HAZARDS,
  KITCHEN_W,
  LEDGES,
  POT_COLUMN_H,
  tuningOf,
} from '../../core/minigames/kitchen';
import type { Hazard, HazardDef, HazardEvent, KitchenState } from '../../core/minigames/kitchen';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { cue, endedCue, type Cue } from './cue';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType =
  | 'jumped'
  | 'landed'
  | 'crouched'
  | 'action'
  | 'hit'
  | 'setback'
  | 'timeLost'
  | 'canCollected'
  | 'fishReached';

export const KITCHEN_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  hit: cue('bonk', 'puff', 'shake', 'flash'),
  setback: cue('setback'),
  timeLost: cue('setback'),
  canCollected: cue('can', 'sparkle'),
  fishReached: cue('munch', 'sparkle'),
};

/** A hazard's events look and sound by its kind. */
export const HAZARD_CUES: Readonly<Record<HazardEvent['type'], Readonly<Record<HazardKind, Cue>>>> =
  {
    hazardWarn: {
      pot: cue('whistle'),
      pan: cue('whoosh'),
      steam: cue('hiss'),
      broom: cue('windup', 'exclaim'),
    },
    hazardStrike: {
      pot: cue('smash'),
      pan: cue('clang'),
      steam: cue('steam'),
      broom: cue('sweep', 'dust'),
    },
    hazardCalm: {
      pot: cue('settle', 'dust'),
      pan: cue('creak'),
      steam: cue('fizzle'),
      broom: cue('settle'),
    },
  };

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  if (Object.hasOwn(HAZARD_CUES, event.type)) {
    const byKind = HAZARD_CUES[event.type as HazardEvent['type']];
    const { kind } = event as Partial<HazardEvent>;
    return kind !== undefined && Object.hasOwn(byKind, kind) ? byKind[kind] : null;
  }
  return Object.hasOwn(KITCHEN_CUES, event.type) ? KITCHEN_CUES[event.type as CuedType] : null;
}

// ---------------------------------------------------------------------------------------------
// Where each hazard is, from its phase (pure, so the telegraphs can be tested)

/** How far through its phase a hazard is, 0 to 1, `alpha` of the way past the last step. */
export function phaseProgress(h: Hazard, alpha = 1): number {
  if (h.phaseLength <= 0) return 1;
  return Math.min(1, Math.max(0, (h.phaseStep - 1 + alpha) / h.phaseLength));
}

/** Where a pan hangs, from the middle of its arc: at rest, as the swing starts and as it ends. */
export const PAN_REST = 52;
/** The pan's offset when it starts and stops being able to hit. */
export const PAN_STRIKE = 20;

/** A pan's horizontal offset: each cycle it swings across the other way. */
export function panOffset(h: Hazard, alpha = 1): number {
  const side = (cycle: number): number => (cycle % 2 === 1 ? 1 : -1);
  const t = phaseProgress(h, alpha);
  const from = side(h.cycle);
  switch (h.phase) {
    case 'idle':
      return side(h.cycle + 1) * PAN_REST;
    case 'warn':
      return from * (PAN_REST - (PAN_REST - PAN_STRIKE) * t);
    case 'active':
      return from * PAN_STRIKE * (1 - 2 * t);
    case 'cooldown':
      return -from * (PAN_STRIKE + (PAN_REST - PAN_STRIKE) * t);
  }
}

/** How much higher than the bottom of its arc a pan is at `offset`. */
export const panRise = (offset: number): number => (offset * offset) / 200;

/** A pot hangs with its bottom this far above the surface it falls on. */
export const POT_HANG = POT_COLUMN_H - 22;
/** Steps a falling pot takes to reach the surface. */
export const POT_FALL_STEPS = 5;

/** The height of a pot's bottom above its surface. */
export function potHeight(h: Hazard, alpha = 1): number {
  if (h.phase !== 'active') return h.phase === 'cooldown' ? 0 : POT_HANG;
  const left = 1 - Math.min(1, (h.phaseStep - 1 + alpha) / POT_FALL_STEPS);
  return POT_HANG * left * left;
}

export type ShadowSize = 'small' | 'medium' | 'large';

/** The shadow under a pot: none until it warns, then growing until the pot is down. */
export function potShadowSize(h: Hazard): ShadowSize | null {
  if (h.phase === 'active') return 'large';
  if (h.phase !== 'warn') return null;
  const t = phaseProgress(h);
  return t <= 1 / 3 ? 'small' : t <= 2 / 3 ? 'medium' : 'large';
}

const BROOM_REST = { x: COOK_X - 14, y: FLOOR_Y };
const BROOM_RAISED = { x: COOK_X + 20, y: FLOOR_Y - 26 };
/** Half the width of the broom head: at the far end its edge is the end of the reach. */
const BROOM_HALF = 8;
/** Steps the broom takes to come down and out, then it works back and forth. */
const BROOM_DOWN_STEPS = 6;
const BROOM_STROKE_STEPS = 8;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Where the bottom middle of the broom's head is. */
export function broomHeadAt(h: Hazard, reach: number, alpha = 1): { x: number; y: number } {
  const far = COOK_X - reach + BROOM_HALF;
  const t = phaseProgress(h, alpha);
  switch (h.phase) {
    case 'idle':
      return BROOM_REST;
    case 'warn': {
      // Up and back in the first half of the warning, then held there: the swing is coming.
      const up = Math.min(1, t * 2);
      return {
        x: mix(BROOM_REST.x, BROOM_RAISED.x, up),
        y: mix(BROOM_REST.y, BROOM_RAISED.y, up),
      };
    }
    case 'active': {
      const step = h.phaseStep - 1 + alpha;
      if (step < BROOM_DOWN_STEPS) {
        const down = step / BROOM_DOWN_STEPS;
        return { x: mix(BROOM_RAISED.x, far, down), y: mix(BROOM_RAISED.y, FLOOR_Y, down) };
      }
      const phase = ((step - BROOM_DOWN_STEPS) / BROOM_STROKE_STEPS) % 2;
      const back = phase <= 1 ? phase : 2 - phase;
      return { x: mix(far, BROOM_REST.x, back * 0.6), y: FLOOR_Y };
    }
    case 'cooldown':
      return { x: mix(far, BROOM_REST.x, t), y: FLOOR_Y };
  }
}

/** The cook's pose for the broom's phase: an animation of the `cook` sheet and a frame of it. */
export function cookPose(h: Hazard): { anim: 'idle' | 'sweep'; frame: number } {
  switch (h.phase) {
    case 'idle':
      return { anim: 'idle', frame: 0 };
    case 'warn':
      return { anim: 'sweep', frame: 0 };
    case 'active':
      return {
        anim: 'sweep',
        frame: Math.floor(h.phaseStep / BROOM_STROKE_STEPS) % 2 === 0 ? 1 : 2,
      };
    case 'cooldown':
      return { anim: 'sweep', frame: 1 };
  }
}

/** Where the cook's hands are in each pose (the cook faces left). */
function cookHands(pose: { anim: 'idle' | 'sweep'; frame: number }): { x: number; y: number } {
  if (pose.anim === 'idle') return { x: COOK_X - 4, y: FLOOR_Y - 21 };
  if (pose.frame === 0) return { x: COOK_X + 4, y: FLOOR_Y - 21 };
  if (pose.frame === 1) return { x: COOK_X - 8, y: FLOOR_Y - 22 };
  return { x: COOK_X - 5, y: FLOOR_Y - 18 };
}

/** The top of the chain a pot or a pan hangs from: the shelf above it, or the ceiling. */
export function chainTop(def: HazardDef): number {
  const CEILING = 15;
  const SHELF_H = 8;
  let top = CEILING;
  for (const ledge of Object.values(LEDGES)) {
    const under = ledge.y + SHELF_H;
    if (def.x >= ledge.x && def.x < ledge.x + ledge.w && ledge.y < def.y - 40 && under > top) {
      top = under;
    }
  }
  return top;
}

/** The cat's animation in this state. */
export function catAnim(state: KitchenState, failed: boolean): string {
  if (state.phase === 'cleared') return 'cheer';
  if (state.stun > 0 || failed) return 'fail';
  return state.cat.anim;
}

// ---------------------------------------------------------------------------------------------

const TELEPORT = 12;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

const DEPTH_MARKS = DEPTH.floor;
const DEPTH_PROP = 100;
const DEPTH_SHADOW = 150;
const DEPTH_COOK = 200;
const DEPTH_CAT = 300;
const DEPTH_HAZARD = 400;
const DEPTH_FRONT = 410;
const DEPTH_BROOM = 420;

/** A dotted line of 2×2 pixels (or `size`) from one point to another: chains and arcs. */
function dotted(
  g: Phaser.GameObjects.Graphics,
  from: { x: number; y: number },
  to: { x: number; y: number },
  gap: number,
  colour: string,
  size = 2,
): void {
  const length = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  const dots = Math.floor(length / gap);
  g.fillStyle(paletteColour(colour), 1);
  for (let i = 0; i <= dots; i++) {
    const t = dots === 0 ? 0 : i / dots;
    g.fillRect(
      Math.round(mix(from.x, to.x, t)) - 1,
      Math.round(mix(from.y, to.y, t)) - 1,
      size,
      size,
    );
  }
}

/** A solid 2 px pixel line with an ink edge: the broom's handle. */
function handle(
  g: Phaser.GameObjects.Graphics,
  from: { x: number; y: number },
  to: { x: number; y: number },
): void {
  const steps = Math.max(1, Math.round(Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))));
  const at = (i: number): { x: number; y: number } => ({
    x: Math.round(mix(from.x, to.x, i / steps)),
    y: Math.round(mix(from.y, to.y, i / steps)),
  });
  g.fillStyle(paletteColour('0'), 1);
  for (let i = 0; i <= steps; i++) g.fillRect(at(i).x - 2, at(i).y - 2, 4, 4);
  g.fillStyle(paletteColour('c'), 1);
  for (let i = 0; i <= steps; i++) g.fillRect(at(i).x - 1, at(i).y - 1, 2, 2);
}

interface HazardDrawing {
  readonly def: HazardDef;
  /** The pot, the pan or the steam. */
  readonly main: Actor;
  /** The pot's shadow or the glow under the steam. */
  readonly under: Actor | null;
}

export class KitchenView implements MinigameView<KitchenState> {
  readonly worldWidth = KITCHEN_W;

  private readonly cat: Actor;
  private readonly cook: Actor;
  private readonly broom: Actor;
  private readonly fish: Actor;
  private readonly cans: Actor[] = [];
  private readonly kettles: { readonly id: string; readonly actor: Actor }[] = [];
  private readonly hazards: HazardDrawing[] = [];
  /** Chains, arcs and floor marks, behind everything that moves. */
  private readonly marks: Phaser.GameObjects.Graphics;
  /** Speed lines and the broom's handle, in front. */
  private readonly front: Phaser.GameObjects.Graphics;
  private prevX = 0;
  private prevY = 0;

  constructor(
    private readonly scene: MinigameScene<KitchenState>,
    private readonly attempt: Attempt<KitchenState>,
  ) {
    const state = attempt.state;
    scene.addMapLayer('kitchen', 0, DEPTH.far);
    scene.addMapLayer('kitchen', 1, DEPTH.middle);
    this.marks = scene.add.graphics().setDepth(DEPTH_MARKS);
    this.front = scene.add.graphics().setDepth(DEPTH_FRONT);

    for (const def of HAZARDS) {
      if (def.kind === 'broom') continue;
      if (def.kind === 'pot') {
        const under = scene.addActor('potShadow', 'small').place(def.x, def.y + 3, DEPTH_SHADOW);
        this.hazards.push({ def, main: scene.addActor('pot', 'still'), under });
      } else if (def.kind === 'pan') {
        this.hazards.push({ def, main: scene.addActor('pan', 'still'), under: null });
      } else {
        // A jet over a shelf comes out of a kettle; over the hob, out of the burner.
        if (def.y !== LEDGES.hob.y) {
          const actor = scene.addActor('kettle', 'still').place(def.x, def.y, DEPTH_PROP);
          this.kettles.push({ id: def.id, actor });
        }
        const under = scene.addActor('burnerGlow', 'glow').place(def.x, def.y + 3, DEPTH_SHADOW);
        this.hazards.push({ def, main: scene.addActor('steamJet', 'hiss'), under });
      }
    }

    this.fish = scene.addActor('fish', 'shine').place(FISH_X, FISH.y + FISH.h, DEPTH_PROP);
    for (const can of CANS) {
      this.cans.push(scene.addActor('can', 'shine').place(can.x, can.y, DEPTH_PROP + 1));
    }
    this.cook = scene.addActor('cook', 'idle').face(-1).place(COOK_X, FLOOR_Y, DEPTH_COOK);
    this.broom = scene.addActor('broomHead', 'still');
    this.cat = scene.addActor('cat', 'idle');
    this.capture(state);
    this.render(state, 1);
  }

  capture(state: KitchenState): void {
    this.prevX = catCentreX(state);
    this.prevY = state.cat.body.y + state.cat.body.h;
  }

  handle(events: readonly SimEvent[], state: KitchenState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      const found = cueFor(event);
      if (found === null) continue;
      const e = event as { x?: number; y?: number };
      const x = e.x ?? catCentreX(state);
      const y = e.y ?? state.cat.body.y + state.cat.body.h;
      for (const effect of found.effects) {
        if (effect === 'shake') this.scene.startShake(3, 160, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, x, y - 2);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  render(state: KitchenState, alpha: number): number {
    const failed = this.attempt.status === 'failed';
    // A hazard stands still between steps once the attempt is over.
    const a = this.attempt.status === 'running' ? alpha : 1;

    const x = lerpPx(this.prevX, catCentreX(state), alpha);
    const y = lerpPx(this.prevY, state.cat.body.y + state.cat.body.h, alpha);
    this.cat.play(catAnim(state, failed));
    this.cat.face(state.cat.facing);
    this.cat.place(x, y, DEPTH_CAT);
    // Shaded while nothing can hit it again: it has just been knocked about.
    if (state.invulnerable > 0) this.cat.sprite.setTint(paletteColour('9'));
    else this.cat.sprite.clearTint();

    this.cans.forEach((actor, index) => actor.setVisible(state.cans[index] !== true));
    this.fish.setVisible(state.phase !== 'cleared');

    const marks = this.marks.clear();
    const front = this.front.clear();
    for (const drawing of this.hazards) {
      const h = state.hazards.find((candidate) => candidate.id === drawing.def.id);
      if (h === undefined) continue;
      if (h.kind === 'pot') this.drawPot(drawing, h, a, marks, front);
      else if (h.kind === 'pan') this.drawPan(drawing, h, a, marks, front);
      else this.drawSteam(drawing, h);
    }
    for (const kettle of this.kettles) {
      const h = state.hazards.find((candidate) => candidate.id === kettle.id);
      kettle.actor.play(h?.phase === 'warn' || h?.phase === 'active' ? 'rattle' : 'still');
    }
    this.drawBroom(state, a, marks, front);
    return x;
  }

  private drawPot(
    { def, main, under }: HazardDrawing,
    h: Hazard,
    alpha: number,
    marks: Phaser.GameObjects.Graphics,
    front: Phaser.GameObjects.Graphics,
  ): void {
    const height = potHeight(h, alpha);
    // A pot about to fall rocks on its chain, faster as the moment comes.
    const rock =
      h.phase === 'warn'
        ? Math.floor(h.phaseStep / (phaseProgress(h) > 0.5 ? 3 : 6)) % 2 === 0
          ? -1
          : 1
        : 0;
    const top = chainTop(def);
    const bottom = def.y - height;
    main.play(h.phase === 'cooldown' ? 'shards' : 'still');
    main.place(def.x + rock, bottom, h.phase === 'active' ? DEPTH_HAZARD : DEPTH_PROP);
    const hook = def.y - POT_HANG - 21;
    if (hook > top) dotted(marks, { x: def.x, y: top }, { x: def.x, y: hook }, 4, '7');

    const size = potShadowSize(h);
    under?.setVisible(size !== null);
    if (size !== null) under?.show(size, 0);
    // While it falls, streaks fill the whole column it can hit.
    if (h.phase === 'active') {
      front.fillStyle(paletteColour('u'), 1);
      for (const [dx, from, length] of [
        [-11, 4, 14],
        [10, 10, 14],
        [-8, 26, 10],
        [7, 32, 10],
      ] as const) {
        front.fillRect(def.x + dx, def.y - POT_COLUMN_H + from, 1, length);
      }
    }
  }

  private drawPan(
    { def, main }: HazardDrawing,
    h: Hazard,
    alpha: number,
    marks: Phaser.GameObjects.Graphics,
    front: Phaser.GameObjects.Graphics,
  ): void {
    const offset = panOffset(h, alpha);
    const bottom = def.y - 2 - panRise(offset);
    const top = chainTop(def);
    main.place(def.x + offset, bottom, h.phase === 'active' ? DEPTH_HAZARD : DEPTH_PROP);
    dotted(marks, { x: def.x, y: top }, { x: def.x + offset, y: bottom - 30 }, 4, '7');

    // The arc it swings along: always there, lit while the pan is coming.
    const coming = h.phase === 'warn' || h.phase === 'active';
    for (let o = -PAN_REST; o <= PAN_REST; o += 8) {
      marks.fillStyle(paletteColour(coming ? 'v' : '7'), 1);
      const size = coming ? 2 : 1;
      marks.fillRect(def.x + o - 1, Math.round(def.y - 4 - panRise(o)), size, size);
    }
    // While it can hit, the air whistles across the whole box at the bottom of the arc.
    if (h.phase === 'active') {
      front.fillStyle(paletteColour('u'), 1);
      for (const [dx, dy, length] of [
        [-16, -22, 9],
        [6, -18, 10],
        [-15, -10, 7],
        [8, -6, 8],
      ] as const) {
        front.fillRect(def.x + dx, def.y + dy, length, 1);
      }
    }
  }

  private drawSteam({ def, main, under }: HazardDrawing, h: Hazard): void {
    const shown = h.phase !== 'idle';
    main.setVisible(shown);
    if (shown) {
      main.play(h.phase === 'warn' ? 'hiss' : h.phase === 'active' ? 'jet' : 'wisps');
      main.place(def.x, def.y, DEPTH_HAZARD);
    }
    under?.setVisible(h.phase === 'warn' || h.phase === 'active');
  }

  private drawBroom(
    state: KitchenState,
    alpha: number,
    marks: Phaser.GameObjects.Graphics,
    front: Phaser.GameObjects.Graphics,
  ): void {
    const h = state.hazards.find((candidate) => candidate.kind === 'broom');
    if (h === undefined) return;
    const reach = tuningOf(state).broomReach;
    const pose = cookPose(h);
    if (pose.anim === 'idle') this.cook.play('idle');
    else this.cook.show(pose.anim, pose.frame);
    const head = broomHeadAt(h, reach, alpha);
    this.broom.place(head.x, head.y, DEPTH_BROOM);
    handle(front, cookHands(pose), { x: head.x, y: head.y - 12 });

    // The reach of the broom, marked on the floor while it winds up and sweeps.
    if (h.phase === 'warn' || h.phase === 'active') {
      const left = COOK_X - reach;
      const lit = h.phase === 'active' || Math.floor(h.phaseStep / 5) % 2 === 0;
      marks.fillStyle(paletteColour(lit ? 'v' : 'f'), 1);
      for (let dx = left; dx < COOK_X - 6; dx += 10) marks.fillRect(dx, FLOOR_Y + 3, 6, 2);
      marks.fillRect(left, FLOOR_Y - 6, 2, 11);
    }
    // While it sweeps, dust flies over the whole length of the reach.
    if (h.phase === 'active') {
      front.fillStyle(paletteColour('9'), 1);
      const drift = Math.floor(h.phaseStep / 2) % 3;
      for (let dx = 4, i = 0; dx < reach - 6; dx += 12, i++) {
        front.fillRect(COOK_X - reach + dx - drift * 2, FLOOR_Y - 6 - ((i + drift) % 3) * 7, 5, 2);
      }
    }
  }

  destroy(): void {
    this.marks.destroy();
    this.front.destroy();
    for (const drawing of this.hazards) {
      drawing.main.destroy();
      drawing.under?.destroy();
    }
    for (const kettle of this.kettles) kettle.actor.destroy();
    for (const actor of this.cans) actor.destroy();
    this.fish.destroy();
    this.cook.destroy();
    this.broom.destroy();
    this.cat.destroy();
  }
}

export function createKitchenView(
  scene: MinigameScene<KitchenState>,
  attempt: Attempt<KitchenState>,
): KitchenView {
  return new KitchenView(scene, attempt);
}
