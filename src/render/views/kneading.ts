// The view of Biscuit Making (FR-13): draws `KneadingState` and its events. The bedroom is a
// close-up, painted at half size and drawn twice as big: two tile layers, the sleeping owner with
// a chest that breathes on the chart's beats, and the cat kneading on top, facing the player.
//
// The next beat can be read without sound, in three ways that all come from the chart's steps: the
// chest reaches its top on the beat; a ring closes on a target circle round the cat, carrying a paw
// print on the side of the paw it wants (the faint circles round the target are the hit window);
// and the pad of that paw lights up while the cat lifts it. Nothing here changes the state.

import type Phaser from 'phaser';
import { BREATH_MS, breathingRig, CHEST_AT } from '../../art/rigs/breathing';
import { STIR_WARN } from '../../core/balance/kneading';
import type { BarKind } from '../../core/balance/kneading';
import type { Attempt, AttemptStatus } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { expectedPaw, tuningOf } from '../../core/minigames/kneading';
import type { Chart, KneadingEvent, KneadingState, Paw } from '../../core/minigames/kneading';
import { paletteColour, type BurstKind } from '../effects';
import { DEPTH } from '../layers';
import type { MinigameScene, MinigameView } from '../minigame-scene';
import { sampleRig } from '../rig-player';
import { BASE_WIDTH } from '../scaling';
import type { Actor } from '../scene-base';
import { cue, endedCue, type Cue } from './cue';

// ---------------------------------------------------------------------------------------------
// Cues

type CuedType = Exclude<KneadingEvent['type'], 'barStart'>;

export const KNEADING_CUES: Readonly<Record<CuedType, Cue>> = {
  beat: cue('pulse'),
  pawHit: cue('knead', 'dust'),
  pawWrong: cue('wrongPaw', 'puff'),
  pawStray: cue('stray', 'dust'),
  beatMissed: cue('miss', 'puff'),
  ownerStirs: cue('stir', 'exclaim', 'shake'),
  ownerWoke: cue('wake', 'exclaim', 'shake'),
  bubbleLost: cue('pop', 'puff'),
  canCollected: cue('can', 'sparkle'),
  chartEnded: cue('settle', 'sparkle'),
};

/** A bar announces itself by the way the owner breathes. */
export const BAR_CUES: Readonly<Record<BarKind, Cue>> = {
  breath: cue('breathe'),
  sigh: cue('sigh'),
  snore: cue('snore'),
  drift: cue('murmur'),
};

/** The cue of any event the view can receive, or `null` for an event it does not know. */
export function cueFor(event: SimEvent): Cue | null {
  if (event.type === 'attemptEnded') return endedCue((event as { status?: unknown }).status);
  if (event.type === 'barStart') {
    const { kind } = event as { kind?: unknown };
    return typeof kind === 'string' && Object.hasOwn(BAR_CUES, kind)
      ? BAR_CUES[kind as BarKind]
      : null;
  }
  return Object.hasOwn(KNEADING_CUES, event.type) ? KNEADING_CUES[event.type as CuedType] : null;
}

// ---------------------------------------------------------------------------------------------
// What is drawn, from the state (pure, so it can be tested)

/** Screen pixels per pixel of the close-up's art. */
export const SCALE = 2;
/** Where things are in the close-up's art (its floor, bed and pillow are in `tiles/bedroom.ts`). */
export const SLEEPER_AT = { x: 118, y: 100 } as const;
/** The cat's feet: on the owner's chest at rest, sunk a pixel into the top. */
export const CAT_AT = { x: 120, y: 89 } as const;

/** The longest breath in or out, in steps; a longer gap (a sigh) rests with empty lungs. */
const BREATH_STEPS = 34;

/**
 * How full the owner's lungs are at step `t` (which may lie between two steps), 0 to 1: full
 * exactly on every beat of the chart, emptying after it and filling towards the next one.
 */
