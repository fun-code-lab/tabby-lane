// What the player reads in the clinic (PLAN P5.S4): the watchers are told apart by shape, the
// things to hop are low and yellow, a box warns before it falls, and the people of the ending wave.
import { describe, expect, it } from 'vitest';
import { PALETTE, luminance, validateSheet, type Frame } from '../format';
import { artRegistry } from '../index';
import { waveConcierge, waveCook, waveCourier, waveNeighbour } from './human';
import {
  boxWarn,
  clinicDoor,
  parrotPerch,
  rabbitCarrier,
  receptionCounter,
  vetBox,
  vetBucket,
  vetClinicSprites,
  vetLamp,
  vetSign,
} from './vet-clinic';

const lum = new Map(PALETTE.map((entry) => [entry.char, luminance(entry.hex)]));

const frames = (
  sheet: { animations: Record<string, { frames: readonly Frame[] }> },
  name: string,
) => sheet.animations[name]?.frames ?? [];

const count = (frame: Frame, char: string): number =>
  frame.reduce((sum, row) => sum + row.split(char).length - 1, 0);

const differing = (a: Frame, b: Frame): number =>
  a.reduce((sum, row, y) => sum + (row === b[y] ? 0 : 1), 0);

describe('vet clinic sprites', () => {
  it('are valid, registered sheets', () => {
    for (const sheet of vetClinicSprites) {
      expect(validateSheet(sheet), sheet.id).toEqual([]);
      expect(artRegistry.sheets, sheet.id).toContain(sheet);
    }
    const ids = vetClinicSprites.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['receptionist', 'vet', 'wave-concierge', 'wave-cook']) {
      expect(ids, id).toContain(id);
    }
  });

  it('the parrot and the rabbit have the animations the view plays', () => {
    for (const name of ['look', 'turn']) expect(parrotPerch.animations[name], name).toBeDefined();
    for (const name of ['awake', 'doze', 'stir']) {
      expect(rabbitCarrier.animations[name], name).toBeDefined();
    }
    // A dozing rabbit and an awake one are drawn differently; so are a turn and a look.
    expect(
      differing(frames(rabbitCarrier, 'doze')[0] ?? [], frames(rabbitCarrier, 'awake')[0] ?? []),
    ).toBeGreaterThan(0);
    expect(
      differing(frames(rabbitCarrier, 'stir')[0] ?? [], frames(rabbitCarrier, 'doze')[0] ?? []),
    ).toBeGreaterThan(0);
    expect(
      differing(frames(parrotPerch, 'turn')[0] ?? [], frames(parrotPerch, 'look')[0] ?? []),
    ).toBeGreaterThan(0);
  });

  it('a box wobbles, falls and lies in different poses, and warns with a blinking sign', () => {
    for (const name of ['still', 'wobble', 'fall', 'lie']) {
      expect(vetBox.animations[name], name).toBeDefined();
    }
    const still = frames(vetBox, 'still')[0] ?? [];
    expect(differing(frames(vetBox, 'fall')[0] ?? [], still)).toBeGreaterThan(0);
    expect(differing(frames(vetBox, 'lie')[0] ?? [], still)).toBeGreaterThan(0);
    const warn = boxWarn.animations[Object.keys(boxWarn.animations)[0] ?? '']?.frames ?? [];
    expect(warn.length).toBeGreaterThanOrEqual(2);
    expect(differing(warn[0] ?? [], warn[1] ?? [])).toBeGreaterThan(0);
  });

  it('the things to hop are brighter than the corridor behind them', () => {
    const mean = (frame: Frame): number => {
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
    };
    // The linoleum of the floor is 'q' and 'p': a bucket and a sign are lighter than it.
    const floor = ((lum.get('q') ?? 0) + (lum.get('p') ?? 0)) / 2;
    for (const sheet of [vetBucket, vetSign]) {
      const first = Object.values(sheet.animations)[0]?.frames[0] ?? [];
      expect(mean(first), sheet.id).toBeGreaterThan(floor);
    }
    expect(count(Object.values(vetLamp.animations)[0]?.frames[0] ?? [], 'v')).toBeGreaterThan(0);
  });

  it('the door and the counter are sheets of their own sizes', () => {
    expect([clinicDoor.frameW, clinicDoor.frameH]).toEqual([48, 88]);
    expect([receptionCounter.frameW, receptionCounter.frameH]).toEqual([80, 48]);
  });

  it('the people of the ending wave, each with a different look and the human size', () => {
    const looks = new Set<string>();
    for (const sheet of [waveConcierge, waveNeighbour, waveCourier, waveCook]) {
      expect([sheet.frameW, sheet.frameH], sheet.id).toEqual([32, 48]);
      const wave = sheet.animations.wave;
      expect(wave, sheet.id).toBeDefined();
      expect(wave?.loop).toBe(true);
      expect(wave?.frames.length).toBeGreaterThanOrEqual(2);
      // The arm moves: the frames differ.
      expect(differing(wave?.frames[0] ?? [], wave?.frames[1] ?? [])).toBeGreaterThan(0);
      looks.add((wave?.frames[0] ?? []).join('/'));
    }
    expect(looks.size).toBe(4);
  });
});
