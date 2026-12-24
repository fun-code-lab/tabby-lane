// The session (SPEC §6.8): the flow of the game around the street and the minigames. It owns the
// save and the settings, the screens, the HUD and the devices; it starts the street scene or the
// minigame scene, holds them still while a card or a menu is open (and when the page loses
// focus, or a phone is held upright), records results and writes the save after every attempt.
//
//   title → street → place card → intro → minigame → results → street (in front of the place)
//   title → street → the den (the alley box: no place card) → street
//   the first clear of Vet Escape → the ending → credits → street (instead of the results card)
import type Phaser from 'phaser';
import { createGameAudio, type GameAudio, type Scene } from '../audio/game-audio';
import { DEFAULT_DIFFICULTY, type Difficulty } from '../core/balance/difficulty';
import { catFeetX } from '../core/cat/controller';
import {
  attemptResult,
  createAttempt,
  quitAttempt,
  timeLeft,
  type Attempt,
} from '../core/framework/attempt';
import type { SimEvent } from '../core/framework/events';
import { DEN_CATALOGUE, type DenItemId } from '../core/den/catalogue';
import { buy, isShown, toggleShown } from '../core/den/den';
import { isMinigameId, type MinigameId } from '../core/framework/minigame';
import type { KneadingState } from '../core/minigames/kneading';
import type { PlushShopState } from '../core/minigames/plush-shop';
import { registry } from '../core/framework/registry';
import type { GameInput } from '../core/game-input';
import { NO_INPUT } from '../core/game-input';
import { bestOf, newSave, recordResult, type SaveV1 } from '../core/progress/progress';
import { cansEarned, walletBalance } from '../core/progress/wallet';
import { placeStatus } from '../core/street/gates';
import { PLACES, placeById, placesOnStreet, type PlaceId } from '../core/street/places';
import { createStreet, type StreetState } from '../core/street/street';
import { createI18n, type I18n } from '../i18n';
import type { ButtonId } from '../input/buttons';
import { BUTTONS } from '../input/buttons';
import { createDevices, touchVisible, type Devices } from '../input/devices';
import { createGamepad } from '../input/gamepad';
import { createKeyboard } from '../input/keyboard';
import { createTouch, type TouchControls } from '../input/touch';
import { loadSave, writeSave, eraseSave } from '../platform/save-store';
import { loadSettings, saveSettings, type Settings, type SettingsEnv } from '../platform/settings';
import type { Storage } from '../platform/storage';
import { DEN_SCENE_KEY, type DenScene } from '../render/den-scene';
import { ENDING_SCENE_KEY, type EndingScene } from '../render/ending-scene';
import { backdropFor, type BackdropKind } from '../render/menu-backdrop';
import { MINIGAME_SCENE_KEY, type MinigameScene } from '../render/minigame-scene';
import { STREET_SCENE_KEY, type StreetScene } from '../render/street-scene';
import { isPlayable, viewFor } from '../render/views';
import { createHud, type Hud } from '../ui/hud';
import { attachMenuKeys } from '../ui/menu-keys';
import { ScreenManager } from '../ui/screen-manager';
import { createConfirmScreen } from '../ui/screens/confirm';
import { createCreditsScreen } from '../ui/screens/credits';
import { createDenScreen } from '../ui/screens/den';
import { createEndingScreen } from '../ui/screens/ending';
import { createIntroScreen } from '../ui/screens/intro';
import { createNoticeScreen, type NoticeKind } from '../ui/screens/notice';
import { createPauseScreen } from '../ui/screens/pause';
import {
  createPlaceCardScreen,
  placeCardModel,
  type MinigameCatalogue,
} from '../ui/screens/place-card';
import { createResultsScreen, type ResultsModel } from '../ui/screens/results';
import { createRotateNotice, type RotateNotice } from '../ui/screens/rotate';
import { createSettingsScreen } from '../ui/screens/settings';
import { createTitleScreen } from '../ui/screens/title';

/** The intro card closes by itself after this long (FR-5: at most two seconds). */
export const INTRO_MS = 2000;
/** After an attempt ends, the comic reaction plays this long before the results card opens. */
export const RESULTS_DELAY_MS = 900;

const BOOT_SCENE_KEY = 'boot';

export type Mode = 'title' | 'street' | 'minigame' | 'den' | 'ending';

