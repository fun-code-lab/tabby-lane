import { describe, expect, it } from 'vitest';
import { createStorage, decodeEnvelope, encodeEnvelope, type StorageBackend } from './storage';

function memory(): StorageBackend & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function failing(error: unknown): StorageBackend {
  const boom = (): never => {
    throw error;
  };
  return { getItem: boom, setItem: boom, removeItem: boom };
}

describe('storage', () => {
  it('prefixes keys and survives unavailable or full storage', () => {
    const backend = memory();
    const s = createStorage(backend);
    expect(s.write('save', 'x')).toBe('saved');
    expect([...backend.data.keys()]).toEqual(['tabbylane.save']);
    expect(s.read('save')).toEqual({ status: 'ok', value: 'x' });
    expect(s.read('nothing')).toEqual({ status: 'ok', value: null });
    expect(s.remove('save')).toBe('saved');
    expect(backend.data.size).toBe(0);

    const full = createStorage(failing(new DOMException('full', 'QuotaExceededError')));
    expect(full.write('save', 'x')).toBe('full');
    expect(full.read('save')).toEqual({ status: 'unavailable' });

    const blocked = createStorage(failing(new Error('SecurityError')));
    expect(blocked.write('save', 'x')).toBe('unavailable');
    expect(blocked.remove('save')).toBe('unavailable');
    expect(blocked.read('save')).toEqual({ status: 'unavailable' });
  });

  it('survives a missing localStorage global', () => {
    // Node has no localStorage here: the default backend must not throw.
    const s = createStorage();
    expect(s.read('save').status).toBeDefined();
    expect(['saved', 'unavailable', 'full']).toContain(s.write('save', 'x'));
  });

  it('decodes only a well formed envelope of the right version', () => {
    expect(decodeEnvelope(encodeEnvelope(1, { a: 1 }), 1)).toEqual({ a: 1 });
    expect(decodeEnvelope(encodeEnvelope(2, { a: 1 }), 1)).toBeUndefined();
    expect(decodeEnvelope('not json', 1)).toBeUndefined();
    expect(decodeEnvelope('[1,2]', 1)).toBeUndefined();
    expect(decodeEnvelope('null', 1)).toBeUndefined();
    expect(decodeEnvelope('{"version":1,"data":1,"extra":2}', 1)).toBeUndefined();
  });
});
