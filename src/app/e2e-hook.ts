/**
 * Test hook, bundled only in `e2e` builds and the dev server (SPEC §6.8, §8). It plays a minigame
 * or walks the street by hand: `startMinigame` or `startStreet`, then `advance` or `input` step
 * the simulation, so E2E tests never depend on sleeps. The screens, the HUD and the save are the
 * real ones: the hook only starts things and reads what the session knows.
 *
 * Also in these builds: `?play=<minigame>&difficulty=<level>&seed=<n>` starts that minigame in real
 * time with the keyboard, and `?street&seed=<n>` does the same for the street, to look at and play
 * them without going through the title screen.
 */
import type Phaser from 'phaser';
import { DEFAULT_DIFFICULTY, isDifficulty, type Difficulty } from '../core/balance/difficulty';
import { attemptResult, hashAttempt } from '../core/framework/attempt';
import type { FinalResult } from '../core/framework/attempt';
import { isMinigameId, type MinigameId } from '../core/framework/minigame';
import { NO_INPUT, type GameInput } from '../core/game-input';
import type { BoxTripState } from '../core/minigames/box-trip';
import { totalStrokes } from '../core/minigames/cap-golf';
import type { CapGolfState } from '../core/minigames/cap-golf';
import type { KitchenState } from '../core/minigames/kitchen';
import type { KittensState } from '../core/minigames/kittens';
import { judgedCount } from '../core/minigames/kneading';
import type { KneadingState } from '../core/minigames/kneading';
import type { LibraryState } from '../core/minigames/library';
import { layoutOf } from '../core/minigames/cushion-stack';
import type { CushionStackState } from '../core/minigames/cushion-stack';
import type { CartRunState } from '../core/minigames/cart-run';
import { floorOf } from '../core/minigames/hoist';
import type { HoistState } from '../core/minigames/hoist';
import type { MothState } from '../core/minigames/moth';
import type { PlushShopState } from '../core/minigames/plush-shop';
import type { VetEscapeState } from '../core/minigames/vet-escape';
import type { RisingWaterState } from '../core/minigames/rising-water';
import { catFeetX, catFeetY } from '../core/cat/controller';
import type { PlaceId } from '../core/street/places';
import { isPlaceId } from '../core/street/places';
import { hashStreet } from '../core/street/street';
import { nightLevel } from '../render/street-cues';
import type { Settings } from '../platform/settings';
import type { Session } from './session';

