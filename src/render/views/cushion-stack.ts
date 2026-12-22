// The view of Cushion Tower (FR-18): draws `CushionStackState` and its events. The room is two tile
// layers (480×270, one per level); the cushions, the basket, the stool, the ball, the treat and the
// cans are sprites. Nothing here changes the state.
//
// What the player has to read:
//  - what can be pushed: the bodies are bright and outlined, the furniture is dim and is not
//    (`art/sprites/cushion-stack.ts`); the cushions have three colourings, the ball is round and
//    yellow and is the only thing that rolls. While a body moves, an arrow shows its direction; when
//    the cat leans on one that will not move, a sign says why (an arrow into a bar: something is in
//    the way; an arrow down onto a box: something stands on it);
//  - how many pushes: a row of pips, one for each push of par (an empty ring still to spend, a teal
//    disc spent), red squares for the pushes over par, which cost the mastery star;
//  - the owner coming: a light under the front door with two pairs of shoes walking (footsteps, 10 s
//    before the time is up), then the keys swinging in the lock (3 s before).

import type Phaser from 'phaser';
import { CUSHION_SHEETS } from '../../art/sprites/cushion-stack';
import { doorLock, OWNER_DOOR, roomMapId } from '../../art/tiles/living-room';
import type { Attempt, AttemptStatus } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { catFeetX, catFeetY } from '../../core/cat/controller';
import { layoutOf, ROOM_W } from '../../core/minigames/cushion-stack';
import type { CushionStackEvent, CushionStackState } from '../../core/minigames/cushion-stack';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { cue, endedCue, type Cue } from './cue';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = CushionStackEvent['type'];

