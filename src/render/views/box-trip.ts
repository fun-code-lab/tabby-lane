// The view of The Travelling Box (FR-10): draws `BoxTripState` and its events. The lobby comes
// from the art of P1.S6 (three tile layers and props), the cat and the watchers are sprites, every
// vision cone is a hatched wedge (NFR-7: not by colour alone) and every detection meter is a
// segmented bar with a tick at the "noticed" level and a "!" once it is passed. Nothing here
// changes the state.

import type Phaser from 'phaser';
import { artRegistry } from '../../art';
import type { TileMap } from '../../art/format';
import { NO_TILE } from '../../art/format';
import {
  FLOOR_TOP,
  FOREGROUND_PLANT_COL,
  FOREGROUND_PLANT_ROW,
  FOREGROUND_PLANT_TILES,
  LAYER_BACK,
  LAYER_FOREGROUND,
  LAYER_MIDDLE,
  LOBBY_PROPS,
  WALK_Y,
} from '../../art/tiles/lobby';
import { EYE_HEIGHT, TURN_TELEGRAPH_STEPS } from '../../core/balance/box-trip';
import type { Attempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  BOX_DROP_X,
  CANS,
  FLOOR_Y,
  LIFT_X,
  LOBBY_W,
  coneOf,
  tuningOf,
} from '../../core/minigames/box-trip';
import type { BoxTripState, Watcher } from '../../core/minigames/box-trip';
import { coneKey, coneRaster, type ConeStyle } from '../cone-art';
import { paletteColour, type BurstKind } from '../effects';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import { DEPTH } from '../layers';
import type { Actor } from '../scene-base';
import { addImageTexture, packTilemapLayer, tilemapLayerKey } from '../textures';

// ---------------------------------------------------------------------------------------------
// Cues: what every event of the minigame shows and sounds like

/** A visual effect an event can start. */
export type EffectCue = BurstKind | 'shake' | 'flash';

export interface Cue {
  readonly effects: readonly EffectCue[];
  /** A sound name for the audio layer (P2.S12 plays it); `null` when the event is silent. */
  readonly sound: string | null;
}

export const BOX_TRIP_EFFECTS: readonly EffectCue[] = [
  'dust',
  'puff',
  'sparkle',
  'exclaim',
  'shake',
  'flash',
];

type CuedType =
  | 'jumped'
  | 'landed'
  | 'crouched'
  | 'action'
  | 'turnStart'
  | 'turned'
  | 'watcherEnter'
  | 'watcherLeave'
  | 'spotPicked'
  | 'spotDropped'
  | 'noticed'
  | 'caught'
  | 'setback'
  | 'canCollected'
  | 'hid'
  | 'carryStart'
  | 'catDropped'
  | 'checkpoint'
  | 'liftReached'
  | 'timeLost';

const cue = (sound: string | null, ...effects: EffectCue[]): Cue => ({ effects, sound });

/** Every event type of the minigame, each with an effect, a sound or both (a test pins this). */
export const BOX_TRIP_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  turnStart: cue('creak'),
  turned: cue('turn'),
  watcherEnter: cue('door'),
  watcherLeave: cue('door'),
  spotPicked: cue('rustle', 'dust'),
  spotDropped: cue('thud', 'dust'),
  noticed: cue('notice', 'exclaim'),
  caught: cue('caught', 'puff', 'shake', 'flash'),
  setback: cue('setback', 'puff'),
  canCollected: cue('can', 'sparkle'),
  hid: cue('hide'),
  carryStart: cue('lifted', 'dust'),
  catDropped: cue('thud', 'dust'),
  checkpoint: cue('checkpoint', 'sparkle'),
  liftReached: cue('lift', 'sparkle'),
  timeLost: cue('setback'),
};

/** What the end of the attempt shows: a clear sparkles, a fail puffs, quitting is only a sound. */
const ENDED: Readonly<Record<'cleared' | 'failed' | 'quit', Cue>> = {
  cleared: cue('clear', 'sparkle'),
  failed: cue('fail', 'puff'),
  quit: cue('quit'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') {
    const status = (event as { status?: unknown }).status;
    return status === 'cleared' || status === 'failed' || status === 'quit' ? ENDED[status] : null;
  }
  return (BOX_TRIP_CUES as Readonly<Record<string, Cue | undefined>>)[event.type] ?? null;
}

