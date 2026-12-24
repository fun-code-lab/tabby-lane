// The scene of the street (FR-3, SPEC §6.6): the hub the cat walks along. Like the minigame scene
// it owns a fixed-step loop and draws the state between two steps by interpolation; it reads the
// street and never changes it, except by stepping it with the input it is given.
//
// Two ways to run: `live` (the loop steps the street from real time and `source`, the player's
// input) and `manual` (nothing moves until `advance` is called: the E2E hook and screenshots).
// Every step's events go to `onEvent` (P2.S11 opens the place card on `enterPlace`) and to the
// effects. P2.S11 puts the menus around this scene.

import { artRegistry, hexToRgb, paletteEntry } from '../art';
import { laundryRig } from '../art/rigs/laundry';
import {
  LAUNDRY_ORIGIN,
  LAYER_FOREGROUND,
  LAYER_SKYLINE,
  LAYER_SKY_DAY,
  LAYER_SKY_NIGHT,
  LAYER_WORLD,
  PARALLAX,
  STREET_FRONTS,
  STREET_LAMPS,
  STREET_PROPS,
  STREET_WINDOWS,
} from '../art/tiles/street';
import { catFeetX, catFeetY } from '../core/cat/controller';
import { GROUND_Y, LAMP_GLOW, NIGHT_DARKNESS, PIGEON_LINE_MIN } from '../core/balance/street';
import type { GameInput } from '../core/game-input';
import { NO_INPUT } from '../core/game-input';
import { createFixedStep, type FixedStep } from '../core/math/fixed-step';
import type { PlaceStatus } from '../core/street/gates';
import type { PlaceId } from '../core/street/places';
import type { StreetEvent, StreetState } from '../core/street/street';
import { stepStreet } from '../core/street/street';
import { followScroll } from './camera';
import type { MotionSettings } from './effects';
import { DEPTH } from './layers';
import { RigPlayer } from './rig-player';
import { BASE_HEIGHT, BASE_WIDTH } from './scaling';
import type { Actor } from './scene-base';
import { SceneBase } from './scene-base';
import {
  glowAlpha,
  markerAnimation,
  markerBob,
  nightLevel,
  nightTint,
  pigeonAnimation,
  streetCueFor,
  windowShown,
} from './street-cues';
import { buildTextures } from './textures';

export const STREET_SCENE_KEY = 'street';

export interface StreetSceneData {
  readonly street: StreetState;
  /** What each place's marker shows (open, locked, coming soon). */
  readonly status: (place: PlaceId) => PlaceStatus;
  /** `live` steps by real time from `source`; `manual` waits for `advance`. */
  readonly mode: 'live' | 'manual';
  /** The player's input for one step (live mode). */
  readonly source?: () => GameInput;
  /** Called with every event of every step, after the effects. */
  readonly onEvent?: (event: StreetEvent) => void;
  readonly motion?: MotionSettings;
  /**
   * Which sky to show: always the day or always the night (the moth minigame's street), or, when
   * omitted, the evening that falls as the cat walks east (`nightLevel`).
   */
  readonly time?: 'day' | 'night';
}

/**
 * Draw depths. The furniture sorts by its feet and the pigeons by their line of pavement, also in
 * flight. The cat keeps the depth of the floor it walks on, not that of its feet, so a jump never
 * takes it behind them. The poles of the foreground layer pass in front of everyone.
 */
const DEPTH_CAT = GROUND_Y + 1;
const DEPTH_WINDOW = DEPTH.middle + 1;
const DEPTH_LAUNDRY = DEPTH.middle + 2;
const DEPTH_GLOW = DEPTH.floor;
/** The night: its sky between the day sky and the skyline, its dimming over the walls, and the lamp light over the dimming. */
const DEPTH_SKY_NIGHT = DEPTH.far + 0.5;
const DEPTH_DIM = DEPTH.middle + 0.5;
const DEPTH_LIGHT = DEPTH.middle + 3;
/** Markers: over the furniture, behind the cat and the pigeons. */
const DEPTH_MARKER = PIGEON_LINE_MIN - 1;

/** Steps (in px) beyond which two positions are a jump, not a move: drawn without interpolation. */
const TELEPORT = 12;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

interface MarkerDrawing {
  readonly place: PlaceId;
  readonly x: number;
  readonly y: number;
  readonly marker: Actor;
  readonly glow: Actor;
  readonly animation: 'open' | 'locked';
}

/** What the night adds, built the first time the cat gets that far east (or at once, for a night street). */
interface NightLayers {
  readonly sky: Phaser.GameObjects.Image;
  readonly dim: Phaser.GameObjects.Rectangle;
  readonly cones: readonly Actor[];
}

