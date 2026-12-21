// The view of Quiet, Please (FR-16): draws `LibraryState` and its events. The library is two tile
// layers (960×270); the cat, the librarian, the book piles, the paper stacks, the bookmarks of the
// checkpoints and the cans are sprites. Nothing here changes the state.
//
// What the player has to read is told by look, not by a number:
//  - every surface shows how loud it is (wood tan, a soft teal weave, loose white paper, a crooked
//    pile that sways: see `tiles/library.ts`);
//  - every landing that made noise sends out a ring along the floor of the ledge, as wide as the
//    noise (`noiseRing`), and a loud one turns red;
//  - the hush meter at the top of the screen fills with the noise and drains slowly; its tick marks
//    half (above it the librarian looks up, and the mastery is lost), and its speaker icon changes
//    shape when it is above half;
//  - when it is full the librarian says "SHH!" over the cat, which freezes, and is put back at the
//    last bookmark.

import type Phaser from 'phaser';
import { catFeetX, catFeetY } from '../../core/cat/controller';
import { MASTERY_HUSH } from '../../core/balance/library';
import type { LibrarySurface } from '../../core/balance/library';
import type { Attempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  CANS,
  CHECKPOINTS,
  checkpointY,
  isWobbly,
  LEDGES,
  LIBRARIAN_X,
  LIBRARY_W,
  PAPER_SLOTS,
  PILES,
  RADIATOR_X,
} from '../../core/minigames/library';
import type { LibraryEvent, LibraryState } from '../../core/minigames/library';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { cue, endedCue, type Cue } from './cue';
import { circlePoints } from './kneading';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = LibraryEvent['type'];

