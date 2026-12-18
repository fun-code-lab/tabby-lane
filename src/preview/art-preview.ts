// The art preview page (dev and e2e builds only, SPEC §7.3). Every sheet animation, tileset,
// tilemap and rig of the registry, animated at ×1 and ×4, with play/pause, frame stepping, a
// background switch and the validator's report. The Phaser canvas at the top builds the real
// textures (the same path as the game) and shows a pixel-check sprite; the grid below is plain
// DOM canvases so it can scroll and be used with keyboard and touch.
//
// Query: `?only=<asset>` shows one asset; `?frame=<n>` freezes every animation on frame n.

import './art-preview.css';
import Phaser from 'phaser';
import { artRegistry } from '../art';
import {
  formatProblem,
  TILE_SIZE,
  validateRegistry,
  type ArtRegistry,
  type Frame,
  type SpriteSheet,
  type TileMap,
  type TileSet,
} from '../art/format';
import { createGame } from '../render/game';
import { sampleRig } from '../render/rig-player';
import { BASE_WIDTH } from '../render/scaling';
import {
  animationKey,
  buildTextures,
  buildTilemapTextures,
  frameName,
  frameToRgba,
  type TextureReport,
} from '../render/textures';
import {
  countAnimations,
  frameAt,
  frozenFrame,
  listTiles,
  matchesOnly,
  parseQuery,
  RIG_STEP_MS,
  type TileSpec,
} from './art-model';
import { startLobbyDemo, type LobbyDemo, type LobbyDemoState } from './lobby-demo';
import { testRegistry, testSheet } from './test-registry';

/** What the E2E tests read from the page. */
export interface ArtPreviewState {
  ready: boolean;
  report?: TextureReport;
  /** Animations (sheet and rig) in the shown registry, before `?only=` filters. */
  animations?: number;
  /** Problems the validator found in the shown registry. */
  problems?: string[];
  /** The moving state of the demo scene (`?scene=lobby`), updated every step. */
  lobby?: LobbyDemoState;
  /** Holds the demo still (for screenshots) and lets it run again. */
  lobbyControl?: Pick<LobbyDemo, 'pause' | 'resume'>;
}

declare global {
  interface Window {
    __artPreview?: ArtPreviewState;
  }
}

/** Where the ×4 test sprite is drawn, in canvas pixels. The E2E test samples around here. */
export const SHOWN_AT = { x: 40, y: 40, scale: 4 } as const;

/** What the page shows: the real registry plus the test registry that proves textures work. */
const shown: ArtRegistry = {
  sheets: [...artRegistry.sheets, ...testRegistry.sheets],
  tilesets: [...artRegistry.tilesets, ...testRegistry.tilesets],
  tilemaps: artRegistry.tilemaps,
  rigs: artRegistry.rigs,
};

class PreviewScene extends Phaser.Scene {
  private lobby: LobbyDemo | undefined;

  constructor() {
    super('art-preview');
  }

  /** The test sheet frozen at ×4 (the E2E pixel check reads it) and playing at ×1 and ×4. */
  private addPixelCheck(): void {
    // Frozen on the first frame, at ×4: the pixel check reads this one.
    this.add
      .image(SHOWN_AT.x, SHOWN_AT.y, testSheet.id, frameName('swatch', 0))
      .setOrigin(0, 0)
      .setScale(SHOWN_AT.scale);
    // The same animation playing, at ×1 and ×4.
    this.add
      .sprite(160, 40, testSheet.id)
      .setOrigin(0, 0)
      .play(animationKey(testSheet.id, 'swatch'));
    this.add
      .sprite(200, 40, testSheet.id)
      .setOrigin(0, 0)
      .setScale(SHOWN_AT.scale)
      .play(animationKey(testSheet.id, 'swatch'));
    // A tileset frame.
    this.add.image(40, 120, 'testtiles', 0).setOrigin(0, 0);
    this.add.image(56, 120, 'testtiles', 1).setOrigin(0, 0);
  }

