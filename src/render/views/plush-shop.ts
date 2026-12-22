// The view of Strike a Pose (FR-17): draws `PlushShopState` and its events. The shop window is two
// tile layers (960×270). The plush cats stand in rows on the stage and on two shelves, all of a
// section in the pose of that section; the cat walks among them, and when it holds a pose it is
// one more of them. The clerk is behind the counter; nothing here changes the state.
//
// What the player has to read comes from the clerk's timer, and is told three ways at once:
//  - sound: the music hums, and the humming stops when the warning begins (`audio/songs/shop.ts`);
//  - sight: notes float over her while she hums; the cue panel at the top of the screen shows a
//    note, then the same note crossed out (the warning, with a bar running down), then the pose she
//    wants (a triangle up and a sitting cat; a triangle down and a lying one; a paw print), with a
//    bar for the pose window and then for the rest of the look, and a bracket frames the section
//    of plushies the cue is read from;
//  - the clerk herself: her back to the window, half turned, facing it.
// Suspicion is three marks beside the panel: an empty ring, or a red disc with "!".
//
// The real cat is among plushies of the same silhouettes (`art/sprites/cat-pose.ts`): at a glance
// it blends in, close up it has yellow eyes, stripes, and it breathes and blinks.

import type Phaser from 'phaser';
import { SHELF_Y, STAGE_BACK_Y } from '../../art/tiles/shop';
import { CAN_PAW_STEPS, CAN_REACH, SUSPICION_LIMIT } from '../../core/balance/plush-shop';
import type { Attempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  CANS,
  CLERK_X,
  FLOOR_Y,
  SECTION_COUNT,
  SECTION_W,
  SHOP_W,
  tuningOf,
} from '../../core/minigames/plush-shop';
import type { Pose, PlushShopEvent, PlushShopState } from '../../core/minigames/plush-shop';
import { paletteColour } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import type { Actor } from '../scene-base';
import { cue, endedCue, type Cue } from './cue';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = PlushShopEvent['type'];

