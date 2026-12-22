// What the player reads on the ramp (PLAN P4.S11 acceptance): obstacles are brighter than the floor
// and told apart by shape, a car's lamps are white only while it warns or reverses, and the three
// wobble marks differ.
import { describe, expect, it } from 'vitest';
import { PALETTE, luminance, validateSheet, type Frame } from '../format';
import { artRegistry } from '../index';
import {
  barrier,
  carA,
  carB,
  carC,
  carParkSprites,
  carWarn,
  cone,
  gate,
  kerb,
  rampPuddle,
  rampTrolley,
  wobbleMark,
} from './car-park';

const lum = new Map(PALETTE.map((entry) => [entry.char, luminance(entry.hex)]));

/** Mean luminance of the opaque pixels of a frame, leaving the ink out. */
function meanLuminance(frame: Frame): number {
  let total = 0;
  let n = 0;
  for (const row of frame) {
    for (const char of row) {
      if (char === '.' || char === '0') continue;
      total += lum.get(char) ?? 0;
      n++;
    }
  }
  return total / n;
}

const count = (frame: Frame, char: string): number =>
  frame.reduce((sum, row) => sum + row.split(char).length - 1, 0);

const differing = (a: Frame, b: Frame): number[] =>
  a.flatMap((row, y) => (row === b[y] ? [] : [y]));

describe('car park sprites', () => {
  it('are valid, registered sheets', () => {
    for (const sheet of carParkSprites) {
      expect(validateSheet(sheet), sheet.id).toEqual([]);
      expect(artRegistry.sheets, sheet.id).toContain(sheet);
    }
  });

  it('make what is in the way brighter than the floor it stands on', () => {
    const floor = lum.get('q') ?? 0;
    const wall = lum.get('p') ?? 0;
    for (const sheet of [cone, kerb, barrier, carA, carB, carC, rampPuddle]) {
      const frames = Object.values(sheet.animations).flatMap((a) => [...a.frames]);
      for (const frame of frames) {
        expect(meanLuminance(frame), sheet.id).toBeGreaterThan(Math.max(floor, wall));
      }
    }
  });

  it('tell a cone from a kerb by shape, and a hop from a duck by height', () => {
    const cones = cone.animations.stand?.frames[0] ?? [];
    const kerbs = kerb.animations.block?.frames[0] ?? [];
    expect(cones.length).toBeGreaterThan(kerbs.length);
    expect(cones[0]?.length).toBeLessThanOrEqual(kerbs[0]?.length ?? 0);
    // A cone is red and white, a kerb yellow and black: no colour is shared.
    expect(count(cones, 'e')).toBeGreaterThan(0);
    expect(count(kerbs, 'e')).toBe(0);
    expect(count(kerbs, 'f')).toBeGreaterThan(0);
    expect(count(cones, 'f')).toBe(0);
    // The barrier is far taller than anything to hop.
    expect(barrier.frameH).toBeGreaterThan(cone.frameH * 10);
  });

  it('blink the barrier lamp and nothing else of the pole', () => {
    const [on, off] = barrier.animations.blink?.frames ?? [];
    expect(on).toBeDefined();
    expect(off).toBeDefined();
    const rows = differing(on ?? [], off ?? []);
    expect(rows.length).toBeGreaterThan(0);
    // Only the lamp at the foot changes.
    expect(Math.min(...rows)).toBeGreaterThanOrEqual(barrier.frameH - 8);
  });

  it('light a car’s reverse lamps white while it warns and reverses, and not when parked', () => {
    for (const sheet of [carA, carB, carC]) {
      const parked = sheet.animations.parked?.frames[0] ?? [];
      const [on, off] = sheet.animations.warn?.frames ?? [];
      const out = sheet.animations.out?.frames[0] ?? [];
      // The plate is white too: lit lamps add white to it.
      expect(count(on ?? [], 'u'), sheet.id).toBeGreaterThan(count(parked, 'u') + 10);
      expect(count(off ?? [], 'u'), sheet.id).toBe(count(parked, 'u'));
      expect(count(out, 'u'), sheet.id).toBeGreaterThan(count(parked, 'u') + 10);
      // Reversing adds a halo of lamp yellow round each lamp.
      expect(count(out, 'v'), sheet.id).toBeGreaterThan(count(on ?? [], 'v'));
      // The tail lights stay red in every state.
      expect(count(parked, 'e') + count(off ?? [], 'e'), sheet.id).toBeGreaterThan(0);
    }
    expect(carA.animations.parked?.frames[0]).not.toEqual(carB.animations.parked?.frames[0]);
    expect(carB.animations.parked?.frames[0]).not.toEqual(carC.animations.parked?.frames[0]);
  });

  it('blink the warning triangle between two colours', () => {
    const [yellow, red] = carWarn.animations.blink?.frames ?? [];
    expect(count(yellow ?? [], 'v')).toBeGreaterThan(count(red ?? [], 'v'));
    expect(count(red ?? [], 'e')).toBeGreaterThan(count(yellow ?? [], 'e'));
  });

  it('turn the wheels, rock on a wobble and lie on a tip', () => {
    const roll = rampTrolley.animations.roll?.frames ?? [];
    expect(new Set(roll.map((f) => f.join('/'))).size).toBe(roll.length);
    const tilt = rampTrolley.animations.tilt?.frames ?? [];
    expect(tilt).toHaveLength(2);
    expect(tilt[0]).not.toEqual(tilt[1]);
    expect(tilt[0]).not.toEqual(roll[0]);
    const tipped = rampTrolley.animations.tipped?.frames[0] ?? [];
    expect(tipped).not.toEqual(roll[0]);
    // The wheels of a tipped trolley are up in the air: the bottom row is the basket's.
    expect(tipped.at(-1)).not.toEqual(roll[0]?.at(-1));
  });

  it('move the checks of the gate, and tell a wobble from a clean ride', () => {
    const frames = gate.animations.check?.frames ?? [];
    expect(frames[0]).not.toEqual(frames[1]);
    const ok = wobbleMark.animations.ok?.frames[0] ?? [];
    const hit = wobbleMark.animations.hit?.frames[0] ?? [];
    expect(ok).not.toEqual(hit);
    expect(count(hit, 'e')).toBeGreaterThan(count(ok, 'e'));
    expect(count(ok, 'g')).toBeGreaterThan(count(hit, 'g'));
  });
});
