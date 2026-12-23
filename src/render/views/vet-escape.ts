// The view of Vet Escape (FR-22): draws `VetEscapeState` and its events. Three rooms, one after the
// other, each its own picture (`art/tiles/vet-clinic.ts`): the waiting room, the storeroom and the
// corridor. Only the room the cat is in is drawn; its furniture, watchers, boxes and obstacles are
// sprites. Nothing here changes the state.
//
// What the player has to read:
//  - waiting room: every watcher has a hatched yellow cone, a segmented meter that fills as it sees
//    the cat, and a telegraph before it looks the other way (the old cone stays, a dotted ghost
//    cone shows the next one; the parrot fluffs up, the receptionist turns square on). The rabbit
//    folds its ears and shows a "z" when it dozes and has one ear up just before it wakes. Furniture
//    that hides a crouching cat is drawn in front of it;
//  - storeroom: the floor is hatched and taped off (touching it is being caught); a box shakes on
//    the high shelf with a warning triangle over it and a blinking mark on the unit it will land on;
//  - corridor: the same low things are hopped (a yellow bucket, a wet-floor sign) and what hangs
//    from the ceiling is ducked (a lamp on a cable); the front door is the goal;
//  - everywhere: three marks at the top say which room of three the cat is in.
//
// A catch plays a comic reaction (the vet points and says "!") before the room starts again.

import type Phaser from 'phaser';
import {
  CORRIDOR_WIDTH,
  LAYER_BACK,
  LAYER_MIDDLE,
  VET_CORRIDOR_ID,
  VET_FLOOR_Y,
  VET_STOREROOM_ID,
  VET_WAITING_ID,
  EXAM_DOOR,
} from '../../art/tiles/vet-clinic';
import { catFeetX, catFeetY } from '../../core/cat/controller';
import type { Attempt, AttemptStatus } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  BOX_SIZE,
  boxColumn,
  boxRestY,
  boxX,
  coneOf,
  FLOOR_Y,
  LAMP_TOP,
  PARROT,
  RABBIT,
  RECEPTIONIST,
  ROOM_CANS,
  SECTIONS,
  shelfById,
  STOREROOM_W,
  tuningOf,
  WAITING_W,
  type Corridor,
  type FallingBox,
  type Storeroom,
  type VetEscapeEvent,
  type VetEscapeState,
  type Watcher,
  type WaitingRoom,
} from '../../core/minigames/vet-escape';
import { TURN_TELEGRAPH_STEPS } from '../../core/balance/vet-escape';
import { addImageTexture } from '../textures';
import { coneKey, coneRaster, type ConeStyle } from '../cone-art';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { BASE_WIDTH } from '../scaling';
import { cue, endedCue, type Cue } from './cue';
import { litSegments, METER_SEGMENTS, METER_WIDTH } from './box-trip';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = VetEscapeEvent['type'];

