// The view of Kitten Daycare (FR-12): draws `KittensState` and its events. The courtyard is two tile
// layers; the cat, the kittens, the basket and the props are sprites. What the player has to act on
// is drawn from the state: a warning triangle with an arrow over every kitten walking into a hazard
// (red and quicker when it is close), the hazard's floor marks lighting up, an arrow over the basket
// while a kitten is in the cat's mouth, and one tag per kitten that may still be lost. Nothing here
// changes the state.

import type Phaser from 'phaser';
import { LOST_AWAY_STEPS, type HazardId } from '../../core/balance/kittens';
import type { Attempt, AttemptStatus } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  BASKET_X,
  CANS,
  COURTYARD_W,
  FLOOR_Y,
  HAZARD_ZONES,
  tuningOf,
} from '../../core/minigames/kittens';
import type { Kitten, KittensState } from '../../core/minigames/kittens';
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
  | 'kittenCurious'
  | 'kittenSniff'
  | 'kittenHopOut'
  | 'kittenReturned'
  | 'kittenLost'
  | 'kittenPicked'
  | 'kittenPutDown'
  | 'kittenRescued'
  | 'setback'
  | 'canCollected';

export const KITTENS_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  kittenCurious: cue('mew', 'exclaim'),
  kittenSniff: cue('sniff'),
  kittenHopOut: cue('hop', 'dust'),
  kittenReturned: cue('home', 'sparkle'),
  kittenLost: cue('yowl', 'puff', 'shake'),
  kittenPicked: cue('pickup'),
  kittenPutDown: cue('putdown', 'dust'),
  kittenRescued: cue('purr', 'sparkle'),
  setback: cue('setback'),
  canCollected: cue('can', 'sparkle'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(KITTENS_CUES, event.type) ? KITTENS_CUES[event.type as CuedType] : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

/** A kitten's sheet: three coats, so the fourth kitten of Challenge wears the first one again. */
export const kittenSheet = (id: number): string =>
  ['kitten-tabby', 'kitten-ash', 'kitten-patch'][id % 3] ?? 'kitten-tabby';

/** A kitten this many steps (2 s) from the hazard it is heading for is shown as urgent. */
export const URGENT_STEPS = 120;

export interface KittenAlert {
  readonly hazard: HazardId;
  readonly urgent: boolean;
  /** Which way the danger lies. */
  readonly direction: 1 | -1;
}

/** The warning over a kitten: only while it walks a way that leads into a hazard. */
export function alertFor(k: Kitten, speed: number): KittenAlert | null {
  if (k.mode !== 'wander' || k.threat === null) return null;
  const zone = HAZARD_ZONES[k.threat];
  const direction = k.x < zone.x ? 1 : -1;
  const distance = direction === 1 ? zone.x - k.x : k.x - (zone.x + zone.w);
  return { hazard: k.threat, urgent: distance <= speed * URGENT_STEPS, direction };
}

/** The cat's sheet and animation: carrying only changes how it stands and walks. */
export function catLook(
  state: KittensState,
  status: AttemptStatus,
): { sheet: 'cat' | 'cat-carry'; anim: string } {
  if (status === 'cleared') return { sheet: 'cat', anim: 'cheer' };
  if (status === 'failed') return { sheet: 'cat', anim: 'fail' };
  const { anim } = state.cat;
  const carry = state.carrying !== null && (anim === 'idle' || anim === 'walk');
  return { sheet: carry ? 'cat-carry' : 'cat', anim };
}

/** How far the kitten hanging from the mouth moves with the cat's head, by animation. */
const CARRY_DY: Readonly<Record<string, number>> = {
  jumpUp: -3,
  fall: -2,
  land: 1,
  crouch: 2,
  sneak: 2,
};

/** Where the carried kitten's sprite goes, from the cat's feet: its scruff is at the muzzle. */
export function carriedAt(
  catX: number,
  catY: number,
  facing: 1 | -1,
  anim: string,
): { x: number; y: number } {
  return { x: catX + facing * 13, y: catY + (CARRY_DY[anim] ?? -2) };
}

/** The last second in the basket: the kitten bounces, about to leap out. */
export const LEAP_WARNING_STEPS = 60;
const BASKET_SLOTS = [-8, 7, 0, -3] as const;

/** Where a rescued kitten sits in the basket. */
export function basketSpot(k: Kitten): { x: number; y: number } {
  const bounce = k.timer <= LEAP_WARNING_STEPS && Math.floor(k.timer / 6) % 2 === 0 ? 3 : 0;
  return { x: BASKET_X + (BASKET_SLOTS[k.id] ?? 0), y: FLOOR_Y - 6 - bounce };
}

/** The lit window the splashed kitten bounds up to: a neighbour's. */
export const NEIGHBOUR_WINDOW = { x: 128, y: 120 } as const;
const FLEE_STEPS = 48;

/**
 * Where a lost kitten is while it runs off, `elapsed` steps after it reached the hazard, or `null`
 * once it is gone: down the cellar stairs, out along the street, or (out of the puddle) up to a
 * neighbour's window.
 */
export function fleeAt(
  hazard: HazardId,
  fromX: number,
  elapsed: number,
): { x: number; y: number; facing: 1 | -1 } | null {
  // Comic bounds: a parabola every 16 steps.
  const t = (elapsed % 16) / 16;
  const hop = 40 * t * (1 - t);
  if (hazard === 'gate') {
    const x = fromX + elapsed * 0.8;
    return x > COURTYARD_W + 8 ? null : { x, y: FLOOR_Y - hop, facing: 1 };
  }
  if (elapsed >= FLEE_STEPS) return null;
  if (hazard === 'edge') {
    return {
      x: Math.max(8, fromX - elapsed * 0.4),
      y: FLOOR_Y + Math.max(0, elapsed - 8) * 0.55 - (elapsed < 16 ? hop : 0),
      facing: -1,
    };
  }
  const p = elapsed / FLEE_STEPS;
  return {
    x: fromX + (NEIGHBOUR_WINDOW.x - fromX) * p,
    y: FLOOR_Y + (NEIGHBOUR_WINDOW.y - FLOOR_Y) * p - 160 * p * (1 - p),
    facing: NEIGHBOUR_WINDOW.x >= fromX ? 1 : -1,
  };
}

/** One tag per kitten that can still be lost before the attempt fails; `true` once used up. */
export function lossTags(lostAllowed: number, lost: number): boolean[] {
  return Array.from({ length: lostAllowed + 1 }, (_, i) => i < lost);
}

// ---------------------------------------------------------------------------------------------

const TELEPORT = 12;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

const DEPTH_MARKS = DEPTH.floor;
const DEPTH_PROP = 100;
const DEPTH_BASKET_KITTEN = 110;
const DEPTH_BASKET_FRONT = 120;
const DEPTH_CAN = 130;
const DEPTH_KITTEN = 200;
const DEPTH_CAT = 300;
const DEPTH_CARRIED = 310;
const DEPTH_ALERT = 400;

const TAG_Y = 164;
const TAG_GAP = 20;

/** The things kittens sniff at: the sheet and where it stands (near the rules' spots). */
const PROPS = [
  ['flowerPot', 52],
  ['flowerBed', 180],
  ['yarn', 320],
  ['wateringCan', 390],
] as const;

export class KittensView implements MinigameView<KittensState> {
  readonly worldWidth = COURTYARD_W;

  private readonly cat: Actor;
  private readonly carryCat: Actor;
  private readonly kittens: Actor[] = [];
  private readonly alerts: { readonly sign: Actor; readonly arrow: Actor }[] = [];
  private readonly tags: Actor[] = [];
  private readonly cans: Actor[] = [];
  private readonly scenery: Actor[] = [];
  private readonly dropHere: Actor;
  /** The hazards' floor marks and the plate behind the tags. */
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly plate: Phaser.GameObjects.Graphics;
  private prev: { x: number; y: number }[] = [];
  private prevCat = { x: 0, y: 0 };

  constructor(
    private readonly scene: MinigameScene<KittensState>,
    private readonly attempt: Attempt<KittensState>,
  ) {
    const state = attempt.state;
    const tuning = tuningOf(state);
    scene.addMapLayer('courtyard', 0, DEPTH.far);
    scene.addMapLayer('courtyard', 1, DEPTH.middle);
    this.marks = scene.add.graphics().setDepth(DEPTH_MARKS);
    this.plate = scene.add.graphics().setDepth(DEPTH_PROP - 1);

    for (const [sheet, x] of PROPS) {
      this.scenery.push(scene.addActor(sheet, 'still').place(x, FLOOR_Y, DEPTH_PROP));
    }
    if (tuning.hazards.includes('puddle')) {
      const { x, w } = HAZARD_ZONES.puddle;
      const water = scene.addActor('puddle', 'ripple').place(x + w / 2, FLOOR_Y + 3, DEPTH_PROP);
      this.scenery.push(water);
    }
    this.scenery.push(
      scene.addActor('basket', 'back').place(BASKET_X, FLOOR_Y, DEPTH_PROP),
      scene.addActor('basket', 'front').place(BASKET_X, FLOOR_Y, DEPTH_BASKET_FRONT),
    );
    for (const can of CANS) {
      this.cans.push(scene.addActor('can', 'shine').place(can.x, can.y, DEPTH_CAN));
    }

    const tags = lossTags(tuning.lostAllowed, 0).length;
    const left = COURTYARD_W / 2 - ((tags - 1) * TAG_GAP) / 2;
    const width = tags * TAG_GAP + 4;
    this.plate.fillStyle(paletteColour('0'), 1);
    this.plate.fillRect(COURTYARD_W / 2 - width / 2, TAG_Y - 19, width, 22);
    this.plate.fillStyle(paletteColour('n'), 1);
    this.plate.fillRect(COURTYARD_W / 2 - width / 2 + 1, TAG_Y - 18, width - 2, 20);
    for (let i = 0; i < tags; i++) {
      this.tags.push(
        scene.addActor('kittenTag', 'safe').place(left + i * TAG_GAP, TAG_Y, DEPTH_PROP),
      );
    }

    for (const k of state.kittens) {
      this.kittens.push(scene.addActor(kittenSheet(k.id), 'idle'));
      this.alerts.push({
        sign: scene.addActor('alert', 'warn').setVisible(false),
        arrow: scene.addActor('chevron', 'right').setVisible(false),
      });
    }
    this.dropHere = scene.addActor('chevron', 'down').setVisible(false);
    this.cat = scene.addActor('cat', 'idle');
    this.carryCat = scene.addActor('cat-carry', 'idle').setVisible(false);
    this.capture(state);
    this.render(state, 1);
  }

  capture(state: KittensState): void {
    this.prev = state.kittens.map(({ x, y }) => ({ x, y }));
    this.prevCat = feet(state);
  }

  handle(events: readonly SimEvent[], state: KittensState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      const found = cueFor(event);
      if (found === null) continue;
      const e = event as { x?: number; y?: number };
      const x = e.x ?? feet(state).x;
      const y = e.y ?? feet(state).y;
      for (const effect of found.effects) {
        if (effect === 'shake') this.scene.startShake(3, 160, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, x, effect === 'exclaim' ? y - 18 : y - 2);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  render(state: KittensState, alpha: number): number {
    const { status } = this.attempt;
    const a = status === 'running' ? alpha : 1;
    const tuning = tuningOf(state);

    const now = feet(state);
    const x = lerpPx(this.prevCat.x, now.x, a);
    const y = lerpPx(this.prevCat.y, now.y, a);
    const look = catLook(state, status);
    const [shown, hidden] =
      look.sheet === 'cat' ? [this.cat, this.carryCat] : [this.carryCat, this.cat];
    hidden.setVisible(false);
    shown.setVisible(true).face(state.cat.facing).place(x, y, DEPTH_CAT);
    shown.play(look.anim);

    this.cans.forEach((actor, index) => actor.setVisible(state.cans[index] !== true));
    lossTags(tuning.lostAllowed, state.lost).forEach((gone, i) => {
      this.tags[i]?.play(gone ? 'lost' : 'safe');
    });

    const threatened = new Set<HazardId>();
    state.kittens.forEach((k, i) => {
      this.drawKitten(state, k, i, a, x, y);
      const alerted = status === 'running' ? alertFor(k, tuning.kittenSpeed) : null;
      const pair = this.alerts[i];
      pair?.sign.setVisible(alerted !== null);
      pair?.arrow.setVisible(alerted !== null);
      if (alerted === null || pair === undefined) return;
      threatened.add(alerted.hazard);
      const at = this.kittens[i]?.sprite;
      if (at === undefined) return;
      pair.sign.play(alerted.urgent ? 'urgent' : 'warn');
      pair.sign.place(at.x, at.y - 17, DEPTH_ALERT + i);
      pair.arrow
        .face(alerted.direction)
        .place(at.x + alerted.direction * 12, at.y - 21, DEPTH_ALERT);
    });

    this.dropHere.setVisible(state.carrying !== null && status === 'running');
    this.dropHere.place(
      BASKET_X,
      FLOOR_Y - 34 - (Math.floor(state.steps / 15) % 2) * 2,
      DEPTH_ALERT,
    );
    this.drawMarks(tuning.hazards, threatened, state.steps);
    return x;
  }

  private drawKitten(
    state: KittensState,
    k: Kitten,
    index: number,
    alpha: number,
    catX: number,
    catY: number,
  ): void {
    const actor = this.kittens[index];
    if (actor === undefined) return;
    actor.setVisible(true);
    switch (k.mode) {
      case 'carried': {
        const at = carriedAt(catX, catY, state.cat.facing, state.cat.anim);
        actor.play('carried');
        actor.face(state.cat.facing).place(at.x, at.y, DEPTH_CARRIED);
        return;
      }
      case 'basket': {
        const at = basketSpot(k);
        actor.play('idle');
        actor.face(k.id % 2 === 0 ? 1 : -1).place(at.x, at.y, DEPTH_BASKET_KITTEN + k.id);
        return;
      }
      case 'lost': {
        const at = fleeAt(k.lostTo ?? 'gate', k.x, LOST_AWAY_STEPS - k.timer);
        if (at === null) {
          actor.setVisible(false);
          return;
        }
        actor.play('lost');
        actor.face(at.facing).place(at.x, at.y, DEPTH_KITTEN);
        return;
      }
      case 'wander':
      case 'sniff': {
        const prev = this.prev[index] ?? k;
        actor.play(k.mode === 'wander' ? 'walk' : 'sniff');
        actor
          .face(k.facing)
          .place(lerpPx(prev.x, k.x, alpha), lerpPx(prev.y, k.y, alpha), DEPTH_KITTEN + index);
      }
    }
  }

  /** Every hazard's edge is marked on the floor; the marks blink while a kitten is on its way. */
  private drawMarks(
    hazards: readonly HazardId[],
    threatened: ReadonlySet<HazardId>,
    steps: number,
  ): void {
    const g = this.marks.clear();
    for (const id of hazards) {
      const { x, w } = HAZARD_ZONES[id];
      const danger = threatened.has(id);
      const bright = danger && Math.floor(steps / 8) % 2 === 0;
      g.fillStyle(paletteColour(bright ? 'u' : danger ? 'v' : 'f'), 1);
      for (let dx = 0; dx < w; dx += 8) g.fillRect(x + dx + 1, FLOOR_Y + 5, 5, 2);
      if (!danger) continue;
      // Posts at the sides a kitten can walk in from.
      if (x > 0) g.fillRect(x, FLOOR_Y - 6, 2, 11);
      if (x + w < COURTYARD_W) g.fillRect(x + w - 2, FLOOR_Y - 6, 2, 11);
    }
  }

  destroy(): void {
    this.marks.destroy();
    this.plate.destroy();
    for (const pair of this.alerts) {
      pair.sign.destroy();
      pair.arrow.destroy();
    }
    for (const actor of [...this.kittens, ...this.tags, ...this.cans, ...this.scenery]) {
      actor.destroy();
    }
    this.dropHere.destroy();
    this.cat.destroy();
    this.carryCat.destroy();
  }
}

/** The cat's feet: the centre of the bottom edge of its hitbox. */
function feet(state: KittensState): { x: number; y: number } {
  const { x, y, w, h } = state.cat.body;
  return { x: x + w / 2, y: y + h };
}

export function createKittensView(
  scene: MinigameScene<KittensState>,
  attempt: Attempt<KittensState>,
): KittensView {
  return new KittensView(scene, attempt);
}
