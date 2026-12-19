// The only user of `localStorage` (SPEC §7.5, NFR-8; lint bans it elsewhere). Every access is in
// try/catch: storage can be missing, blocked or full, and the game must carry on.

export const KEY_PREFIX = 'tabbylane.';

/** The part of the Web Storage API used here (so tests can pass a fake). */
export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type WriteStatus = 'saved' | 'unavailable' | 'full';

export type ReadResult =
  { readonly status: 'ok'; readonly value: string | null } | { readonly status: 'unavailable' };

export interface Storage {
  read(key: string): ReadResult;
  write(key: string, value: string): WriteStatus;
  remove(key: string): WriteStatus;
}

function isQuotaError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { name, code } = error as { name?: unknown; code?: unknown };
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014
  );
}

/** Storage over `backend`; by default the page's `localStorage`, looked up on every call. */
export function createStorage(backend?: StorageBackend): Storage {
  const get = (): StorageBackend => backend ?? localStorage;
  return {
    read(key) {
      try {
        return { status: 'ok', value: get().getItem(KEY_PREFIX + key) };
      } catch {
        return { status: 'unavailable' };
      }
    },
    write(key, value) {
      try {
        get().setItem(KEY_PREFIX + key, value);
        return 'saved';
      } catch (error) {
        return isQuotaError(error) ? 'full' : 'unavailable';
      }
    },
    remove(key) {
      try {
        get().removeItem(KEY_PREFIX + key);
        return 'saved';
      } catch {
        return 'unavailable';
      }
    },
  };
}

/** Versioned envelope `{ version, data }` of every stored value. */
export function encodeEnvelope(version: number, data: unknown): string {
  return JSON.stringify({ version, data });
}

/** The `data` of a stored envelope of `version`, or `undefined` for anything else. */
export function decodeEnvelope(text: string, version: number): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined;
  const keys = Object.keys(parsed);
  if (keys.length !== 2 || !keys.includes('version') || !keys.includes('data')) return undefined;
  const env = parsed as { version: unknown; data: unknown };
  return env.version === version ? env.data : undefined;
}
