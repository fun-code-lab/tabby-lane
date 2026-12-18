// The art validator (SPEC §7.1). It returns a list of problems, each with the sheet, animation,
// frame, row and column it is about (all 0-based), so a broken sprite can be found at once.

import { isPaletteChar, PALETTE, PALETTE_CHARS, TRANSPARENT } from './palette';
import type { Rig, RigAnimation } from './rig';
import { frameBounds, opaqueCount } from './sheet';
import type { Animation, Frame, SpriteSheet } from './sheet';
import { NO_TILE, TILE_SIZE } from './tiles';
import type { TileMap, TileSet } from './tiles';

export interface ArtRegistry {
  readonly sheets: readonly SpriteSheet[];
  readonly tilesets: readonly TileSet[];
  readonly tilemaps: readonly TileMap[];
  readonly rigs: readonly Rig[];
}

export type ProblemKind = 'palette' | 'sheet' | 'tileset' | 'tilemap' | 'rig' | 'registry';

export interface Problem {
  readonly kind: ProblemKind;
  /** Id of the sheet, tileset, tilemap or rig (empty for the palette and the registry). */
  readonly asset: string;
  /** Machine-readable cause, e.g. `illegal-char`. */
  readonly code: string;
  readonly animation?: string;
  readonly frame?: number;
  readonly row?: number;
  readonly col?: number;
  readonly message: string;
}

/** Limits of the consistency guard between consecutive frames of an animation (SPEC §7.1). */
export const MAX_OPAQUE_CHANGE = 0.2;
export const MAX_BOUNDS_MOVE = 3;

type Where = Pick<Problem, 'animation' | 'frame' | 'row' | 'col'>;

/** One readable line: `cat › walk › frame 2 › row 5, col 7: illegal character "x"`. */
export function formatProblem(problem: Problem): string {
  const parts: string[] = [
    problem.asset === '' ? problem.kind : `${problem.kind} ${problem.asset}`,
  ];
  if (problem.animation !== undefined) parts.push(problem.animation);
  if (problem.frame !== undefined) parts.push(`frame ${problem.frame}`);
  if (problem.row !== undefined) {
    parts.push(
      problem.col !== undefined ? `row ${problem.row}, col ${problem.col}` : `row ${problem.row}`,
    );
  }
  return `${parts.join(' › ')}: ${problem.message}`;
}

function isInt(value: number): boolean {
  return Number.isInteger(value);
}

// ---------------------------------------------------------------------------------------------
// Palette