export function breathAt(chart: Chart, t: number): number {
  let previous: number | undefined;
  let next: number | undefined;
  for (const beat of chart.beats) {
    if (beat.step <= t) previous = beat.step;
    else {
      next = beat.step;
      break;
    }
  }
  const gap = previous !== undefined && next !== undefined ? next - previous : 2 * BREATH_STEPS;
  const inhale = Math.min(BREATH_STEPS, Math.round(gap * 0.6));
  const exhale = Math.min(BREATH_STEPS, gap - inhale);
  if (next !== undefined && next - t <= inhale) return 1 - (next - t) / inhale;
  if (previous !== undefined && t - previous < exhale) return 1 - (t - previous) / exhale;
  return 0;
}

/** The chest's offset from its rest, in art pixels, for `breath` (0..1): the rig's own pose. */
export function chestLift(breath: number): number {
  const chest = sampleRig(breathingRig, 'breathe', breath * BREATH_MS).find(
    (pose) => pose.part === 'chest',
  );
  return chest === undefined ? 0 : chest.y - CHEST_AT.y;
}

/** The target circle's radius on screen, and how far ahead a beat's ring appears. */
export const TARGET_RADIUS = 40;
export const APPROACH_STEPS = 60;
export const PX_PER_STEP = 1;

export interface BeatRing {
  readonly beat: number;
  /** Steps until the beat; negative in the late half of its window. */
  readonly until: number;
  readonly radius: number;
  /** The paw to press for it, if every beat before it is hit. */
  readonly paw: Paw;
  /** The one to press next. */
  readonly next: boolean;
  /** Part of a dream bubble's bar. */
  readonly bubble: boolean;
}

const other = (paw: Paw): Paw => (paw === 'left' ? 'right' : 'left');

/** The rings on screen at step `t`: every unjudged beat within reach, the next one first. */
export function beatRings(s: KneadingState, t: number): BeatRing[] {
  const window = tuningOf(s).goodWindow;
  const rings: BeatRing[] = [];
  let paw = expectedPaw(s);
  for (const beat of s.chart.beats) {
    if (s.judged[beat.index] !== null) continue;
    const until = beat.step - t;
    if (until > APPROACH_STEPS) break;
    if (until < -window) continue;
    const bubble = s.chart.bars[beat.bar]?.bubble ?? null;
    rings.push({
      beat: beat.index,
      until,
      radius: Math.round(TARGET_RADIUS + until * PX_PER_STEP),
      paw,
      next: rings.length === 0,
      bubble: bubble !== null && s.bubblesLost[bubble] !== true,
    });
    paw = other(paw);
  }
  return rings;
}

/** The pixels of a circle of radius `r` round (0, 0), by the midpoint rule, each one once. */
export function circlePoints(r: number): (readonly [number, number])[] {
  const points = new Map<string, readonly [number, number]>();
  let x = r;
  let y = 0;
  let error = 1 - r;
  while (x >= y) {
    for (const [a, b] of [
      [x, y],
      [y, x],
    ] as const) {
      for (const sx of [1, -1]) {
        for (const sy of [1, -1]) {
          const point = [a * sx + 0, b * sy + 0] as const;
          points.set(`${String(point[0])},${String(point[1])}`, point);
        }
      }
    }
    y++;
    if (error < 0) error += 2 * y + 1;
    else {
      x--;
      error += 2 * (y - x) + 1;
    }
  }
  return [...points.values()];
}

/** A press stays visible this long after a tap. */
export const PRESS_STEPS = 10;

export interface CatLook {
  readonly sheet: 'cat' | 'cat-knead';
  readonly anim: string;
  /** The frame to hold, or `null` to let the animation play. */
  readonly frame: number | null;
}

/**
 * The cat: pressing with `pressed` (held or just tapped), else lifting the paw that goes next.
 */