export const PLUSH_SHOP_CUES: Readonly<Record<CuedType, Cue>> = {
  humStop: cue('hmStop', 'exclaim'),
  look: cue('glance'),
  lookEnd: cue('turn'),
  posed: cue('plop', 'dust'),
  suspicion: cue('uhoh', 'exclaim', 'shake'),
  caught: cue('caught', 'puff', 'shake'),
  canCollected: cue('can', 'sparkle'),
  stockroomReached: cue('hatch', 'sparkle'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  return Object.hasOwn(PLUSH_SHOP_CUES, event.type)
    ? PLUSH_SHOP_CUES[event.type as CuedType]
    : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

export type ClerkLook = 'idle' | 'warn' | 'look' | 'caught';

/** Back turned while she hums, half turned in the warning, facing the window while she looks. */
export function clerkLook(s: PlushShopState): ClerkLook {
  switch (s.clerk.phase) {
    case 'humming':
      return 'idle';
    case 'warning':
      return 'warn';
    case 'looking':
      return s.clerk.suspicious ? 'caught' : 'look';
  }
}

/** The face of the cue panel: a note, the note crossed out, or the pose she wants. */
export type PanelIcon = 'hum' | 'stop' | Pose;

export function panelIcon(s: PlushShopState): PanelIcon {
  switch (s.clerk.phase) {
    case 'humming':
      return 'hum';
    case 'warning':
      return 'stop';
    case 'looking':
      return s.clerk.cue ?? 'stop';
  }
}

export type BarKind = 'warn' | 'pose' | 'hold';

/**
 * The bar under the panel: while the humming has stopped, the time left before she looks; while
 * she looks, the time left to take the pose (`pose`) and then to hold it (`hold`). `fraction` is
 * how much of the bar is left (1 down to 0); `null` while she hums.
 */
export function windowBar(s: PlushShopState): { kind: BarKind; fraction: number } | null {
  const { phase, phaseStep, length } = s.clerk;
  if (phase === 'humming') return null;
  const left = Math.max(0, Math.min(1, 1 - (phaseStep + 1) / length));
  if (phase === 'warning') return { kind: 'warn', fraction: left };
  return { kind: phaseStep < tuningOf(s).poseWindowSteps ? 'pose' : 'hold', fraction: left };
}

export const BAR_COLOURS: Readonly<Record<BarKind, string>> = { warn: 'f', pose: 'g', hold: 'e' };

export type CatLook =
  | { readonly sheet: 'cat'; readonly anim: 'idle' | 'walk' | 'fail' | 'cheer' }
  | { readonly sheet: 'cat-pose'; readonly anim: Pose };

/** Standing or walking with the cat's own frames, a pose with the pose sheet. */
export function catLook(s: PlushShopState, failed: boolean): CatLook {
  if (s.phase === 'cleared') return { sheet: 'cat', anim: 'cheer' };
  if (s.phase === 'caught' || failed) return { sheet: 'cat', anim: 'fail' };
  if (s.cat.pose !== 'stand') return { sheet: 'cat-pose', anim: s.cat.pose };
  return { sheet: 'cat', anim: s.cat.moved ? 'walk' : 'idle' };
}

/** The sheet of a plush cat: three colourings, told apart by position, never by chance. */
export const PLUSH_SHEETS = ['plushA', 'plushB', 'plushC'] as const;

/** How close (px) to the clerk's x no plush stands in the front row. */
export const CLERK_CLEAR = 24;

export interface PlushSpot {
  readonly section: number;
  readonly sheet: (typeof PLUSH_SHEETS)[number];
  /** Feet position. */
  readonly x: number;
  readonly y: number;
  readonly facing: 1 | -1;
  readonly row: 'front' | 'high' | 'low';
}

/** Two plush cats of a section on the stage and one on each shelf, 15 sections along the window. */
export function plushSpots(): PlushSpot[] {
  const spots: PlushSpot[] = [];
  /** A plush in front of the counter would hide the clerk: those places stay empty. */
  const hidesClerk = (x: number): boolean => Math.abs(x - CLERK_X) < CLERK_CLEAR;
  for (let section = 0; section < SECTION_COUNT; section++) {
    const left = section * SECTION_W;
    const pick = (n: number): (typeof PLUSH_SHEETS)[number] =>
      PLUSH_SHEETS[(section * 2 + n) % PLUSH_SHEETS.length] ?? 'plushA';
    const last = section === SECTION_COUNT - 1;
    // The last section's second plush would stand in front of the stockroom door.
    spots.push({
      section,
      sheet: pick(0),
      x: left + (last ? 8 : 16),
      y: STAGE_BACK_Y + 4,
      facing: 1,
      row: 'front',
    });
    if (!last && !hidesClerk(left + 48)) {
      spots.push({
        section,
        sheet: pick(1),
        x: left + 48,
        y: STAGE_BACK_Y + 4,
        facing: -1,
        row: 'front',
      });
    }
    // The stockroom door interrupts the lower shelf of the last section.
    if (!last) {
      spots.push({
        section,
        sheet: pick(2),
        x: left + 32,
        y: SHELF_Y[1],
        facing: section % 2 === 0 ? 1 : -1,
        row: 'low',
      });
    }
    spots.push({
      section,
      sheet: pick(3),
      x: left + 32,
      y: SHELF_Y[0],
      facing: section % 2 === 0 ? -1 : 1,
      row: 'high',
    });
  }
  return spots;
}

/** How much of the paw time the cat has spent under the can it reaches, or `null`. */
export function pawProgress(s: PlushShopState): { can: number; fraction: number } | null {
  if (s.cat.pawSteps <= 0) return null;
  const can = CANS.findIndex((spot, i) => !s.cans[i] && Math.abs(spot.x - s.cat.x) <= CAN_REACH);
  if (can < 0) return null;
  return { can, fraction: Math.min(1, s.cat.pawSteps / CAN_PAW_STEPS) };
}

/** The box (x, y, w, h) of the bracket that frames the section a cue is read from. */
export function sectionFrame(section: number): { x: number; y: number; w: number; h: number } {
  return { x: section * SECTION_W, y: 188, w: SECTION_W, h: 50 };
}

/** The cue panel, its bar and the suspicion marks, on the screen (not the world). */
export const PANEL = { x: 240, y: 46 } as const;
export const BAR = { x: 226, y: 64, w: 28, h: 3 } as const;
export const MARK_X = [270, 284, 298] as const;

// ---------------------------------------------------------------------------------------------

const TELEPORT = 12;
const lerpPx = (prev: number, cur: number, alpha: number): number =>
  Math.abs(cur - prev) > TELEPORT ? cur : prev + (cur - prev) * alpha;

/** Feet line of the clerk: the counter hides her legs. */
const CLERK_FEET_Y = 218;
const DEPTH_CLERK = DEPTH.far + 50;
const DEPTH_PLUSH = DEPTH.floor;
/** The plush cats on the shelves: in front of the wall, behind everything else. */
const DEPTH_SHELF = DEPTH.middle + 20;
const DEPTH_STAND = FLOOR_Y - 12;
const DEPTH_FRAME = DEPTH.floor + 20;
const DEPTH_HUD = DEPTH.overlay;

export class PlushShopView implements MinigameView<PlushShopState> {
  readonly worldWidth = SHOP_W;

  private readonly cat: Actor;
  private readonly poseCat: Actor;
  private readonly clerk: Actor;
  private readonly notes: Actor;
  private readonly panel: Actor;
  private readonly marks: Actor[] = [];
  private readonly cans: Actor[] = [];
  private readonly stands: Actor[] = [];
  private readonly plushies: { readonly spot: PlushSpot; readonly actor: Actor }[] = [];
  private readonly overlay: Phaser.GameObjects.Graphics;
  private readonly hud: Phaser.GameObjects.Graphics;
  private readonly images: Phaser.GameObjects.Image[];
  private cued: number | null = null;
  private prevX = 0;

  constructor(
    private readonly scene: MinigameScene<PlushShopState>,
    private readonly attempt: Attempt<PlushShopState>,
  ) {
    const state = attempt.state;
    this.images = [
      scene.addMapLayer('shop', 0, DEPTH.far),
      scene.addMapLayer('shop', 1, DEPTH.middle),
    ];
    this.overlay = scene.add.graphics().setDepth(DEPTH_FRAME);
    this.hud = scene.add.graphics().setDepth(DEPTH_HUD).setScrollFactor(0);

    this.clerk = scene.addActor('clerk', 'idle').face(-1).place(CLERK_X, CLERK_FEET_Y, DEPTH_CLERK);
    this.notes = scene
      .addActor('humNotes', 'float')
      .place(CLERK_X + 4, CLERK_FEET_Y - 50, DEPTH_CLERK + 1);
    for (const spot of plushSpots()) {
      const actor = scene
        .addActor(spot.sheet, state.sections[spot.section] ?? 'sit')
        .face(spot.facing)
        .place(spot.x, spot.y, spot.row === 'front' ? DEPTH_PLUSH + spot.y : DEPTH_SHELF);
      this.plushies.push({ spot, actor });
    }
    for (const can of CANS) {
      this.stands.push(scene.addActor('canStand', 'idle').place(can.x, FLOOR_Y, DEPTH_STAND));
      this.cans.push(scene.addActor('can', 'shine').place(can.x, can.y, DEPTH_STAND + 1));
    }
    this.cat = scene.addActor('cat', 'idle');
    this.poseCat = scene.addActor('cat-pose', 'sit').setVisible(false);
    this.panel = scene.addActor('poseCue', 'hum');
    this.panel.sprite.setScrollFactor(0);
    this.panel.place(PANEL.x, PANEL.y, DEPTH_HUD + 1);
    for (let i = 0; i < SUSPICION_LIMIT; i++) {
      const mark = scene.addActor('suspicionMark', 'off');
      mark.sprite.setScrollFactor(0);
      mark.place(MARK_X[i] ?? 270, PANEL.y, DEPTH_HUD + 1);
      this.marks.push(mark);
    }

    this.capture(state);
    this.render(state, 1);
  }

  capture(state: PlushShopState): void {
    this.prevX = state.cat.x;
  }

  handle(events: readonly SimEvent[], state: PlushShopState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      const found = cueFor(event);
      if (found === null) continue;
      if (event.type === 'look') {
        this.cued = (event as Extract<PlushShopEvent, { type: 'look' }>).section;
      } else if (event.type === 'lookEnd') {
        this.cued = null;
        if ((event as Extract<PlushShopEvent, { type: 'lookEnd' }>).fooled) {
          effects.burst('sparkle', state.cat.x, FLOOR_Y - 30);
        }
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

  render(state: PlushShopState, alpha: number): number {
    const { status } = this.attempt;
    const a = status === 'running' ? alpha : 1;
    const x = lerpPx(this.prevX, state.cat.x, a);

    const look = catLook(state, status === 'failed');
    const posed = look.sheet === 'cat-pose';
    this.cat.setVisible(!posed);
    this.poseCat.setVisible(posed);
    const actor = posed ? this.poseCat : this.cat;
    actor.play(look.anim);
    actor.face(state.cat.facing);
    actor.place(x, FLOOR_Y);

    this.clerk.play(clerkLook(state));
    this.notes.setVisible(state.clerk.phase === 'humming' && status === 'running');
    for (const { spot, actor: plush } of this.plushies) {
      plush.play(state.sections[spot.section] ?? 'sit');
    }
    this.cans.forEach((can, i) => {
      const taken = state.cans[i] === true;
      can.setVisible(!taken);
      const spot = CANS[i];
      if (spot !== undefined) can.place(spot.x, spot.y, DEPTH_STAND + 1);
    });
    const paw = pawProgress(state);
    if (paw !== null) {
      // The can shakes while it is pawed.
      const spot = CANS[paw.can];
      const can = this.cans[paw.can];
      if (spot !== undefined && can !== undefined) {
        can.place(spot.x + (state.steps % 4 < 2 ? -1 : 1), spot.y, DEPTH_STAND + 1);
      }
    }

    this.drawFrame(state);
    this.drawPanel(state, paw);
    return x;
  }

  /** The bracket round the section the clerk's cue is read from, while she looks. */
  private drawFrame(state: PlushShopState): void {
    const g = this.overlay.clear();
    if (this.cued === null || state.clerk.phase !== 'looking') return;
    const { x, y, w, h } = sectionFrame(this.cued);
    g.fillStyle(paletteColour('v'), 1);
    for (const left of [x, x + w - 2]) {
      g.fillRect(left, y, 2, h);
      g.fillRect(left === x ? left : left - 4, y, 6, 2);
      g.fillRect(left === x ? left : left - 4, y + h - 2, 6, 2);
    }
  }

  /** The cue panel, the bar under it and the suspicion marks. */
  private drawPanel(state: PlushShopState, paw: { can: number; fraction: number } | null): void {
    this.panel.play(panelIcon(state));
    this.marks.forEach((mark, i) => {
      mark.play(i < state.suspicion ? 'on' : 'off');
    });
    const g = this.hud.clear();
    // A dark plate under the marks, so that they read over any picture on the wall.
    const first = MARK_X[0];
    const lastMark = MARK_X[2];
    g.fillStyle(paletteColour('0'), 1).fillRect(first - 9, PANEL.y - 8, lastMark - first + 18, 16);
    const bar = windowBar(state);
    g.fillStyle(paletteColour('0'), 1).fillRect(BAR.x - 1, BAR.y - 1, BAR.w + 2, BAR.h + 2);
    if (bar !== null) {
      g.fillStyle(paletteColour(BAR_COLOURS[bar.kind]), 1).fillRect(
        BAR.x,
        BAR.y,
        Math.round(BAR.w * bar.fraction),
        BAR.h,
      );
    }
    if (paw !== null) {
      // A short bar over the can that fills while the paw is up.
      const spot = CANS[paw.can];
      if (spot !== undefined) {
        const cam = this.scene.cameras.main.scrollX;
        const bx = spot.x - 8 - cam;
        const by = spot.y - 14;
        g.fillStyle(paletteColour('0'), 1).fillRect(bx - 1, by - 1, 18, 5);
        g.fillStyle(paletteColour('v'), 1).fillRect(bx, by, Math.round(16 * paw.fraction), 3);
      }
    }
  }

  destroy(): void {
    this.overlay.destroy();
    this.hud.destroy();
    for (const image of this.images) image.destroy();
    for (const actor of [
      this.cat,
      this.poseCat,
      this.clerk,
      this.notes,
      this.panel,
      ...this.marks,
      ...this.cans,
      ...this.stands,
      ...this.plushies.map((plush) => plush.actor),
    ]) {
      actor.destroy();
    }
  }
}

/** Where an event's effect starts: at the clerk, the can, or the cat. */
function burstAt(event: SimEvent, state: PlushShopState): { x: number; y: number } {
  const e = event as Partial<{ x: number; y: number }>;
  if (event.type === 'humStop') return { x: CLERK_X + 4, y: CLERK_FEET_Y - 56 };
  if (event.type === 'canCollected') return { x: e.x ?? 0, y: (e.y ?? 0) - 4 };
  if (event.type === 'suspicion' || event.type === 'caught') {
    return { x: state.cat.x, y: FLOOR_Y - 34 };
  }
  return { x: state.cat.x, y: FLOOR_Y - 2 };
}

export function createPlushShopView(
  scene: MinigameScene<PlushShopState>,
  attempt: Attempt<PlushShopState>,
): PlushShopView {
  return new PlushShopView(scene, attempt);
}
