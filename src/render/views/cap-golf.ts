// The view of Bottle-Cap Golf (FR-14): draws `CapGolfState` and its events. Each hole is one screen
// with its own two tile layers; the cap, the cat, the dog, the flag and the can are sprites.
//
// What the player has to read is large and told by shape: the aim is an arrow from the cap with a
// dot at each of the four other angles; the power is a bar of blocks over the cat (a block is tall
// when it is lit); over the hallway, a marker per hole and a pip per stroke still allowed, a line
// after par; and a warning over a dog that is coming for the cap. Nothing here changes the state.

import type Phaser from 'phaser';
import { hallwayMapId } from '../../art/tiles/hallway';
import { AIM_ANGLES } from '../../core/balance/cap-golf';
import type { Attempt, AttemptStatus } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  capOnFloor,
  courseOf,
  HALL_W,
  HOLE_COUNT,
  parTotal,
  standX,
  strokeLimit,
  totalStrokes,
  tuningOf,
} from '../../core/minigames/cap-golf';
import type { CapGolfEvent, CapGolfState, Course, Facing } from '../../core/minigames/cap-golf';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { cue, endedCue, type Cue } from './cue';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = CapGolfEvent['type'];

export const CAP_GOLF_CUES: Readonly<Record<CuedType, Cue>> = {
  holeStart: cue('tee', 'sparkle'),
  angleChanged: cue('tick'),
  facingChanged: cue('shuffle', 'dust'),
  chargeStart: cue('charge'),
  swat: cue('swat', 'dust'),
  capBounce: cue('tock', 'dust'),
  capLand: cue('clink', 'dust'),
  capDrop: cue('drop'),
  capStop: cue('settle'),
  catReady: cue('paw'),
  capHoled: cue('holed', 'sparkle'),
  dogEnter: cue('bark', 'exclaim'),
  dogSniff: cue('sniff', 'exclaim'),
  dogNudge: cue('boop', 'puff'),
  dogLeave: cue('pant'),
  canCollected: cue('can', 'sparkle'),
  outOfStrokes: cue('groan', 'puff', 'shake'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(CAP_GOLF_CUES, event.type) ? CAP_GOLF_CUES[event.type as CuedType] : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

/** How far from the cap the dots of the angles not chosen are. */
export const DOT_RADIUS = 34;

/** A dot for each angle but the chosen one, on the side the cat swats towards. */
export function aimDots(
  capX: number,
  capY: number,
  facing: Facing,
  angle: number,
): { x: number; y: number }[] {
  return AIM_ANGLES.flatMap((dir, i) =>
    i === angle
      ? []
      : [
          {
            x: Math.round(capX + facing * dir.x * DOT_RADIUS),
            // The level dot is lifted clear of the floor, like the level arrow.
            y: Math.round(capY - 2 + dir.y * DOT_RADIUS),
          },
        ],
  );
}

export const POWER_SEGMENTS = 10;
const SEGMENT_W = 6;
export const POWER_BAR = { w: POWER_SEGMENTS * SEGMENT_W + 1, h: 12 } as const;
/** How far above the cat's feet the power bar sits. */
const POWER_RISE = 48;

/** Lit blocks of the power bar: none when empty, all ten only at (nearly) full power. */
export const powerSegments = (power: number): number =>
  Math.min(POWER_SEGMENTS, Math.max(0, Math.ceil(power * POWER_SEGMENTS - 1e-9)));

/** The top-left corner of the power bar: over the cat, inside the screen. */
export function powerBarAt(catX: number, catY: number): { x: number; y: number } {
  const x = Math.round(catX - POWER_BAR.w / 2);
  return {
    x: Math.min(HALL_W - POWER_BAR.w - 3, Math.max(3, x)),
    y: Math.round(catY - POWER_RISE),
  };
}

export interface StrokePip {
  readonly used: boolean;
  /** One of the allowance's: playing it gives up mastery. */
  readonly overPar: boolean;
}

/** One pip for each stroke the level allows, those played first. */
export function strokePips(s: CapGolfState): StrokePip[] {
  const used = totalStrokes(s);
  const par = parTotal(tuningOf(s));
  return Array.from({ length: strokeLimit(s) }, (_, i) => ({ used: i < used, overPar: i >= par }));
}

export type HoleMark = 'todo' | 'now' | 'done';

export function holeMarks(s: CapGolfState): HoleMark[] {
  return Array.from({ length: HOLE_COUNT }, (_, i) => {
    if (i < s.hole) return 'done';
    if (i > s.hole) return 'todo';
    return s.phase === 'holed' || s.phase === 'cleared' ? 'done' : 'now';
  });
}

/** The flag stands on the furniture whose gap is the hole. */
export function flagAt(course: Course): { x: number; y: number } {
  const { x, w, top } = course.layout.furniture;
  return { x: Math.round(x + w / 2) - 3, y: top };
}

/** How long the swat shows: the paw down, then following through. */
export const SWAT_HIT_STEPS = 8;
export const SWAT_STEPS = 18;

export interface CatLook {
  readonly sheet: 'cat' | 'cat-swat';
  readonly anim: string;
  /** The frame to hold, or `null` to let the animation play. */
  readonly frame: number | null;
  readonly facing: Facing;
}

/** The cat, `sinceSwat` steps after its last swat (`null`: it has not swatted). */
export function catLook(s: CapGolfState, status: AttemptStatus, sinceSwat: number | null): CatLook {
  const { facing } = s;
  const cat = (anim: string, face: Facing = facing): CatLook => ({
    sheet: 'cat',
    anim,
    frame: null,
    facing: face,
  });
  const paw = (anim: string, frame: number): CatLook => ({
    sheet: 'cat-swat',
    anim,
    frame,
    facing,
  });
  if (status === 'failed') return cat('fail');
  if (status === 'cleared' || s.phase === 'holed') return cat('cheer');
  if (s.phase === 'charge') return paw('ready', 0);
  if (s.phase === 'walk') return cat('walk', standX(s.cap.x, facing) < s.catX ? -1 : 1);
  if (s.phase === 'roll' && sinceSwat !== null && sinceSwat < SWAT_STEPS) {
    return paw('swat', sinceSwat < SWAT_HIT_STEPS ? 0 : 1);
  }
  return cat('idle');
}

export type DogAlert = 'warn' | 'urgent';

/** The warning over the dog: while it is on its way to the cap, urgent while it sniffs it. */
export function dogAlert(s: CapGolfState): DogAlert | null {
  const { dog, cap } = s;
  if (dog.mode === 'sniff') return 'urgent';
  if (dog.mode !== 'walk' || dog.nudged) return null;
  if (!capOnFloor(cap, courseOf(s))) return null;
  return (cap.x - dog.x) * dog.dir > 0 ? 'warn' : null;
}

// ---------------------------------------------------------------------------------------------

const TELEPORT = 12;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

const DEPTH_FLAG = 100;
const DEPTH_CAN = 130;
// In front of the cat, which stands behind the cap: the dog's head at the cap must be seen.
const DEPTH_DOG = 320;
const DEPTH_CAT = 300;
const DEPTH_CAP = 350;
const DEPTH_HUD = DEPTH.overlay;

const MARK_Y = 44;
const MARK_GAP = 36;
const PIP_Y = 72;
const PIP_GAP = 18;
/** Extra room for the line between the strokes of par and the allowance. */
const PAR_GAP = 8;

export class CapGolfView implements MinigameView<CapGolfState> {
  readonly worldWidth = HALL_W;

  private readonly cat: Actor;
  private readonly swatCat: Actor;
  private readonly cap: Actor;
  private readonly dog: Actor;
  private readonly alert: Actor;
  private readonly flag: Actor;
  private readonly can: Actor;
  private readonly arrow: Actor;
  private readonly dots: Actor[] = [];
  private readonly marks: Actor[] = [];
  private readonly pips: Actor[] = [];
  private readonly power: Phaser.GameObjects.Graphics;
  private readonly parLine: Phaser.GameObjects.Graphics;
  /** The two layers of each hole seen so far. */
  private readonly layers = new Map<number, Phaser.GameObjects.Image[]>();
  private shownHole = -1;
  private prev = { capX: 0, capY: 0, catX: 0, catY: 0, dogX: 0 };
  private swatAt: number | null = null;

  constructor(
    private readonly scene: MinigameScene<CapGolfState>,
    private readonly attempt: Attempt<CapGolfState>,
  ) {
    const state = attempt.state;
    this.flag = scene.addActor('golfFlag', 'wave');
    this.can = scene.addActor('can', 'shine');
    this.dog = scene.addActor('dog', 'walk').setVisible(false);
    this.alert = scene.addActor('alert', 'warn').setVisible(false);
    this.cat = scene.addActor('cat', 'idle');
    this.swatCat = scene.addActor('cat-swat', 'ready').setVisible(false);
    this.cap = scene.addActor('bottleCap', 'rest');
    this.arrow = scene.addActor('aimArrow', 'a0');
    for (let i = 1; i < AIM_ANGLES.length; i++) this.dots.push(scene.addActor('aimDot', 'dot'));
    this.power = scene.add.graphics().setDepth(DEPTH_HUD + 1);
    this.parLine = scene.add.graphics().setDepth(DEPTH_HUD);

    const big = (sheet: string, anim: string): Actor => {
      const actor = scene.addActor(sheet, anim);
      actor.sprite.setScale(2);
      return actor;
    };
    for (let i = 0; i < HOLE_COUNT; i++) {
      this.marks.push(
        big('holeMarker', 'todo').place(HALL_W / 2 + (i - 1) * MARK_GAP, MARK_Y, DEPTH_HUD),
      );
    }
    const limit = strokeLimit(state);
    const par = parTotal(tuningOf(state));
    const left = Math.round(HALL_W / 2 - ((limit - 1) * PIP_GAP + PAR_GAP) / 2);
    for (let i = 0; i < limit; i++) {
      const x = left + i * PIP_GAP + (i >= par ? PAR_GAP : 0);
      this.pips.push(big('strokePip', 'left').place(x, PIP_Y, DEPTH_HUD));
    }
    const line = left + par * PIP_GAP - PIP_GAP / 2 + PAR_GAP / 2;
    this.parLine.fillStyle(paletteColour('u'), 1).fillRect(line - 1, PIP_Y - 10, 2, 20);

    this.capture(state);
    this.render(state, 1);
  }

  capture(state: CapGolfState): void {
    this.prev = {
      capX: state.cap.x,
      capY: state.cap.y,
      catX: state.catX,
      catY: state.catY,
      dogX: state.dog.x,
    };
  }

  handle(events: readonly SimEvent[], state: CapGolfState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      if (event.type === 'swat') this.swatAt = state.steps;
      if (event.type === 'holeStart') this.swatAt = null;
      const found = cueFor(event);
      if (found === null) continue;
      const at = burstAt(event as CapGolfEvent, state);
      for (const effect of found.effects) {
        if (effect === 'shake') this.scene.startShake(3, 160, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  render(state: CapGolfState, alpha: number): number {
    const { status } = this.attempt;
    const running = status === 'running';
    const a = running ? alpha : 1;
    this.showHole(state);

    const course = courseOf(state);
    const flag = flagAt(course);
    this.flag.place(flag.x, flag.y, DEPTH_FLAG);
    const can = course.layout.can;
    this.can.setVisible(state.cans[state.hole] !== true).place(can.x, can.y, DEPTH_CAN);

    const capX = lerpPx(this.prev.capX, state.cap.x, a);
    const capY = lerpPx(this.prev.capY, state.cap.y, a);
    this.cap.play(state.cap.moving ? 'spin' : 'rest');
    this.cap.place(capX, capY, DEPTH_CAP);

    this.drawCat(state, status, a);
    this.drawAim(state, running);
    this.drawPower(state, running);
    this.drawDog(state, running, a);
    this.drawCounters(state);
    return HALL_W / 2;
  }

  /** Swaps the background when the next hole begins. */
  private showHole(state: CapGolfState): void {
    if (state.hole === this.shownHole) return;
    this.layers.get(this.shownHole)?.forEach((image) => image.setVisible(false));
    this.shownHole = state.hole;
    let images = this.layers.get(state.hole);
    if (images === undefined) {
      const map = hallwayMapId(state.difficulty, state.hole);
      images = [
        this.scene.addMapLayer(map, 0, DEPTH.far),
        this.scene.addMapLayer(map, 1, DEPTH.middle),
      ];
      this.layers.set(state.hole, images);
    }
    images.forEach((image) => image.setVisible(true));
  }

  private drawCat(state: CapGolfState, status: AttemptStatus, alpha: number): void {
    const since = this.swatAt === null ? null : state.steps - this.swatAt;
    const look = catLook(state, status, since);
    const [shown, hidden] =
      look.sheet === 'cat' ? [this.cat, this.swatCat] : [this.swatCat, this.cat];
    hidden.setVisible(false);
    shown.setVisible(true).face(look.facing);
    shown.place(
      lerpPx(this.prev.catX, state.catX, alpha),
      lerpPx(this.prev.catY, state.catY, alpha),
      DEPTH_CAT,
    );
    if (look.frame === null) shown.play(look.anim);
    else shown.show(look.anim, look.frame);
  }

  /** The arrow and the dots, while the cap lies still and waits to be swatted. */
  private drawAim(state: CapGolfState, running: boolean): void {
    const { phase, cap, facing, angle } = state;
    const aiming = running && (phase === 'aim' || phase === 'charge' || phase === 'walk');
    this.arrow.setVisible(aiming);
    this.arrow.play(`a${String(angle)}`);
    this.arrow.face(facing).place(cap.x, cap.y, DEPTH_HUD);
    const dots = aimDots(cap.x, cap.y, facing, angle);
    this.dots.forEach((dot, i) => {
      const at = dots[i];
      dot.setVisible(aiming && at !== undefined);
      if (at !== undefined) dot.place(at.x, at.y, DEPTH_HUD);
    });
  }

  private drawPower(state: CapGolfState, running: boolean): void {
    const g = this.power.clear();
    if (!running || state.phase !== 'charge') return;
    const { x, y } = powerBarAt(state.catX, state.catY);
    const { w, h } = POWER_BAR;
    g.fillStyle(paletteColour('u'), 1).fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle(paletteColour('0'), 1).fillRect(x - 1, y - 1, w + 2, h + 2);
    const lit = powerSegments(state.power);
    for (let i = 0; i < POWER_SEGMENTS; i++) {
      const left = x + 1 + i * SEGMENT_W;
      if (i < lit) {
        g.fillStyle(paletteColour(i < 4 ? 'g' : i < 7 ? 'v' : 'e'), 1);
        g.fillRect(left, y + 1, SEGMENT_W - 1, h - 2);
      } else {
        g.fillStyle(paletteColour('7'), 1).fillRect(left, y + h - 4, SEGMENT_W - 1, 3);
      }
    }
  }

  private drawDog(state: CapGolfState, running: boolean, alpha: number): void {
    const { dog } = state;
    const here = dog.mode !== 'away';
    this.dog.setVisible(here);
    const x = lerpPx(this.prev.dogX, dog.x, alpha);
    if (here) {
      this.dog.play(dog.mode === 'away' ? 'walk' : dog.mode);
      this.dog.face(dog.dir).place(x, dog.y, DEPTH_DOG);
    }
    const alert = running ? dogAlert(state) : null;
    this.alert.setVisible(alert !== null);
    if (alert === null) return;
    this.alert.play(alert);
    // Kept on the screen: a dog at the edge is announced before it is all in.
    this.alert.place(Math.min(HALL_W - 10, Math.max(10, x + dog.dir * 8)), dog.y - 30, DEPTH_HUD);
  }

  private drawCounters(state: CapGolfState): void {
    holeMarks(state).forEach((mark, i) => this.marks[i]?.play(mark));
    strokePips(state).forEach((pip, i) => this.pips[i]?.play(pip.used ? 'used' : 'left'));
  }

  destroy(): void {
    this.power.destroy();
    this.parLine.destroy();
    for (const images of this.layers.values()) for (const image of images) image.destroy();
    this.layers.clear();
    for (const actor of [
      this.cat,
      this.swatCat,
      this.cap,
      this.dog,
      this.alert,
      this.flag,
      this.can,
      this.arrow,
      ...this.dots,
      ...this.marks,
      ...this.pips,
    ]) {
      actor.destroy();
    }
  }
}

/** Where an event's effect starts: at the cap, the dog's head or the cat. */
function burstAt(event: CapGolfEvent, state: CapGolfState): { x: number; y: number } {
  switch (event.type) {
    case 'dogEnter':
      return { x: Math.min(HALL_W - 10, Math.max(10, event.x)), y: state.dog.y - 34 };
    case 'dogSniff':
      return { x: event.x, y: event.y - 24 };
    case 'chargeStart':
    case 'catReady':
    case 'facingChanged':
    case 'angleChanged':
    case 'outOfStrokes':
    case 'dogLeave':
      return { x: state.catX, y: state.catY - 2 };
    default:
      return { x: event.x, y: event.y - 2 };
  }
}

export function createCapGolfView(
  scene: MinigameScene<CapGolfState>,
  attempt: Attempt<CapGolfState>,
): CapGolfView {
  return new CapGolfView(scene, attempt);
}
