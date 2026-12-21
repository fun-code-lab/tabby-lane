// The view of Rising Water (FR-15): draws `RisingWaterState` and its events. The shaft is one
// 480×832 picture (two tile layers); the cat, the moving platforms, the crate, the cans and the
// lifebuoy are sprites and the water is drawn each frame. The camera follows the cat up the shaft
// and keeps the waterline in view while it is close (`shaftScroll`).
//
// What the player has to read is told by shape and not only by colour: the water has a white foam
// line and a wavy surface; before it rises, the line where it will stop is drawn dashed with
// arrows pointing up (blinking at 2 Hz at most, NFR-7) and the shaft shakes a little; the yellow
// ends of a platform say that it moves. Nothing here changes the state.

import type Phaser from 'phaser';
import { SHAFT_HEIGHT, SHAFT_WIDTH } from '../../art/tiles/shaft';
import { WATER_START_Y, WATER_TOP_Y } from '../../core/balance/rising-water';
import type { Attempt, AttemptStatus } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { catFeetX, catFeetY } from '../../core/cat/controller';
import { CANS, CRATE_W, tuningOf, WALL_LEFT, WALL_RIGHT } from '../../core/minigames/rising-water';
import type { RisingWaterEvent, RisingWaterState } from '../../core/minigames/rising-water';
import type { Wave } from '../../core/minigames/rising-water';
import { shaftScroll } from '../camera';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { BASE_HEIGHT } from '../scaling';
import { cue, endedCue, type Cue } from './cue';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = RisingWaterEvent['type'];

