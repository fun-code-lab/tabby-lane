import { describe, expect, it } from 'vitest';
import {
  blankFrame,
  formatProblem,
  frameFromRows,
  validateRegistry,
  validateRig,
  validateSheet,
  validateTilemap,
  validateTileset,
} from './index';
import type { Animation, Frame, Rig, SpriteSheet, TileSet } from './index';

function first<T>(items: readonly T[]): T {
  const item = items[0];
  if (item === undefined) throw new Error('expected at least one item');
  return item;
}

function setPixel(rows: string[][], x: number, y: number, char: string): void {
  const row = rows[y];
  if (row === undefined) throw new Error('row out of range');
  row[x] = char;
}

/** A 4×4 frame with a 2×2 block of `char` at (x, y). */
function block(x: number, y: number, char = '4'): Frame {
  const rows = Array.from({ length: 4 }, () => ['.', '.', '.', '.']);
  for (let dy = 0; dy < 2; dy++)
    for (let dx = 0; dx < 2; dx++) setPixel(rows, x + dx, y + dy, char);
  return frameFromRows(rows.map((r) => r.join('')));
}

function sheet(
  animations: Record<string, Animation>,
  extra: Partial<SpriteSheet> = {},
): SpriteSheet {
  return { id: 'test', frameW: 4, frameH: 4, anchor: { x: 2, y: 3 }, animations, ...extra };
}

const still: Animation = { fps: 4, loop: true, frames: [block(1, 1)] };

describe('validateSheet', () => {
  it('accepts a good sheet', () => {
    expect(validateSheet(sheet({ idle: still }))).toEqual([]);
  });

  it('reports wrong frame size, illegal character, missing frames and empty frames with their position', () => {
    const bad = sheet({
      idle: { fps: 4, loop: true, frames: [block(1, 1), ['.x..', '.44.', '.44', '....']] },
      jump: { fps: 4, loop: false, frames: [blankFrame(4, 4)] },
      walk: { fps: 4, loop: true, frames: [block(1, 1), block(1, 1)], frameCount: 3 },
      none: { fps: 4, loop: true, frames: [] },
      tall: { fps: 4, loop: true, frames: [['....', '.44.', '.44.']] },
    });
    const problems = validateSheet(bad);
    const find = (code: string, animation: string) =>
      problems.filter((p) => p.code === code && p.animation === animation);

    expect(find('illegal-char', 'idle')).toEqual([
      expect.objectContaining({ asset: 'test', frame: 1, row: 0, col: 1 }),
    ]);
    expect(find('row-width', 'idle')).toEqual([expect.objectContaining({ frame: 1, row: 2 })]);
    expect(find('empty-frame', 'jump')).toEqual([expect.objectContaining({ frame: 0 })]);
    expect(find('missing-frames', 'walk')).toHaveLength(1);
    expect(find('missing-frames', 'none')).toHaveLength(1);
    expect(find('frame-size', 'tall')).toEqual([expect.objectContaining({ frame: 0 })]);

    const line = formatProblem(first(find('illegal-char', 'idle')));
    expect(line).toBe('sheet test › idle › frame 1 › row 0, col 1: illegal character "x"');
  });

  it('reports a bad anchor, size and fps', () => {
    const codes = (s: SpriteSheet) => validateSheet(s).map((p) => p.code);
    expect(codes(sheet({ idle: still }, { anchor: { x: 4, y: 0 } }))).toContain('anchor');
    expect(codes(sheet({ idle: still }, { anchor: { x: 1.5, y: 0 } }))).toContain('anchor');
    expect(codes(sheet({ idle: still }, { frameW: 0 }))).toContain('size');
    expect(codes(sheet({ idle: { ...still, fps: 0 } }))).toContain('fps');
    expect(codes(sheet({}))).toContain('no-animations');
  });

  it('flags inconsistent consecutive frames unless the animation is a transform', () => {
    const far = (x: number): Frame =>
      frameFromRows([
        '.'.repeat(x) + '44' + '.'.repeat(6 - x),
        '.'.repeat(x) + '44' + '.'.repeat(6 - x),
        '........',
        '........',
      ]);
    const jump: Animation = { fps: 4, loop: true, frames: [far(0), far(6)] };
    const problems = validateSheet(sheet({ walk: jump }, { frameW: 8 }));
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((p) => p.code === 'inconsistent' && p.animation === 'walk')).toBe(true);
    expect(problems.every((p) => p.frame === 1)).toBe(true);
    expect(problems.map((p) => p.message).join(' ')).toMatch(/left edge moves 6/);

    // Same frames, marked as a transform: accepted.
    expect(validateSheet(sheet({ walk: { ...jump, transform: true } }, { frameW: 8 }))).toEqual([]);

    // Small moves (≤ 3 px per side, ≤ 20 % opaque pixels) pass: a 10-pixel body gains one pixel.
    const wide = (extra: boolean): Frame =>
      frameFromRows(
        [extra ? '44444444' : '4444444.', '44444444', '........', '........'].map((r) => r),
      );
    const small = sheet(
      { walk: { fps: 4, loop: true, frames: [wide(false), wide(true)] } },
      { frameW: 8 },
    );
    expect(validateSheet(small)).toEqual([]);

    // The opaque-pixel limit alone is enough to flag.
    const grow = sheet({
      walk: {
        fps: 4,
        loop: true,
        frames: [
          frameFromRows(['44..', '....', '....', '....']),
          frameFromRows(['444.', '....', '....', '....']),
        ],
      },
    });
    expect(
      validateSheet(grow)
        .map((p) => p.message)
        .join(' '),
    ).toContain('opaque pixels change');
  });
});