export interface SessionOptions {
  readonly game: Phaser.Game;
  /** The element the screens, the HUD and the touch buttons live in (`#ui`). */
  readonly root: HTMLElement;
  readonly storage: Storage;
  readonly env: SettingsEnv;
  /** The product name, for the title screen. */
  readonly name: string;
  readonly win?: Window;
}

export interface StartMinigameOptions {
  readonly id: MinigameId;
  readonly difficulty?: Difficulty;
  readonly seed?: number;
  /** Real time with the player's input (the default for the screens) or `advance` by hand. */
  readonly live?: boolean;
  /** Show the intro card first (the screens do; the test hook does not). */
  readonly intro?: boolean;
}

export interface OpenStreetOptions {
  readonly seed?: number;
  /** Put the cat in front of this place. */
  readonly at?: PlaceId;
  readonly live?: boolean;
}

/**
 * What the minigames that exist in this build can tell a place card. A minigame exists once it
 * can be played: its rules registered and its view drawn (`isPlayable`).
 */
const CATALOGUE: MinigameCatalogue = {
  has: (id) => isPlayable(id),
  verbOf: (id) => (isPlayable(id) ? registry.get(id).verb : null),
  cansTotal(id) {
    if (!isPlayable(id)) return 0;
    const def = registry.get(id);
    return def.result(def.create(0, DEFAULT_DIFFICULTY)).cansTotal;
  },
};

export class Session {
  readonly i18n: I18n;
  readonly manager: ScreenManager;
  mode: Mode = 'title';
  /** The picture the boot scene is showing behind the menus. */
  private backdrop: BackdropKind = 'title';
  save: SaveV1;
  settings: Settings;
  attempt: Attempt<unknown> | null = null;
  street: StreetState | null = null;
  /** The place the player last entered (where the cat stands after its minigame). */
  place: PlaceId | null = null;
  /** `enterPlace` events of the street run in progress, oldest first. */
  entered: PlaceId[] = [];
  /** Keep the intro card open until it is dismissed (tests that look at it). */
  holdIntro = false;

  private readonly game: Phaser.Game;
  private readonly root: HTMLElement;
  private readonly storage: Storage;
  private readonly env: SettingsEnv;
  private readonly name: string;
  private readonly win: Window;
  private readonly doc: Document;
  private readonly devices: Devices;
  private readonly touch: TouchControls;
  private readonly hud: Hud;
  private readonly audio: GameAudio;
  private readonly rotate: RotateNotice;
  private readonly portrait: MediaQueryList | null;
  private held: GameInput = NO_INPUT;
  private pendingJump = false;
  private pendingAction = false;
  private wasInterrupted = false;
  private introSince: number | null = null;
  private ended = false;
  private denRequested = false;
  private endedAt = 0;
  private noticeShown = false;
  private seedCounter = 0;
  private cleanup: (() => void)[] = [];

