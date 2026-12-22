// The one save on the device (FR-27, SPEC §7.5), under `tabbylane.save`. A save that fails
// validation is rejected whole, replaced by a new game and reported once (NFR-5).
import { isDenItemId } from '../core/den/catalogue';
import { isDifficulty } from '../core/balance/difficulty';
import { isMinigameId } from '../core/framework/minigame';
import { newSave, type BestResult, type SaveV1 } from '../core/progress/progress';
import { isPlaceId } from '../core/street/places';
import { decodeEnvelope, encodeEnvelope, type Storage, type WriteStatus } from './storage';

export const SAVE_KEY = 'save';
export const SAVE_VERSION = 1;

const MAX_STEPS = 10_000_000;
const MAX_CANS = 99;
const MAX_COUNT = 1_000_000;
const MAX_DEN_ITEMS = 200;
const DEN_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isInt(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

/** True when `obj` has exactly the own keys `keys`. */
function hasExactKeys(obj: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(obj);
  return own.length === keys.length && keys.every((k) => Object.hasOwn(obj, k));
}

function parseBest(v: unknown): BestResult | undefined {
  if (!isRecord(v)) return undefined;
  if (!hasExactKeys(v, ['cleared', 'stars', 'bestSteps', 'bestCans', 'attempts'])) return undefined;
  const { cleared, stars, bestSteps, bestCans, attempts } = v;
  if (typeof cleared !== 'boolean') return undefined;
  if (!isInt(stars, 0, 3)) return undefined;
  if (bestSteps !== null && !isInt(bestSteps, 1, MAX_STEPS)) return undefined;
  if (!isInt(bestCans, 0, MAX_CANS) || !isInt(attempts, 0, MAX_COUNT)) return undefined;
  if (!cleared && (stars > 0 || bestSteps !== null || bestCans > 0)) return undefined;
  return { cleared, stars: stars as BestResult['stars'], bestSteps, bestCans, attempts };
}

function parseIdList(v: unknown): string[] | undefined {
  if (!Array.isArray(v) || v.length > MAX_DEN_ITEMS) return undefined;
  const out: string[] = [];
  for (const item of v as unknown[]) {
    if (typeof item !== 'string' || !DEN_ID.test(item)) return undefined;
    out.push(item);
  }
  return out;
}

/** A valid `SaveV1` from stored data, or `undefined` when anything is unknown or out of range. */
export function parseSave(data: unknown): SaveV1 | undefined {
  if (!isRecord(data)) return undefined;
  // Saves from before the den (P5) have no `cansSpent` and no `den`: they load with an empty den.
  const known = ['results', 'cansSpent', 'den', 'endingSeen', 'lastPlace'];
  if (!Object.keys(data).every((k) => known.includes(k))) return undefined;
  if (!['results', 'endingSeen', 'lastPlace'].every((k) => Object.hasOwn(data, k))) {
    return undefined;
  }
  const { results, endingSeen, lastPlace } = data;
  const cansSpent = Object.hasOwn(data, 'cansSpent') ? data.cansSpent : 0;
  const den = Object.hasOwn(data, 'den') ? data.den : { owned: [], hidden: [] };
  if (!isRecord(results) || !isRecord(den)) return undefined;
  if (!isInt(cansSpent, 0, MAX_COUNT) || typeof endingSeen !== 'boolean') return undefined;
  if (lastPlace !== null && !isPlaceId(lastPlace)) return undefined;
  if (!hasExactKeys(den, ['owned', 'hidden'])) return undefined;
  const ownedIds = parseIdList(den.owned);
  const hiddenIds = parseIdList(den.hidden);
  if (ownedIds === undefined || hiddenIds === undefined) return undefined;
  // Well-formed ids of items this version does not know are dropped; no duplicates; only an
  // owned item can be hidden.
  const owned = ownedIds.filter((id, i) => isDenItemId(id) && ownedIds.indexOf(id) === i);
  const hidden = hiddenIds.filter((id, i) => owned.includes(id) && hiddenIds.indexOf(id) === i);

  const save = newSave();
  for (const [id, byLevel] of Object.entries(results)) {
    if (!isMinigameId(id) || !isRecord(byLevel)) return undefined;
    const parsed: NonNullable<SaveV1['results'][typeof id]> = {};
    for (const [level, best] of Object.entries(byLevel)) {
      if (!isDifficulty(level)) return undefined;
      const b = parseBest(best);
      if (b === undefined) return undefined;
      parsed[level] = b;
    }
    save.results[id] = parsed;
  }
  save.cansSpent = cansSpent;
  save.den = { owned, hidden };
  save.endingSeen = endingSeen;
  save.lastPlace = lastPlace;
  return save;
}

export interface LoadedSave {
  readonly save: SaveV1;
  /** `corrupt` once, when a stored save was rejected and replaced by a new game. */
  readonly notice: 'corrupt' | null;
  /** False when the device gives no storage: progress will not persist. */
  readonly storageAvailable: boolean;
}

export function loadSave(storage: Storage): LoadedSave {
  const read = storage.read(SAVE_KEY);
  if (read.status !== 'ok') return { save: newSave(), notice: null, storageAvailable: false };
  if (read.value === null) return { save: newSave(), notice: null, storageAvailable: true };
  const parsed = parseSave(decodeEnvelope(read.value, SAVE_VERSION));
  if (parsed !== undefined) return { save: parsed, notice: null, storageAvailable: true };
  // Replace the broken save so the notice is shown once.
  const fresh = newSave();
  const status = storage.write(SAVE_KEY, encodeEnvelope(SAVE_VERSION, fresh));
  return { save: fresh, notice: 'corrupt', storageAvailable: status !== 'unavailable' };
}

export function writeSave(storage: Storage, save: SaveV1): WriteStatus {
  return storage.write(SAVE_KEY, encodeEnvelope(SAVE_VERSION, save));
}

/** "New game" (after the player confirmed): erases the save. */
export function eraseSave(storage: Storage): SaveV1 {
  storage.remove(SAVE_KEY);
  return newSave();
}