export class StreetScene extends SceneBase {
  private config: StreetSceneData | null = null;
  private fixed: FixedStep = createFixedStep();
  private scroll = 0;
  private clockMs = 0;
  private cat!: Actor;
  private pigeons: Actor[] = [];
  private windows: Actor[] = [];
  private props: Actor[] = [];
  private night: NightLayers | null = null;
  private level = -1;
  private markers: MarkerDrawing[] = [];
  private laundry: RigPlayer | null = null;
  private beforeCat = { x: 0, y: 0 };
  private beforePigeons: number[] = [];
  /** Events of the most recent step (for tests and the debug state). */
  lastEvents: readonly StreetEvent[] = [];
  /** The session holds the street still (a card or the pause menu is open); drawing goes on. */
  paused = false;

  constructor() {
    super(STREET_SCENE_KEY);
  }

  init(data: StreetSceneData): void {
    this.config = data;
  }

  get street(): StreetState {
    if (this.config === null) throw new Error('StreetScene: started without data');
    return this.config.street;
  }

  get mode(): 'live' | 'manual' {
    return this.config?.mode ?? 'manual';
  }

  create(): void {
    const data = this.config;
    if (data === null) throw new Error('StreetScene: started without data');
    buildTextures(this.textures, this.anims, artRegistry);
    this.initBase(data.motion);
    this.clockMs = 0;
    this.fixed = createFixedStep();
    this.scroll = 0;
    this.pigeons = [];
    this.windows = [];
    this.props = [];
    this.night = null;
    this.level = -1;
    this.markers = [];
    this.laundry = null;
    const street = data.street;

    // Background: sky and skyline scroll slower than the world; the poles pass in front.
    this.addMapLayer('street', LAYER_SKY_DAY, DEPTH.far, PARALLAX.sky);
    this.addMapLayer('street', LAYER_SKYLINE, DEPTH.far + 1, PARALLAX.skyline);
    this.addMapLayer('street', LAYER_WORLD, DEPTH.middle, PARALLAX.world);
    this.addMapLayer('street', LAYER_FOREGROUND, DEPTH.foreground, PARALLAX.foreground);

    // Furniture against the buildings, and the windows whose light comes and goes.
    for (const prop of STREET_PROPS) {
      if (prop.x < street.width) {
        this.props.push(this.addActor(prop.sheet, 'still').place(prop.x, prop.y, prop.y));
      }
    }
    for (const window of STREET_WINDOWS) {
      this.windows.push(
        this.addActor('windowLit', 'lit').place(window.x + 16, window.y + 31, DEPTH_WINDOW),
      );
    }

    // The laundry line sways (still under reduced motion).
    this.laundry = new RigPlayer(this, laundryRig, LAUNDRY_ORIGIN.x, LAUNDRY_ORIGIN.y, 'sway');
    this.laundry.container.setDepth(DEPTH_LAUNDRY);

    // Place markers: a paw and a glow where the cat may enter, a padlock where it may not.
    for (const front of STREET_FRONTS) {
      const place = street.places.find((candidate) => candidate.id === front.place);
      if (place === undefined) continue;
      const animation = markerAnimation(data.status(place.id));
      const marker = this.addActor('placeMarker', animation).place(
        front.x,
        front.markerY,
        DEPTH_MARKER,
      );
      const glow = this.addActor('placeGlow', 'still').place(front.x, 252, DEPTH_GLOW);
      this.markers.push({ place: place.id, x: front.x, y: front.markerY, marker, glow, animation });
    }

    for (const pigeon of street.pigeons) {
      this.pigeons.push(this.addActor('pigeon', 'peck').place(pigeon.x, pigeon.y));
    }
    this.cat = this.addActor('cat', 'idle');

    this.cameras.main.setBackgroundColor('#000000').setRoundPixels(true);
    this.capture();
    this.drawFrame(1, 0);
    this.events.once('shutdown', () => {
      this.laundry?.destroy();
      this.laundry = null;
    });
  }

  override update(_time: number, deltaMs: number): void {
    const data = this.config;
    if (data === null) return;
    this.clockMs += deltaMs;
    let alpha = 1;
    if (data.mode === 'live' && !this.paused) {
      const source = data.source;
      alpha = this.fixed.advance(deltaMs / 1000, () => {
        this.stepOnce(source ? source() : NO_INPUT);
      });
    }
    this.drawFrame(alpha, deltaMs);
  }