export const RISING_WATER_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  grabbed: cue('grab', 'dust'),
  letGo: cue('slip'),
  waveRumble: cue('rumble', 'shake'),
  waveRise: cue('gush'),
  wavePause: cue('lap'),
  splash: cue('splash', 'puff'),
  lifebuoyUsed: cue('ring', 'sparkle'),
  catTossed: cue('toss', 'dust'),
  setback: cue('setback', 'puff'),
  timeLost: cue('setback'),
  soaked: cue('glug', 'puff', 'shake'),
  canCollected: cue('can', 'sparkle'),
  hatchReached: cue('hatch', 'sparkle'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(RISING_WATER_CUES, event.type)
    ? RISING_WATER_CUES[event.type as CuedType]
    : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

export interface CatLook {
  readonly sheet: 'cat' | 'cat-climb';
  readonly anim: string;
  /** The frame to hold, or `null` to let the animation play. */
  readonly frame: number | null;
}

/** The cat: climbing (moving or holding on), tossed by the water, cheering, or as it walks. */
export function catLook(s: RisingWaterState, status: AttemptStatus): CatLook {
  const cat = (anim: string): CatLook => ({ sheet: 'cat', anim, frame: null });
  if (status === 'failed' || s.phase === 'failed') return cat('fail');
  if (status === 'cleared' || s.phase === 'cleared') return cat('cheer');
  if (s.stun > 0) return cat('fail');
  if (s.cat.anim === 'climb') {
    // Holding still on the pipe: the paws stay where they are.
    return { sheet: 'cat-climb', anim: 'climb', frame: s.cat.body.vy === 0 ? 1 : null };
  }
  return cat(s.cat.anim);
}

const COLUMN_W = 8;
export const WATER_COLUMNS = SHAFT_WIDTH / COLUMN_W;
/** Steps the ripples of the surface take to move one column along. */
const RIPPLE_STEPS = 5;

/** A triangle wave of whole numbers between −2 and 2. */
const triangle = (n: number): number => Math.abs((((n % 8) + 8) % 8) - 4) - 2;

/** How far each column of the surface is from the waterline at `steps`, within ±amplitude. */
export function surfaceOffsets(steps: number, amplitude: number): number[] {
  const along = Math.floor(steps / RIPPLE_STEPS);
  return Array.from({ length: WATER_COLUMNS }, (_, i) =>
    Math.round((triangle(i * 3 + along) * amplitude) / 2),
  );
}

/** How wavy the surface is: still while calm or paused, wild while it announces a rise. */
export function waveAmplitude(wave: Wave): number {
  if (wave.phase === 'rumble') return 4;
  if (wave.phase === 'rise') return 3;
  return 2;
}

/** The line where the wave in progress will stop, or `null` while the water is calm or paused. */
export function riseTarget(s: RisingWaterState): number | null {
  const { phase, index } = s.wave;
  if (phase !== 'rumble' && phase !== 'rise') return null;
  const h = tuningOf(s).riseHeight;
  return Math.max(WATER_TOP_Y, WATER_START_Y - (index + 1) * h);
}

/** Steps per half of the target line's blink: 15 steps on and 15 off is 2 Hz, under NFR-7's 3 Hz. */
export const BLINK_STEPS = 15;

/** Whether the target line shows now: blinking while the rumble announces the rise, then steady. */
export function targetShown(s: RisingWaterState): boolean {
  const { phase, phaseStep } = s.wave;
  if (riseTarget(s) === null) return false;
  if (phase === 'rise') return true;
  return Math.floor(phaseStep / BLINK_STEPS) % 2 === 0;
}

export interface LifebuoyIcon {
  readonly anim: 'ready' | 'spent';
}

/** One icon for each lifebuoy the level gives: the ones left are whole, the used ones grey. */
export function lifebuoyIcons(s: RisingWaterState): LifebuoyIcon[] {
  const total = tuningOf(s).lifebuoys;
  return Array.from({ length: total }, (_, i) => ({ anim: i < s.lifebuoys ? 'ready' : 'spent' }));
}

/** How long the ring that saved the cat floats on the water. */
export const RING_STEPS = 120;
/** The splash shows for this many steps. */
export const SPLASH_STEPS = 24;

/** The scroll of the camera for `state`. */
export const scrollFor = (s: RisingWaterState, current: number): number =>
  shaftScroll(current, catFeetY(s.cat), s.wave.waterY, BASE_HEIGHT, SHAFT_HEIGHT);

/** The chain of the crate: links 6 px tall from the top of the shaft to the crate's lid. */
export const CHAIN_LINK = 6;

// ---------------------------------------------------------------------------------------------

const TELEPORT = 12;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

const DEPTH_MOVER = DEPTH.floor;
const DEPTH_WATER = 850;
const DEPTH_HUD = DEPTH.overlay;
const SPLASH_DEPTH = 860;
/** Where on the screen the first lifebuoy icon is: the right edge, the HUD's strip is on the left. */
const ICON_RIGHT = SHAFT_WIDTH - 16;

export class RisingWaterView implements MinigameView<RisingWaterState> {
  readonly worldWidth = SHAFT_WIDTH;
  readonly worldHeight = SHAFT_HEIGHT;

  private readonly cat: Actor;
  private readonly climbCat: Actor;
  private readonly movers: Actor[] = [];
  private readonly cans: Actor[] = [];
  private readonly icons: Actor[] = [];
  private readonly ring: Actor;
  private readonly splashFx: Actor;
  private readonly chain: Phaser.GameObjects.Graphics;
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly target: Phaser.GameObjects.Graphics;
  private readonly images: Phaser.GameObjects.Image[];
  private prev = { catX: 0, catY: 0, movers: [] as { x: number; y: number }[] };
  private splashAt: { x: number; y: number; step: number } | null = null;
  private ringAt: { x: number; step: number } | null = null;

  constructor(
    private readonly scene: MinigameScene<RisingWaterState>,
    private readonly attempt: Attempt<RisingWaterState>,
  ) {
    const state = attempt.state;
    this.images = [
      scene.addMapLayer('shaft', 0, DEPTH.far),
      scene.addMapLayer('shaft', 1, DEPTH.middle),
    ];
    this.chain = scene.add.graphics().setDepth(DEPTH_MOVER - 1);
    state.movers.forEach((mover) => {
      this.movers.push(
        mover.kind === 'crate'
          ? scene.addActor('shaftCrate', 'hang')
          : scene.addActor('shaftPlatform', `w${String(mover.w)}`),
      );
    });
    CANS.forEach(() => this.cans.push(scene.addActor('can', 'shine')));
    this.cat = scene.addActor('cat', 'idle');
    this.climbCat = scene.addActor('cat-climb', 'climb').setVisible(false);
    this.ring = scene.addActor('lifebuoy', 'float').setVisible(false);
    this.splashFx = scene.addActor('splash', 'splash').setVisible(false);
    this.water = scene.add.graphics().setDepth(DEPTH_WATER);
    this.target = scene.add.graphics().setDepth(DEPTH_WATER - 10);
    // The lifebuoys left, in the corner of the screen (the HUD's strip is at the other side).
    lifebuoyIcons(state).forEach((_, i) => {
      const icon = scene.addActor('lifebuoy', 'ready');
      icon.sprite.setScrollFactor(0);
      icon.place(ICON_RIGHT - i * 20, 26, DEPTH_HUD);
      this.icons.push(icon);
    });

    this.capture(state);
    this.render(state, 1);
  }

  capture(state: RisingWaterState): void {
    this.prev = {
      catX: catFeetX(state.cat),
      catY: catFeetY(state.cat),
      movers: state.platforms.map((p) => ({ x: p.x, y: p.y })),
    };
  }

  handle(events: readonly SimEvent[], state: RisingWaterState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      const found = cueFor(event);
      if (found === null) continue;
      const at = burstAt(event as RisingWaterEvent, state);
      if (event.type === 'splash') {
        this.splashAt = { ...at, step: state.steps };
        this.splashFx.setVisible(true).place(at.x, at.y, SPLASH_DEPTH).play('splash', true);
      }
      if (event.type === 'lifebuoyUsed') this.ringAt = { x: at.x, step: state.steps };
      for (const effect of found.effects) {
        if (effect === 'shake') {
          const rumble = event.type === 'waveRumble';
          this.scene.startShake(rumble ? 2 : 3, rumble ? 700 : 160, nowMs);
        } else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  scrollY(state: RisingWaterState, current: number): number {
    return scrollFor(state, current);
  }

  render(state: RisingWaterState, alpha: number): number {
    const { status } = this.attempt;
    const a = status === 'running' ? alpha : 1;

    this.drawMovers(state, a);
    this.drawCans(state);
    this.drawCat(state, status, a);
    this.drawWater(state);
    this.drawTarget(state);
    this.drawExtras(state);
    this.icons.forEach((icon, i) => {
      icon.play(lifebuoyIcons(state)[i]?.anim ?? 'spent');
    });
    return SHAFT_WIDTH / 2;
  }

  private drawMovers(state: RisingWaterState, alpha: number): void {
    const g = this.chain.clear();
    state.movers.forEach((mover, i) => {
      const platform = state.platforms[i];
      const actor = this.movers[i];
      if (platform === undefined || actor === undefined) return;
      const before = this.prev.movers[i] ?? platform;
      const x = lerpPx(before.x, platform.x, alpha);
      const y = lerpPx(before.y, platform.y, alpha);
      // The sprite's anchor is the corner of the solid part, inside its outline.
      actor.place(x, y, DEPTH_MOVER);
      if (mover.kind === 'crate') {
        const cx = Math.round(x + CRATE_W / 2) - 1;
        const top = Math.round(y);
        for (let ly = 0; ly < top; ly += CHAIN_LINK) {
          const long = Math.floor(ly / CHAIN_LINK) % 2 === 0;
          g.fillStyle(paletteColour(long ? '7' : '8'), 1).fillRect(cx, ly, 2, CHAIN_LINK - 1);
          g.fillStyle(paletteColour('1'), 1).fillRect(cx - 1, ly + (long ? 1 : 0), 1, 3);
          g.fillRect(cx + 2, ly + (long ? 1 : 0), 1, 3);
        }
      }
    });
  }

  private drawCans(state: RisingWaterState): void {
    CANS.forEach((can, i) => {
      this.cans[i]?.setVisible(state.cans[i] !== true).place(can.x, can.y, can.y - 1);
    });
  }

  private drawCat(state: RisingWaterState, status: AttemptStatus, alpha: number): void {
    const look = catLook(state, status);
    const [shown, hidden] =
      look.sheet === 'cat' ? [this.cat, this.climbCat] : [this.climbCat, this.cat];
    hidden.setVisible(false);
    shown.setVisible(true).face(state.cat.facing);
    shown.place(
      lerpPx(this.prev.catX, catFeetX(state.cat), alpha),
      lerpPx(this.prev.catY, catFeetY(state.cat), alpha),
    );
    if (look.frame === null) shown.play(look.anim);
    else shown.show(look.anim, look.frame);
  }

  /** The surface (a wavy foam line) and the body of the water, over everything. */
  private drawWater(state: RisingWaterState): void {
    const g = this.water.clear();
    const y = Math.round(state.wave.waterY);
    if (y >= SHAFT_HEIGHT) return;
    const offsets = surfaceOffsets(state.steps, waveAmplitude(state.wave));
    const bottom = SHAFT_HEIGHT + 24;
    g.fillStyle(paletteColour('r'), 1).fillRect(0, y + 6, SHAFT_WIDTH, bottom - y);
    // Deeper bands: a darker stripe every 24 px.
    g.fillStyle(paletteColour('o'), 1);
    for (let by = y + 22; by < bottom; by += 24) g.fillRect(0, by, SHAFT_WIDTH, 3);
    offsets.forEach((offset, i) => {
      const x = i * COLUMN_W;
      const top = y + offset;
      g.fillStyle(paletteColour('r'), 1).fillRect(x, top, COLUMN_W, 8);
      g.fillStyle(paletteColour('g'), 1).fillRect(x, top + 1, COLUMN_W, 4);
      // The foam: a white line on the crest, thicker on the crests (negative offsets).
      g.fillStyle(paletteColour('u'), 1).fillRect(x, top, COLUMN_W, offset < 0 ? 2 : 1);
    });
  }

  /** Where the rising water will stop: a dashed line and arrows pointing up on both walls. */
  private drawTarget(state: RisingWaterState): void {
    const g = this.target.clear();
    const line = riseTarget(state);
    if (line === null || !targetShown(state)) return;
    const y = Math.round(line);
    g.fillStyle(paletteColour('v'), 1);
    for (let x = WALL_LEFT; x < WALL_RIGHT; x += 16) g.fillRect(x, y, 8, 2);
    // Arrows rising along the wall from the water to that line (a triangle and a stem).
    const from = Math.round(state.wave.waterY);
    for (const cx of [WALL_LEFT + 10, WALL_RIGHT - 10]) {
      for (let ay = from - 20; ay > y + 8; ay -= 28) {
        g.fillStyle(paletteColour('1'), 1).fillRect(cx - 5, ay - 1, 11, 9);
        g.fillStyle(paletteColour('v'), 1);
        g.fillTriangle(cx, ay - 2, cx - 5, ay + 5, cx + 5, ay + 5);
        g.fillRect(cx - 1, ay + 5, 3, 3);
      }
    }
  }

  /** The ring that floats on the water after a save, and the splash of a touch. */
  private drawExtras(state: RisingWaterState): void {
    const ring = this.ringAt;
    const ringShown = ring !== null && state.steps - ring.step < RING_STEPS;
    this.ring.setVisible(ringShown);
    if (ring !== null && ringShown) {
      this.ring.place(ring.x, Math.min(SHAFT_HEIGHT, state.wave.waterY + 8), SPLASH_DEPTH);
    }
    const splash = this.splashAt;
    const splashShown = splash !== null && state.steps - splash.step < SPLASH_STEPS;
    this.splashFx.setVisible(splashShown);
    if (splash !== null && splashShown) this.splashFx.place(splash.x, splash.y, SPLASH_DEPTH);
  }

  destroy(): void {
    this.chain.destroy();
    this.water.destroy();
    this.target.destroy();
    for (const image of this.images) image.destroy();
    for (const actor of [
      this.cat,
      this.climbCat,
      this.ring,
      this.splashFx,
      ...this.movers,
      ...this.cans,
      ...this.icons,
    ]) {
      actor.destroy();
    }
  }
}

/** Where an event's effect starts: at its place, the water's edge, or the cat. */
function burstAt(event: RisingWaterEvent, state: RisingWaterState): { x: number; y: number } {
  switch (event.type) {
    case 'waveRumble':
    case 'waveRise':
    case 'wavePause':
      return { x: SHAFT_WIDTH / 2, y: event.waterY };
    case 'timeLost':
    case 'action':
    case 'crouched':
      return { x: catFeetX(state.cat), y: catFeetY(state.cat) - 2 };
    case 'canCollected':
      return { x: event.x, y: event.y - 4 };
    default:
      return { x: event.x, y: event.y - 2 };
  }
}

export function createRisingWaterView(
  scene: MinigameScene<RisingWaterState>,
  attempt: Attempt<RisingWaterState>,
): RisingWaterView {
  return new RisingWaterView(scene, attempt);
}