export const LIBRARY_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  noise: cue('knock'),
  heard: cue('tsk', 'exclaim'),
  hushed: cue('shh', 'puff', 'shake'),
  setback: cue('setback'),
  putBack: cue('toss', 'dust'),
  checkpoint: cue('checkpoint', 'sparkle'),
  canCollected: cue('can', 'sparkle'),
  radiatorReached: cue('purr', 'sparkle'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(LIBRARY_CUES, event.type) ? LIBRARY_CUES[event.type as CuedType] : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

/** How long a noise ring takes to spread and fade, in steps. */
export const RING_STEPS = 30;
/** The smallest and the widest ring, in px of radius: a whisper and a full meter. */
export const RING_MIN = 10;
export const RING_MAX = 64;
/** The ring is squashed to look like a ripple lying on the floor of the ledge. */
export const RING_FLATTEN = 0.4;

/** The radius a ring of a landing that added `amount` to the hush meter ends with. */
export function ringReach(amount: number): number {
  const clamped = Math.min(1, Math.max(0, amount));
  return Math.round(RING_MIN + (RING_MAX - RING_MIN) * clamped);
}

/** The colour of a ring by how loud: quiet teal, mustard, and red from a third of the meter. */
export function ringColour(amount: number): string {
  if (amount >= 0.33) return 'e';
  if (amount >= 0.12) return 'f';
  return 'g';
}

export interface NoiseRing {
  readonly x: number;
  readonly y: number;
  readonly amount: number;
  /** Step of the simulation at which the landing happened. */
  readonly at: number;
}

/** The radius of a ring `age` steps after its landing, or `null` once it has faded. */
export function ringRadius(amount: number, age: number): number | null {
  if (age < 0 || age >= RING_STEPS) return null;
  const grown = Math.min(1, (age + 1) / (RING_STEPS * 0.6));
  return Math.max(2, Math.round(ringReach(amount) * grown));
}

export type LibrarianLook = 'idle' | 'listen' | 'shush';

/** The librarian reads, looks up above half the meter, and says "shh" while the cat is frozen. */
export function librarianLook(s: LibraryState): LibrarianLook {
  if (s.shush > 0) return 'shush';
  return s.hush.level > MASTERY_HUSH ? 'listen' : 'idle';
}

/** The cat's animation: dazed while the librarian shushes it, cheering at the radiator. */
export function catAnim(s: LibraryState, failed: boolean): string {
  if (s.phase === 'cleared') return 'cheer';
  if (s.shush > 0 || failed) return 'fail';
  return s.cat.anim;
}

/** The sheet of the paper stack that lies on a slot `width` px wide. */
export const stackSheet = (width: number): 'paperStack' | 'paperStackSmall' =>
  width > 16 ? 'paperStack' : 'paperStackSmall';

/** The hush meter's box on the screen, its half mark and its colours. */
export const METER = { x: 176, y: 30, w: 128, h: 8 } as const;
export const meterColour = (level: number): string =>
  level >= 0.8 ? 'e' : level > MASTERY_HUSH ? 'f' : 'g';

/** Where the bookmark of checkpoint `index` stands: just before the cat's spot. */
export function bookmarkAt(index: number): { x: number; y: number } {
  const cp = CHECKPOINTS[index];
  if (cp === undefined) throw new Error(`no checkpoint ${String(index)}`);
  return { x: cp.x - 10, y: checkpointY(cp) };
}

// ---------------------------------------------------------------------------------------------

const TELEPORT = 12;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

/** The librarian sits behind her desk: the feet of the sprite are hidden by it. */
const LIBRARIAN_FEET_Y = 221;
const DEPTH_LIBRARIAN = DEPTH.far + 50;
const DEPTH_HEAT = DEPTH.floor + 10;
const DEPTH_PROP = DEPTH.floor;
const DEPTH_RINGS = DEPTH.floor + 20;
const DEPTH_BUBBLE = DEPTH.overlay - 10;
const DEPTH_HUD = DEPTH.overlay;
/** At most this many noise rings are kept (older ones have faded long ago). */
const MAX_RINGS = 8;

export class LibraryView implements MinigameView<LibraryState> {
  readonly worldWidth = LIBRARY_W;

  private readonly cat: Actor;
  private readonly librarian: Actor;
  private readonly bubble: Actor;
  private readonly heat: Actor;
  private readonly icon: Actor;
  private readonly cans: Actor[] = [];
  private readonly bookmarks: Actor[] = [];
  private readonly piles: { readonly id: (typeof PILES)[number]; readonly actor: Actor }[] = [];
  private readonly stacks: { readonly slot: number; readonly actor: Actor }[] = [];
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly meter: Phaser.GameObjects.Graphics;
  private readonly images: Phaser.GameObjects.Image[];
  private noises: NoiseRing[] = [];
  private prevX = 0;
  private prevY = 0;

  constructor(
    private readonly scene: MinigameScene<LibraryState>,
    private readonly attempt: Attempt<LibraryState>,
  ) {
    const state = attempt.state;
    this.images = [
      scene.addMapLayer('library', 0, DEPTH.far),
      scene.addMapLayer('library', 1, DEPTH.middle),
    ];
    this.rings = scene.add.graphics().setDepth(DEPTH_RINGS);
    this.meter = scene.add.graphics().setDepth(DEPTH_HUD).setScrollFactor(0);

    this.heat = scene.addActor('heat', 'rise').place(RADIATOR_X, LEDGES.radiator.y - 2, DEPTH_HEAT);
    this.librarian = scene
      .addActor('librarian', 'idle')
      .face(-1)
      .place(LIBRARIAN_X, LIBRARIAN_FEET_Y, DEPTH_LIBRARIAN);
    CHECKPOINTS.forEach((_cp, i) => {
      const at = bookmarkAt(i);
      this.bookmarks.push(scene.addActor('bookmark', 'idle').place(at.x, at.y, DEPTH_PROP));
    });
    for (const id of PILES) {
      const ledge = LEDGES[id];
      const actor = scene
        .addActor('bookPile', isWobbly(state, id) ? 'wobble' : 'steady')
        .place(ledge.x + ledge.w / 2, ledge.bottom - 1, DEPTH_PROP);
      this.piles.push({ id, actor });
    }
    for (const slot of state.paper) {
      const def = PAPER_SLOTS[slot];
      if (def === undefined) continue;
      const actor = scene
        .addActor(stackSheet(def.w), 'lie')
        .place(def.x + def.w / 2, LEDGES[def.ledge].y - 1, DEPTH_PROP + 1);
      this.stacks.push({ slot, actor });
    }
    CANS.forEach((can) => {
      this.cans.push(scene.addActor('can', 'shine').place(can.x, can.y, DEPTH_PROP + 2));
    });
    this.cat = scene.addActor('cat', 'idle');
    this.bubble = scene.addActor('shhBubble', 'pop').setVisible(false);
    this.icon = scene.addActor('hushIcon', 'calm');
    this.icon.sprite.setScrollFactor(0);
    this.icon.place(METER.x - 14, METER.y + METER.h / 2 + 1, DEPTH_HUD);

    this.capture(state);
    this.render(state, 1);
  }

  capture(state: LibraryState): void {
    this.prevX = catFeetX(state.cat);
    this.prevY = catFeetY(state.cat);
  }

  handle(events: readonly SimEvent[], state: LibraryState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      const found = cueFor(event);
      if (found === null) continue;
      const e = event as Partial<Extract<LibraryEvent, { type: 'noise' }>>;
      if (event.type === 'noise' && e.x !== undefined && e.y !== undefined) {
        this.noises.push({ x: e.x, y: e.y, amount: e.amount ?? 0, at: state.steps });
        this.noises = this.noises.slice(-MAX_RINGS);
        this.rustle(e.surface, e.x, e.y);
      }
      const at = burstAt(event, state);
      for (const effect of found.effects) {
        if (effect === 'shake') this.scene.startShake(2, 160, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  /** A landing on a paper stack makes it rustle. */
  private rustle(surface: LibrarySurface | undefined, x: number, y: number): void {
    if (surface !== 'paper') return;
    for (const { slot, actor } of this.stacks) {
      const def = PAPER_SLOTS[slot];
      if (def === undefined) continue;
      const onIt = x >= def.x && x < def.x + def.w && Math.abs(y - LEDGES[def.ledge].y) <= 1;
      if (onIt) actor.play('rustle', true);
    }
  }

  render(state: LibraryState, alpha: number): number {
    const { status } = this.attempt;
    const a = status === 'running' ? alpha : 1;
    const x = lerpPx(this.prevX, catFeetX(state.cat), a);
    const y = lerpPx(this.prevY, catFeetY(state.cat), a);

    this.cat.play(catAnim(state, status === 'failed'));
    this.cat.face(state.cat.facing);
    this.cat.place(x, y);

    this.cans.forEach((actor, i) => {
      actor.setVisible(state.cans[i] !== true);
    });
    this.bookmarks.forEach((actor, i) => {
      actor.play(i <= state.checkpoint ? 'reached' : 'idle');
    });
    this.librarian.play(librarianLook(state));

    const shushing = state.shush > 0;
    this.bubble.setVisible(shushing);
    if (shushing) this.bubble.place(Math.round(x) - 6, Math.round(y) - 36, DEPTH_BUBBLE);

    this.drawRings(state);
    this.drawMeter(state);
    return x;
  }

  /** A flattened ring along the floor for each recent landing, as wide as its noise. */
  private drawRings(state: LibraryState): void {
    const g = this.rings.clear();
    this.noises = this.noises.filter((ring) => state.steps - ring.at < RING_STEPS);
    for (const ring of this.noises) {
      const radius = ringRadius(ring.amount, state.steps - ring.at);
      if (radius === null) continue;
      // The second ring follows the first a few px behind it.
      for (const r of [radius, radius - 6]) {
        if (r < 2) continue;
        g.fillStyle(paletteColour(ringColour(ring.amount)), 1);
        for (const [dx, dy] of circlePoints(r)) {
          const py = Math.round(dy * RING_FLATTEN);
          g.fillRect(ring.x + dx, ring.y - 1 + py, 2, 1);
        }
      }
    }
  }

  /** The hush meter: the fill, the half mark, the highest level so far, and the speaker icon. */
  private drawMeter(state: LibraryState): void {
    const { x, y, w, h } = METER;
    const { level, peak } = state.hush;
    const g = this.meter.clear();
    g.fillStyle(paletteColour('0'), 1).fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle(paletteColour('n'), 1).fillRect(x, y, w, h);
    g.fillStyle(paletteColour(meterColour(level)), 1).fillRect(x, y, Math.round(w * level), h);
    // Where mastery is lost: the half mark reaches above and below the bar.
    g.fillStyle(paletteColour('v'), 1).fillRect(
      x + Math.round(w * MASTERY_HUSH) - 1,
      y - 3,
      2,
      h + 6,
    );
    // The highest the meter has been: a small white tick under the bar.
    if (peak > 0)
      g.fillStyle(paletteColour('u'), 1).fillRect(x + Math.round(w * peak) - 1, y + h, 2, 3);
    this.icon.play(level > MASTERY_HUSH ? 'loud' : 'calm');
  }

  destroy(): void {
    this.rings.destroy();
    this.meter.destroy();
    for (const image of this.images) image.destroy();
    for (const actor of [
      this.cat,
      this.librarian,
      this.bubble,
      this.heat,
      this.icon,
      ...this.cans,
      ...this.bookmarks,
      ...this.piles.map((pile) => pile.actor),
      ...this.stacks.map((stack) => stack.actor),
    ]) {
      actor.destroy();
    }
  }
}

/** Where an event's effect starts: at the landing, the pick-up, or the cat. */
function burstAt(event: SimEvent, state: LibraryState): { x: number; y: number } {
  const e = event as Partial<{ x: number; y: number }>;
  if (event.type === 'canCollected') return { x: e.x ?? 0, y: (e.y ?? 0) - 4 };
  if (event.type === 'hushed') return { x: catFeetX(state.cat), y: catFeetY(state.cat) - 30 };
  if (e.x !== undefined && e.y !== undefined) return { x: e.x, y: e.y - 2 };
  return { x: catFeetX(state.cat), y: catFeetY(state.cat) - 2 };
}

export function createLibraryView(
  scene: MinigameScene<LibraryState>,
  attempt: Attempt<LibraryState>,
): LibraryView {
  return new LibraryView(scene, attempt);
}
