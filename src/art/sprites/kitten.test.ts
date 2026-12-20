import { describe, expect, it } from 'vitest';
import { validateSheet } from '../format';
import { cat, catCarry } from './cat';
import { COAT_IDS, kittenSheets } from './kitten';

/** PLAN P3.S5: the kitten sheet's animations. */
const PLANNED = ['idle', 'walk', 'sniff', 'carried', 'lost'];

describe('kitten sheets', () => {
  it('are 16×16 with every planned animation, in three coats', () => {
    expect(COAT_IDS).toHaveLength(3);
    expect(kittenSheets).toHaveLength(3);
    for (const sheet of kittenSheets) {
      expect([sheet.frameW, sheet.frameH], sheet.id).toEqual([16, 16]);
      expect(Object.keys(sheet.animations), sheet.id).toEqual(PLANNED);
      expect(validateSheet(sheet), sheet.id).toEqual([]);
    }
  });

  it('tell the coats apart by their markings, not only by their colours', () => {
    // Which pixels share a colour: the same for two coats that are only a palette swap apart.
    const pattern = (frame: readonly string[]): string => {
      const seen: string[] = [];
      return Array.from(frame.join(''), (c) => {
        if (!seen.includes(c)) seen.push(c);
        return String(seen.indexOf(c));
      }).join(',');
    };
    const patterns = kittenSheets.map((s) => pattern(s.animations.idle?.frames[0] ?? []));
    expect(new Set(patterns).size).toBe(3);
  });
});

describe('cat carrying', () => {
  it('has a walk of 6 frames and an idle of 2, on the cat’s feet', () => {
    expect(catCarry.animations.walk?.frames).toHaveLength(6);
    expect(catCarry.animations.idle?.frames).toHaveLength(2);
    expect(catCarry.anchor).toEqual(cat.anchor);
    expect(validateSheet(catCarry)).toEqual([]);
    // Not a copy of the plain cat: the head is held differently.
    expect(catCarry.animations.walk?.frames[0]).not.toEqual(cat.animations.walk?.frames[0]);
    expect(catCarry.animations.idle?.frames[0]).not.toEqual(cat.animations.idle?.frames[0]);
  });
});
