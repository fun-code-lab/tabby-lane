// The view of The Hoist (FR-21): draws `HoistState` and its events. The building site is one
// 480×976 picture (two tile layers); the cage, the planks, the buckets, the cans, the builder and
// the flag are sprites and the ropes, the shadows and the hoist gauge are drawn each frame. The
// camera follows the cat up the site (`shaftScroll` with no water). Nothing here changes the state.
//
// What the player has to read, wherever the cat is:
//  - where the cage is: it is drawn in its shaft with an arrow on its roof when it runs and a green
//    lamp when it stands, and the gauge at the right edge of the screen (the whole site, ground to
//    the top deck) shows the cage, which way it goes and how long it stays, and the cat;
//  - where it stops next: the lamp of that stop on the mast blinks amber (the one it stands at is
//    green), and the gauge rings that stop;
//  - what falls: a bucket's shadow grows on the deck under it and a warning sign stands over it for
//    the whole warning time; planks are always in sight and swing the same way.

import type Phaser from 'phaser';
import { SITE_HEIGHT, SITE_WIDTH, BUILDING_SITE_MAP_ID } from '../../art/tiles/building-site';
import { CAGE_FLOOR_ROW } from '../../art/sprites/building-site';
import { catFeetX, catFeetY } from '../../core/cat/controller';
import type { Attempt, AttemptStatus } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  BUCKET_SIZE,
  CAGE_W,
  CAGE_X,
  CANS,
  cageAt,
  deckY,
  GOAL,
  GROUND_Y,
  HOIST_FLOORS,
  layoutOf,
  MAST_X,
  pivotY,
  PLANK_W,
  SHAFT_X,
  TOP_FLOOR,
  type Bucket,
  type HoistEvent,
  type HoistState,
  type Plank,
} from '../../core/minigames/hoist';
import { shaftScroll } from '../camera';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { BASE_HEIGHT } from '../scaling';
import { cue, endedCue, type Cue } from './cue';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = HoistEvent['type'];