/** Where an event happened, in lobby pixels: its own x and y, else the watcher or the cat. */
export function cueAnchor(event: SimEvent, state: BoxTripState): { x: number; y: number } {
  const e = event as { x?: unknown; y?: unknown; watcher?: unknown };
  const catX = state.cat.body.x + state.cat.body.w / 2;
  const catY = state.cat.body.y + state.cat.body.h;
  if (typeof e.watcher === 'string') {
    const w = state.watchers.find((candidate) => candidate.id === e.watcher);
    // Over the watcher's head, where the "!" is.
    if (w !== undefined) return { x: w.x, y: FLOOR_Y - 44 };
  }
  if (typeof e.x === 'number') return { x: e.x, y: typeof e.y === 'number' ? e.y : FLOOR_Y };
  return { x: catX, y: catY };
}

// ---------------------------------------------------------------------------------------------
// Poses: which animation each character plays

export interface CatPose {
  readonly anim: string;
  /** Pixels above the floor line the cat is drawn at on top of its own position (being carried). */
  readonly lift: number;
}

/** The cat's animation in this state. The cat sheet has an animation of each name. */
export function catPose(state: BoxTripState, failed: boolean): CatPose {
  if (state.phase === 'cleared') return { anim: 'cheer', lift: 0 };
  if (state.phase === 'caught' || state.phase === 'fetch') return { anim: 'fail', lift: 0 };
  if (state.phase === 'carry') return { anim: 'fail', lift: 14 };
  if (failed) return { anim: 'fail', lift: 0 };
  const box = state.spots.find((spot) => spot.id === 'box');
  if (box?.wornOffset != null && state.cat.crouched) return { anim: 'hideBox', lift: 0 };
  return { anim: state.cat.anim, lift: 0 };
}

export interface WatcherPose {
  readonly visible: boolean;
  /** An animation of the human sheet: idle, walk, turn, notice or carry. */
  readonly anim: 'idle' | 'walk' | 'turn' | 'notice' | 'carry';
}

export function watcherPose(state: BoxTripState, w: Watcher): WatcherPose {
  if (!w.present || w.action === 'away') return { visible: false, anim: 'idle' };
  if (w.id === 'concierge') {
    if (state.phase === 'caught') return { visible: true, anim: 'notice' };
    if (state.phase === 'fetch') return { visible: true, anim: 'walk' };
    if (state.phase === 'carry') return { visible: true, anim: 'carry' };
  }
  switch (w.action) {
    case 'turn':
      return { visible: true, anim: 'turn' };
    case 'walk':
      return { visible: true, anim: w.carrying === null ? 'walk' : 'carry' };
    case 'interact':
    case 'carry':
      return { visible: true, anim: 'carry' };
    case 'fetch':
      return { visible: true, anim: 'walk' };
    default:
      return { visible: true, anim: w.meter.noticed ? 'notice' : 'idle' };
  }
}

/** How far a turning watcher is, 0 (just started) to 1 (about to flip), or `null` when not turning. */
export function turnProgress(w: Watcher): number | null {
  if (w.action !== 'turn' || !w.present) return null;
  return Math.min(1, w.legStep / TURN_TELEGRAPH_STEPS);
}

// ---------------------------------------------------------------------------------------------
// The segmented meter above a watcher

export const METER_SEGMENTS = 8;
export const METER_WIDTH = METER_SEGMENTS * 2 + 2;

/** How many of the 8 segments are lit for a meter level (0–1): any level above 0 lights one. */
export const litSegments = (level: number): number =>
  level <= 0 ? 0 : Math.min(METER_SEGMENTS, Math.ceil(level * METER_SEGMENTS));

// ---------------------------------------------------------------------------------------------

/** Steps (in px) beyond which two positions are a jump, not a move: drawn without interpolation. */
const TELEPORT = 12;

const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