  constructor(options: SessionOptions) {
    this.game = options.game;
    this.root = options.root;
    this.storage = options.storage;
    this.env = options.env;
    this.name = options.name;
    this.win = options.win ?? window;
    this.doc = this.win.document;
    const loaded = loadSave(this.storage);
    this.save = loaded.save;
    this.settings = loadSettings(this.storage, this.env);
    this.i18n = createI18n(this.settings.language);
    this.manager = new ScreenManager(options.root);
    this.audio = createGameAudio(this.win);
    this.audio.setVolumes(this.settings.music, this.settings.effects);
    this.listenToMenus();

    const keyboard = createKeyboard(this.win);
    const gamepad = createGamepad();
    this.touch = createTouch(options.root, { labels: this.touchLabels() });
    this.devices = createDevices({ keyboard, gamepad, touch: this.touch });
    this.hud = createHud(options.root, this.i18n);
    this.rotate = createRotateNotice(options.root, this.i18n);
    this.portrait =
      typeof this.win.matchMedia === 'function'
        ? this.win.matchMedia('(pointer: coarse) and (orientation: portrait)')
        : null;

    this.doc.documentElement.lang = this.i18n.language;
    this.manager.onChange = (top) => {
      if (top !== null) {
        this.showBackdrop();
        // A card that opens takes the press in flight, even if no frame ran while it was up.
        this.wasInterrupted = true;
      } else {
        // The last card closed: the press that closed it is latched already (the devices listen
        // before the menus), so it is used up here. Discarding the whole next frame instead would
        // also lose a new press made before that frame runs (DECISIONS #74).
        this.devices.sample();
        this.held = NO_INPUT;
        this.pendingJump = false;
        this.pendingAction = false;
        this.wasInterrupted = false;
      }
      this.syncPause();
    };
    // After `createKeyboard`: both listen in the capture phase, so the keyboard latches a press
    // before the menu that closes on it (see `onChange`).
    this.cleanup.push(attachMenuKeys(this.manager, this.win));

    const onBlur = (): void => {
      this.pause();
      this.audio.suspend();
    };
    const onFocus = (): void => {
      this.audio.resume();
    };
    const onHidden = (): void => {
      if (this.doc.visibilityState === 'hidden') {
        this.pause();
        this.audio.suspend();
      } else this.audio.resume();
    };
    const onOrientation = (): void => {
      this.rotate.setVisible(this.portrait?.matches === true);
      this.syncPause();
    };
    const onFullscreen = (): void => {
      const on = this.doc.fullscreenElement !== null;
      if (on !== this.settings.fullscreen) this.applySettings({ ...this.settings, fullscreen: on });
    };
    this.win.addEventListener('blur', onBlur);
    this.win.addEventListener('focus', onFocus);
    this.doc.addEventListener('visibilitychange', onHidden);
    this.doc.addEventListener('fullscreenchange', onFullscreen);
    this.portrait?.addEventListener('change', onOrientation);
    this.cleanup.push(() => {
      this.win.removeEventListener('blur', onBlur);
      this.win.removeEventListener('focus', onFocus);
      this.doc.removeEventListener('visibilitychange', onHidden);
      this.doc.removeEventListener('fullscreenchange', onFullscreen);
      this.portrait?.removeEventListener('change', onOrientation);
    });
    onOrientation();

    if (this.settings.fullscreen && this.doc.fullscreenEnabled) this.fullscreenOnGesture();

    this.game.events.on('prestep', this.frame, this);
    this.cleanup.push(() => {
      this.game.events.off('prestep', this.frame, this);
    });

    // First screen. A notice about the save goes on top of it, once.
    this.showTitle();
    if (loaded.notice === 'corrupt') this.showNotice('corrupt');
    else if (!loaded.storageAvailable) this.showNotice('noStorage');
  }

  /**
   * A browser grants full screen only from a user gesture, so a stored "full screen" cannot be
   * applied on load: ask at the first key press or tap that the browser accepts.
   */
  private fullscreenOnGesture(): void {
    const stop = (): void => {
      this.win.removeEventListener('keydown', ask, true);
      this.win.removeEventListener('pointerup', ask, true);
    };
    const ask = (): void => {
      if (!this.settings.fullscreen || this.doc.fullscreenElement !== null) stop();
      else void this.doc.documentElement.requestFullscreen().catch(() => undefined);
    };
    this.win.addEventListener('keydown', ask, true);
    this.win.addEventListener('pointerup', ask, true);
    this.cleanup.push(stop);
  }

  dispose(): void {
    for (const fn of this.cleanup) fn();
    this.cleanup = [];
    this.touch.dispose();
    this.hud.dispose();
    this.audio.dispose();
  }

  /** What a tester can hear of the game. */
  audioSummary(): ReturnType<GameAudio['summary']> {
    return this.audio.summary();
  }