export function validatePalette(): Problem[] {
  const problems: Problem[] = [];
  const add = (code: string, message: string): void => {
    problems.push({ kind: 'palette', asset: '', code, message });
  };
  if (PALETTE.length !== 32) add('count', `expected 32 colours, found ${PALETTE.length}`);
  const chars = new Set<string>();
  const names = new Set<string>();
  const hexes = new Set<string>();
  PALETTE.forEach((entry, index) => {
    if (entry.char !== PALETTE_CHARS.charAt(index)) {
      add('char', `entry ${index} (${entry.name}) has character "${entry.char}"`);
    }
    if (!/^#[0-9a-f]{6}$/.test(entry.hex)) add('hex', `${entry.name} has invalid hex ${entry.hex}`);
    if (chars.has(entry.char)) add('duplicate', `character "${entry.char}" is used twice`);
    if (names.has(entry.name)) add('duplicate', `name ${entry.name} is used twice`);
    if (hexes.has(entry.hex)) add('duplicate', `colour ${entry.hex} is used twice`);
    chars.add(entry.char);
    names.add(entry.name);
    hexes.add(entry.hex);
  });
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Frames

/** Checks the size and characters of one frame. Returns true when its size is right. */
function checkFrame(
  report: (code: string, where: Where, message: string) => void,
  frame: Frame,
  width: number,
  height: number,
  base: Where,
): boolean {
  let sizeOk = true;
  if (frame.length !== height) {
    sizeOk = false;
    report('frame-size', base, `frame has ${frame.length} rows, expected ${height}`);
  }
  frame.forEach((row, y) => {
    if (row.length !== width) {
      sizeOk = false;
      report('row-width', { ...base, row: y }, `row has ${row.length} pixels, expected ${width}`);
    }
    for (let x = 0; x < row.length; x++) {
      const char = row.charAt(x);
      if (char !== TRANSPARENT && !isPaletteChar(char)) {
        report('illegal-char', { ...base, row: y, col: x }, `illegal character "${char}"`);
      }
    }
  });
  return sizeOk;
}

// ---------------------------------------------------------------------------------------------
// Sprite sheets

function checkConsistency(
  report: (code: string, where: Where, message: string) => void,
  animationName: string,
  animation: Animation,
): void {
  for (let i = 1; i < animation.frames.length; i++) {
    const before = animation.frames[i - 1];
    const after = animation.frames[i];
    if (before === undefined || after === undefined) continue;
    const countBefore = opaqueCount(before);
    const countAfter = opaqueCount(after);
    const boundsBefore = frameBounds(before);
    const boundsAfter = frameBounds(after);
    if (boundsBefore === undefined || boundsAfter === undefined) continue; // empty: reported
    const where: Where = { animation: animationName, frame: i };
    if (Math.abs(countAfter - countBefore) > countBefore * MAX_OPAQUE_CHANGE) {
      report(
        'inconsistent',
        where,
        `opaque pixels change from ${countBefore} to ${countAfter} (more than ${MAX_OPAQUE_CHANGE * 100}%) ` +
          `compared with frame ${i - 1}; mark the animation transform: true if it is deliberate`,
      );
    }
    for (const side of ['left', 'top', 'right', 'bottom'] as const) {
      const move = Math.abs(boundsAfter[side] - boundsBefore[side]);
      if (move > MAX_BOUNDS_MOVE) {
        report(
          'inconsistent',
          where,
          `the ${side} edge moves ${move} px compared with frame ${i - 1} (at most ${MAX_BOUNDS_MOVE}); ` +
            `mark the animation transform: true if it is deliberate`,
        );
      }
    }
  }
}

export function validateSheet(sheet: SpriteSheet): Problem[] {
  const problems: Problem[] = [];
  const report = (code: string, where: Where, message: string): void => {
    problems.push({ kind: 'sheet', asset: sheet.id, code, ...where, message });
  };

  if (!isInt(sheet.frameW) || !isInt(sheet.frameH) || sheet.frameW < 1 || sheet.frameH < 1) {
    report('size', {}, `frame size ${sheet.frameW}×${sheet.frameH} must be positive integers`);
  }
  const { x: ax, y: ay } = sheet.anchor;
  if (!isInt(ax) || !isInt(ay) || ax < 0 || ay < 0 || ax >= sheet.frameW || ay >= sheet.frameH) {
    report(
      'anchor',
      {},
      `anchor (${ax}, ${ay}) is outside the ${sheet.frameW}×${sheet.frameH} frame`,
    );
  }

  const names = Object.keys(sheet.animations);
  if (names.length === 0) report('no-animations', {}, 'the sheet has no animations');

  for (const name of names) {
    const animation = sheet.animations[name];
    if (animation === undefined) continue;
    if (!(animation.fps > 0) || !Number.isFinite(animation.fps)) {
      report('fps', { animation: name }, `fps ${animation.fps} must be a positive number`);
    }
    if (animation.frames.length === 0) {
      report('missing-frames', { animation: name }, 'the animation has no frames');
    }
    if (animation.frameCount !== undefined && animation.frameCount !== animation.frames.length) {
      report(
        'missing-frames',
        { animation: name },
        `declares ${animation.frameCount} frames but has ${animation.frames.length}`,
      );
    }
    animation.frames.forEach((frame, index) => {
      const where: Where = { animation: name, frame: index };
      checkFrame(report, frame, sheet.frameW, sheet.frameH, where);
      if (opaqueCount(frame) === 0) report('empty-frame', where, 'the frame is empty');
    });
    if (animation.transform !== true) checkConsistency(report, name, animation);
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Tilesets and tilemaps

export function validateTileset(tileset: TileSet): Problem[] {
  const problems: Problem[] = [];
  const report = (code: string, where: Where, message: string): void => {
    problems.push({ kind: 'tileset', asset: tileset.id, code, ...where, message });
  };
  if (tileset.tiles.length === 0) report('no-tiles', {}, 'the tileset has no tiles');
  tileset.tiles.forEach((tile, index) => {
    const where: Where = { frame: index };
    checkFrame(report, tile, TILE_SIZE, TILE_SIZE, where);
    if (opaqueCount(tile) === 0) report('empty-frame', where, 'the tile is empty');
  });
  return problems;
}

export function validateTilemap(map: TileMap, tilesets: readonly TileSet[]): Problem[] {
  const problems: Problem[] = [];
  const report = (code: string, where: Where, message: string): void => {
    problems.push({ kind: 'tilemap', asset: map.id, code, ...where, message });
  };
  const tileset = tilesets.find((candidate) => candidate.id === map.tileset);
  if (tileset === undefined) report('unknown-tileset', {}, `unknown tileset "${map.tileset}"`);
  if (!isInt(map.width) || !isInt(map.height) || map.width < 1 || map.height < 1) {
    report('size', {}, `map size ${map.width}×${map.height} must be positive integers`);
    return problems;
  }
  if (map.layers.length === 0) report('no-layers', {}, 'the tilemap has no layers');
  map.layers.forEach((layer, layerIndex) => {
    if (layer.length !== map.width * map.height) {
      report(
        'layer-size',
        { frame: layerIndex },
        `layer ${layerIndex} has ${layer.length} ids, expected ${map.width * map.height}`,
      );
    }
    layer.forEach((id, position) => {
      const where: Where = {
        frame: layerIndex,
        row: Math.floor(position / map.width),
        col: position % map.width,
      };
      if (!isInt(id) || id < NO_TILE) {
        report('tile-id', where, `tile id ${id} is not an integer ≥ ${NO_TILE}`);
      } else if (tileset !== undefined && id >= tileset.tiles.length) {
        report('tile-id', where, `tile id ${id} is out of range (${tileset.tiles.length} tiles)`);
      }
    });
  });
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Rigs

function checkRigAnimation(
  report: (code: string, where: Where, message: string) => void,
  name: string,
  animation: RigAnimation,
  partFrames: ReadonlyMap<string, number | undefined>,
): void {
  const where: Where = { animation: name };
  if (!isInt(animation.duration) || animation.duration < 1) {
    report('duration', where, `duration ${animation.duration} must be a positive integer (ms)`);
  }
  for (const track of animation.tracks) {
    if (!partFrames.has(track.part)) {
      report('unknown-part', where, `track refers to unknown part "${track.part}"`);
      continue;
    }
    const frameCount = partFrames.get(track.part);
    if (track.keys.length === 0) report('no-keys', where, `track "${track.part}" has no keys`);
    let previous = -1;
    for (const key of track.keys) {
      const at = `track "${track.part}" at t=${key.t}`;
      if (!isInt(key.t) || key.t < 0 || key.t > animation.duration) {
        report('key-time', where, `${at}: t must be an integer in [0, ${animation.duration}]`);
      }
      if (key.t <= previous) report('key-order', where, `${at}: keys must be in increasing t`);
      previous = key.t;
      for (const field of ['dx', 'dy'] as const) {
        const value = key[field];
        if (value !== undefined && !isInt(value)) {
          report('offset', where, `${at}: ${field} ${value} must be an integer`);
        }
      }
      for (const field of ['sx', 'sy'] as const) {
        const value = key[field];
        if (value !== undefined && !(value > 0)) {
          report('scale', where, `${at}: ${field} ${value} must be positive`);
        }
      }
      if (
        key.frame !== undefined &&
        (!isInt(key.frame) ||
          key.frame < 0 ||
          (frameCount !== undefined && key.frame >= frameCount))
      ) {
        report('frame', where, `${at}: frame ${key.frame} is out of range`);
      }
    }
  }
}

export function validateRig(rig: Rig, sheets: readonly SpriteSheet[]): Problem[] {
  const problems: Problem[] = [];
  const report = (code: string, where: Where, message: string): void => {
    problems.push({ kind: 'rig', asset: rig.id, code, ...where, message });
  };
  if (rig.parts.length === 0) report('no-parts', {}, 'the rig has no parts');

  const partFrames = new Map<string, number | undefined>();
  for (const part of rig.parts) {
    if (partFrames.has(part.id)) report('duplicate', {}, `part "${part.id}" is declared twice`);
    const sheet = sheets.find((candidate) => candidate.id === part.sheet);
    const animation = sheet?.animations[part.animation];
    partFrames.set(part.id, animation?.frames.length);
    if (sheet === undefined) {
      report('unknown-sheet', {}, `part "${part.id}" uses unknown sheet "${part.sheet}"`);
      continue;
    }
    if (animation === undefined) {
      report(
        'unknown-animation',
        {},
        `part "${part.id}" uses unknown animation "${part.sheet}.${part.animation}"`,
      );
      continue;
    }
    if (!isInt(part.frame) || part.frame < 0 || part.frame >= animation.frames.length) {
      report('frame', {}, `part "${part.id}" frame ${part.frame} is out of range`);
    }
    const { x, y } = part.pivot;
    if (!isInt(x) || !isInt(y) || x < 0 || y < 0 || x >= sheet.frameW || y >= sheet.frameH) {
      report('pivot', {}, `part "${part.id}" pivot (${x}, ${y}) is outside its frame`);
    }
    if (!isInt(part.offset.x) || !isInt(part.offset.y)) {
      report('offset', {}, `part "${part.id}" offset must be integers`);
    }
  }

  const names = Object.keys(rig.animations);
  if (names.length === 0) report('no-animations', {}, 'the rig has no animations');
  for (const name of names) {
    const animation = rig.animations[name];
    if (animation !== undefined) checkRigAnimation(report, name, animation, partFrames);
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Everything

function duplicateIds(kind: string, ids: readonly string[]): Problem[] {
  const seen = new Set<string>();
  const problems: Problem[] = [];
  for (const id of ids) {
    if (seen.has(id)) {
      problems.push({
        kind: 'registry',
        asset: '',
        code: 'duplicate-id',
        message: `${kind} id "${id}" is registered twice`,
      });
    }
    seen.add(id);
  }
  return problems;
}

/** Validates the palette and every registered sheet, tileset, tilemap and rig. */
export function validateRegistry(registry: ArtRegistry): Problem[] {
  return [
    ...validatePalette(),
    ...duplicateIds(
      'sheet',
      registry.sheets.map((s) => s.id),
    ),
    ...duplicateIds(
      'tileset',
      registry.tilesets.map((t) => t.id),
    ),
    ...duplicateIds(
      'tilemap',
      registry.tilemaps.map((m) => m.id),
    ),
    ...duplicateIds(
      'rig',
      registry.rigs.map((r) => r.id),
    ),
    ...registry.sheets.flatMap(validateSheet),
    ...registry.tilesets.flatMap(validateTileset),
    ...registry.tilemaps.flatMap((map) => validateTilemap(map, registry.tilesets)),
    ...registry.rigs.flatMap((rig) => validateRig(rig, registry.sheets)),
  ];
}