/** Sprite sheet of each hiding spot, or none when the art draws it itself. */
const SPOT_SHEETS: Readonly<Record<string, string | undefined>> = {
  box: 'cardboardBox',
  basket: 'laundryBasket',
  plant: 'plant',
  pram: 'pram',
  tallPlant: undefined,
};

const DEPTH_PROP = FLOOR_Y - 1;
const DEPTH_WATCHER = FLOOR_Y;
const DEPTH_CAT = FLOOR_Y + 1;
const DEPTH_CARRIED = FLOOR_Y + 2;
const DEPTH_METER = DEPTH.overlay + 5;

/** The foreground layer without the potted plant, for difficulties that have no tall-plant spot. */
const FOREGROUND_NO_PLANT = 'lobby/layer2-noplant';

function mapWithoutPlant(map: TileMap): TileMap {
  const layers = map.layers.map((layer, index) => {
    if (index !== LAYER_FOREGROUND) return layer;
    const copy = [...layer];
    for (let row = 0; row < FOREGROUND_PLANT_TILES.rows; row++) {
      for (let col = 0; col < FOREGROUND_PLANT_TILES.cols; col++) {
        copy[(FOREGROUND_PLANT_ROW + row) * map.width + FOREGROUND_PLANT_COL + col] = NO_TILE;
      }
    }
    return copy;
  });
  return { ...map, layers };
}

interface WatcherDrawing {
  readonly actor: Actor;
  readonly cone: Phaser.GameObjects.Image;
  readonly ghost: Phaser.GameObjects.Image;
}

export class BoxTripView implements MinigameView<BoxTripState> {
  readonly worldWidth = LOBBY_W;

  private readonly cat: Actor;
  private readonly watchers = new Map<string, WatcherDrawing>();
  private readonly spots = new Map<string, Actor>();
  private readonly cans: Actor[] = [];
  private readonly trolley: Actor;
  private readonly lift: Actor;
  private readonly meters: Phaser.GameObjects.Graphics;
  /** Positions before the last step, for interpolation. */
  private readonly before = new Map<string, number>();
  private readonly spotDy = new Map<string, number>();

  constructor(
    private readonly scene: MinigameScene<BoxTripState>,
    private readonly attempt: Attempt<BoxTripState>,
  ) {
    const state = attempt.state;
    const tuning = tuningOf(state);
    const map = artRegistry.tilemaps.find((candidate) => candidate.id === 'lobby');
    const tileset = artRegistry.tilesets.find((candidate) => candidate.id === map?.tileset);
    if (map === undefined || tileset === undefined) throw new Error('The lobby art is missing');

    // Background: the back wall scrolls slower than the camera; the foreground passes in front.
    scene.addMapLayer(map.id, LAYER_BACK, DEPTH.far, 0.85);
    scene.addMapLayer(map.id, LAYER_MIDDLE, DEPTH.middle);
    const hasTallPlant = state.spots.some((spot) => spot.id === 'tallPlant');
    if (!hasTallPlant && !scene.textures.exists(FOREGROUND_NO_PLANT)) {
      addImageTexture(
        scene.textures,
        FOREGROUND_NO_PLANT,
        packTilemapLayer(mapWithoutPlant(map), tileset, LAYER_FOREGROUND),
      );
    }
    scene.addMapLayer(
      map.id,
      LAYER_FOREGROUND,
      DEPTH.foreground,
      1,
      hasTallPlant ? tilemapLayerKey(map.id, LAYER_FOREGROUND) : FOREGROUND_NO_PLANT,
    );

    // Props that never change: the desk, the mailboxes, the lamps. The lift is always open (the
    // goal), the trolley is dynamic (the courier wheels the box away on it).
    for (const prop of LOBBY_PROPS) {
      if (prop.hiding || prop.sheet === 'can' || prop.sheet === 'trolley') continue;
      const animation = prop.sheet === 'lift' ? 'open' : prop.animation;
      scene.addActor(prop.sheet, animation).place(prop.x, prop.y, prop.y);
    }
    const trolleyProp = LOBBY_PROPS.find((prop) => prop.sheet === 'trolley');
    this.trolley = scene
      .addActor('trolley', 'still')
      .place(trolleyProp?.x ?? 660, FLOOR_Y, DEPTH_PROP - 1);
    this.lift = scene.addActor('lift', 'open').place(LIFT_X, FLOOR_TOP, FLOOR_TOP);

    // Hiding spots, from the state (a difficulty has fewer of them).
    for (const spot of state.spots) {
      const sheet = SPOT_SHEETS[spot.id];
      if (sheet === undefined) continue;
      const artProp = LOBBY_PROPS.find((prop) => prop.sheet === sheet);
      this.spotDy.set(spot.id, (artProp?.y ?? FLOOR_Y) - WALK_Y);
      this.spots.set(spot.id, scene.addActor(sheet, 'still'));
    }

    CANS.forEach(() => this.cans.push(scene.addActor('can', 'shine')));
    this.cat = scene.addActor('cat', 'idle');
    for (const id of ['concierge', 'neighbour', 'courier'] as const) {
      const actor = scene.addActor(id, 'idle');
      const solid = this.coneImage(tuning.cone, 'solid');
      const ghost = this.coneImage(tuning.cone, 'ghost');
      this.watchers.set(id, { actor, cone: solid, ghost });
    }
    this.meters = scene.add.graphics().setDepth(DEPTH_METER);
    this.capture(state);
    this.render(state, 1);
  }

