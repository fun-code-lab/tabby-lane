// The view of Trolley Dash (FR-20): draws `CartRunState` and its events. The car park is two tile
// layers (480×270) laid side by side along the ramp, the back one scrolled slower (parallax); the
// trolley, the cat in it, the cones, kerbs, barriers, puddles, cars and cans are sprites. Nothing
// here changes the state.
//
// What the player has to read at speed, on a phone:
//  - things to hop are small and low and bright: a red-and-white cone, a yellow-and-black kerb; a
//    puddle is a flat pale ellipse and only slows the trolley down; a barrier is a tall pole from
//    the ceiling with a plate and a lamp over a gap: it is ducked (`art/sprites/car-park.ts`);
//  - a car is dark and parked in its bay until its lights come on: its white reverse lamps blink and
//    a warning triangle blinks over it for the whole warning time, and the lane where it will stand
//    is hatched in red. A car too far down the ramp to be on the screen is shown by the same
//    triangle at the right edge;
//  - how much is left of the three wobbles: three marks at the top, each a teal wheel until the
//    trolley wobbles, then a red cross; and under them the speed within its band, with a tick at the
//    speed it rolls at without input.

import type Phaser from 'phaser';
import { CAR_PARK_MAP_ID, CAR_PARK_GROUND_Y, CEILING_Y } from '../../art/tiles/car-park';
import { CAR_SHEETS } from '../../art/sprites/car-park';
import { WOBBLE_LIMIT } from '../../core/balance/cart-run';
import { catFeetX, catFeetY } from '../../core/cat/controller';
import type { Attempt, AttemptStatus } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  CAR,
  GROUND_Y,
  TROLLEY,
  carBlocks,
  tuningOf,
  type CarState,
  type CartRunEvent,
  type CartRunState,
} from '../../core/minigames/cart-run';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { BASE_WIDTH } from '../scaling';
import { cue, endedCue, type Cue } from './cue';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = CartRunEvent['type'];