  /**
   * A sound for every menu move and confirmation (FR-28): the focus moving under a key or a pad,
   * a value changing, and any button of a screen being pressed, however it was pressed.
   */
  private listenToMenus(): void {
    this.manager.onMove = () => {
      this.audio.play('move');
    };
    const onClick = (event: Event): void => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-screen] button') !== null) {
        this.audio.play('confirm');
      }
    };
    // `Tab` moves the focus without the screen manager.
    const onTab = (event: KeyboardEvent): void => {
      if (event.code === 'Tab' && this.manager.depth > 0) this.audio.play('move');
    };
    this.root.addEventListener('click', onClick, true);
    this.win.addEventListener('keydown', onTab);
    this.cleanup.push(() => {
      this.root.removeEventListener('click', onClick, true);
      this.win.removeEventListener('keydown', onTab);
    });
  }

  /** The music that fits now: none once an attempt has ended, so its jingle is heard. */
  private musicScene(): Scene {
    const attempt = this.attempt;
    if (this.mode === 'ending') return { kind: 'ending' };
    if (this.mode !== 'minigame' || attempt === null) {
      return { kind: 'street', catX: this.street === null ? undefined : catFeetX(this.street.cat) };
    }
    if (attempt.status !== 'running') return { kind: 'silence' };
    if (attempt.def.id === 'kneading') {
      const { chart, steps } = attempt.state as KneadingState;
      return { kind: 'beats', chart, step: steps };
    }
    if (attempt.def.id === 'plush-shop') {
      const { seed, difficulty, steps } = attempt.state as PlushShopState;
      return { kind: 'shop', seed, difficulty, step: steps };
    }
    const tension = attempt.def.tension?.(attempt.state) ?? 0;
    return { kind: 'minigame', verb: attempt.def.verb, tension };
  }

  // ---- What the game is doing now ------------------------------------------------------------

  /** The street or a running attempt, with no card, menu or notice over it. */
  get playing(): boolean {
    if (this.manager.depth > 0 || this.rotate.visible) return false;
    if (this.mode === 'street') return true;
    return this.mode === 'minigame' && this.attempt?.status === 'running';
  }

  private get streetScene(): StreetScene | null {
    return this.game.scene.isActive(STREET_SCENE_KEY)
      ? (this.game.scene.getScene(STREET_SCENE_KEY) as StreetScene | null)
      : null;
  }

  /** The den scene while the den is open. */
  get denScene(): DenScene | null {
    return this.game.scene.isActive(DEN_SCENE_KEY)
      ? (this.game.scene.getScene(DEN_SCENE_KEY) as DenScene | null)
      : null;
  }

  /** The ending scene while the ending plays. */
  get endingScene(): EndingScene | null {
    return this.game.scene.isActive(ENDING_SCENE_KEY)
      ? (this.game.scene.getScene(ENDING_SCENE_KEY) as EndingScene | null)
      : null;
  }

  private get minigameScene(): MinigameScene | null {
    return this.game.scene.isActive(MINIGAME_SCENE_KEY)
      ? (this.game.scene.getScene(MINIGAME_SCENE_KEY) as MinigameScene | null)
      : null;
  }

  /** The scene that can be stepped by hand (the street or the minigame); null at the title. */
  steppable(): { advance: MinigameScene['advance'] } | null {
    if (this.mode === 'street') return this.streetScene;
    if (this.mode === 'minigame') return this.minigameScene;
    return null;
  }

  /** What a tester can see of the den: the save's owned and hidden items, and what is drawn. */
  denSummary(): { owned: string[]; hidden: string[]; balance: number; drawn: string[] } {
    return {
      owned: [...this.save.den.owned],
      hidden: [...this.save.den.hidden],
      balance: walletBalance(this.save),
      drawn: [...(this.denScene?.drawn ?? [])],
    };
  }

  /** Whether the saved game has played the ending. */
  get endingSeen(): boolean {
    return this.save.endingSeen;
  }

  /** What a tester can see of the ending scene (`null` when it is not playing). */
  endingSummary(): { drawn: string[]; asleep: boolean } | null {
    const scene = this.endingScene;
    return scene === null ? null : { drawn: [...scene.drawn], asleep: scene.sleeping };
  }

  /** What a tester can see of the game's progress. */
  progressSummary(): { cleared: number; cans: number; lastPlace: PlaceId | null } {
    return {
      cleared: Object.values(this.save.results).filter((r) =>
        Object.values(r).some((best) => best.cleared),
      ).length,
      cans: cansEarned(this.save),
      lastPlace: this.save.lastPlace,
    };
  }

  // ---- Input, every frame --------------------------------------------------------------------

  /** The player's input for one simulation step: held buttons, and each press once. */
  readonly source = (): GameInput => {
    const input: GameInput = {
      ...this.held,
      jumpPressed: this.pendingJump,
      actionPressed: this.pendingAction,
    };
    this.pendingJump = false;
    this.pendingAction = false;
    return input;
  };

  private readonly frame = (): void => {
    if (this.denRequested) {
      this.denRequested = false;
      this.openDen();
    }
    const now = this.win.performance.now();
    const sample = this.devices.sample();
    const interrupted = this.manager.depth > 0 || this.rotate.visible;
    // The frame after a card closes still carries the press that closed it: let it go.
    const discard = interrupted || this.wasInterrupted;
    this.wasInterrupted = interrupted;

    if (this.manager.depth > 0) {
      // Keyboard menus work through `attachMenuKeys` (Enter and Space are native); gamepads here.
      if (this.devices.lastKind === 'gamepad') {
        for (const press of sample.presses) if (!this.manager.handle(press)) break;
      }
    } else if (!discard && this.playing) {
      this.held = sample.input;
      if (sample.input.jumpPressed) this.pendingJump = true;
      if (sample.input.actionPressed) this.pendingAction = true;
      if (sample.presses.includes('pause')) this.pause();
      else if (sample.presses.includes('restart')) this.restartPlay();
    }
    if (discard) {
      this.held = NO_INPUT;
      this.pendingJump = false;
      this.pendingAction = false;
    }

    this.tick(now);
  };

  private tick(now: number): void {
    // The intro card closes by itself; its time does not run while the phone is held upright.
    const top = this.manager.current;
    if (top?.id === 'intro' && !this.rotate.visible) {
      this.introSince ??= now;
      if (!this.holdIntro && now - this.introSince >= INTRO_MS) this.finishIntro();
    } else {
      this.introSince = null;
    }

    const attempt = this.attempt;
    if (this.mode === 'minigame' && attempt !== null) {
      const own = attempt.def.result(attempt.state);
      this.hud.update({
        timeLeftSteps: timeLeft(attempt),
        progress: this.progressOf(attempt),
        cans: own.cans,
        cansTotal: own.cansTotal,
        difficulty: attempt.difficulty,
      });
      if (attempt.status !== 'running' && !this.ended) {
        this.ended = true;
        this.endedAt = now;
        this.recordAttempt(attempt);
      }
      if (this.ended && attempt.status !== 'quit' && now - this.endedAt >= RESULTS_DELAY_MS) {
        if (this.manager.current?.id !== 'results' && this.manager.depth === 0) {
          if (this.endingDue(attempt)) this.startEnding();
          else this.showResults();
        }
      }
    }

    this.audio.update(this.musicScene());

    this.touch.setVisible(
      this.mode !== 'title' &&
        this.mode !== 'ending' &&
        this.manager.depth === 0 &&
        !this.rotate.visible &&
        touchVisible(this.settings.touch, this.devices.lastKind),
    );
  }

  private progressOf(attempt: Attempt<unknown>): number {
    const own = attempt.def.progress?.(attempt.state);
    if (own !== undefined) return own;
    return attempt.timeLimit === 0 ? 0 : attempt.steps / attempt.timeLimit;
  }

  /** Holds the simulation still while anything is over it. */
  private syncPause(): void {
    const hold = this.manager.depth > 0 || this.rotate.visible;
    const street = this.streetScene;
    const minigame = this.minigameScene;
    if (street !== null) street.paused = hold;
    if (minigame !== null) minigame.paused = hold;
    this.hud.setVisible(this.mode === 'minigame' && this.attempt !== null);
    this.root.dataset.mode = this.mode;
  }

  // ---- Scenes --------------------------------------------------------------------------------

  private startScene(key: string, data?: object): void {
    this.denRequested = false;
    for (const other of [
      BOOT_SCENE_KEY,
      STREET_SCENE_KEY,
      MINIGAME_SCENE_KEY,
      DEN_SCENE_KEY,
      ENDING_SCENE_KEY,
    ]) {
      this.game.scene.stop(other);
    }
    this.game.scene.start(key, data);
  }

  private get motion(): { shake: boolean; reducedMotion: boolean } {
    return { shake: this.settings.shake, reducedMotion: this.env.reducedMotion };
  }

  // ---- Title ---------------------------------------------------------------------------------

  showTitle(): void {
    this.manager.clear();
    this.mode = 'title';
    this.attempt = null;
    this.street = null;
    // The boot scene starts by itself with the game; later it is started again.
    this.backdrop = 'title';
    if (this.game.isBooted) this.startScene(BOOT_SCENE_KEY, { kind: this.backdrop });
    const hasProgress = this.hasProgress();
    this.manager.push(
      createTitleScreen({
        i18n: this.i18n,
        name: this.name,
        hasProgress,
        onContinue: () => {
          this.manager.clear();
          this.openStreet({ at: this.save.lastPlace ?? undefined });
        },
        onNewGame: () => {
          if (this.hasProgress()) this.confirmNewGame();
          else this.newGame();
        },
        onSettings: () => {
          this.showSettings();
        },
        onCredits: () => {
          this.manager.push(
            createCreditsScreen({
              i18n: this.i18n,
              onBack: () => {
                this.manager.pop();
              },
            }),
          );
        },
      }),
    );
    this.syncPause();
  }

  /** At the title, the menu on top has its own picture behind it. */
  private showBackdrop(): void {
    if (this.mode !== 'title' || !this.game.isBooted) return;
    const kind = backdropFor(this.manager.ids);
    if (kind === this.backdrop) return;
    this.backdrop = kind;
    this.startScene(BOOT_SCENE_KEY, { kind });
  }

  private hasProgress(): boolean {
    const s = this.save;
    return Object.keys(s.results).length > 0 || s.cansSpent > 0 || s.den.owned.length > 0;
  }

  private confirmNewGame(): void {
    this.manager.push(
      createConfirmScreen({
        i18n: this.i18n,
        onKeep: () => {
          this.manager.pop();
        },
        onErase: () => {
          this.newGame();
        },
      }),
    );
  }

  /** Erases the save and walks into the street. */
  newGame(): void {
    this.save = eraseSave(this.storage);
    this.manager.clear();
    this.openStreet();
  }

  /** The hook's "reset": a new game at the title. */
  resetSave(): void {
    this.save = eraseSave(this.storage);
    this.entered = [];
    this.place = null;
    this.showTitle();
  }

  /** The hook's "write a save": `ids` cleared on the default level, stored like a real result. */
  writeCleared(ids: readonly MinigameId[], cans = 0, endingSeen = false): void {
    const clear = {
      cleared: true,
      cans,
      cansTotal: Math.max(3, cans),
      mastery: false,
      steps: 1,
      score: 0,
    };
    this.save = ids.reduce(
      (save, id) => recordResult(save, id, DEFAULT_DIFFICULTY, clear),
      newSave(),
    );
    if (endingSeen) this.save = { ...this.save, endingSeen };
    this.persist();
  }

  private showNotice(kind: NoticeKind): void {
    if (this.noticeShown) return;
    this.noticeShown = true;
    this.manager.push(
      createNoticeScreen({
        i18n: this.i18n,
        kind,
        onClose: () => {
          this.manager.pop();
        },
      }),
    );
  }

  // ---- Street --------------------------------------------------------------------------------

  openStreet(options: OpenStreetOptions = {}): void {
    const { seed = 1, at, live = true } = options;
    this.manager.clear();
    this.mode = 'street';
    this.attempt = null;
    this.ended = false;
    this.entered = [];
    const street = createStreet({ seed, at });
    this.street = street;
    this.startScene(STREET_SCENE_KEY, {
      street,
      status: (place: PlaceId) => placeStatus(this.save, place, isPlayable),
      mode: live ? 'live' : 'manual',
      source: this.source,
      motion: this.motion,
      onEvent: (event: { type: string; place?: PlaceId }) => {
        this.audio.events([event]);
        if (event.type === 'enterPlace' && event.place !== undefined) this.enterPlace(event.place);
      },
    });
    this.syncPause();
  }

  private enterPlace(place: PlaceId): void {
    this.entered.push(place);
    if (this.manager.depth > 0) return;
    this.place = place;
    this.save = { ...this.save, lastPlace: place };
    // The den is a place with no minigame: it opens its own screen, not a place card.
    // It opens on the next frame: the street scene is in the middle of its own step right now.
    if (placeById(place).minigame === null) this.denRequested = true;
    else this.manager.push(this.placeCard(place));
  }

  private placeCard(place: PlaceId) {
    const model = placeCardModel(this.save, place, this.settings.difficulty, CATALOGUE);
    return createPlaceCardScreen({
      i18n: this.i18n,
      model,
      onBack: () => {
        this.manager.pop();
      },
      onPlay: () => {
        const id = placeById(place).minigame;
        if (id === null) return;
        this.manager.clear();
        this.startMinigame({ id, difficulty: this.settings.difficulty, intro: true });
      },
    });
  }

  // ---- The den -------------------------------------------------------------------------------

  /** The alley box: the den scene behind the den screen. Leaving puts the cat back in the street. */
  openDen(): void {
    this.manager.clear();
    this.mode = 'den';
    this.attempt = null;
    this.street = null;
    this.ended = false;
    this.place = 'alley-box';
    this.startScene(DEN_SCENE_KEY, {
      shown: () => DEN_CATALOGUE.filter((item) => isShown(this.save, item.id)).map((i) => i.id),
      motion: this.motion,
    });
    this.manager.push(
      createDenScreen({
        i18n: this.i18n,
        get: () => this.save,
        onBuy: (id) => {
          this.buyDenItem(id);
        },
        onToggle: (id) => {
          this.save = toggleShown(this.save, id);
          this.persist();
          this.manager.refresh();
        },
        onBack: () => {
          this.backToStreet();
        },
      }),
    );
    this.syncPause();
  }

  private buyDenItem(id: DenItemId): void {
    const result = buy(this.save, id);
    if (!result.ok) return;
    this.save = result.save;
    this.persist();
    this.audio.play('can');
    this.manager.refresh();
  }

  // ---- The ending ----------------------------------------------------------------------------

  /** The first clear of Vet Escape plays the ending instead of the results card (FR-22). */
  private endingDue(attempt: Attempt<unknown>): boolean {
    return attempt.def.id === 'vet-escape' && attempt.status === 'cleared' && !this.save.endingSeen;
  }

  /**
   * The alley at sunset with the cat asleep in its box and the street waving, then the credits.
   * It is marked as seen when it starts, so that it plays once even if the page is closed in it.
   */
  startEnding(): void {
    this.manager.clear();
    this.mode = 'ending';
    this.attempt = null;
    this.street = null;
    this.ended = false;
    this.save = { ...this.save, endingSeen: true };
    this.persist();
    this.startScene(ENDING_SCENE_KEY, {
      shown: () => DEN_CATALOGUE.filter((item) => isShown(this.save, item.id)).map((i) => i.id),
      motion: this.motion,
    });
    this.manager.push(
      createEndingScreen({
        i18n: this.i18n,
        onContinue: () => {
          this.showEndingCredits();
        },
      }),
    );
    this.syncPause();
  }

  private showEndingCredits(): void {
    this.manager.push(
      createCreditsScreen({
        i18n: this.i18n,
        afterEnding: true,
        onBack: () => {
          this.backToStreet();
        },
      }),
    );
  }

  // ---- Minigames -----------------------------------------------------------------------------

  startMinigame(options: StartMinigameOptions): void {
    const { id, difficulty = this.settings.difficulty, live = true, intro = false } = options;
    this.seedCounter += 1;
    const seed = options.seed ?? (Date.now() + this.seedCounter) % 2_147_483_647;
    this.manager.clear();
    const attempt = createAttempt(registry.get(id), difficulty, seed);
    this.attempt = attempt;
    this.street = null;
    this.mode = 'minigame';
    this.ended = false;
    this.place = PLACES.find((p) => p.minigame === id)?.id ?? this.place;
    this.startScene(MINIGAME_SCENE_KEY, {
      attempt,
      view: viewFor(id),
      mode: live ? 'live' : 'manual',
      source: this.source,
      motion: this.motion,
      onEvents: (events: readonly SimEvent[]) => {
        this.audio.events(events, attempt.def.focusX?.(attempt.state));
      },
    });
    if (intro) {
      this.manager.push(
        createIntroScreen({
          i18n: this.i18n,
          minigame: id,
          onGo: () => {
            this.finishIntro();
          },
        }),
      );
    }
    this.syncPause();
  }

  private finishIntro(): void {
    if (this.manager.current?.id === 'intro') this.manager.pop();
  }

  /** Instant restart (FR-5): the same seed, the difficulty chosen meanwhile. */
  restartPlay(): void {
    const attempt = this.attempt;
    const scene = this.minigameScene;
    if (this.mode !== 'minigame' || attempt === null || scene === null) return;
    this.manager.clear();
    this.ended = false;
    scene.restart(this.settings.difficulty);
    this.syncPause();
  }

  private recordAttempt(attempt: Attempt<unknown>): void {
    if (attempt.status === 'quit') return;
    const id = attempt.def.id;
    if (!isMinigameId(id)) return;
    this.save = recordResult(this.save, id, attempt.difficulty, attemptResult(attempt));
    this.persist();
  }

  private persist(): void {
    const status = writeSave(this.storage, this.save);
    if (status === 'unavailable') this.showNotice('noStorage');
  }

  private showResults(): void {
    const attempt = this.attempt;
    if (attempt === null) return;
    const id = attempt.def.id;
    if (!isMinigameId(id)) return;
    const result = attemptResult(attempt);
    const best = bestOf(this.save, id, attempt.difficulty);
    const model: ResultsModel = {
      outcome:
        result.status === 'cleared'
          ? 'cleared'
          : result.endReason === 'timeOut'
            ? 'timeOut'
            : 'failed',
      stars: result.stars,
      bestStars: best?.stars ?? result.stars,
      difficulty: attempt.difficulty,
      steps: result.steps,
      cans: result.cans,
      cansTotal: result.cansTotal,
    };
    this.audio.stars(result.stars);
    this.manager.push(
      createResultsScreen({
        i18n: this.i18n,
        model,
        onRetry: () => {
          this.restartPlay();
        },
        onStreet: () => {
          this.backToStreet();
        },
      }),
    );
  }

  /** Leaves the minigame (finished or quit) for the street, in front of its place. */
  backToStreet(): void {
    const attempt = this.attempt;
    if (attempt !== null) quitAttempt(attempt);
    this.openStreet({ at: this.place ?? undefined });
  }

  // ---- Pause and settings --------------------------------------------------------------------

  /** Opens the pause menu if the game is being played, or about to be (the intro card). */
  pause(): void {
    if (!this.playing && this.manager.current?.id !== 'intro') return;
    const inMinigame = this.mode === 'minigame';
    const street = this.street;
    const places =
      street === null
        ? []
        : placesOnStreet(street.width)
            .filter((p) => placeStatus(this.save, p.id, isPlayable) === 'open')
            .map((p) => p.id);
    this.manager.push(
      createPauseScreen({
        i18n: this.i18n,
        context: inMinigame ? 'minigame' : 'street',
        places,
        onResume: () => {
          this.manager.pop();
        },
        onRestart: () => {
          this.restartPlay();
        },
        onSettings: () => {
          this.showSettings();
        },
        onStreet: () => {
          this.backToStreet();
        },
        onTitle: () => {
          this.showTitle();
        },
        onTravel: (place) => {
          this.openStreet({ at: place });
        },
      }),
    );
  }

  private showSettings(): void {
    this.manager.push(
      createSettingsScreen({
        i18n: this.i18n,
        get: () => this.settings,
        set: (next) => {
          this.applySettings(next);
        },
        fullscreenAvailable: this.doc.fullscreenEnabled,
        onBack: () => {
          this.manager.pop();
        },
      }),
    );
  }

  private touchLabels(): Record<ButtonId, string> {
    const labels = {} as Record<ButtonId, string>;
    for (const id of BUTTONS) labels[id] = this.i18n.t(`button.${id}`);
    return labels;
  }

  /** A setting changed: store it, and apply what shows at once (language, full screen). */
  applySettings(next: Settings): void {
    const before = this.settings;
    this.settings = next;
    saveSettings(this.storage, next, this.env);
    this.audio.setVolumes(next.music, next.effects);
    if (next.language !== before.language) {
      this.i18n.setLanguage(next.language);
      this.doc.documentElement.lang = next.language;
      this.hud.refresh();
      this.rotate.refresh();
      for (const id of BUTTONS) {
        this.touch.buttons[id].setAttribute('aria-label', this.i18n.t(`button.${id}`));
      }
    }
    if (next.fullscreen !== before.fullscreen) {
      if (next.fullscreen) {
        // Refused (a gamepad press is not a user gesture): the setting must not claim otherwise.
        void this.doc.documentElement.requestFullscreen().catch(() => {
          this.applySettings({ ...this.settings, fullscreen: false });
        });
      } else if (this.doc.fullscreenElement !== null) {
        void this.doc.exitFullscreen().catch(() => undefined);
      }
    }
    this.manager.refresh();
  }
}