  private coneImage(
    shape: { range: number; nearHalf: number; farHalf: number },
    style: ConeStyle,
  ): Phaser.GameObjects.Image {
    const key = coneKey(shape, style);
    if (!this.scene.textures.exists(key)) {
      addImageTexture(this.scene.textures, key, coneRaster(shape, style));
    }
    return this.scene.add.image(0, 0, key).setDepth(DEPTH.overlay).setVisible(false);
  }

  capture(state: BoxTripState): void {
    this.before.set('catX', state.cat.body.x + state.cat.body.w / 2);
    this.before.set('catY', state.cat.body.y + state.cat.body.h);
    for (const w of state.watchers) this.before.set(w.id, w.x);
    for (const spot of state.spots) this.before.set(spot.id, spot.cover.x + spot.cover.w / 2);
  }

  handle(events: readonly SimEvent[], state: BoxTripState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      const found = cueFor(event);
      if (found === null) continue;
      const at = cueAnchor(event, state);
      for (const effect of found.effects) {
        if (effect === 'shake') this.scene.startShake(3, 160, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y - 2);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  private at(key: string, cur: number, alpha: number): number {
    return lerpPx(this.before.get(key) ?? cur, cur, alpha);
  }

  render(state: BoxTripState, alpha: number): number {
    const failed = this.attempt.status === 'failed';

    // The cat.
    const catCurX = state.cat.body.x + state.cat.body.w / 2;
    const catCurY = state.cat.body.y + state.cat.body.h;
    const catX = this.at('catX', catCurX, alpha);
    const catY = this.at('catY', catCurY, alpha);
    const pose = catPose(state, failed);
    const hidden = state.cover === 'hidden' && state.phase === 'play';
    this.cat.play(pose.anim);
    this.cat.face(state.cat.facing);
    this.cat.place(catX, catY - pose.lift, state.phase === 'carry' ? DEPTH_CARRIED : DEPTH_CAT);
    // A hidden cat is shaded as well as sitting inside its cover (the position says it too).
    if (hidden) this.cat.sprite.setTint(paletteColour('8'));
    else this.cat.sprite.clearTint();

    // Hiding spots follow their cover box; a worn box is part of the cat's own animation.
    for (const spot of state.spots) {
      const actor = this.spots.get(spot.id);
      if (actor === undefined) continue;
      const worn = spot.wornOffset !== null && spot.id === 'box';
      actor.setVisible(!worn);
      const cx = this.at(spot.id, spot.cover.x + spot.cover.w / 2, alpha);
      const dy = this.spotDy.get(spot.id) ?? 0;
      actor.place(cx, spot.cover.y + spot.cover.h + dy, spot.carried ? DEPTH_CARRIED : DEPTH_PROP);
    }
    // The trolley stays under the box once the courier has used it.
    const box = state.spots.find((spot) => spot.id === 'box');
    if (box !== undefined && (box.carried || box.cover.x + box.cover.w / 2 === BOX_DROP_X)) {
      this.trolley.place(
        this.at('box', box.cover.x + box.cover.w / 2, alpha),
        FLOOR_Y,
        DEPTH_PROP - 1,
      );
    }

    // Cans.
    CANS.forEach((can, index) => {
      const actor = this.cans[index];
      if (actor === undefined) return;
      actor.place(can.x, can.y, DEPTH_PROP).setVisible(state.cans[index] !== true);
    });

    // Watchers, their cones and their meters.
    const tuning = tuningOf(state);
    const g = this.meters.clear();
    for (const w of state.watchers) {
      const drawing = this.watchers.get(w.id);
      if (drawing === undefined) continue;
      const wp = watcherPose(state, w);
      const x = this.at(w.id, w.x, alpha);
      drawing.actor.setVisible(wp.visible);
      if (wp.visible) {
        drawing.actor.play(wp.anim);
        drawing.actor.face(w.facing);
        drawing.actor.place(x, FLOOR_Y, DEPTH_WATCHER);
      }

      const cone = coneOf(w, tuning);
      const eyeY = FLOOR_Y - EYE_HEIGHT;
      drawing.cone.setVisible(cone !== null);
      if (cone !== null) {
        drawing.cone
          .setOrigin(w.facing === 1 ? 0 : 1, 0.5)
          .setFlipX(w.facing === -1)
          .setPosition(Math.round(x), eyeY);
      }
      const turning = turnProgress(w);
      drawing.ghost.setVisible(cone !== null && turning !== null);
      if (cone !== null && turning !== null) {
        // Where the watcher will look next: the other way round, dotted.
        const next = w.facing === 1 ? -1 : 1;
        drawing.ghost
          .setOrigin(next === 1 ? 0 : 1, 0.5)
          .setFlipX(next === -1)
          .setPosition(Math.round(x), eyeY);
      }
      if (wp.visible && !w.busy) this.drawMeter(g, Math.round(x), w);
    }

    return catX;
  }

  private drawMeter(g: Phaser.GameObjects.Graphics, x: number, w: Watcher): void {
    const level = w.meter.level;
    if (level <= 0) return;
    const left = x - METER_WIDTH / 2;
    const top = FLOOR_Y - 48 - 9;
    const warn = level > 0.5;
    // Frame and empty bar.
    g.fillStyle(paletteColour('0'), 1).fillRect(left, top, METER_WIDTH, 5);
    g.fillStyle(paletteColour('2'), 1).fillRect(left + 1, top + 1, METER_WIDTH - 2, 3);
    // Lit segments: yellow below the notice level, red with a bright top row above it.
    const lit = litSegments(level);
    for (let i = 0; i < lit; i++) {
      g.fillStyle(paletteColour(warn ? 'e' : 'v'), 1).fillRect(left + 1 + i * 2, top + 1, 2, 3);
      if (warn) g.fillStyle(paletteColour('u'), 1).fillRect(left + 1 + i * 2, top + 1, 1, 1);
    }
    // The tick of the "noticed" level above the middle of the bar.
    g.fillStyle(paletteColour('u'), 1).fillRect(left + 1 + METER_SEGMENTS, top - 1, 1, 1);
    // The "!" beside the bar once it is past the notice level (a shape, not only a colour).
    if (warn) {
      const ex = left + METER_WIDTH + 2;
      g.fillStyle(paletteColour('e'), 1).fillRect(ex, top - 3, 2, 5);
      g.fillStyle(paletteColour('e'), 1).fillRect(ex, top + 3, 2, 2);
    }
  }

  destroy(): void {
    this.meters.destroy();
    for (const drawing of this.watchers.values()) {
      drawing.actor.destroy();
      drawing.cone.destroy();
      drawing.ghost.destroy();
    }
    for (const actor of this.spots.values()) actor.destroy();
    for (const actor of this.cans) actor.destroy();
    this.cat.destroy();
    this.trolley.destroy();
    this.lift.destroy();
  }
}

export function createBoxTripView(
  scene: MinigameScene<BoxTripState>,
  attempt: Attempt<BoxTripState>,
): BoxTripView {
  return new BoxTripView(scene, attempt);
}