export interface HookState {
  /** `title` until something starts, then what runs behind the screens. */
  screen: 'title' | 'street' | 'minigame' | 'den' | 'ending';
  /** The screen over the game (`title`, `place-card`, `intro`, `pause`, `results`…), if any. */
  ui: string | null;
  /** The place last entered. */
  place: PlaceId | null;
  minigame: MinigameId | null;
  difficulty: Difficulty | null;
  seed: number | null;
  /** `running`, `cleared`, `failed` or `quit`; `null` outside a minigame. */
  status: string | null;
  /** Attempts played in this run (1 for the first, +1 for each restart). */
  attempts: number;
  result: FinalResult | null;
  /** The den: what is owned and hidden in the save, the wallet, and what the scene draws now. */
  den: { owned: string[]; hidden: string[]; balance: number; drawn: string[] };
  /** The saved progress in short: minigames cleared, cans earned, the place last entered. */
  progress: { cleared: number; cans: number; lastPlace: PlaceId | null };
  /** Whether the saved game has played the ending (the first clear of Vet Escape). */
  endingSeen: boolean;
  /** The ending scene while it plays: the den items drawn and whether the cat sleeps. */
  ending: { drawn: string[]; asleep: boolean } | null;
  settings: Settings;
  /** The audio context (`none` before the first gesture) and the music playing. */
  audio: ReturnType<Session['audioSummary']>;
  /** What a test may want to know about a running `box-trip` (positions, phase, cover). */
  boxTrip: {
    catX: number;
    catY: number;
    phase: string;
    checkpoint: number;
    catches: number;
    cover: string;
    steps: number;
  } | null;
  /** The same for a running `kitchen`. */
  kitchen: {
    catX: number;
    catY: number;
    phase: string;
    hits: number;
    cans: number;
    steps: number;
  } | null;
  /** The same for a running `kittens`. */
  kittens: {
    catX: number;
    catY: number;
    phase: string;
    carrying: number | null;
    rescues: number;
    lost: number;
    cans: number;
    steps: number;
    kittens: { x: number; mode: string; threat: string | null }[];
  } | null;
  /** The same for a running `kneading`. */
  kneading: {
    phase: string;
    judged: number;
    beats: number;
    hits: number;
    stir: number;
    cans: number;
    steps: number;
  } | null;
  /** The same for a running `cap-golf`. */
  capGolf: {
    catX: number;
    capX: number;
    capY: number;
    phase: string;
    hole: number;
    angle: number;
    power: number;
    strokes: number;
    cans: number;
    dog: string;
    steps: number;
  } | null;
  /** The same for a running `rising-water`. */
  risingWater: {
    catX: number;
    catY: number;
    waterY: number;
    wave: string;
    waveIndex: number;
    lifebuoys: number;
    touches: number;
    cans: number;
    /** Top of the camera's view, in shaft pixels. */
    cameraY: number;
    steps: number;
  } | null;
  /** The same for a running `library`. */
  library: {
    catX: number;
    catY: number;
    phase: string;
    /** The hush meter, 0 to 1, and the highest it has been. */
    hush: number;
    peak: number;
    shushes: number;
    checkpoint: number;
    cans: number;
    /** Indices of the paper slots that have a stack this attempt. */
    paper: number[];
    steps: number;
  } | null;
  /** The same for a running `plush-shop`. */
  plushShop: {
    catX: number;
    /** `stand`, `sit`, `lie` or `paw`. */
    pose: string;
    phase: string;
    /** The clerk: `humming`, `warning` or `looking`, her step in it and the pose she wants. */
    clerk: string;
    clerkStep: number;
    cue: string | null;
    looks: number;
    suspicion: number;
    cans: number;
    steps: number;
  } | null;
  /** The same for a running `cushion-stack`. */
  cushionStack: {
    catX: number;
    catY: number;
    phase: string;
    pushes: number;
    par: number;
    /** `away`, `footsteps` or `keys`. */
    owner: string;
    cans: number;
    /** Each body: its kind and the feet position. */
    bodies: { kind: string; x: number; y: number }[];
    steps: number;
  } | null;
  /** The same for a running `moth`. */
  moth: {
    catX: number;
    catY: number;
    phase: string;
    catches: number;
    combo: number;
    bestCombo: number;
    leavesSwiped: number;
    cans: number;
    /** Each moth in the air: its centre. */
    moths: { x: number; y: number }[];
    /** Each falling leaf: its centre. */
    leaves: { x: number; y: number }[];
    steps: number;
  } | null;
  /** The same for a running `cart-run`. */
  cartRun: {
    trolleyX: number;
    catY: number;
    speed: number;
    phase: string;
    wobbles: number;
    wobbleLeft: number;
    cans: number;
    gateX: number;
    /** Each car's stage and how far out of its bay it is. */
    cars: { x: number; phase: string; depth: number }[];
    steps: number;
  } | null;
  /** The same for a running `hoist`. */
  hoist: {
    catX: number;
    catY: number;
    /** The floor the cat's feet are on or just above (0 the ground … 8 the top deck). */
    floor: number;
    phase: string;
    riding: boolean;
    hits: number;
    stun: number;
    cans: number;
    /** The cage: its floor line, whether it runs and which floor it stands at or heads for. */
    cageY: number;
    cageMotion: string;
    cageFloor: number;
    /** Each bucket's stage. */
    buckets: string[];
    steps: number;
  } | null;
  /** The same for a running `vet-escape`. */
  vetEscape: {
    catX: number;
    catY: number;
    /** `waiting`, `storeroom` or `corridor`. */
    room: string;
    section: number;
    phase: string;
    /** Times caught in this attempt, and how often each section was started. */
    catches: number;
    tries: number[];
    cans: number;
    steps: number;
  } | null;
  /** What a test may want to know about the street (cat, nearest place, entered places). */
  street: {
    catX: number;
    catY: number;
    steps: number;
    nearPlace: PlaceId | null;
    /** How far the evening has fallen where the cat stands: 0 (day) to 1 (night). */
    night: number;
    /** `enterPlace` events so far, oldest first. */
    entered: PlaceId[];
  } | null;
}

export interface StartOptions {
  id: MinigameId;
  difficulty?: Difficulty;
  seed?: number;
  /** Real-time play with the keyboard instead of waiting for `advance`. */
  live?: boolean;
}

export interface StartStreetOptions {
  seed?: number;
  /** Put the cat in front of this place, as after leaving its minigame. */
  at?: PlaceId;
  /** Real-time play with the keyboard instead of waiting for `advance`. */
  live?: boolean;
}