export const HOIST_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  grabbed: cue('grab', 'dust'),
  letGo: cue('slip'),
  hoistArrived: cue('clank', 'dust'),
  hoistDeparted: cue('winch'),
  boarded: cue('thud', 'dust'),
  alighted: cue('land'),
  bucketShadow: cue('whistle', 'exclaim'),
  bucketFall: cue('whoosh'),
  bucketLanded: cue('clang', 'dust', 'shake'),
  hit: cue('bonk', 'puff', 'shake'),
  setback: cue('setback'),
  timeLost: cue('setback'),
  canCollected: cue('can', 'sparkle'),
  topReached: cue('goalChime', 'sparkle'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(HOIST_CUES, event.type) ? HOIST_CUES[event.type as CuedType] : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

export interface CatLook {
  readonly sheet: 'cat' | 'cat-climb';
  readonly anim: string;
  /** The frame to hold, or `null` to let the animation play. */
  readonly frame: number | null;
}

/** The cat: climbing (moving or holding on), knocked back, cheering, or as it walks. */
export function catLook(s: HoistState, status: AttemptStatus): CatLook {
  const cat = (anim: string): CatLook => ({ sheet: 'cat', anim, frame: null });
  if (status === 'cleared' || s.phase === 'cleared') return cat('cheer');
  if (status === 'failed') return cat('fail');
  if (s.stun > 0) return cat('fail');
  if (s.cat.anim === 'climb') {
    // Holding still on the ladder: the paws stay where they are.
    return { sheet: 'cat-climb', anim: 'climb', frame: s.cat.body.vy === 0 ? 1 : null };
  }
  return cat(s.cat.anim);
}

/** Steps per half of a blink: 10 on and 10 off is 3 Hz, the most NFR-7 allows. */
export const BLINK_STEPS = 10;
/** While nothing can hit it again the cat is drawn fainter, blinking. */
export const catAlpha = (s: HoistState): number =>
  s.invulnerable > 0 && s.stun === 0 && Math.floor(s.steps / BLINK_STEPS) % 2 === 0 ? 0.5 : 1;

export interface NextStop {
  /** The floor the cage stops at next (the one it stands at, if it has just arrived and not left). */
  readonly floor: number;
  /** Whether it is standing still now. */
  readonly stopped: boolean;
  readonly dir: 'up' | 'down' | 'none';
  /** Steps until it leaves, while it stands; steps until it arrives, while it runs. */
  readonly steps: number;
  /** Share (0..1) of the stop that is left, while it stands. */
  readonly stayLeft: number;
}

/**
 * Where the cage is going: while it runs, the floor it is heading to; while it stands, the floor
 * it is at (`stopped`) and, once it leaves, which way. Always from the schedule only.
 */
export function nextStop(s: HoistState): NextStop {
  const at = s.hoist;
  if (at.motion === 'stopped') {
    const left = at.phaseLength - at.phaseStep;
    const after = cageAt(s.schedule, s.steps + left);
    return {
      floor: at.floor,
      stopped: true,
      dir: after.motion === 'stopped' ? 'none' : after.motion,
      steps: left,
      stayLeft: left / at.phaseLength,
    };
  }
  return {
    floor: at.floor,
    stopped: false,
    dir: at.motion,
    steps: at.phaseLength - at.phaseStep,
    stayLeft: 0,
  };
}

export type LampLook = 'off' | 'next' | 'here';

/**
 * The lamp of each stop: green where the cage stands, amber and blinking where it is heading (the
 * stop after the one it stands at, while it stands), dark elsewhere.
 */
export function lampLooks(s: HoistState): LampLook[] {
  const now = nextStop(s);
  const target = now.stopped ? cageAt(s.schedule, s.steps + now.steps).floor : now.floor;
  return HOIST_FLOORS.map((floor) => {
    if (now.stopped && floor === now.floor) return 'here';
    return floor === target ? 'next' : 'off';
  });
}

export type CageLook = 'stopped' | 'up' | 'down';
export const cageLook = (s: HoistState): CageLook => s.hoist.motion;

/** The part of the warning that has passed, 0..1: the shadow grows with it. */
export function shadowGrowth(b: Bucket): number {
  if (b.phase !== 'shadow' || b.phaseLength <= 0) return 0;
  return Math.min(1, b.phaseStep / b.phaseLength);
}

/** Half-width of a bucket's shadow: from a speck to a bit wider than the bucket. */
export const SHADOW_MIN = 3;
export const SHADOW_MAX = 10;
export const shadowHalfWidth = (b: Bucket): number =>
  SHADOW_MIN + Math.round((SHADOW_MAX - SHADOW_MIN) * shadowGrowth(b));

/** The two ropes of a plank: their top (on the deck above) and bottom (on the plank) x and ys. */
export interface Rope {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** How far from the plank's pivot (its centre when it hangs still) each rope is fixed. */
export const ROPE_SPREAD = 12;

export function ropesOf(plank: Plank, pivotX: number, floor: number): [Rope, Rope] {
  const dx = Math.round(plank.x + PLANK_W / 2 - pivotX);
  const y0 = pivotY(floor);
  const make = (offset: number): Rope => ({
    x0: pivotX + offset,
    y0,
    x1: pivotX + offset + dx,
    y1: Math.round(plank.y),
  });
  return [make(-ROPE_SPREAD), make(ROPE_SPREAD)];
}

// The gauge: the whole site squeezed into a strip at the right edge of the screen.
export const GAUGE = { x: 1, top: 52, floorH: 14, w: 14 } as const;
/** The y on the screen of the line of floor `floor` (fractions allowed). */
export const gaugeY = (floor: number): number => GAUGE.top + (TOP_FLOOR - floor) * GAUGE.floorH + 4;

/** The scroll of the camera for `state`. */
export const scrollFor = (s: HoistState, current: number): number =>
  shaftScroll(current, catFeetY(s.cat), Number.NEGATIVE_INFINITY, BASE_HEIGHT, SITE_HEIGHT);

// ---------------------------------------------------------------------------------------------

const TELEPORT = 24;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

const DEPTH_CAGE = DEPTH.floor + 10;
const DEPTH_SHADOW = DEPTH.floor + 20;
const DEPTH_LAMP = DEPTH.floor + 30;
const DEPTH_BUILDER = DEPTH.floor + 40;
const DEPTH_CAN = DEPTH.floor + 50;
const DEPTH_CAT = 100;
const DEPTH_BUCKET = 200;
const DEPTH_ROPE = 205;
const DEPTH_PLANK = 210;
const DEPTH_SIGN = 220;
const DEPTH_HUD = DEPTH.overlay;
const CAGE_CABLE_X = CAGE_X + CAGE_W / 2;

interface Prev {
  readonly cat: { readonly x: number; readonly y: number };
  readonly cageY: number;
}

export class HoistView implements MinigameView<HoistState> {
  readonly worldWidth = SITE_WIDTH;
  readonly worldHeight = SITE_HEIGHT;

  private readonly cat: Actor;
  private readonly climbCat: Actor;
  private readonly cage: Actor;
  private readonly builder: Actor;
  private readonly flag: Actor;
  private readonly lamps: Actor[] = [];
  private readonly cans: Actor[] = [];
  private readonly planks: Actor[] = [];
  private readonly buckets: Actor[] = [];
  private readonly signs: Actor[] = [];
  private readonly images: Phaser.GameObjects.Image[];
  private readonly ropes: Phaser.GameObjects.Graphics;
  private readonly shadows: Phaser.GameObjects.Graphics;
  private readonly hud: Phaser.GameObjects.Graphics;
  private prev: Prev;

  constructor(
    private readonly scene: MinigameScene<HoistState>,
    private readonly attempt: Attempt<HoistState>,
  ) {
    const state = attempt.state;
    this.images = [
      scene.addMapLayer(BUILDING_SITE_MAP_ID, 0, DEPTH.far),
      scene.addMapLayer(BUILDING_SITE_MAP_ID, 1, DEPTH.middle),
    ];
    this.cage = scene.addActor('hoistCage', 'stopped');
    for (const floor of HOIST_FLOORS) {
      this.lamps.push(
        scene.addActor('hoistLamp', 'off').place(MAST_X + 10, deckY(floor) - 3, DEPTH_LAMP),
      );
    }
    CANS.forEach((can) => {
      this.cans.push(scene.addActor('can', 'shine').place(can.x, can.y, DEPTH_CAN));
    });
    this.flag = scene.addActor('siteFlag', 'wave').place(GOAL.x + 8, deckY(TOP_FLOOR), DEPTH_CAN);
    this.builder = scene.addActor('builder', 'idle').face(-1).place(290, GROUND_Y, DEPTH_BUILDER);
    this.shadows = scene.add.graphics().setDepth(DEPTH_SHADOW);
    this.ropes = scene.add.graphics().setDepth(DEPTH_ROPE);
    const layout = layoutOf(state);
    layout.buckets.forEach(() => {
      this.buckets.push(scene.addActor('siteBucket', 'fall').setVisible(false));
      this.signs.push(scene.addActor('bucketWarn', 'blink').setVisible(false));
    });
    layout.planks.forEach(() => {
      this.planks.push(scene.addActor('swingPlank', 'swing'));
    });
    this.cat = scene.addActor('cat', 'idle');
    this.climbCat = scene.addActor('cat-climb', 'climb').setVisible(false);
    this.hud = scene.add
      .graphics()
      .setDepth(DEPTH_HUD - 1)
      .setScrollFactor(0);

    this.prev = this.snapshot(state);
    this.render(state, 1);
  }

  private snapshot(state: HoistState): Prev {
    return {
      cat: { x: catFeetX(state.cat), y: catFeetY(state.cat) },
      cageY: state.cage.y,
    };
  }

  capture(state: HoistState): void {
    this.prev = this.snapshot(state);
  }

  handle(events: readonly SimEvent[], state: HoistState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      const found = cueFor(event);
      if (found === null) continue;
      const at = burstAt(event, state);
      for (const effect of found.effects) {
        if (effect === 'shake') {
          this.scene.startShake(event.type === 'bucketLanded' ? 1 : 3, 160, nowMs);
        } else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  scrollY(state: HoistState, current: number): number {
    return scrollFor(state, current);
  }

  render(state: HoistState, alpha: number): number {
    const { status } = this.attempt;
    const a = status === 'running' ? alpha : 1;
    this.drawCage(state, a);
    this.drawLamps(state);
    this.drawHazards(state);
    this.drawCans(state);
    this.drawCat(state, status, a);
    this.drawBuilder(state, status);
    this.drawGauge(state);
    return SITE_WIDTH / 2;
  }

  private drawCage(state: HoistState, alpha: number): void {
    const y = lerpPx(this.prev.cageY, state.cage.y, alpha);
    this.cage.place(CAGE_X, y, DEPTH_CAGE).play(cageLook(state));
    // The cable from the top of the site to the roof of the cage.
    const roof = Math.round(y) - (CAGE_FLOOR_ROW - 1);
    const g = this.ropes.clear();
    g.fillStyle(paletteColour('1'), 1).fillRect(CAGE_CABLE_X - 1, 0, 3, Math.max(0, roof));
    g.fillStyle(paletteColour('8'), 1).fillRect(CAGE_CABLE_X, 0, 1, Math.max(0, roof));
  }

  private drawLamps(state: HoistState): void {
    const looks = lampLooks(state);
    this.lamps.forEach((lamp, i) => {
      lamp.play(looks[i] ?? 'off');
    });
  }

  private drawHazards(state: HoistState): void {
    const layout = layoutOf(state);
    const ropes = this.ropes;
    const shadow = this.shadows.clear();
    state.planks.forEach((plank, i) => {
      const def = layout.planks[i];
      const actor = this.planks[i];
      if (def === undefined || actor === undefined) return;
      actor.place(plank.x, plank.y, DEPTH_PLANK);
      for (const rope of ropesOf(plank, def.x, def.floor)) {
        drawRope(ropes, rope);
      }
    });
    state.buckets.forEach((bucket, i) => {
      const def = layout.buckets[i];
      const body = this.buckets[i];
      const sign = this.signs[i];
      if (def === undefined || body === undefined || sign === undefined) return;
      const floorY = deckY(def.floor);
      const warning = bucket.phase === 'shadow';
      sign.setVisible(warning);
      if (warning) {
        sign.place(def.x, floorY - 26, DEPTH_SIGN);
        const half = shadowHalfWidth(bucket);
        shadow.fillStyle(paletteColour('e'), 0.75).fillEllipse(def.x, floorY, half * 2, 5);
        shadow.lineStyle(1, paletteColour('u'), 1).strokeEllipse(def.x, floorY, half * 2 + 2, 7);
      }
      const shown = bucket.phase === 'falling' || bucket.phase === 'lying';
      body.setVisible(shown);
      if (shown) {
        body.place(def.x - BUCKET_SIZE / 2, bucket.y, DEPTH_BUCKET);
        body.play(bucket.phase === 'falling' ? 'fall' : 'lie');
      }
    });
  }

  private drawCans(state: HoistState): void {
    this.cans.forEach((can, i) => {
      can.setVisible(state.cans[i] !== true);
    });
  }

  private drawCat(state: HoistState, status: AttemptStatus, alpha: number): void {
    const look = catLook(state, status);
    const [shown, hidden] =
      look.sheet === 'cat' ? [this.cat, this.climbCat] : [this.climbCat, this.cat];
    hidden.setVisible(false);
    shown.setVisible(true).face(state.cat.facing);
    shown.place(
      lerpPx(this.prev.cat.x, catFeetX(state.cat), alpha),
      lerpPx(this.prev.cat.y, catFeetY(state.cat), alpha),
      DEPTH_CAT,
    );
    shown.sprite.setAlpha(catAlpha(state));
    if (look.frame === null) shown.play(look.anim);
    else shown.show(look.anim, look.frame);
  }

  /** The builder at the foot of the site: he watches, looks up once the cat is climbing, cheers. */
  private drawBuilder(state: HoistState, status: AttemptStatus): void {
    const cleared = status === 'cleared' || state.phase === 'cleared';
    const climbing = catFeetY(state.cat) < GROUND_Y - 8;
    this.builder.play(cleared ? 'cheer' : climbing ? 'look' : 'idle');
  }

  /**
   * The gauge, screen-fixed at the right edge: a rail for the whole site with a notch for every stop,
   * the cage on it with the way it goes, the stop it comes to next ringed and blinking, the time it
   * stays at a floor running out beside it, and the cat as a white dot.
   */
  private drawGauge(state: HoistState): void {
    const g = this.hud.clear();
    const { x, w, floorH } = GAUGE;
    const railX = x + 8;
    const bottom = gaugeY(0);
    const top = gaugeY(TOP_FLOOR);
    g.fillStyle(paletteColour('1'), 0.75).fillRect(x - 1, top - 10, w + 2, bottom - top + 20);
    g.fillStyle(paletteColour('p'), 1).fillRect(railX - 1, top, 3, bottom - top);
    // The ground, the stops and the top deck.
    g.fillStyle(paletteColour('u'), 1).fillRect(x, bottom, w, 1);
    g.fillRect(x, top, w, 1);
    for (const floor of HOIST_FLOORS) {
      g.fillStyle(paletteColour('f'), 1).fillRect(x + 4, gaugeY(floor), 8, 2);
    }
    const now = nextStop(state);
    const target = now.stopped ? cageAt(state.schedule, state.steps + now.steps).floor : now.floor;
    // The stop it comes to next: a ring around its notch, blinking while it is not yet there.
    if (Math.floor(state.steps / BLINK_STEPS) % 2 === 0) {
      g.lineStyle(1, paletteColour('v'), 1).strokeRect(x + 2, gaugeY(target) - 3, 12, 8);
    }
    // The cage: a box on the rail at its height, with an arrow for the way it goes.
    const cageFloors = (GROUND_Y - state.cage.y) / (GROUND_Y - deckY(1));
    const cy = Math.round(bottom - cageFloors * floorH);
    g.fillStyle(paletteColour('1'), 1).fillRect(x + 3, cy - 4, 10, 8);
    g.fillStyle(paletteColour(now.stopped ? 'j' : 'f'), 1).fillRect(x + 4, cy - 3, 8, 6);
    if (!now.stopped) {
      g.fillStyle(paletteColour('1'), 1);
      if (now.dir === 'up') g.fillTriangle(x + 8, cy - 2, x + 5, cy + 1, x + 11, cy + 1);
      else g.fillTriangle(x + 8, cy + 2, x + 5, cy - 1, x + 11, cy - 1);
    } else {
      // The time left at this stop, as a bar under the box.
      g.fillStyle(paletteColour('u'), 1).fillRect(
        x + 3,
        cy + 5,
        Math.max(1, Math.round(10 * now.stayLeft)),
        2,
      );
    }
    // The cat: a white dot with an ink border, on the left of the rail.
    const climbed = (GROUND_Y - catFeetY(state.cat)) / (GROUND_Y - deckY(TOP_FLOOR));
    const dy = Math.round(bottom - Math.min(1, Math.max(0, climbed)) * (bottom - top));
    g.fillStyle(paletteColour('1'), 1).fillRect(x - 1, dy - 3, 6, 6);
    g.fillStyle(paletteColour('u'), 1).fillRect(x, dy - 2, 4, 4);
  }

  destroy(): void {
    this.ropes.destroy();
    this.shadows.destroy();
    this.hud.destroy();
    for (const image of this.images) image.destroy();
    for (const actor of [
      this.cat,
      this.climbCat,
      this.cage,
      this.builder,
      this.flag,
      ...this.lamps,
      ...this.cans,
      ...this.planks,
      ...this.buckets,
      ...this.signs,
    ]) {
      actor.destroy();
    }
  }
}

/** A rope as a line of single pixels, so that it stays crisp. */
function drawRope(g: Phaser.GameObjects.Graphics, rope: Rope): void {
  const n = Math.max(1, rope.y1 - rope.y0);
  g.fillStyle(paletteColour('6'), 1);
  for (let i = 0; i <= n; i++) {
    g.fillRect(rope.x0 + Math.round(((rope.x1 - rope.x0) * i) / n), rope.y0 + i, 1, 1);
  }
  g.fillStyle(paletteColour('1'), 1).fillRect(rope.x0 - 1, rope.y0, 3, 2);
}

/** Where an event's effect starts: at the thing it happened to, or at the cat. */
function burstAt(event: SimEvent, state: HoistState): { x: number; y: number } {
  const e = event as Partial<{ x: number; y: number }>;
  if (event.type === 'bucketShadow') return { x: e.x ?? 0, y: (e.y ?? 0) - 24 };
  if (event.type === 'canCollected') return { x: e.x ?? 0, y: (e.y ?? 0) - 4 };
  if (event.type === 'hoistArrived' || event.type === 'hoistDeparted') {
    return { x: e.x ?? SHAFT_X, y: (e.y ?? 0) - 2 };
  }
  if (e.x !== undefined && e.y !== undefined) return { x: e.x, y: e.y - 2 };
  return { x: catFeetX(state.cat), y: catFeetY(state.cat) - 2 };
}

export function createHoistView(
  scene: MinigameScene<HoistState>,
  attempt: Attempt<HoistState>,
): HoistView {
  return new HoistView(scene, attempt);
}