export const CART_RUN_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  carLights: cue('beepBeep', 'exclaim'),
  carReversing: cue('engineBack'),
  carReturning: cue('engineBack'),
  carParked: cue('settle'),
  splashed: cue('splash', 'puff'),
  wobbled: cue('rattle', 'exclaim', 'shake'),
  setback: cue('setback'),
  tipped: cue('tipOver', 'puff', 'shake'),
  canCollected: cue('can', 'sparkle'),
  gateReached: cue('goalChime', 'sparkle'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(CART_RUN_CUES, event.type) ? CART_RUN_CUES[event.type as CuedType] : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

/** How far (px) the camera looks ahead of the trolley: the lane in front matters more than behind. */
export const LOOK_AHEAD = 128;
/** The world goes on this far past the gate: the bright way out. */
export const EXIT_MARGIN = 200;

/** How far back (px) from the lane a parked car stands. */
export const PARK_SETBACK = 14;

export interface CarLook {
  readonly anim: 'parked' | 'warn' | 'out';
  /** Where the car's feet are (y): in its bay, or out in the lane. */
  readonly feetY: number;
  /** The warning triangle over it, while its lights are the warning. */
  readonly warning: boolean;
}

export function carLook(car: CarState): CarLook {
  const feetY = GROUND_Y - Math.round(PARK_SETBACK * (1 - car.depth));
  switch (car.phase) {
    case 'lights':
      return { anim: 'warn', feetY, warning: true };
    case 'out':
    case 'back':
      return { anim: 'out', feetY, warning: false };
    default:
      return { anim: 'parked', feetY, warning: false };
  }
}

/** The lane stripe under a car that is about to stand in it: red hatching, blinking while it warns. */
export function laneAlert(car: CarState, steps: number): number {
  if (car.phase === 'lights') return Math.floor(steps / 6) % 2 === 0 ? 0.5 : 0.2;
  if (car.phase === 'out' || car.phase === 'back') return carBlocks(car) ? 0.6 : 0.35;
  return 0;
}

/** The car whose lights are on but which is not yet on the screen, or -1 (shown at the right edge). */
export function edgeWarning(state: CartRunState, scroll: number): number {
  return state.cars.findIndex((car, index) => {
    const def = state.course.cars[index];
    return car.phase === 'lights' && def !== undefined && def.x > scroll + BASE_WIDTH - 24;
  });
}

export type MarkKind = 'ok' | 'hit';

/** One mark for each wobble the trolley can take; a red cross for each it has had. */
export function wobbleMarks(state: CartRunState): MarkKind[] {
  return Array.from({ length: WOBBLE_LIMIT }, (_v, i) => (i < state.wobbles ? 'hit' : 'ok'));
}

export interface SpeedLook {
  /** Share (0..1) of the band the speed is at, and where the rolling speed is in it. */
  readonly fill: number;
  readonly cruise: number;
}

export function speedLook(state: CartRunState): SpeedLook {
  const { min, cruise, max } = tuningOf(state).band;
  const span = max - min;
  const share = (v: number): number => (span <= 0 ? 0 : Math.max(0, Math.min(1, (v - min) / span)));
  return { fill: share(state.trolley.speed), cruise: share(cruise) };
}

export interface TrolleyLook {
  readonly anim: 'roll' | 'tilt' | 'tipped';
  /** The frame to hold. */
  readonly frame: number;
}

/** The wheels turn with the distance rolled; a wobble rocks the trolley; a tipped one lies. */
export function trolleyLook(state: CartRunState): TrolleyLook {
  if (state.phase === 'tipped') return { anim: 'tipped', frame: 0 };
  if (state.wobbleLeft > 0) return { anim: 'tilt', frame: Math.floor(state.steps / 3) % 2 };
  return { anim: 'roll', frame: Math.floor(state.trolley.body.x / 5) % 2 };
}

/** While it wobbles the trolley and its rider blink: nothing else can wobble it for that time. */
export const wobbleAlpha = (state: CartRunState): number =>
  state.wobbleLeft > 0 && Math.floor(state.steps / 4) % 2 === 0 ? 0.55 : 1;

export interface CatLook {
  readonly sheet: 'cat' | 'cat-ride';
  readonly anim: string;
  /** Beside the trolley on the ramp (tipped out of it), not in its seat. */
  readonly thrown: boolean;
}

const RIDE_ANIMS: Readonly<Record<string, string>> = {
  ride: 'ride',
  crouch: 'duck',
  jumpUp: 'hopUp',
  fall: 'hopDown',
};

/** The cat in its seat, or cheering at the gate, or thrown out of a tipped trolley. */
export function catLook(state: CartRunState, status: AttemptStatus): CatLook {
  if (state.phase === 'tipped') return { sheet: 'cat', anim: 'fail', thrown: true };
  if (state.phase === 'cleared' || status === 'cleared') {
    return { sheet: 'cat', anim: 'cheer', thrown: false };
  }
  if (status === 'failed') return { sheet: 'cat', anim: 'fail', thrown: false };
  if (state.wobbleLeft > 0) return { sheet: 'cat-ride', anim: 'startle', thrown: false };
  return { sheet: 'cat-ride', anim: RIDE_ANIMS[state.cat.anim] ?? 'ride', thrown: false };
}

/** How many copies of a 480 px layer cover a world `worldW` wide scrolled at `parallax`. */
export function copiesFor(worldW: number, parallax: number): number {
  return Math.ceil((worldW * parallax + BASE_WIDTH) / BASE_WIDTH) + 1;
}

export const HUD = { markY: 38, speedY: 52, gap: 16, barW: 48 } as const;

// ---------------------------------------------------------------------------------------------

const TELEPORT = 24;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

const DEPTH_EXIT = DEPTH.far + 1;
const DEPTH_BAY = DEPTH.floor - 20;
const DEPTH_LANE = DEPTH.floor - 10;
const DEPTH_PUDDLE = DEPTH.floor - 5;
const DEPTH_GATE = DEPTH.floor + 5;
const DEPTH_CAR = DEPTH.floor + 10;
const DEPTH_CAN = DEPTH.floor + 20;
const DEPTH_OBSTACLE = GROUND_Y - 1;
const DEPTH_CAT = GROUND_Y + 20;
const DEPTH_TROLLEY = GROUND_Y + 21;
const DEPTH_POLE = DEPTH.overlay - 200;
const DEPTH_SIGN = DEPTH.overlay - 100;
const DEPTH_HUD = DEPTH.overlay;
/** The warning triangle stands this high (its foot) over the lane: just over a parked car. */
const SIGN_Y = GROUND_Y - CAR.h - PARK_SETBACK - 4;

interface Prev {
  readonly trolley: { readonly x: number; readonly y: number };
  readonly cat: { readonly x: number; readonly y: number };
}

export class CartRunView implements MinigameView<CartRunState> {
  readonly worldWidth: number;

  private readonly cat: Actor;
  private readonly rider: Actor;
  private readonly trolley: Actor;
  private readonly obstacles: Actor[] = [];
  private readonly cars: Actor[] = [];
  private readonly signs: Actor[] = [];
  private readonly cans: Actor[] = [];
  private readonly marks: Actor[] = [];
  private readonly edge: Actor;
  private readonly lanes: Phaser.GameObjects.Graphics;
  private readonly hud: Phaser.GameObjects.Graphics;
  private readonly decor: Phaser.GameObjects.GameObject[] = [];
  private prev: Prev;

  constructor(
    private readonly scene: MinigameScene<CartRunState>,
    private readonly attempt: Attempt<CartRunState>,
  ) {
    const state = attempt.state;
    const course = state.course;
    this.worldWidth = course.gateX + EXIT_MARGIN;
    this.buildBackground(course.gateX);

    for (const o of course.obstacles) {
      if (o.kind === 'barrier') {
        this.obstacles.push(scene.addActor('barrier', 'blink').place(o.x, CEILING_Y, DEPTH_POLE));
      } else {
        const sheet = o.kind === 'cone' ? 'cone' : 'kerb';
        const anim = o.kind === 'cone' ? 'stand' : 'block';
        this.obstacles.push(
          scene.addActor(sheet, anim).place(o.x, CAR_PARK_GROUND_Y, DEPTH_OBSTACLE),
        );
      }
    }
    for (const p of course.puddles) {
      this.decor.push(
        scene
          .addActor('rampPuddle', p.w >= 48 ? 'wide' : 'small')
          .place(p.x, CAR_PARK_GROUND_Y, DEPTH_PUDDLE).sprite,
      );
    }
    course.cars.forEach((car, i) => {
      const sheet = CAR_SHEETS[i % CAR_SHEETS.length] ?? 'carA';
      this.cars.push(
        scene.addActor(sheet, 'parked').place(car.x, GROUND_Y - PARK_SETBACK, DEPTH_CAR),
      );
      this.signs.push(
        scene
          .addActor('carWarn', 'blink')
          .place(car.x + CAR.w / 2, SIGN_Y, DEPTH_SIGN)
          .setVisible(false),
      );
    });
    course.cans.forEach((can) => {
      this.cans.push(scene.addActor('can', 'shine').place(can.x, can.y + 4, DEPTH_CAN));
    });

    this.trolley = scene.addActor('rampTrolley', 'roll');
    this.cat = scene.addActor('cat', 'idle').setVisible(false);
    this.rider = scene.addActor('cat-ride', 'ride');
    this.lanes = scene.add.graphics().setDepth(DEPTH_LANE);
    for (let i = 0; i < WOBBLE_LIMIT; i++) this.marks.push(this.fixed('wobbleMark', 'ok'));
    this.edge = this.fixed('carWarn', 'blink');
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

  /** The two layers laid side by side along the ramp, the way out past the gate and the gate. */
  private buildBackground(gateX: number): void {
    const scene = this.scene;
    const layers: readonly [number, number, number][] = [
      [0, DEPTH.far, 0.5],
      [1, DEPTH.middle, 1],
    ];
    for (const [layer, depth, parallax] of layers) {
      const first = scene.addMapLayer(CAR_PARK_MAP_ID, layer, depth, parallax);
      this.decor.push(first);
      const copies = copiesFor(this.worldWidth, parallax);
      for (let i = 1; i < copies; i++) {
        this.decor.push(
          scene.add
            .image(i * BASE_WIDTH, 0, first.texture.key)
            .setOrigin(0, 0)
            .setDepth(depth)
            .setScrollFactor(parallax),
        );
      }
    }
    // The way out: daylight where the wall ends, with the sun low over the road.
    const exit = scene.add.graphics().setDepth(DEPTH_EXIT);
    const x = gateX + 6;
    const w = this.worldWidth - x;
    const top = CEILING_Y + 6;
    exit.fillStyle(paletteColour('s'), 1).fillRect(x, top, w, CAR_PARK_GROUND_Y - top);
    exit.fillStyle(paletteColour('t'), 1).fillRect(x, 150, w, CAR_PARK_GROUND_Y - 150);
    exit.fillStyle(paletteColour('u'), 1).fillCircle(x + 90, 128, 22);
    exit.fillStyle(paletteColour('v'), 1).fillCircle(x + 90, 128, 14);
    this.decor.push(exit);
    this.decor.push(
      scene.addActor('gate', 'check').place(gateX, CEILING_Y, DEPTH_GATE).sprite,
      scene.addActor('rampTrolleyBay', 'nested').place(-16, CAR_PARK_GROUND_Y, DEPTH_BAY).sprite,
    );
    // The bays the cars back out of: a white line at each side, on the floor.
    const bays = scene.add.graphics().setDepth(DEPTH_BAY);
    bays.fillStyle(paletteColour('u'), 0.45);
    for (const car of this.attempt.state.course.cars) {
      bays.fillRect(car.x - 3, 216, 2, 28).fillRect(car.x + CAR.w + 1, 216, 2, 28);
    }
    this.decor.push(bays);
  }

  private snapshot(state: CartRunState): Prev {
    const t = state.trolley.body;
    return {
      trolley: { x: t.x, y: t.y + t.h },
      cat: { x: catFeetX(state.cat), y: catFeetY(state.cat) },
    };
  }

  capture(state: CartRunState): void {
    this.prev = this.snapshot(state);
  }

  handle(events: readonly SimEvent[], state: CartRunState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      const found = cueFor(event);
      if (found === null) continue;
      const at = burstAt(event, state);
      for (const effect of found.effects) {
        if (effect === 'shake') this.scene.startShake(2, 160, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  render(state: CartRunState, alpha: number): number {
    const { status } = this.attempt;
    const a = status === 'running' ? alpha : 1;
    this.drawTrolley(state, status, a);
    this.drawObstacles(state);
    this.drawCars(state);
    this.drawCans(state);
    this.drawHud(state);
    return state.trolley.body.x + state.trolley.body.w / 2 + LOOK_AHEAD;
  }

  private drawTrolley(state: CartRunState, status: AttemptStatus, alpha: number): void {
    const t = state.trolley.body;
    const x = lerpPx(this.prev.trolley.x, t.x, alpha);
    const y = lerpPx(this.prev.trolley.y, t.y + t.h, alpha);
    const look = trolleyLook(state);
    this.trolley.place(x, y, DEPTH_TROLLEY).show(look.anim, look.frame);
    const blink = wobbleAlpha(state);
    this.trolley.sprite.setAlpha(blink);
    this.rider.sprite.setAlpha(blink);

    const who = catLook(state, status);
    const feetX = lerpPx(this.prev.cat.x, catFeetX(state.cat), alpha);
    const feetY = lerpPx(this.prev.cat.y, catFeetY(state.cat), alpha);
    this.cat.setVisible(who.sheet === 'cat');
    this.rider.setVisible(who.sheet === 'cat-ride');
    if (who.sheet === 'cat') {
      // Thrown out of a tipped trolley: beside it, on the ramp.
      const at = who.thrown ? { x: x + TROLLEY.w + 8, y: GROUND_Y } : { x: feetX, y: feetY };
      this.cat.face(1).place(at.x, at.y, DEPTH_CAT).play(who.anim);
    } else {
      this.rider.place(feetX, feetY, DEPTH_CAT).play(who.anim);
    }
  }

  private drawObstacles(state: CartRunState): void {
    state.course.obstacles.forEach((o, i) => {
      // A cone that was hit is knocked out of the way; a kerb and a barrier stay.
      this.obstacles[i]?.setVisible(!(o.kind === 'cone' && state.hit[o.id] === true));
    });
  }

  private drawCars(state: CartRunState): void {
    const g = this.lanes.clear();
    state.course.cars.forEach((def, i) => {
      const car = state.cars[i];
      const actor = this.cars[i];
      const sign = this.signs[i];
      if (car === undefined || actor === undefined || sign === undefined) return;
      const look = carLook(car);
      actor.place(def.x, look.feetY, DEPTH_CAR).play(look.anim);
      sign.setVisible(look.warning);
      const shade = laneAlert(car, state.steps);
      if (shade > 0) {
        g.fillStyle(paletteColour('e'), shade).fillRect(def.x, 230, CAR.w, 14);
        g.fillStyle(paletteColour('v'), shade).fillRect(def.x, 230, CAR.w, 2);
        for (let sx = 6; sx < CAR.w; sx += 18) {
          g.fillStyle(paletteColour('u'), shade).fillRect(def.x + sx, 234, 6, 6);
        }
      }
    });
  }

  private drawCans(state: CartRunState): void {
    this.cans.forEach((can, i) => {
      can.setVisible(state.cans[i] !== true);
    });
  }

  /** The counters, screen-fixed at the top: the wobbles, the speed in its band, a car off screen. */
  private drawHud(state: CartRunState): void {
    const marks = wobbleMarks(state);
    const mid = BASE_WIDTH / 2;
    this.marks.forEach((mark, i) => {
      const kind = marks[i] ?? 'ok';
      mark.play(kind);
      mark
        .setVisible(true)
        .place(mid + (i - (marks.length - 1) / 2) * HUD.gap, HUD.markY, DEPTH_HUD);
    });
    const speed = speedLook(state);
    const g = this.hud.clear();
    const half = (marks.length * HUD.gap) / 2 + 3;
    g.fillStyle(paletteColour('1'), 0.7);
    g.fillRect(mid - half, HUD.markY - 9, half * 2, 18);
    g.fillRect(mid - HUD.barW / 2 - 3, HUD.speedY - 5, HUD.barW + 6, 10);
    const left = mid - HUD.barW / 2;
    g.fillStyle(paletteColour('p'), 1).fillRect(left, HUD.speedY - 2, HUD.barW, 4);
    g.fillStyle(paletteColour(speed.fill > speed.cruise + 0.05 ? 'f' : 'g'), 1);
    g.fillRect(left, HUD.speedY - 2, Math.max(1, Math.round(HUD.barW * speed.fill)), 4);
    g.fillStyle(paletteColour('u'), 1).fillRect(
      left + Math.round(HUD.barW * speed.cruise),
      HUD.speedY - 4,
      1,
      8,
    );
    // A car about to reverse that is still beyond the right edge.
    const far = edgeWarning(state, this.scene.cameras.main.scrollX);
    this.edge.setVisible(far >= 0);
    this.edge.place(BASE_WIDTH - 14, CAR_PARK_GROUND_Y - 60, DEPTH_HUD);
  }

  destroy(): void {
    this.lanes.destroy();
    this.hud.destroy();
    for (const thing of this.decor) thing.destroy();
    for (const actor of [
      this.cat,
      this.rider,
      this.trolley,
      this.edge,
      ...this.obstacles,
      ...this.cars,
      ...this.signs,
      ...this.cans,
      ...this.marks,
    ]) {
      actor.destroy();
    }
  }
}

/** Where an event's effect starts: at the thing it happened to, or at the cat. */
function burstAt(event: SimEvent, state: CartRunState): { x: number; y: number } {
  const e = event as Partial<{ x: number; y: number }>;
  if (event.type === 'carLights') return { x: (e.x ?? 0) + CAR.w / 2, y: GROUND_Y - CAR.h - 6 };
  if (event.type === 'canCollected') return { x: e.x ?? 0, y: (e.y ?? 0) - 4 };
  if (e.x !== undefined && e.y !== undefined) return { x: e.x, y: e.y - 4 };
  return { x: catFeetX(state.cat), y: catFeetY(state.cat) - 2 };
}

export function createCartRunView(
  scene: MinigameScene<CartRunState>,
  attempt: Attempt<CartRunState>,
): CartRunView {
  return new CartRunView(scene, attempt);
}