export const CUSHION_STACK_CUES: Readonly<Record<CuedType, Cue>> = {
  jumped: cue('jump', 'dust'),
  landed: cue('land', 'dust'),
  crouched: cue('crouch'),
  action: cue('paw'),
  // The arrow over the body says a push is on; a puff of dust per cell would only clutter the floor.
  pushed: cue('slide'),
  pushRefused: cue('nope', 'exclaim'),
  bodyFell: cue('drop'),
  bodyLanded: cue('thud', 'dust'),
  ballKicked: cue('boop', 'dust'),
  ballBounced: cue('tock'),
  canCollected: cue('can', 'sparkle'),
  ownerFootsteps: cue('footsteps', 'exclaim'),
  ownerKeys: cue('keys', 'exclaim', 'shake'),
  treatGrabbed: cue('munch', 'sparkle'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(CUSHION_STACK_CUES, event.type)
    ? CUSHION_STACK_CUES[event.type as CuedType]
    : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

/** The sheet of every body, by index: cushions take the three colourings in turn. */
export function bodySheets(state: CushionStackState): string[] {
  let cushions = 0;
  return state.bodies.map((b) => {
    if (b.kind === 'basket') return 'wickerBasket';
    if (b.kind === 'stool') return 'stool';
    return CUSHION_SHEETS[cushions++ % CUSHION_SHEETS.length] ?? 'cushionA';
  });
}

/** How far (px) from a body the cat may be and still be pushing it. */
const PUSH_REACH = 3;

/** The body the cat is pushing now (one that moves, on the side the cat faces), or -1. */
export function pushingIndex(state: CushionStackState): number {
  const c = state.cat.body;
  if (!c.grounded) return -1;
  return state.bodies.findIndex(({ body, move }) => {
    if (move === null) return false;
    const overlapsRows = c.y < body.y + body.h && body.y < c.y + c.h;
    const gap = move.dir === 1 ? body.x - (c.x + c.w) : c.x - (body.x + body.w);
    return overlapsRows && gap >= -PUSH_REACH && gap <= PUSH_REACH;
  });
}

export interface CatLook {
  readonly sheet: 'cat' | 'cat-push';
  readonly anim: string;
  /** The frame to hold, or `null` to let the animation play. */
  readonly frame: number | null;
}

/** Walking with the cat's own frames; pushing, and leaning on what will not move, with its own. */
export function catLook(state: CushionStackState, status: AttemptStatus): CatLook {
  const cat = (anim: string): CatLook => ({ sheet: 'cat', anim, frame: null });
  if (state.phase === 'cleared' || status === 'cleared') return cat('cheer');
  if (status === 'failed') return cat('fail');
  if (pushingIndex(state) >= 0) return { sheet: 'cat-push', anim: 'push', frame: null };
  if (state.leaning >= 0 && state.cat.body.grounded) {
    return { sheet: 'cat-push', anim: 'push', frame: 0 };
  }
  return cat(state.cat.anim);
}

export type PipKind = 'left' | 'used' | 'over';

/** The most pips the counter shows (a runaway count shows no more than this). */
export const MAX_PIPS = 28;

/** One pip for each push of par, then one for each push over it. */
export function pipKinds(state: CushionStackState): PipKind[] {
  const { par } = layoutOf(state);
  const count = Math.min(MAX_PIPS, Math.max(par, state.pushes));
  return Array.from({ length: count }, (_v, i) => {
    if (i >= state.pushes) return 'left';
    return i < par ? 'used' : 'over';
  });
}

export const PIP = { y: 38, gap: 10 } as const;

/** The x of the middle of pip `i` of `count`, centred on the screen. */
export const pipX = (i: number, count: number): number =>
  Math.round(ROOM_W / 2 + (i - (count - 1) / 2) * PIP.gap);

export interface OwnerLook {
  /** A light and shoes under the door. */
  readonly steps: boolean;
  /** Keys in the lock. */
  readonly keys: boolean;
}

export function ownerLook(state: CushionStackState): OwnerLook {
  if (state.phase === 'cleared') return { steps: false, keys: false };
  return { steps: state.owner !== 'away', keys: state.owner === 'keys' };
}

/** How long (steps) the sign of a refused push stays over its body. */
export const REFUSAL_STEPS = 50;

// ---------------------------------------------------------------------------------------------

const TELEPORT = 24;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

/** The corners the twinkle visits round the treat (x, y from its middle), and for how long. */
const TWINKLE: readonly (readonly [number, number])[] = [
  [-8, -6],
  [8, -5],
  [9, 3],
  [-8, 4],
];
const TWINKLE_STEPS = 14;
const DEPTH_DOOR = DEPTH.floor - 10;
/** The bodies lie behind every actor, so the cat that stands on one is drawn in front of it. */
const DEPTH_BODY = DEPTH.floor + 10;
const DEPTH_BALL = DEPTH.floor + 14;
const DEPTH_PROP = DEPTH.floor + 20;
const DEPTH_SIGN = DEPTH.overlay - 20;
const DEPTH_HUD = DEPTH.overlay;

interface Prev {
  readonly bodies: readonly { readonly x: number; readonly y: number }[];
  readonly ball: { readonly x: number; readonly y: number };
  readonly cat: { readonly x: number; readonly y: number };
}

interface Refusal {
  readonly index: number;
  readonly reason: 'blocked' | 'loaded';
  readonly until: number;
}

export class CushionStackView implements MinigameView<CushionStackState> {
  readonly worldWidth = ROOM_W;

  private readonly cat: Actor;
  private readonly pushCat: Actor;
  private readonly ball: Actor;
  private readonly treat: Actor;
  private readonly bodies: Actor[] = [];
  private readonly cans: Actor[] = [];
  private readonly pips: Actor[] = [];
  private readonly arrow: Actor;
  private readonly sign: Actor;
  private readonly steps: Actor;
  private readonly keys: Actor;
  private readonly parLine: Phaser.GameObjects.Graphics;
  private readonly twinkle: Phaser.GameObjects.Graphics;
  private readonly images: Phaser.GameObjects.Image[];
  private prev: Prev;
  private refusal: Refusal | null = null;

  constructor(
    private readonly scene: MinigameScene<CushionStackState>,
    private readonly attempt: Attempt<CushionStackState>,
  ) {
    const state = attempt.state;
    const layout = layoutOf(state);
    const map = roomMapId(layout.id);
    this.images = [scene.addMapLayer(map, 0, DEPTH.far), scene.addMapLayer(map, 1, DEPTH.middle)];

    const door = OWNER_DOOR[layout.id];
    const lock = doorLock(layout.id);
    this.steps = scene
      .addActor('doorSteps', 'walk')
      .place(door.x + 16, door.y + 64 - 2, DEPTH_DOOR)
      .setVisible(false);
    // The keys are small at the door's scale: drawn twice the size so they are seen from across the room.
    this.keys = scene.addActor('doorKeys', 'jingle').place(lock.x, lock.y - 2, DEPTH_DOOR + 1);
    this.keys.sprite.setScale(2);
    this.keys.setVisible(false);

    layout.cans.forEach((can) => {
      this.cans.push(scene.addActor('can', 'shine').place(can.x, can.y - 1, DEPTH_PROP));
    });
    this.treat = scene
      .addActor('treat', 'shine')
      .place(layout.treat.x, layout.treat.y - 1, DEPTH_PROP + 1);
    bodySheets(state).forEach((sheet) => {
      this.bodies.push(scene.addActor(sheet, 'rest'));
    });
    this.ball = scene.addActor('ball', 'rest');
    this.cat = scene.addActor('cat', 'idle');
    this.pushCat = scene.addActor('cat-push', 'push').setVisible(false);
    this.arrow = scene.addActor('pushArrow', 'go').setVisible(false);
    this.sign = scene.addActor('refusal', 'blocked').setVisible(false);
    this.parLine = scene.add.graphics().setDepth(DEPTH_HUD).setScrollFactor(0);
    this.twinkle = scene.add.graphics().setDepth(DEPTH_PROP + 2);
    for (let i = 0; i < MAX_PIPS; i++) {
      const pip = scene.addActor('pushPip', 'left').setVisible(false);
      pip.sprite.setScrollFactor(0);
      this.pips.push(pip);
    }

    this.prev = this.snapshot(state);
    this.render(state, 1);
  }

  private snapshot(state: CushionStackState): Prev {
    return {
      bodies: state.bodies.map((b) => ({ x: b.body.x, y: b.body.y })),
      ball: { x: state.ball.body.x, y: state.ball.body.y },
      cat: { x: catFeetX(state.cat), y: catFeetY(state.cat) },
    };
  }

  capture(state: CushionStackState): void {
    this.prev = this.snapshot(state);
  }

  handle(events: readonly SimEvent[], state: CushionStackState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      if (event.type === 'pushRefused') {
        const e = event as Extract<CushionStackEvent, { type: 'pushRefused' }>;
        this.refusal = {
          index: e.index,
          reason: e.reason === 'loaded' ? 'loaded' : 'blocked',
          until: state.steps + REFUSAL_STEPS,
        };
      }
      const found = cueFor(event);
      if (found === null) continue;
      const at = burstAt(event, state);
      for (const effect of found.effects) {
        if (effect === 'shake') this.scene.startShake(2, 200, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  render(state: CushionStackState, alpha: number): number {
    const { status } = this.attempt;
    const a = status === 'running' ? alpha : 1;

    this.drawBodies(state, a);
    this.drawBall(state, a);
    this.drawCat(state, status, a);
    this.drawProps(state);
    this.drawOwner(state);
    this.drawSigns(state);
    this.drawPips(state);
    return ROOM_W / 2;
  }

  private drawBodies(state: CushionStackState, alpha: number): void {
    state.bodies.forEach((b, i) => {
      const before = this.prev.bodies[i] ?? b.body;
      const x = lerpPx(before.x, b.body.x, alpha) + b.body.w / 2;
      const y = lerpPx(before.y, b.body.y, alpha) + b.body.h;
      this.bodies[i]?.place(x, y - 1, DEPTH_BODY);
    });
  }

  private drawBall(state: CushionStackState, alpha: number): void {
    const { body } = state.ball;
    const x = lerpPx(this.prev.ball.x, body.x, alpha) + body.w / 2;
    const y = lerpPx(this.prev.ball.y, body.y, alpha) + body.h;
    this.ball.play(Math.abs(body.vx) > 0.15 ? 'roll' : 'rest');
    this.ball.place(x, y - 1, DEPTH_BALL);
  }

  private drawCat(state: CushionStackState, status: AttemptStatus, alpha: number): void {
    const look = catLook(state, status);
    const [shown, hidden] =
      look.sheet === 'cat' ? [this.cat, this.pushCat] : [this.pushCat, this.cat];
    hidden.setVisible(false);
    shown.setVisible(true).face(state.cat.facing);
    shown.place(
      lerpPx(this.prev.cat.x, catFeetX(state.cat), alpha),
      lerpPx(this.prev.cat.y, catFeetY(state.cat), alpha),
    );
    if (look.frame === null) shown.play(look.anim);
    else shown.show(look.anim, look.frame);
  }

  private drawProps(state: CushionStackState): void {
    this.cans.forEach((can, i) => {
      can.setVisible(state.cans[i] !== true);
    });
    this.treat.setVisible(state.phase !== 'cleared');
    // A small star that twinkles round the treat, from one corner to the next.
    const g = this.twinkle.clear();
    if (state.phase === 'cleared') return;
    const { treat } = layoutOf(state);
    const [dx, dy] = TWINKLE[Math.floor(state.steps / TWINKLE_STEPS) % TWINKLE.length] ?? [0, 0];
    g.fillStyle(paletteColour('u'), 1);
    g.fillRect(treat.x + dx - 1, treat.y - 4 + dy, 3, 1).fillRect(
      treat.x + dx,
      treat.y - 5 + dy,
      1,
      3,
    );
  }

  private drawOwner(state: CushionStackState): void {
    const owner = ownerLook(state);
    this.steps.setVisible(owner.steps);
    this.keys.setVisible(owner.keys);
  }

  /** The arrow over the body that moves, and the sign over the one that will not. */
  private drawSigns(state: CushionStackState): void {
    const moving = state.bodies.findIndex((b) => b.move !== null);
    const mover = moving >= 0 ? state.bodies[moving] : undefined;
    this.arrow.setVisible(mover?.move != null);
    if (mover?.move != null) {
      const sprite = this.bodies[moving];
      this.arrow.face(mover.move.dir);
      this.arrow.place(
        (sprite?.sprite.x ?? 0) + mover.move.dir * 2,
        mover.body.y - 3 - (state.steps % 16 < 8 ? 0 : 1),
        DEPTH_SIGN,
      );
    }
    const refusal = this.refusal;
    const body = refusal === null ? undefined : state.bodies[refusal.index];
    const show = refusal !== null && body !== undefined && state.steps < refusal.until;
    this.sign.setVisible(show);
    if (show) {
      this.sign.play(refusal.reason);
      this.sign.place(body.body.x + body.body.w / 2, body.body.y - 3, DEPTH_SIGN);
    }
  }

  /** The push counter, screen-fixed at the top: its pips and the line after par. */
  private drawPips(state: CushionStackState): void {
    const kinds = pipKinds(state);
    this.pips.forEach((pip, i) => {
      const kind = kinds[i];
      pip.setVisible(kind !== undefined);
      if (kind === undefined) return;
      pip.play(kind);
      pip.place(pipX(i, kinds.length), PIP.y, DEPTH_HUD);
    });
    const { par } = layoutOf(state);
    const g = this.parLine.clear();
    // A dark plate under the row, so that it reads over the window and the pictures.
    const half = (kinds.length * PIP.gap) / 2 + 3;
    g.fillStyle(paletteColour('0'), 0.7).fillRect(ROOM_W / 2 - half, PIP.y - 7, half * 2, 14);
    if (kinds.length > par) {
      g.fillStyle(paletteColour('v'), 1).fillRect(
        pipX(par - 1, kinds.length) + PIP.gap / 2 - 1,
        PIP.y - 7,
        2,
        14,
      );
    }
  }

  destroy(): void {
    this.parLine.destroy();
    this.twinkle.destroy();
    for (const image of this.images) image.destroy();
    for (const actor of [
      this.cat,
      this.pushCat,
      this.ball,
      this.treat,
      this.arrow,
      this.sign,
      this.steps,
      this.keys,
      ...this.bodies,
      ...this.cans,
      ...this.pips,
    ]) {
      actor.destroy();
    }
  }
}

/** Where an event's effect starts: at the body, the can, the door's lock or the cat. */
function burstAt(event: SimEvent, state: CushionStackState): { x: number; y: number } {
  const e = event as Partial<{ x: number; y: number }>;
  if (event.type === 'ownerFootsteps' || event.type === 'ownerKeys') {
    const lock = doorLock(layoutOf(state).id);
    return { x: lock.x, y: lock.y - 14 };
  }
  if (event.type === 'canCollected') return { x: e.x ?? 0, y: (e.y ?? 0) - 4 };
  if (e.x !== undefined && e.y !== undefined) return { x: e.x, y: e.y - 2 };
  return { x: catFeetX(state.cat), y: catFeetY(state.cat) - 2 };
}

export function createCushionStackView(
  scene: MinigameScene<CushionStackState>,
  attempt: Attempt<CushionStackState>,
): CushionStackView {
  return new CushionStackView(scene, attempt);
}