export interface E2eHook {
  readonly ready: boolean;
  state(): HookState;
  /** Starts a minigame by hand (no intro card): `advance` and `input` step it. */
  startMinigame(options: StartOptions): void;
  /** Starts the street by hand, or in real time with `live`. */
  startStreet(options?: StartStreetOptions): void;
  /** Real-time street with the cat in front of `place` (fast travel). */
  gotoPlace(place: PlaceId): void;
  /** Steps the current minigame or street `steps` times with no input. */
  advance(steps: number): void;
  /** Steps `steps` times holding `partial`; a press (`jumpPressed`, `actionPressed`) counts on the first step only. */
  input(partial: Partial<GameInput>, steps: number): void;
  /** Stable hash of the attempt or the street (FR-9). */
  hash(): string;
  /** Instant restart: same seed, new attempt. */
  restart(): void;
  /** Erases the save and goes back to the title screen. */
  resetSave(): void;
  /**
   * Replaces the save with one that has exactly `cleared` cleared, each with `cans` cans collected
   * (0 by default), and stores it.
   */
  writeSave(cleared: readonly MinigameId[], cans?: number, endingSeen?: boolean): void;
  /** Keeps the intro card open until the player dismisses it (so a test can look at it). */
  holdIntro(hold: boolean): void;
}

declare global {
  interface Window {
    __tabbylane?: E2eHook;
  }
}

function boxTripDetail(s: BoxTripState): NonNullable<HookState['boxTrip']> {
  return {
    catX: s.cat.body.x + s.cat.body.w / 2,
    catY: s.cat.body.y + s.cat.body.h,
    phase: s.phase,
    checkpoint: s.checkpoint,
    catches: s.catches,
    cover: s.cover,
    steps: s.steps,
  };
}

function kitchenDetail(s: KitchenState): NonNullable<HookState['kitchen']> {
  return {
    catX: catFeetX(s.cat),
    catY: catFeetY(s.cat),
    phase: s.phase,
    hits: s.hits,
    cans: s.cans.filter(Boolean).length,
    steps: s.steps,
  };
}

function kittensDetail(s: KittensState): NonNullable<HookState['kittens']> {
  return {
    catX: catFeetX(s.cat),
    catY: catFeetY(s.cat),
    phase: s.phase,
    carrying: s.carrying,
    rescues: s.rescues,
    lost: s.lost,
    cans: s.cans.filter(Boolean).length,
    steps: s.steps,
    kittens: s.kittens.map(({ x, mode, threat }) => ({ x, mode, threat })),
  };
}

function kneadingDetail(s: KneadingState): NonNullable<HookState['kneading']> {
  return {
    phase: s.phase,
    judged: judgedCount(s),
    beats: s.chart.beats.length,
    hits: s.hits,
    stir: s.stir,
    cans: s.cans.filter(Boolean).length,
    steps: s.steps,
  };
}

function capGolfDetail(s: CapGolfState): NonNullable<HookState['capGolf']> {
  return {
    catX: s.catX,
    capX: s.cap.x,
    capY: s.cap.y,
    phase: s.phase,
    hole: s.hole,
    angle: s.angle,
    power: s.power,
    strokes: totalStrokes(s),
    cans: s.cans.filter(Boolean).length,
    dog: s.dog.mode,
    steps: s.steps,
  };
}

function libraryDetail(s: LibraryState): NonNullable<HookState['library']> {
  return {
    catX: catFeetX(s.cat),
    catY: catFeetY(s.cat),
    phase: s.phase,
    hush: s.hush.level,
    peak: s.hush.peak,
    shushes: s.shushes,
    checkpoint: s.checkpoint,
    cans: s.cans.filter(Boolean).length,
    paper: [...s.paper],
    steps: s.steps,
  };
}

function cushionStackDetail(s: CushionStackState): NonNullable<HookState['cushionStack']> {
  return {
    catX: catFeetX(s.cat),
    catY: catFeetY(s.cat),
    phase: s.phase,
    pushes: s.pushes,
    par: layoutOf(s).par,
    owner: s.owner,
    cans: s.cans.filter(Boolean).length,
    bodies: s.bodies.map((b) => ({
      kind: b.kind,
      x: b.body.x + b.body.w / 2,
      y: b.body.y + b.body.h,
    })),
    steps: s.steps,
  };
}