  /** The sky, the dimming and the lamps of the night, built when they are first needed. */
  private buildNight(): NightLayers {
    const { hex } = paletteEntry('1') ?? { hex: '#000000' };
    const [r, g, b] = hexToRgb(hex);
    const sky = this.addMapLayer('street', LAYER_SKY_NIGHT, DEPTH_SKY_NIGHT, PARALLAX.sky);
    const dim = this.add
      .rectangle(0, 0, BASE_WIDTH, BASE_HEIGHT, (r << 16) | (g << 8) | b)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH_DIM);
    const cones = STREET_LAMPS.map((lamp) =>
      this.addActor('lampCone', 'still').place(lamp.x, lamp.y, DEPTH_LIGHT),
    );
    return { sky, dim, cones };
  }

  /** Shows the night at `level` (0..1): the one place the day and the night differ. */
  private applyNight(level: number): void {
    if (level === this.level) return;
    this.level = level;
    const night = level > 0 ? (this.night ??= this.buildNight()) : this.night;
    night?.sky.setAlpha(level);
    night?.dim.setAlpha(NIGHT_DARKNESS * level);
    for (const cone of night?.cones ?? [])
      cone.sprite.setAlpha(LAMP_GLOW * level).setVisible(level > 0);
    const tint = nightTint(level);
    for (const actor of [...this.props, ...this.pigeons]) actor.sprite.setTint(tint);
  }

  /** One simulation step with `input`; the effects and `onEvent` see the events. */
  stepOnce(input: GameInput): readonly StreetEvent[] {
    const street = this.street;
    this.capture();
    const events = stepStreet(street, input);
    this.lastEvents = events;
    for (const event of events) {
      const found = streetCueFor(event);
      if (found !== null) {
        const at = this.cueAt(event);
        for (const effect of found.effects) this.effects.burst(effect, at.x, at.y - 2);
        if (found.sound !== null) this.events.emit('cue', found.sound);
      }
      this.config?.onEvent?.(event);
    }
    return events;
  }

  /** Manual mode: `steps` steps, each with `input(i)`. Draws the result once. */
  advance(steps: number, input: (index: number) => GameInput = () => NO_INPUT): void {
    for (let i = 0; i < steps; i++) this.stepOnce(input(i));
    this.drawFrame(1, 0);
  }

  private cueAt(event: StreetEvent): { x: number; y: number } {
    const e = event as { x?: unknown; y?: unknown };
    if (typeof e.x === 'number' && typeof e.y === 'number') return { x: e.x, y: e.y };
    const cat = this.street.cat;
    return { x: catFeetX(cat), y: catFeetY(cat) };
  }

  private capture(): void {
    const street = this.street;
    this.beforeCat = { x: catFeetX(street.cat), y: catFeetY(street.cat) };
    this.beforePigeons = street.pigeons.map((pigeon) => pigeon.x);
  }

  private drawFrame(alpha: number, deltaMs: number): void {
    const data = this.config;
    if (data === null) return;
    const street = data.street;
    const reduced = this.motion.settings.reducedMotion;

    // The cat.
    const cat = street.cat;
    const catX = lerpPx(this.beforeCat.x, catFeetX(cat), alpha);
    const catY = lerpPx(this.beforeCat.y, catFeetY(cat), alpha);
    this.cat.play(cat.anim);
    this.cat.face(cat.facing);
    this.cat.place(catX, catY, DEPTH_CAT);

    // Pigeons: on the pavement, or in the air over it.
    street.pigeons.forEach((pigeon, index) => {
      const actor = this.pigeons[index];
      if (actor === undefined) return;
      const x = lerpPx(this.beforePigeons[index] ?? pigeon.x, pigeon.x, alpha);
      actor.play(pigeonAnimation(pigeon, street.steps));
      actor.face(pigeon.facing);
      actor.place(x, pigeon.y - pigeon.lift, pigeon.y);
    });

    // The evening, and the windows with the light on.
    const level =
      data.time === 'night' ? 1 : data.time === 'day' ? 0 : nightLevel(catFeetX(street.cat));
    this.applyNight(level);
    street.windows.forEach((window, index) => {
      this.windows[index]?.setVisible(windowShown(window.lit, index, level));
    });

    // Markers float and bob; the glow under an open place brightens as the cat comes close.
    const bob = markerBob(this.clockMs, reduced);
    for (const m of this.markers) {
      const status = data.status(m.place);
      m.marker.place(m.x, m.y + bob, DEPTH_MARKER);
      m.glow.sprite.setAlpha(glowAlpha(status, street.nearPlace === m.place));
    }

    if (!reduced) this.laundry?.update(deltaMs);

    this.scroll = followScroll(this.scroll, catX, BASE_WIDTH, street.width);
    this.cameras.main.setScroll(this.scroll, 0);
    this.effects.update(deltaMs);
  }
}