export const VET_ESCAPE_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  noticed: cue('notice', 'exclaim'),
  caught: cue('caught', 'exclaim', 'shake'),
  turnStart: cue('creak'),
  turned: cue('turn'),
  dozed: cue('sigh'),
  stirred: cue('sniff'),
  woke: cue('glance'),
  hid: cue('hide'),
  boxWobble: cue('rattle', 'exclaim'),
  boxFall: cue('whoosh'),
  boxLanded: cue('clang', 'dust', 'shake'),
  doorReached: cue('door', 'sparkle'),
  setback: cue('setback'),
  canCollected: cue('can', 'sparkle'),
  sectionFailed: cue('uhoh', 'puff'),
  sectionRestart: cue('settle'),
  sectionCleared: cue('lift', 'sparkle'),
  checkpoint: cue('checkpoint', 'sparkle'),
  escaped: cue('goalChime', 'sparkle'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(VET_ESCAPE_CUES, event.type)
    ? VET_ESCAPE_CUES[event.type as CuedType]
    : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

/** How far (px) the camera looks ahead of the trolley, and how much world lies past the door. */
export const LOOK_AHEAD = 128;
export const EXIT_MARGIN = 200;
/** The width of the world the camera moves in, by room. */
export function worldWidthOf(state: VetEscapeState): number {
  if (state.room.kind === 'waiting') return WAITING_W;
  if (state.room.kind === 'storeroom') return STOREROOM_W;
  return state.room.course.doorX + EXIT_MARGIN;
}

/** The door of the clinic: the trolley's front reaches it and the escape is won. */
export const DOOR_W = 48;

export type MarkKind = 'done' | 'now' | 'next';

/** One mark per room: the ones behind, the one the cat is in, the ones ahead. */
export function sectionMarks(state: VetEscapeState): MarkKind[] {
  return SECTIONS.map((_id, i) =>
    state.phase === 'cleared' || i < state.section ? 'done' : i === state.section ? 'now' : 'next',
  );
}

export interface WatcherLook {
  readonly anim: string;
  /** Which way the sprite faces (the rabbit never turns). */
  readonly facing: 1 | -1;
}

/** The parrot, the receptionist and the rabbit: the animation each plays and the way it faces. */
export function watcherLook(w: Watcher, state: VetEscapeState): WatcherLook {
  const caught = state.phase === 'caught' && state.caughtBy === w.id;
  switch (w.id) {
    case 'parrot':
      return { anim: w.action === 'turn' || caught ? 'turn' : 'look', facing: w.facing };
    case 'receptionist':
      return {
        anim: caught ? 'caught' : w.action === 'turn' ? 'turn' : 'idle',
        facing: w.facing,
      };
    case 'rabbit':
      return {
        anim: w.action === 'doze' ? 'doze' : w.action === 'stir' ? 'stir' : 'awake',
        facing: -1,
      };
  }
}

/** Where a looker will look next while it turns (the dotted ghost cone), or `null`. */
export const turningTo = (w: Watcher): 1 | -1 | null =>
  w.action === 'turn' ? (w.facing === 1 ? -1 : 1) : null;

/** The part of a turn's telegraph that has passed, 0..1 (for the ghost cone's blink). */
export const turnProgress = (w: Watcher): number | null =>
  w.action === 'turn'
    ? Math.min(
        1,
        Math.max(0, (w.phaseStep - (w.phaseLength - TURN_TELEGRAPH_STEPS)) / TURN_TELEGRAPH_STEPS),
      )
    : null;

export interface BoxLook {
  readonly anim: 'still' | 'wobble' | 'fall' | 'lie';
  /** The y of the box's bottom edge. */
  readonly bottom: number;
  /** A warning triangle over it and a mark where it will land. */
  readonly warning: boolean;
}

export function boxLook(box: FallingBox): BoxLook {
  const shelf = shelfById(box.shelf);
  switch (box.phase) {
    case 'idle':
      return { anim: 'still', bottom: 56 + BOX_SIZE, warning: false };
    case 'wobble':
      return { anim: 'wobble', bottom: 56 + BOX_SIZE, warning: true };
    case 'falling':
      return { anim: 'fall', bottom: box.y + BOX_SIZE, warning: false };
    case 'lying':
      return { anim: 'lie', bottom: boxRestY(shelf) + BOX_SIZE, warning: false };
  }
}

export interface CatLook {
  readonly sheet: 'cat' | 'cat-ride';
  readonly anim: string;
}

const RIDE_ANIMS: Readonly<Record<string, string>> = {
  ride: 'ride',
  crouch: 'duck',
  jumpUp: 'hopUp',
  fall: 'hopDown',
};

/** The cat: cheering at the door, startled when caught, riding the trolley, or as it walks. */
export function catLook(state: VetEscapeState, status: AttemptStatus): CatLook {
  if (state.phase === 'cleared' || status === 'cleared') return { sheet: 'cat', anim: 'cheer' };
  if (state.phase === 'caught' || status === 'failed') return { sheet: 'cat', anim: 'fail' };
  if (state.room.kind === 'corridor') {
    return { sheet: 'cat-ride', anim: RIDE_ANIMS[state.cat.anim] ?? 'ride' };
  }
  return { sheet: 'cat', anim: state.cat.anim };
}

/** The cat is hidden behind cover in the waiting room (it is drawn behind the furniture, shaded). */
export const isHidden = (state: VetEscapeState): boolean =>
  state.room.kind === 'waiting' && state.room.cover === 'hidden' && state.phase === 'play';

export interface VetLook {
  readonly visible: boolean;
  readonly x: number;
  readonly anim: 'idle' | 'caught';
}

/**
 * The vet. She stands in the door of the exam room while the cat is far from it, and when the cat
 * is caught she comes into view pointing at it (at the left edge of the screen after the waiting
 * room, where there is no exam room door).
 */
export function vetLook(state: VetEscapeState, scrollX: number): VetLook {
  const caught = state.phase === 'caught';
  if (state.room.kind === 'waiting') {
    const away = catFeetX(state.cat) - (EXAM_DOOR.x + EXAM_DOOR.w / 2) > 56;
    return { visible: away, x: EXAM_DOOR.x + EXAM_DOOR.w / 2, anim: caught ? 'caught' : 'idle' };
  }
  return { visible: caught, x: scrollX + 28, anim: 'caught' };
}

// ---------------------------------------------------------------------------------------------

/** Steps (in px) beyond which two positions are a jump, not a move: drawn without interpolation. */
const TELEPORT = 24;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

const DEPTH_BACK = 200;
const DEPTH_COUNTER = 210;
const DEPTH_CAN = 220;
const DEPTH_BOX = 230;
const DEPTH_CAT = 240;
const DEPTH_COVER = 250;
const DEPTH_TROLLEY = 241;
const DEPTH_HANG = 260;
const DEPTH_SIGN = DEPTH.overlay - 100;
const DEPTH_METER = DEPTH.overlay + 5;
const DEPTH_HUD = DEPTH.overlay;

/** The corridor's layers, scrolled at these fractions of the camera. */
const CORRIDOR_PARALLAX = [0.5, 1] as const;
/** Draw depths of the corridor's two layers. */
const CORRIDOR_DEPTHS = [DEPTH.far, DEPTH.middle] as const;

/** How many copies of a 480 px layer cover a world `worldW` wide scrolled at `parallax`. */
export function copiesFor(worldW: number, parallax: number): number {
  return Math.ceil((worldW * parallax + BASE_WIDTH) / BASE_WIDTH) + 1;
}

/** A room: what it made, and whether it is shown. */
interface Stage {
  show(on: boolean): void;
  destroy(): void;
}

interface Prev {
  readonly cat: { readonly x: number; readonly y: number };
  readonly trolley: { readonly x: number; readonly y: number };
  readonly boxes: readonly number[];
}

interface WatcherDrawing {
  readonly actor: Actor;
  readonly cone: Phaser.GameObjects.Image;
  readonly ghost: Phaser.GameObjects.Image;
}

export class VetEscapeView implements MinigameView<VetEscapeState> {
  private section = -1;
  private stages: (Stage | null)[] = [null, null, null];
  private readonly cat: Actor;
  private readonly rider: Actor;
  private readonly trolley: Actor;
  private readonly vet: Actor;
  private readonly cans: Actor[] = [];
  private readonly meters: Phaser.GameObjects.Graphics;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private prev: Prev;
  private watchers = new Map<string, WatcherDrawing>();
  private boxes: { actor: Actor; sign: Actor }[] = [];
  private door: Actor | null = null;
  private scrollX = 0;
  private widthNow = WAITING_W;

  constructor(
    private readonly scene: MinigameScene<VetEscapeState>,
    private readonly attempt: Attempt<VetEscapeState>,
  ) {
    const state = attempt.state;
    this.cat = scene.addActor('cat', 'idle');
    this.rider = scene.addActor('cat-ride', 'ride').setVisible(false);
    this.trolley = scene.addActor('rampTrolley', 'roll').setVisible(false);
    this.vet = scene.addActor('vet', 'idle').setVisible(false);
    ROOM_CANS.forEach((can) => {
      this.cans.push(
        scene.addActor('can', 'shine').place(can.x, can.y, DEPTH_CAN).setVisible(false),
      );
    });
    this.cans.push(scene.addActor('can', 'shine').setVisible(false));
    this.meters = scene.add.graphics().setDepth(DEPTH_METER);
    this.fx = scene.add.graphics().setDepth(DEPTH.overlay - 50);
    this.marks = scene.add
      .graphics()
      .setDepth(DEPTH_HUD - 1)
      .setScrollFactor(0);
    this.prev = this.snapshot(state);
    this.render(state, 1);
  }

  /** The world width now: the camera follows within it. */
  get worldWidth(): number {
    return this.widthNow;
  }

  private snapshot(state: VetEscapeState): Prev {
    const t = state.room.kind === 'corridor' ? state.room.trolley.body : null;
    return {
      cat: { x: catFeetX(state.cat), y: catFeetY(state.cat) },
      trolley: t === null ? { x: 0, y: 0 } : { x: t.x, y: t.y + t.h },
      boxes: state.room.kind === 'storeroom' ? state.room.boxes.map((b) => b.y) : [],
    };
  }

  capture(state: VetEscapeState): void {
    this.prev = this.snapshot(state);
  }

  handle(events: readonly SimEvent[], state: VetEscapeState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      const found = cueFor(event);
      if (found === null) continue;
      const at = burstAt(event, state);
      for (const effect of found.effects) {
        if (effect === 'shake')
          this.scene.startShake(event.type === 'boxLanded' ? 1 : 3, 160, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  // ---- The rooms ------------------------------------------------------------------------------

  private stage(index: number, state: VetEscapeState): Stage {
    const made = this.stages[index];
    if (made !== null && made !== undefined) return made;
    const stage =
      index === 0
        ? this.buildWaiting(state)
        : index === 1
          ? this.buildStoreroom(state)
          : this.buildCorridor(state);
    this.stages[index] = stage;
    return stage;
  }

  private buildWaiting(state: VetEscapeState): Stage {
    const scene = this.scene;
    const things: { setVisible(on: boolean): unknown; destroy(): void }[] = [];
    things.push(
      scene.addMapLayer(VET_WAITING_ID, LAYER_BACK, DEPTH.far),
      scene.addMapLayer(VET_WAITING_ID, LAYER_MIDDLE, DEPTH.middle),
    );
    // The counter behind the cat; the receptionist behind the counter.
    const counter = scene
      .addActor('receptionCounter', 'still')
      .place(RECEPTIONIST.x, VET_FLOOR_Y, DEPTH_COUNTER);
    things.push(counter.sprite);
    // Cover: drawn in front of the cat, so that a crouching cat behind it is hidden.
    const cover: [string, string, number][] = [
      ['bench', 'still', 104],
      ['clinicPlant', 'still', 336],
      ['clinicCabinet', 'still', RECEPTIONIST.x],
      ['clinicRack', 'still', 616],
      ['clinicChairs', 'still', 840],
    ];
    for (const [sheet, animation, x] of cover) {
      things.push(scene.addActor(sheet, animation).place(x, VET_FLOOR_Y, DEPTH_COVER).sprite);
    }
    const tuning = tuningOf(state);
    const looker = (id: 'parrot' | 'receptionist' | 'rabbit'): void => {
      const sheet =
        id === 'parrot' ? 'parrotPerch' : id === 'receptionist' ? 'receptionist' : 'rabbitCarrier';
      const animation = id === 'parrot' ? 'look' : id === 'receptionist' ? 'idle' : 'awake';
      const actor = scene.addActor(sheet, animation);
      const shape = id === 'rabbit' ? tuning.rabbit.cone : tuning[id].cone;
      const drawing = {
        actor,
        cone: this.coneImage(shape, 'solid'),
        ghost: this.coneImage(shape, 'ghost'),
      };
      this.watchers.set(id, drawing);
      things.push(actor.sprite, drawing.cone, drawing.ghost);
    };
    looker('parrot');
    looker('receptionist');
    looker('rabbit');
    // Cans.
    ROOM_CANS.forEach((can, i) => {
      if (can.section === 'waiting') this.cans[i]?.place(can.x, can.y, DEPTH_CAN);
    });
    return this.makeStage(things, 'waiting');
  }

  private buildStoreroom(state: VetEscapeState): Stage {
    const scene = this.scene;
    const things: { setVisible(on: boolean): unknown; destroy(): void }[] = [
      scene.addMapLayer(VET_STOREROOM_ID, LAYER_BACK, DEPTH.far),
      scene.addMapLayer(VET_STOREROOM_ID, LAYER_MIDDLE, DEPTH.middle),
    ];
    const room = state.room.kind === 'storeroom' ? state.room : null;
    for (const box of room?.boxes ?? []) {
      const shelf = shelfById(box.shelf);
      const actor = scene.addActor('vetBox', 'still').place(boxX(shelf), 56 + BOX_SIZE, DEPTH_BOX);
      const sign = scene.addActor('boxWarn', 'blink').setVisible(false);
      this.boxes.push({ actor, sign });
      things.push(actor.sprite, sign.sprite);
    }
    return this.makeStage(things, 'storeroom');
  }

  private buildCorridor(state: VetEscapeState): Stage {
    const scene = this.scene;
    const room = state.room.kind === 'corridor' ? state.room : null;
    const course = room?.course;
    const doorX = course?.doorX ?? 3000;
    const worldW = doorX + EXIT_MARGIN;
    const things: { setVisible(on: boolean): unknown; destroy(): void }[] = [];
    CORRIDOR_PARALLAX.forEach((parallax, layer) => {
      const depth = CORRIDOR_DEPTHS[layer] ?? DEPTH.far;
      const first = scene.addMapLayer(VET_CORRIDOR_ID, layer, depth, parallax);
      things.push(first);
      for (let i = 1; i < copiesFor(worldW, parallax); i++) {
        things.push(
          scene.add
            .image(i * CORRIDOR_WIDTH, 0, first.texture.key)
            .setOrigin(0, 0)
            .setDepth(depth)
            .setScrollFactor(parallax),
        );
      }
    });
    // The way out: daylight past the front door, the sun low over the street.
    const exit = scene.add.graphics().setDepth(DEPTH.far + 1);
    const x = doorX + DOOR_W - 4;
    exit.fillStyle(paletteColour('s'), 1).fillRect(x, 40, EXIT_MARGIN + 4, VET_FLOOR_Y - 40);
    exit.fillStyle(paletteColour('t'), 1).fillRect(x, 150, EXIT_MARGIN + 4, VET_FLOOR_Y - 150);
    exit.fillStyle(paletteColour('u'), 1).fillCircle(x + 90, 128, 22);
    exit.fillStyle(paletteColour('v'), 1).fillCircle(x + 90, 128, 14);
    things.push(exit);
    this.door = scene.addActor('clinicDoor', 'shut').place(doorX, VET_FLOOR_Y, DEPTH_COUNTER);
    things.push(this.door.sprite);
    for (const o of course?.obstacles ?? []) {
      const actor =
        o.kind === 'lamp'
          ? scene.addActor('vetLamp', 'glow').place(o.x, LAMP_TOP, DEPTH_HANG)
          : scene
              .addActor(o.kind === 'bucket' ? 'vetBucket' : 'vetSign', 'still')
              .place(o.x, FLOOR_Y, DEPTH_BOX);
      things.push(actor.sprite);
    }
    return this.makeStage(things, 'corridor');
  }

  private makeStage(
    things: readonly { setVisible(on: boolean): unknown; destroy(): void }[],
    kind: 'waiting' | 'storeroom' | 'corridor',
  ): Stage {
    return {
      show: (on) => {
        for (const thing of things) thing.setVisible(on);
        if (kind === 'waiting') {
          for (const d of this.watchers.values()) d.actor.setVisible(on);
          if (!on) {
            for (const d of this.watchers.values()) {
              d.cone.setVisible(false);
              d.ghost.setVisible(false);
            }
          }
        }
      },
      destroy: () => {
        for (const thing of things) thing.destroy();
      },
    };
  }

  private coneImage(
    shape: { range: number; nearHalf: number; farHalf: number },
    style: ConeStyle,
  ): Phaser.GameObjects.Image {
    const key = coneKey(shape, style);
    if (!this.scene.textures.exists(key))
      addImageTexture(this.scene.textures, key, coneRaster(shape, style));
    return this.scene.add.image(0, 0, key).setDepth(DEPTH.overlay).setVisible(false);
  }

  // ---- Drawing --------------------------------------------------------------------------------

  render(state: VetEscapeState, alpha: number): number {
    const { status } = this.attempt;
    const a = status === 'running' ? alpha : 1;
    if (state.section !== this.section) {
      for (const stage of this.stages) stage?.show(false);
      this.section = state.section;
      this.stage(state.section, state).show(true);
      this.widthNow = worldWidthOf(state);
    }
    this.widthNow = worldWidthOf(state);
    this.drawCans(state);
    const g = this.meters.clear();
    this.fx.clear();
    if (state.room.kind === 'waiting') this.drawWaiting(state, state.room, g);
    else if (state.room.kind === 'storeroom') this.drawStoreroom(state, state.room, a);
    else this.drawCorridor(state, state.room, a);
    this.drawCat(state, status, a);
    this.drawVet(state);
    this.drawMarks(state);
    if (state.room.kind === 'corridor') {
      return state.room.trolley.body.x + state.room.trolley.body.w / 2 + LOOK_AHEAD;
    }
    return catFeetX(state.cat);
  }

  private drawCans(state: VetEscapeState): void {
    const section = SECTIONS[state.section];
    ROOM_CANS.forEach((can, i) => {
      this.cans[i]?.setVisible(can.section === section && state.cans[i] !== true);
    });
    const last = this.cans[ROOM_CANS.length];
    if (last !== undefined && state.room.kind === 'corridor') {
      const can = state.room.course.can;
      last.place(can.x, can.y, DEPTH_CAN).setVisible(state.cans[ROOM_CANS.length] !== true);
    } else last?.setVisible(false);
  }

  private drawWaiting(
    state: VetEscapeState,
    room: WaitingRoom,
    g: Phaser.GameObjects.Graphics,
  ): void {
    const tuning = tuningOf(state);
    for (const w of room.watchers) {
      const drawing = this.watchers.get(w.id);
      if (drawing === undefined) continue;
      const look = watcherLook(w, state);
      const def = w.id === 'parrot' ? PARROT : w.id === 'rabbit' ? RABBIT : RECEPTIONIST;
      const at = w.id === 'receptionist' ? FLOOR_Y - 4 : VET_FLOOR_Y;
      drawing.actor.play(look.anim);
      drawing.actor.face(look.facing);
      drawing.actor.place(def.x, at, w.id === 'receptionist' ? DEPTH_BACK : DEPTH_COVER);
      const cone = coneOf(w, tuning);
      drawing.cone.setVisible(cone !== null);
      if (cone !== null) {
        drawing.cone
          .setOrigin(w.facing === 1 ? 0 : 1, 0.5)
          .setFlipX(w.facing === -1)
          .setPosition(def.x, def.eyeY);
      }
      const next = turningTo(w);
      drawing.ghost.setVisible(cone !== null && next !== null);
      if (cone !== null && next !== null) {
        drawing.ghost
          .setOrigin(next === 1 ? 0 : 1, 0.5)
          .setFlipX(next === -1)
          .setPosition(def.x, def.eyeY);
      }
      drawMeter(g, def.x, meterTop(w.id), w.meter.level);
    }
  }

  private drawStoreroom(state: VetEscapeState, room: Storeroom, alpha: number): void {
    const g = this.fx;
    room.boxes.forEach((box, i) => {
      const drawing = this.boxes[i];
      if (drawing === undefined) return;
      const look = boxLook(box);
      const shelf = shelfById(box.shelf);
      const x = boxX(shelf);
      const lerped =
        look.anim === 'fall'
          ? lerpPx(this.prev.boxes[i] ?? box.y, box.y, alpha) + BOX_SIZE
          : look.bottom;
      drawing.actor.place(x, lerped, DEPTH_BOX).play(look.anim);
      drawing.sign.setVisible(look.warning);
      if (look.warning) {
        drawing.sign.place(x, 42, DEPTH_SIGN);
        // The lane the box will fall down and a blinking mark on the unit under it.
        const col = boxColumn(shelf);
        const on = Math.floor(state.steps / 6) % 2 === 0;
        g.fillStyle(paletteColour('e'), on ? 0.22 : 0.1).fillRect(
          col.left,
          72,
          col.right - col.left,
          shelf.top - 72,
        );
        g.fillStyle(paletteColour(on ? 'e' : 'f'), 1).fillRect(
          col.left,
          shelf.top - 3,
          col.right - col.left,
          3,
        );
        g.fillStyle(paletteColour('u'), 1).fillRect(col.left + 5, shelf.top - 2, 4, 1);
      }
    });
  }

  private drawCorridor(state: VetEscapeState, room: Corridor, alpha: number): void {
    const t = room.trolley.body;
    const x = lerpPx(this.prev.trolley.x, t.x, alpha);
    const y = lerpPx(this.prev.trolley.y, t.y + t.h, alpha);
    const crashed = state.phase === 'caught';
    this.trolley
      .place(x, y, DEPTH_TROLLEY)
      .show(crashed ? 'tipped' : 'roll', crashed ? 0 : Math.floor(t.x / 5) % 2);
    this.door?.play(state.phase === 'cleared' ? 'open' : 'shut');
  }

  private drawCat(state: VetEscapeState, status: AttemptStatus, alpha: number): void {
    const look = catLook(state, status);
    const corridor = state.room.kind === 'corridor';
    const crashed = corridor && look.sheet === 'cat';
    this.trolley.setVisible(corridor);
    this.cat.setVisible(look.sheet === 'cat');
    this.rider.setVisible(look.sheet === 'cat-ride');
    const x = lerpPx(this.prev.cat.x, catFeetX(state.cat), alpha);
    const y = lerpPx(this.prev.cat.y, catFeetY(state.cat), alpha);
    if (look.sheet === 'cat') {
      // Thrown out of a tipped trolley: beside it, on the floor.
      const spot =
        crashed && state.room.kind === 'corridor'
          ? { x: state.room.trolley.body.x + state.room.trolley.body.w + 10, y: FLOOR_Y }
          : { x, y };
      this.cat.face(state.cat.facing).place(spot.x, spot.y, DEPTH_CAT).play(look.anim);
      if (isHidden(state)) this.cat.sprite.setTint(paletteColour('8'));
      else this.cat.sprite.clearTint();
    } else {
      this.rider.place(x, y, DEPTH_CAT).play(look.anim);
    }
  }

  private drawVet(state: VetEscapeState): void {
    const look = vetLook(state, this.scene.cameras.main.scrollX);
    this.vet.setVisible(look.visible);
    if (look.visible) this.vet.face(1).place(look.x, VET_FLOOR_Y, DEPTH_BACK).play(look.anim);
  }

  /** Three marks at the top: which room of three, screen-fixed. */
  private drawMarks(state: VetEscapeState): void {
    const g = this.marks.clear();
    const marks = sectionMarks(state);
    const mid = BASE_WIDTH / 2;
    const gap = 18;
    const pulse = Math.floor(state.steps / 20) % 2 === 0;
    g.fillStyle(paletteColour('1'), 0.7).fillRect(mid - 32, 34, 64, 16);
    marks.forEach((kind, i) => {
      const x = mid + (i - 1) * gap - 5;
      g.fillStyle(paletteColour('0'), 1).fillRect(x - 1, 36, 12, 12);
      if (kind === 'done') {
        g.fillStyle(paletteColour('j'), 1).fillRect(x, 37, 10, 10);
        g.fillStyle(paletteColour('u'), 1)
          .fillRect(x + 2, 42, 2, 2)
          .fillRect(x + 4, 44, 2, 2)
          .fillRect(x + 6, 40, 2, 4);
      } else if (kind === 'now') {
        g.fillStyle(paletteColour(pulse ? 'v' : 'f'), 1).fillRect(x, 37, 10, 10);
        g.fillStyle(paletteColour('0'), 1)
          .fillRect(x + 4, 39, 2, 6)
          .fillRect(x + 3, 40, 4, 2);
      } else {
        g.fillStyle(paletteColour('p'), 1).fillRect(x, 37, 10, 10);
        g.fillStyle(paletteColour('8'), 1).fillRect(x + 3, 40, 4, 4);
      }
    });
  }

  destroy(): void {
    this.meters.destroy();
    this.marks.destroy();
    this.fx.destroy();
    for (const stage of this.stages) stage?.destroy();
    for (const actor of [this.cat, this.rider, this.trolley, this.vet, ...this.cans])
      actor.destroy();
    for (const b of this.boxes) {
      b.actor.destroy();
      b.sign.destroy();
    }
    for (const d of this.watchers.values()) d.actor.destroy();
  }
}

/** The y of the top of a watcher's meter. */
export function meterTop(id: 'parrot' | 'receptionist' | 'rabbit'): number {
  return id === 'parrot' ? 178 : id === 'receptionist' ? 182 : 204;
}

function drawMeter(g: Phaser.GameObjects.Graphics, x: number, top: number, level: number): void {
  if (level <= 0) return;
  const left = Math.round(x - METER_WIDTH / 2);
  const warn = level > 0.5;
  g.fillStyle(paletteColour('0'), 1).fillRect(left, top, METER_WIDTH, 5);
  g.fillStyle(paletteColour('2'), 1).fillRect(left + 1, top + 1, METER_WIDTH - 2, 3);
  const lit = litSegments(level);
  for (let i = 0; i < lit; i++) {
    g.fillStyle(paletteColour(warn ? 'e' : 'v'), 1).fillRect(left + 1 + i * 2, top + 1, 2, 3);
    if (warn) g.fillStyle(paletteColour('u'), 1).fillRect(left + 1 + i * 2, top + 1, 1, 1);
  }
  g.fillStyle(paletteColour('u'), 1).fillRect(left + 1 + METER_SEGMENTS, top - 1, 1, 1);
  if (warn) {
    const ex = left + METER_WIDTH + 2;
    g.fillStyle(paletteColour('e'), 1).fillRect(ex, top - 3, 2, 5);
    g.fillStyle(paletteColour('e'), 1).fillRect(ex, top + 3, 2, 2);
  }
}

/** Where an event's effect starts: at the thing it happened to, or at the cat. */
function burstAt(event: SimEvent, state: VetEscapeState): { x: number; y: number } {
  const e = event as Partial<{ x: number; y: number }>;
  if (event.type === 'canCollected') return { x: e.x ?? 0, y: (e.y ?? 0) - 4 };
  if (event.type === 'boxWobble') return { x: e.x ?? 0, y: 50 };
  if (event.type === 'boxFall' || event.type === 'boxLanded')
    return { x: e.x ?? 0, y: (e.y ?? 60) - 2 };
  if (e.x !== undefined && e.y !== undefined) return { x: e.x, y: e.y - 2 };
  return { x: catFeetX(state.cat), y: catFeetY(state.cat) - 2 };
}

export function createVetEscapeView(
  scene: MinigameScene<VetEscapeState>,
  attempt: Attempt<VetEscapeState>,
): VetEscapeView {
  return new VetEscapeView(scene, attempt);
}