function mothDetail(s: MothState): NonNullable<HookState['moth']> {
  return {
    catX: catFeetX(s.cat),
    catY: catFeetY(s.cat),
    phase: s.phase,
    catches: s.catches,
    combo: s.combo,
    bestCombo: s.bestCombo,
    leavesSwiped: s.leavesSwiped,
    cans: s.cans.filter(Boolean).length,
    moths: s.flight.moths.filter((m) => m.flying).map((m) => ({ x: m.x, y: m.y })),
    leaves: s.flight.leaves.map((l) => ({ x: l.x, y: l.y })),
    steps: s.steps,
  };
}

function cartRunDetail(s: CartRunState): NonNullable<HookState['cartRun']> {
  return {
    trolleyX: s.trolley.body.x,
    catY: catFeetY(s.cat),
    speed: s.trolley.speed,
    phase: s.phase,
    wobbles: s.wobbles,
    wobbleLeft: s.wobbleLeft,
    cans: s.cans.filter(Boolean).length,
    gateX: s.course.gateX,
    cars: s.cars.map((car, i) => ({
      x: s.course.cars[i]?.x ?? 0,
      phase: car.phase,
      depth: car.depth,
    })),
    steps: s.steps,
  };
}

function vetEscapeDetail(s: VetEscapeState): NonNullable<HookState['vetEscape']> {
  return {
    catX: catFeetX(s.cat),
    catY: catFeetY(s.cat),
    room: s.room.kind,
    section: s.section,
    phase: s.phase,
    catches: s.catches,
    tries: [...s.tries],
    cans: s.cans.filter(Boolean).length,
    steps: s.steps,
  };
}

function hoistDetail(s: HoistState): NonNullable<HookState['hoist']> {
  return {
    catX: catFeetX(s.cat),
    catY: catFeetY(s.cat),
    floor: floorOf(s),
    phase: s.phase,
    riding: s.riding,
    hits: s.hits,
    stun: s.stun,
    cans: s.cans.filter(Boolean).length,
    cageY: s.cage.y,
    cageMotion: s.hoist.motion,
    cageFloor: s.hoist.floor,
    buckets: s.buckets.map((b) => b.phase),
    steps: s.steps,
  };
}

function plushShopDetail(s: PlushShopState): NonNullable<HookState['plushShop']> {
  return {
    catX: s.cat.x,
    pose: s.cat.pose,
    phase: s.phase,
    clerk: s.clerk.phase,
    clerkStep: s.clerk.phaseStep,
    cue: s.clerk.cue,
    looks: s.clerk.looks,
    suspicion: s.suspicion,
    cans: s.cans.filter(Boolean).length,
    steps: s.steps,
  };
}

function risingWaterDetail(
  s: RisingWaterState,
  cameraY: number,
): NonNullable<HookState['risingWater']> {
  return {
    catX: catFeetX(s.cat),
    catY: catFeetY(s.cat),
    waterY: s.wave.waterY,
    wave: s.wave.phase,
    waveIndex: s.wave.index,
    lifebuoys: s.lifebuoys,
    touches: s.touches,
    cans: s.cans.filter(Boolean).length,
    cameraY,
    steps: s.steps,
  };
}

