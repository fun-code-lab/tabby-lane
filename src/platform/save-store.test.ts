import { describe, expect, it } from 'vitest';
import { newSave, recordResult } from '../core/progress/progress';
import { createStorage, encodeEnvelope, type StorageBackend } from './storage';
import { eraseSave, loadSave, parseSave, writeSave } from './save-store';

function memory(): StorageBackend & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const best = { cleared: true, stars: 2, bestSteps: 900, bestCans: 3, attempts: 2 };
const good = () => ({
  results: { 'box-trip': { normal: { ...best } } },
  cansSpent: 1,
  den: { owned: ['rug'], hidden: [] },
  endingSeen: false,
  lastPlace: 'lobby-door',
});

describe('save store', () => {
  it('rejects unknown fields and out-of-range values; a corrupt save gives a new game and a notice', () => {
    expect(parseSave(good())).toBeDefined();
    const bad: unknown[] = [
      null,
      [],
      { ...good(), extra: 1 },
      { ...good(), cansSpent: -1 },
      { ...good(), cansSpent: 1.5 },
      { ...good(), endingSeen: 'no' },
      { ...good(), lastPlace: 'moon' },
      { ...good(), den: { owned: ['Bad Id'], hidden: [] } },
      { ...good(), den: { owned: [], hidden: [], more: [] } },
      { ...good(), results: { nope: {} } },
      { ...good(), results: { 'box-trip': { insane: { ...best } } } },
      { ...good(), results: { 'box-trip': { normal: { ...best, stars: 4 } } } },
      { ...good(), results: { 'box-trip': { normal: { ...best, bestSteps: 0 } } } },
      { ...good(), results: { 'box-trip': { normal: { ...best, bestCans: 1000 } } } },
      { ...good(), results: { 'box-trip': { normal: { ...best, extra: 1 } } } },
      { ...good(), results: { 'box-trip': { normal: { ...best, cleared: false } } } },
      JSON.parse(
        '{"results":{"__proto__":{}},"cansSpent":0,"den":{"owned":[],"hidden":[]},"endingSeen":false,"lastPlace":null}',
      ),
    ];
    for (const b of bad) expect(parseSave(b)).toBeUndefined();

    const backend = memory();
    const storage = createStorage(backend);
    backend.setItem('tabbylane.save', encodeEnvelope(1, { ...good(), cansSpent: -9 }));
    const first = loadSave(storage);
    expect(first.save).toEqual(newSave());
    expect(first.notice).toBe('corrupt');
    // Reported once: the broken save was replaced.
    expect(loadSave(storage).notice).toBeNull();

    backend.setItem('tabbylane.save', 'garbage');
    expect(loadSave(storage).notice).toBe('corrupt');
    backend.setItem('tabbylane.save', encodeEnvelope(99, good()));
    expect(loadSave(storage).notice).toBe('corrupt');
  });

  it('round-trips a save and erases it on a new game', () => {
    const storage = createStorage(memory());
    expect(loadSave(storage)).toMatchObject({ notice: null, storageAvailable: true });
    const save = recordResult(newSave(), 'box-trip', 'normal', {
      cleared: true,
      cans: 4,
      cansTotal: 4,
      mastery: false,
      steps: 700,
      score: 0,
    });
    expect(writeSave(storage, save)).toBe('saved');
    expect(loadSave(storage).save).toEqual(save);
    expect(eraseSave(storage)).toEqual(newSave());
    expect(loadSave(storage).save).toEqual(newSave());
  });

  it('plays on without storage', () => {
    const boom = (): never => {
      throw new Error('blocked');
    };
    const storage = createStorage({ getItem: boom, setItem: boom, removeItem: boom });
    const loaded = loadSave(storage);
    expect(loaded.save).toEqual(newSave());
    expect(loaded.storageAvailable).toBe(false);
    expect(writeSave(storage, newSave())).toBe('unavailable');
  });
});

describe('den fields', () => {
  it('den fields are validated', () => {
    // An old save without den fields loads with an empty den.
    const old = { results: {}, endingSeen: false, lastPlace: null };
    const loaded = parseSave(old);
    expect(loaded?.den).toEqual({ owned: [], hidden: [] });
    expect(loaded?.cansSpent).toBe(0);
    // Valid den: kept; unknown ids, duplicates and hidden-but-not-owned are dropped.
    const den = { owned: ['lamp', 'lamp', 'rug', 'bowl'], hidden: ['bowl', 'bowl', 'plant'] };
    expect(parseSave({ ...good(), den })?.den).toEqual({
      owned: ['lamp', 'bowl'],
      hidden: ['bowl'],
    });
    // Malformed den fields reject the whole save.
    for (const bad of [
      { ...good(), den: 'x' },
      { ...good(), den: { owned: 'lamp', hidden: [] } },
      { ...good(), den: { owned: [3], hidden: [] } },
      { ...good(), den: { owned: ['lamp'] } },
      { ...good(), cansSpent: '3' },
    ]) {
      expect(parseSave(bad)).toBeUndefined();
    }
  });
});