describe('validateTileset and validateTilemap', () => {
  const tile = frameFromRows(Array.from({ length: 16 }, () => '4'.repeat(16)));
  const tileset: TileSet = { id: 'ts', tiles: [tile, tile] };

  it('checks tile size, characters and ids', () => {
    expect(validateTileset(tileset)).toEqual([]);
    const broken = validateTileset({ id: 'bad', tiles: [tile.slice(0, 15), blankFrame(16, 16)] });
    expect(broken.map((p) => p.code)).toEqual(
      expect.arrayContaining(['frame-size', 'empty-frame']),
    );

    const map = { id: 'm', tileset: 'ts', width: 2, height: 2, layers: [[0, 1, -1, 0]] };
    expect(validateTilemap(map, [tileset])).toEqual([]);
    const bad = validateTilemap(
      {
        ...map,
        layers: [
          [0, 2, 0.5],
          [0, 0, 0, 0],
        ],
      },
      [tileset],
    );
    expect(bad.map((p) => p.code)).toEqual(['layer-size', 'tile-id', 'tile-id']);
    expect(bad[1]).toMatchObject({ row: 0, col: 1 });
    expect(validateTilemap(map, []).map((p) => p.code)).toEqual(['unknown-tileset']);
    expect(validateTilemap({ ...map, width: 0 }, [tileset]).map((p) => p.code)).toEqual(['size']);
  });
});

describe('validateRig', () => {
  const sheets = [sheet({ idle: { fps: 4, loop: true, frames: [block(1, 1), block(1, 1, '5')] } })];
  const rig: Rig = {
    id: 'r',
    parts: [
      {
        id: 'tail',
        sheet: 'test',
        animation: 'idle',
        frame: 0,
        pivot: { x: 1, y: 1 },
        offset: { x: 0, y: 0 },
        z: 0,
      },
    ],
    animations: {
      wag: {
        duration: 400,
        loop: true,
        tracks: [
          {
            part: 'tail',
            keys: [
              { t: 0, dx: 0 },
              { t: 200, dx: 1, frame: 1 },
              { t: 400, dx: 0, sx: 1.2 },
            ],
          },
        ],
      },
    },
  };

  it('accepts a good rig and reports bad references and keys', () => {
    expect(validateRig(rig, sheets)).toEqual([]);
    const bad: Rig = {
      id: 'bad',
      parts: [
        { ...first(rig.parts), sheet: 'nope' },
        { ...first(rig.parts), id: 'ear', animation: 'nope' },
        { ...first(rig.parts), id: 'eye', frame: 9, pivot: { x: 9, y: 0 } },
      ],
      animations: {
        wag: {
          duration: 0,
          loop: true,
          tracks: [
            { part: 'ghost', keys: [{ t: 0 }] },
            {
              part: 'eye',
              keys: [
                { t: 10, dx: 0.5 },
                { t: 5, sx: 0 },
                { t: 700, frame: 5 },
              ],
            },
            { part: 'eye', keys: [] },
          ],
        },
      },
    };
    expect(
      validateRig(bad, sheets)
        .map((p) => p.code)
        .sort(),
    ).toEqual(
      [
        'duration',
        'frame',
        'frame',
        'key-order',
        'key-time',
        'key-time',
        'key-time',
        'no-keys',
        'offset',
        'pivot',
        'scale',
        'unknown-animation',
        'unknown-part',
        'unknown-sheet',
      ].sort(),
    );
  });
});

describe('validateRegistry', () => {
  it('reports duplicate ids', () => {
    const s = sheet({ idle: still });
    const problems = validateRegistry({ sheets: [s, s], tilesets: [], tilemaps: [], rigs: [] });
    expect(problems.map((p) => p.code)).toEqual(['duplicate-id']);
    expect(formatProblem(first(problems))).toBe('registry: sheet id "test" is registered twice');
  });
});