  create(): void {
    const report = buildTextures(this.textures, this.anims, {
      sheets: shown.sheets,
      tilesets: shown.tilesets,
    });
    console.info(
      `textures: ${String(report.textures)} built, ${String(report.frames)} frames, ${report.ms.toFixed(1)} ms`,
    );

    const demo = parseQuery(window.location.search).scene === 'lobby';
    if (demo) {
      buildTilemapTextures(this.textures, shown);
      this.lobby = startLobbyDemo(this);
    } else {
      this.addPixelCheck();
    }

    const problems = validateRegistry(shown).map(formatProblem);
    window.__artPreview = {
      ready: true,
      report,
      animations: countAnimations(shown),
      problems,
      ...(this.lobby
        ? {
            lobby: this.lobby.state,
            lobbyControl: { pause: this.lobby.pause, resume: this.lobby.resume },
          }
        : {}),
    };
    buildPage(problems);
  }
}

// ---------------------------------------------------------------------------------------------
// DOM page

type Background = 'light' | 'dark' | 'scene';

interface Drawn {
  readonly spec: TileSpec;
  readonly canvases: HTMLCanvasElement[];
  readonly info: HTMLElement;
  /** Frame (animations) or milliseconds (rigs) currently shown; `-1` = nothing drawn yet. */
  shown: number;
  /** Current frame, kept while paused so stepping continues from it. */
  frame: number;
  /** Time shown by a rig, in ms. */
  ms: number;
  draw: (frame: number, ms: number) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function newCanvas(width: number, height: number, scale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${String(width * scale)}px`;
  canvas.style.height = `${String(height * scale)}px`;
  return canvas;
}

function imageOf(frame: Frame, w: number, h: number): ImageData {
  return new ImageData(new Uint8ClampedArray(frameToRgba(frame, w, h)), w, h);
}

function drawFrame(canvas: HTMLCanvasElement, frame: Frame, w: number, h: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.putImageData(imageOf(frame, w, h), 0, 0);
}

const SCALES = [1, 4] as const;

function sheetOf(id: string): SpriteSheet | undefined {
  return shown.sheets.find((s) => s.id === id);
}

function buildAnimationTile(spec: TileSpec, views: HTMLElement): Pick<Drawn, 'canvases' | 'draw'> {
  const sheet = sheetOf(spec.asset);
  const animation = sheet?.animations[spec.name];
  if (!sheet || !animation) return { canvases: [], draw: () => undefined };
  const canvases = SCALES.map((scale) => newCanvas(sheet.frameW, sheet.frameH, scale));
  views.append(...canvases);
  return {
    canvases,
    draw: (frame) => {
      const rows = animation.frames[frame];
      if (!rows) return;
      for (const canvas of canvases) drawFrame(canvas, rows, sheet.frameW, sheet.frameH);
    },
  };
}

function tilesetOf(id: string): TileSet | undefined {
  return shown.tilesets.find((t) => t.id === id);
}

const TILESET_COLUMNS = 16;

function buildTilesetTile(spec: TileSpec, views: HTMLElement): Pick<Drawn, 'canvases' | 'draw'> {
  const tileset = tilesetOf(spec.asset);
  if (!tileset) return { canvases: [], draw: () => undefined };
  const columns = Math.min(TILESET_COLUMNS, Math.max(1, tileset.tiles.length));
  const rows = Math.ceil(tileset.tiles.length / columns);
  const canvases = SCALES.map((scale) =>
    newCanvas(columns * TILE_SIZE, rows * TILE_SIZE, scale === 4 ? 2 : 1),
  );
  views.append(...canvases);
  return {
    canvases,
    draw: () => {
      for (const canvas of canvases) {
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        tileset.tiles.forEach((tile, index) => {
          ctx.putImageData(
            imageOf(tile, TILE_SIZE, TILE_SIZE),
            (index % columns) * TILE_SIZE,
            Math.floor(index / columns) * TILE_SIZE,
          );
        });
      }
    },
  };
}

function drawTilemap(canvas: HTMLCanvasElement, map: TileMap, tileset: TileSet): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // `putImageData` replaces pixels, transparent ones included; a layer in front must blend over
  // the layers behind it, so each tile is drawn through a small canvas with `drawImage`.
  const drawn = new Map<number, HTMLCanvasElement>();
  const tileCanvas = (id: number, tile: Frame): HTMLCanvasElement => {
    let source = drawn.get(id);
    if (!source) {
      source = newCanvas(TILE_SIZE, TILE_SIZE, 1);
      source.getContext('2d')?.putImageData(imageOf(tile, TILE_SIZE, TILE_SIZE), 0, 0);
      drawn.set(id, source);
    }
    return source;
  };
  for (const layer of map.layers) {
    layer.forEach((id, index) => {
      const tile = tileset.tiles[id];
      if (!tile) return;
      ctx.drawImage(
        tileCanvas(id, tile),
        (index % map.width) * TILE_SIZE,
        Math.floor(index / map.width) * TILE_SIZE,
      );
    });
  }
}

function buildTilemapTile(spec: TileSpec, views: HTMLElement): Pick<Drawn, 'canvases' | 'draw'> {
  const map = shown.tilemaps.find((m) => m.id === spec.asset);
  const tileset = map ? tilesetOf(map.tileset) : undefined;
  if (!map || !tileset) return { canvases: [], draw: () => undefined };
  const canvas = newCanvas(map.width * TILE_SIZE, map.height * TILE_SIZE, 1);
  views.append(canvas);
  return {
    canvases: [canvas],
    draw: () => {
      drawTilemap(canvas, map, tileset);
    },
  };
}

/** The rig is drawn in a fixed window; its origin sits near the bottom centre. */
const RIG_VIEW = { w: 128, h: 96, ox: 64, oy: 80 } as const;

function buildRigTile(spec: TileSpec, views: HTMLElement): Pick<Drawn, 'canvases' | 'draw'> {
  const rig = shown.rigs.find((r) => r.id === spec.asset);
  if (!rig) return { canvases: [], draw: () => undefined };
  const canvases = SCALES.map((scale) => newCanvas(RIG_VIEW.w, RIG_VIEW.h, scale === 4 ? 2 : 1));
  views.append(...canvases);
  const parts = new Map(rig.parts.map((part) => [part.id, part]));
  return {
    canvases,
    draw: (_frame, ms) => {
      const poses = sampleRig(rig, spec.name, ms);
      for (const canvas of canvases) {
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const pose of poses) {
          const part = parts.get(pose.part);
          const sheet = part ? sheetOf(part.sheet) : undefined;
          const rows = part && sheet?.animations[part.animation]?.frames[pose.frame];
          if (!part || !sheet || !rows) continue;
          const source = newCanvas(sheet.frameW, sheet.frameH, 1);
          drawFrame(source, rows, sheet.frameW, sheet.frameH);
          // Whole-pixel size; flip around the pivot (SPEC §7.2).
          const dw = Math.max(1, Math.round(sheet.frameW * pose.sx));
          const dh = Math.max(1, Math.round(sheet.frameH * pose.sy));
          const px = Math.round((part.pivot.x / sheet.frameW) * dw);
          const py = Math.round((part.pivot.y / sheet.frameH) * dh);
          ctx.save();
          ctx.translate(RIG_VIEW.ox + pose.x, RIG_VIEW.oy + pose.y);
          if (pose.flipX) ctx.scale(-1, 1);
          ctx.drawImage(source, -px, -py, dw, dh);
          ctx.restore();
        }
      }
    },
  };
}

function buildPage(problems: readonly string[]): void {
  const query = parseQuery(window.location.search);
  const state = { playing: query.frame === undefined, time: 0, background: 'light' as Background };

  const header = el('header');
  header.append(el('h1', 'Tabby Lane — art preview'));
  const toolbar = el('div', undefined, 'toolbar');
  const play = el('button', state.playing ? 'Pause' : 'Play');
  play.id = 'play';
  play.type = 'button';
  play.setAttribute('aria-pressed', String(state.playing));
  play.title = 'Play / pause (Space)';
  const back = el('button', '◀ Step');
  back.id = 'step-back';
  back.title = 'Previous frame (,)';
  const forward = el('button', 'Step ▶');
  forward.id = 'step';
  forward.title = 'Next frame (.)';
  toolbar.append(play, back, forward);
  const backgrounds: Background[] = ['light', 'dark', 'scene'];
  const bgButtons = new Map<Background, HTMLButtonElement>();
  for (const [index, name] of backgrounds.entries()) {
    const button = el('button', name);
    button.dataset.bg = name;
    button.title = `${name} background (${String(index + 1)})`;
    bgButtons.set(name, button);
    toolbar.append(button);
  }
  const frameLabel = el('span', '', 'frame-label');
  toolbar.append(frameLabel);
  header.append(toolbar);

  const report = el('div');
  report.id = 'validator-report';
  if (problems.length === 0) {
    report.dataset.state = 'clean';
    report.textContent = 'Validator: no problems';
  } else {
    report.dataset.state = 'problems';
    report.textContent = `Validator: ${String(problems.length)} problem(s)`;
    const list = el('ul');
    for (const problem of problems) list.append(el('li', problem));
    report.append(list);
  }
  header.append(report);

  // Build every tile.
  const main = el('main');
  const drawn: Drawn[] = [];
  const sections = new Map<string, HTMLElement>();
  for (const spec of listTiles(shown)) {
    if (!matchesOnly(query.only, spec)) continue;
    const tile = el('div', undefined, 'tile');
    tile.tabIndex = 0;
    tile.dataset.art = spec.key;
    tile.dataset.kind = spec.kind;
    tile.append(el('h3', spec.key));
    const views = el('div', undefined, 'views');
    tile.append(views);
    const built =
      spec.kind === 'animation'
        ? buildAnimationTile(spec, views)
        : spec.kind === 'tileset'
          ? buildTilesetTile(spec, views)
          : spec.kind === 'tilemap'
            ? buildTilemapTile(spec, views)
            : buildRigTile(spec, views);
    const info = el('div', undefined, 'info');
    tile.append(info);
    drawn.push({ spec, ...built, info, shown: -1, frame: 0, ms: 0 });

    const title = `${spec.kind === 'animation' ? 'Sheet' : spec.kind} · ${spec.asset}`;
    let section = sections.get(title);
    if (!section) {
      section = el('section');
      section.append(el('h2', title));
      const grid = el('div', undefined, 'grid');
      section.append(grid);
      sections.set(title, section);
      main.append(section);
    }
    section.querySelector('.grid')?.append(tile);
  }
  if (drawn.length === 0) main.append(el('p', 'Nothing to show for this filter.'));

  const app = document.getElementById('app');
  app?.after(header, main);

  const stageImage = (): void => {
    // The scene background is the first tilemap when one exists, otherwise a flat mid blue.
    const map = shown.tilemaps[0];
    const tileset = map ? tilesetOf(map.tileset) : undefined;
    if (map && tileset) {
      const canvas = newCanvas(map.width * TILE_SIZE, map.height * TILE_SIZE, 1);
      drawTilemap(canvas, map, tileset);
      document.body.style.setProperty('--stage-image', `url(${canvas.toDataURL()})`);
    }
  };
  stageImage();

  const setBackground = (name: Background): void => {
    state.background = name;
    document.body.dataset.bg = name;
    for (const [key, button] of bgButtons)
      button.setAttribute('aria-pressed', String(key === name));
  };
  setBackground('light');

  const render = (): void => {
    for (const item of drawn) {
      const { spec } = item;
      if (spec.kind === 'animation') {
        item.frame = state.playing
          ? frameAt(spec.frames, spec.fps, spec.loop, state.time)
          : item.frame;
        if (item.frame !== item.shown) {
          item.draw(item.frame, 0);
          item.shown = item.frame;
          item.info.textContent = `frame ${String(item.frame + 1)}/${String(spec.frames)} · ${String(spec.fps)} fps${spec.loop ? ' · loop' : ''}`;
        }
      } else if (spec.kind === 'rig') {
        if (state.playing) item.ms = state.time;
        if (item.ms !== item.shown) {
          item.draw(0, item.ms);
          item.shown = item.ms;
          item.info.textContent = `${String(Math.round(item.ms))} ms / ${String(spec.duration)} ms`;
        }
      } else if (item.shown < 0) {
        item.draw(0, 0);
        item.shown = 0;
        item.info.textContent =
          spec.kind === 'tileset' ? `${String(spec.frames)} tiles` : 'tilemap';
      }
    }
    frameLabel.textContent = state.playing ? 'playing' : 'paused';
  };

  const setPlaying = (playing: boolean): void => {
    state.playing = playing;
    play.textContent = playing ? 'Pause' : 'Play';
    play.setAttribute('aria-pressed', String(playing));
    if (playing) {
      // Resume from the shown frames: restart the clock so nothing jumps.
      state.time = 0;
    }
    render();
  };

  const step = (delta: number): void => {
    state.playing = false;
    play.textContent = 'Play';
    play.setAttribute('aria-pressed', 'false');
    for (const item of drawn) {
      if (item.spec.kind === 'animation') {
        const n = item.spec.frames;
        item.frame = n > 0 ? (item.frame + delta + n) % n : 0;
      } else if (item.spec.kind === 'rig') {
        const total = Math.max(item.spec.duration, RIG_STEP_MS);
        item.ms = (item.ms + delta * RIG_STEP_MS + total) % total;
      }
    }
    render();
  };

  // Freeze on ?frame=n before the first draw.
  if (query.frame !== undefined) {
    for (const item of drawn) {
      if (item.spec.kind === 'animation') {
        item.frame = frozenFrame(item.spec.frames, query.frame);
      } else if (item.spec.kind === 'rig') {
        item.ms = query.frame * RIG_STEP_MS;
      }
    }
  }

  play.addEventListener('click', () => {
    setPlaying(!state.playing);
  });
  forward.addEventListener('click', () => {
    step(1);
  });
  back.addEventListener('click', () => {
    step(-1);
  });
  for (const [name, button] of bgButtons) {
    button.addEventListener('click', () => {
      setBackground(name);
    });
  }
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLButtonElement) return;
    if (event.key === ' ') {
      event.preventDefault();
      setPlaying(!state.playing);
    } else if (event.key === '.' || event.key === 'ArrowRight') step(1);
    else if (event.key === ',' || event.key === 'ArrowLeft') step(-1);
    else if (event.key === '1') setBackground('light');
    else if (event.key === '2') setBackground('dark');
    else if (event.key === '3') setBackground('scene');
  });

  let last: number | undefined;
  const tick = (now: number): void => {
    if (last !== undefined && state.playing) state.time += now - last;
    last = now;
    render();
    requestAnimationFrame(tick);
  };
  render();
  requestAnimationFrame(tick);
}

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app element');
// The lobby demo is shown at ×2 so that it can be judged on the page.
const demoZoom = parseQuery(window.location.search).scene === 'lobby' ? 2 : 1;
if (demoZoom > 1) {
  app.style.width = `${String(BASE_WIDTH * demoZoom)}px`;
  app.style.maxWidth = 'none';
}
createGame(app, [PreviewScene], demoZoom);