export function catLook(
  s: KneadingState,
  status: AttemptStatus,
  pressed: Paw | 'both' | null,
): CatLook {
  if (status === 'failed') return { sheet: 'cat', anim: 'fail', frame: null };
  if (status === 'cleared') return { sheet: 'cat-knead', anim: 'happy', frame: 0 };
  if (pressed === 'both') return { sheet: 'cat-knead', anim: 'sit', frame: 0 };
  if (pressed !== null) return { sheet: 'cat-knead', anim: pressed, frame: 1 };
  return { sheet: 'cat-knead', anim: expectedPaw(s), frame: 0 };
}

export type OwnerMood = 'asleep' | 'stirring' | 'awake';

/** A miss or a wrong paw makes the owner shift for this long. */
export const FLINCH_STEPS = 30;

export function ownerMood(s: KneadingState, flinchedAt: number | null): OwnerMood {
  if (s.phase === 'failed' && s.stir >= 1 - 1e-9) return 'awake';
  if (s.stir >= STIR_WARN) return 'stirring';
  return flinchedAt !== null && s.steps - flinchedAt < FLINCH_STEPS ? 'stirring' : 'asleep';
}

/** A dream bubble shows this long before its bar begins. */
export const BUBBLE_LEAD_STEPS = 60;

/** The dream bubble floating at step `t`: its bar is near and it is neither caught nor lost. */
export function floatingBubble(s: KneadingState, t: number): number | null {
  for (const bar of s.chart.bars) {
    const bubble = bar.bubble;
    if (bubble === null || s.cans[bubble] === true || s.bubblesLost[bubble] === true) continue;
    if (t >= bar.start - BUBBLE_LEAD_STEPS) return bubble;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------

/** How high the startled cat jumps. */
const STARTLE_PX = 24;
const RING_AT = { x: CAT_AT.x * SCALE, y: 150 } as const;
const BUBBLE_AT = { x: 72, y: 62 } as const;
const BUBBLE_POP_STEPS = 24;
const MARK_STEPS = 24;
const PADS: readonly (readonly [Paw, number])[] = [
  ['left', 82],
  ['right', 158],
];
const PAD_Y = 127;
const METER = { x: 176, y: 34, w: 128, h: 8 } as const;
/** At most this many rings carry a paw print. */
const RING_MARKERS = 4;

const DEPTH_CHEST = 101;
const DEPTH_SLEEPER = 100;
const DEPTH_CAT = 200;
const DEPTH_BUBBLE = 300;
const DEPTH_HUD = DEPTH.overlay;

type PressMark = 'perfect' | 'good' | 'miss' | 'wrong';

export class KneadingView implements MinigameView<KneadingState> {
  readonly worldWidth = BASE_WIDTH;

  private readonly sleeper: Actor;
  private readonly chest: Actor;
  private readonly cat: Actor;
  private readonly fallenCat: Actor;
  private readonly zzz: Actor;
  private readonly alarm: Actor;
  private readonly bubble: Actor;
  private readonly can: Actor;
  private readonly mark: Actor;
  private readonly eye: Actor;
  private readonly pads: { readonly paw: Paw; readonly pad: Actor; readonly arrow: Actor }[] = [];
  private readonly markers: Actor[] = [];
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly meter: Phaser.GameObjects.Graphics;
  private pressed: { paw: Paw | 'both'; at: number } | null = null;
  private judged: { kind: PressMark; at: number } | null = null;
  private popped: { at: number } | null = null;
  private flinchedAt: number | null = null;

  constructor(
    private readonly scene: MinigameScene<KneadingState>,
    private readonly attempt: Attempt<KneadingState>,
  ) {
    scene.addMapLayer('bedroom', 0, DEPTH.far).setScale(SCALE);
    scene.addMapLayer('bedroom', 1, DEPTH.middle).setScale(SCALE);
    this.rings = scene.add.graphics().setDepth(DEPTH_HUD);
    this.meter = scene.add.graphics().setDepth(DEPTH_HUD);

    const big = (sheet: string, anim: string): Actor => {
      const actor = scene.addActor(sheet, anim);
      actor.sprite.setScale(SCALE);
      return actor;
    };
    this.sleeper = big('sleeper', 'asleep');
    this.chest = big('sleeper-chest', 'mound');
    this.cat = big('cat-knead', 'sit');
    this.fallenCat = big('cat', 'idle').setVisible(false);
    this.zzz = big('zzz', 'sleep');
    this.alarm = big('alert', 'urgent').setVisible(false);
    this.bubble = big('dreamBubble', 'float').setVisible(false);
    this.can = big('can', 'shine').setVisible(false);
    this.mark = big('pressMark', 'good').setVisible(false);
    this.eye = big('stirEye', 'shut');
    for (const [paw, x] of PADS) {
      const pad = big('pawPad', 'idle').place(x * SCALE, PAD_Y * SCALE, DEPTH_HUD);
      const side = paw === 'left' ? -1 : 1;
      const arrow = big('chevron', 'right').face(side);
      arrow.place((x + side * 14) * SCALE, PAD_Y * SCALE, DEPTH_HUD);
      this.pads.push({ paw, pad, arrow });
    }
    for (let i = 0; i < RING_MARKERS; i++) {
      this.markers.push(scene.addActor('pawPad', 'ready').setVisible(false));
    }
    this.render(attempt.state, 1);
  }

  /** Nothing moves between two steps but what is computed from the step number. */
  capture(): void {
    // Kept for the view's contract: there are no positions to interpolate from.
  }

  handle(events: readonly SimEvent[], state: KneadingState, nowMs: number): void {
    const effects = this.scene.effects;
    for (const event of events) {
      this.remember(event as KneadingEvent, state);
      const found = cueFor(event);
      if (found === null) continue;
      const at = burstAt(event as KneadingEvent);
      for (const effect of found.effects) {
        if (effect === 'shake') this.scene.startShake(3, 160, nowMs);
        else if (effect === 'flash') effects.flash(nowMs);
        else effects.burst(effect, at.x, at.y);
      }
      if ((event as KneadingEvent).type === 'pawHit') {
        const { judgement } = event as Extract<KneadingEvent, { type: 'pawHit' }>;
        const extra: BurstKind | null = judgement === 'perfect' ? 'sparkle' : null;
        if (extra !== null) effects.burst(extra, at.x, at.y - 40);
      }
      if (found.sound !== null) this.scene.events.emit('cue', found.sound);
    }
  }

  /** What the events leave on screen for a few steps. */
  private remember(event: KneadingEvent, state: KneadingState): void {
    const at = state.steps;
    switch (event.type) {
      case 'pawHit':
        this.pressed = { paw: event.paw, at };
        this.judged = { kind: event.judgement, at };
        return;
      case 'pawWrong':
      case 'pawStray':
        this.pressed = { paw: event.paw, at };
        this.judged = { kind: 'wrong', at };
        this.flinchedAt = at;
        return;
      case 'beatMissed':
        this.judged = { kind: 'miss', at };
        this.flinchedAt = at;
        return;
      case 'bubbleLost':
      case 'canCollected':
        this.popped = { at };
    }
  }

  render(state: KneadingState, alpha: number): number {
    const { status } = this.attempt;
    const running = status === 'running';
    const t = running ? Math.max(0, state.steps - 1 + alpha) : state.steps;
    const mood = ownerMood(state, this.flinchedAt);

    // The owner and the cat on their chest.
    const breath = mood === 'awake' ? 1 : breathAt(state.chart, t);
    const lift = chestLift(breath);
    const x = SLEEPER_AT.x * SCALE;
    const y = SLEEPER_AT.y * SCALE;
    this.sleeper.play(mood);
    this.sleeper.place(x, y, DEPTH_SLEEPER);
    this.chest.place(x + CHEST_AT.x * SCALE, y + (CHEST_AT.y + lift) * SCALE, DEPTH_CHEST);
    this.drawCat(state, status, (CAT_AT.y + lift) * SCALE);

    this.zzz.setVisible(mood === 'asleep');
    this.zzz.place(90 * SCALE, 70 * SCALE, DEPTH_BUBBLE);
    this.alarm.setVisible(mood !== 'asleep');
    this.alarm.play(mood === 'awake' ? 'urgent' : 'warn');
    this.alarm.place(88 * SCALE, 96 * SCALE, DEPTH_BUBBLE);

    this.drawBubble(state, t);
    this.drawMark(state);
    this.drawPads(state, running);
    this.drawRings(state, t, running);
    this.drawMeter(state.stir, mood);
    return BASE_WIDTH / 2;
  }

  /** The paw being pressed now: held, or tapped a moment ago. */
  private pressedPaw(state: KneadingState): Paw | 'both' | null {
    const recent = this.pressed !== null && state.steps - this.pressed.at < PRESS_STEPS;
    if (state.heldLeft && state.heldRight) return 'both';
    // A tap of the other paw wins over one still held.
    if (recent) return this.pressed?.paw ?? null;
    return state.heldLeft ? 'left' : state.heldRight ? 'right' : null;
  }

  private drawCat(state: KneadingState, status: AttemptStatus, y: number): void {
    const look = catLook(state, status, this.pressedPaw(state));
    const x = CAT_AT.x * SCALE;
    const fallen = look.sheet === 'cat';
    this.cat.setVisible(!fallen);
    this.fallenCat.setVisible(fallen);
    if (fallen) {
      this.fallenCat.play(look.anim);
      // Startled clean off the owner: clear of them, in the air.
      this.fallenCat.place(x, y - STARTLE_PX, DEPTH_CAT);
      return;
    }
    this.cat.show(look.anim, look.frame ?? 0).place(x, y, DEPTH_CAT);
  }

  private drawBubble(state: KneadingState, t: number): void {
    const x = BUBBLE_AT.x * SCALE;
    const y = BUBBLE_AT.y * SCALE;
    const floating = floatingBubble(state, t);
    const popping = this.popped !== null && state.steps - this.popped.at < BUBBLE_POP_STEPS;
    this.bubble.setVisible(floating !== null || popping);
    this.can.setVisible(floating !== null && !popping);
    this.bubble.play(popping ? 'pop' : 'float');
    const bob = Math.floor(state.steps / 20) % 2;
    this.bubble.place(x, y + bob * SCALE, DEPTH_BUBBLE);
    this.can.place(x, y + (bob + 2) * SCALE, DEPTH_BUBBLE + 1);
  }

  private drawMark(state: KneadingState): void {
    const age = this.judged === null ? MARK_STEPS : state.steps - this.judged.at;
    this.mark.setVisible(age < MARK_STEPS);
    if (this.judged === null || age >= MARK_STEPS) return;
    this.mark.play(this.judged.kind);
    this.mark.place(CAT_AT.x * SCALE, (46 - Math.floor(age / 6)) * SCALE, DEPTH_HUD + 1);
  }

  private drawPads(state: KneadingState, running: boolean): void {
    const pressed = this.pressedPaw(state);
    const expected = expectedPaw(state);
    for (const { paw, pad, arrow } of this.pads) {
      const down = pressed === paw || pressed === 'both';
      pad.play(down ? 'down' : running && paw === expected ? 'ready' : 'idle');
      arrow.setVisible(running && paw === expected);
    }
  }

  /** The target, the hit window round it and a ring closing in for every beat within reach. */
  private drawRings(state: KneadingState, t: number, running: boolean): void {
    const g = this.rings.clear();
    for (const marker of this.markers) marker.setVisible(false);
    if (!running) return;
    const window = tuningOf(state).goodWindow * PX_PER_STEP;
    for (const edge of [TARGET_RADIUS - window, TARGET_RADIUS + window]) {
      circle(g, edge, '8', 2, 4);
    }
    // The soft pulse: the target lights up as the chest reaches its top.
    const onBeat = state.chart.beats.some((beat) => t >= beat.step && t - beat.step < 6);
    circle(g, TARGET_RADIUS, onBeat ? 'u' : '9', onBeat ? 4 : 2, 1);
    const rings = beatRings(state, t);
    // The nearest is drawn last, over the others.
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      if (ring === undefined) continue;
      const colour = ring.bubble ? 't' : ring.next ? 'v' : 'f';
      circle(g, ring.radius, colour, ring.next ? 3 : 2, ring.next ? 1 : 2);
      const marker = this.markers[i];
      if (marker === undefined) continue;
      const side = ring.paw === 'left' ? -1 : 1;
      marker.setVisible(true);
      marker.play(ring.next ? 'ready' : 'idle');
      marker.place(RING_AT.x + side * ring.radius, RING_AT.y, DEPTH_HUD + 2 - i / 10);
    }
  }

  private drawMeter(stir: number, mood: OwnerMood): void {
    const { x, y, w, h } = METER;
    const g = this.meter.clear();
    g.fillStyle(paletteColour('0'), 1).fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle(paletteColour('n'), 1).fillRect(x, y, w, h);
    const fill = Math.round(w * Math.min(1, stir));
    g.fillStyle(paletteColour(stir >= 0.8 ? 'e' : stir >= STIR_WARN ? 'f' : 'g'), 1);
    g.fillRect(x, y, fill, h);
    // Where the owner starts to stir.
    g.fillStyle(paletteColour('u'), 1).fillRect(x + Math.round(w * STIR_WARN), y - 2, 2, h + 4);
    this.eye.play(mood === 'asleep' ? 'shut' : 'open');
    this.eye.place(x - 22, y + h / 2, DEPTH_HUD);
  }

  destroy(): void {
    this.rings.destroy();
    this.meter.destroy();
    for (const { pad, arrow } of this.pads) {
      pad.destroy();
      arrow.destroy();
    }
    for (const actor of [
      this.sleeper,
      this.chest,
      this.cat,
      this.fallenCat,
      this.zzz,
      this.alarm,
      this.bubble,
      this.can,
      this.mark,
      this.eye,
      ...this.markers,
    ]) {
      actor.destroy();
    }
  }
}

/** A circle round the cat in square pixels of `size`; `every` > 1 leaves it dotted. */
function circle(
  g: Phaser.GameObjects.Graphics,
  radius: number,
  colour: string,
  size: number,
  every: number,
): void {
  g.fillStyle(paletteColour(colour), 1);
  circlePoints(radius).forEach(([dx, dy], i) => {
    // Neighbouring octants interleave, so every n-th point still goes all the way round.
    if (every > 1 && (Math.abs(dx) + Math.abs(dy) * 3 + i) % every !== 0) return;
    g.fillRect(RING_AT.x + dx - 1, RING_AT.y + dy - 1, size, size);
  });
}

/** Where an event's effect starts: at the paw, the owner's head, the bubble or the cat. */
function burstAt(event: KneadingEvent): { x: number; y: number } {
  const art = (x: number, y: number): { x: number; y: number } => ({
    x: x * SCALE,
    y: y * SCALE,
  });
  switch (event.type) {
    case 'pawHit':
    case 'pawWrong':
    case 'pawStray':
      return art(CAT_AT.x + (event.paw === 'left' ? -8 : event.paw === 'right' ? 8 : 0), CAT_AT.y);
    case 'ownerStirs':
    case 'ownerWoke':
      return art(101, 84);
    case 'bubbleLost':
    case 'canCollected':
      return art(BUBBLE_AT.x, BUBBLE_AT.y);
    default:
      return art(CAT_AT.x, CAT_AT.y - 4);
  }
}

export function createKneadingView(
  scene: MinigameScene<KneadingState>,
  attempt: Attempt<KneadingState>,
): KneadingView {
  return new KneadingView(scene, attempt);
}