export function installE2eHook(game: Phaser.Game, session: Session): void {
  const stepper = (): { advance: (steps: number, input?: (i: number) => GameInput) => void } => {
    const found = session.steppable();
    if (found === null)
      throw new Error('Nothing is running: call startMinigame or startStreet first');
    return found;
  };

  const hook: E2eHook = {
    get ready() {
      return game.isBooted;
    },
    state() {
      const { street, attempt } = session;
      const base: HookState = {
        screen: session.mode,
        ui: session.manager.current?.id ?? null,
        place: session.place,
        minigame: null,
        difficulty: null,
        seed: null,
        status: null,
        attempts: 0,
        result: null,
        progress: session.progressSummary(),
        den: session.denSummary(),
        ending: session.endingSummary(),
        endingSeen: session.endingSeen,
        settings: session.settings,
        audio: session.audioSummary(),
        boxTrip: null,
        kitchen: null,
        kittens: null,
        kneading: null,
        capGolf: null,
        risingWater: null,
        library: null,
        plushShop: null,
        cushionStack: null,
        moth: null,
        cartRun: null,
        hoist: null,
        vetEscape: null,
        street: null,
      };
      if (session.mode === 'street' && street !== null) {
        return {
          ...base,
          seed: street.seed,
          street: {
            catX: catFeetX(street.cat),
            catY: catFeetY(street.cat),
            steps: street.steps,
            nearPlace: street.nearPlace,
            night: nightLevel(catFeetX(street.cat)),
            entered: [...session.entered],
          },
        };
      }
      if (session.mode === 'minigame' && attempt !== null) {
        return {
          ...base,
          minigame: attempt.def.id as MinigameId,
          difficulty: attempt.difficulty,
          seed: attempt.seed,
          status: attempt.status,
          attempts: attempt.attempts,
          result: attemptResult(attempt),
          boxTrip:
            attempt.def.id === 'box-trip' ? boxTripDetail(attempt.state as BoxTripState) : null,
          kitchen:
            attempt.def.id === 'kitchen' ? kitchenDetail(attempt.state as KitchenState) : null,
          kittens:
            attempt.def.id === 'kittens' ? kittensDetail(attempt.state as KittensState) : null,
          kneading:
            attempt.def.id === 'kneading' ? kneadingDetail(attempt.state as KneadingState) : null,
          capGolf:
            attempt.def.id === 'cap-golf' ? capGolfDetail(attempt.state as CapGolfState) : null,
          risingWater:
            attempt.def.id === 'rising-water'
              ? risingWaterDetail(
                  attempt.state as RisingWaterState,
                  game.scene.getScene('minigame').cameras.main.scrollY,
                )
              : null,
          library:
            attempt.def.id === 'library' ? libraryDetail(attempt.state as LibraryState) : null,
          cushionStack:
            attempt.def.id === 'cushion-stack'
              ? cushionStackDetail(attempt.state as CushionStackState)
              : null,
          moth: attempt.def.id === 'moth' ? mothDetail(attempt.state as MothState) : null,
          cartRun:
            attempt.def.id === 'cart-run' ? cartRunDetail(attempt.state as CartRunState) : null,
          hoist: attempt.def.id === 'hoist' ? hoistDetail(attempt.state as HoistState) : null,
          vetEscape:
            attempt.def.id === 'vet-escape'
              ? vetEscapeDetail(attempt.state as VetEscapeState)
              : null,
          plushShop:
            attempt.def.id === 'plush-shop'
              ? plushShopDetail(attempt.state as PlushShopState)
              : null,
        };
      }
      return base;
    },
    startMinigame({ id, difficulty = DEFAULT_DIFFICULTY, seed = 1, live = false }) {
      session.startMinigame({ id, difficulty, seed, live, intro: false });
    },
    startStreet({ seed = 1, at, live = false } = {}) {
      session.openStreet({ seed, at, live });
    },
    gotoPlace(place) {
      session.openStreet({ at: place, live: true });
    },
    advance(steps) {
      stepper().advance(steps);
    },
    input(partial, steps) {
      stepper().advance(steps, (i) => ({
        ...NO_INPUT,
        ...partial,
        jumpPressed: i === 0 && partial.jumpPressed === true,
        actionPressed: i === 0 && partial.actionPressed === true,
      }));
    },
    hash() {
      if (session.mode === 'street' && session.street !== null) return hashStreet(session.street);
      if (session.attempt === null)
        throw new Error('No minigame is running: call startMinigame first');
      return hashAttempt(session.attempt);
    },
    restart() {
      session.restartPlay();
    },
    resetSave() {
      session.resetSave();
    },
    writeSave(cleared, cans = 0, endingSeen = false) {
      session.writeCleared(cleared, cans, endingSeen);
    },
    holdIntro(hold) {
      session.holdIntro = hold;
    },
  };
  window.__tabbylane = hook;

  // `?play=box-trip&difficulty=normal&seed=1` or `?street&seed=1`: real-time play without menus.
  const params = new URLSearchParams(window.location.search);
  const run = (start: () => void): void => {
    if (game.isBooted) start();
    else game.events.once('ready', start);
  };
  if (params.has('street')) {
    const seed = Number(params.get('seed') ?? 1);
    const at = params.get('at');
    run(() => {
      hook.startStreet({
        seed: Number.isFinite(seed) ? seed : 1,
        at: isPlaceId(at) ? at : undefined,
        live: true,
      });
    });
  }
  const id = params.get('play');
  if (id !== null && isMinigameId(id)) {
    const level = params.get('difficulty');
    const seed = Number(params.get('seed') ?? 1);
    run(() => {
      hook.startMinigame({
        id,
        difficulty: isDifficulty(level) ? level : DEFAULT_DIFFICULTY,
        seed: Number.isFinite(seed) ? seed : 1,
        live: true,
      });
    });
  }
}
