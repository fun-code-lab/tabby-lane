// Den rules (FR-23): buying with the wallet, showing and hiding. Pure; every function returns a
// new save and leaves the one it is given untouched. Items have no gameplay effect.
import { walletBalance } from '../progress/wallet';
import type { SaveV1 } from '../progress/progress';
import { denItem, isDenItemId, type DenItemId } from './catalogue';

export type BuyResult =
  | { readonly ok: true; readonly save: SaveV1 }
  | { readonly ok: false; readonly reason: 'unknown' | 'owned' | 'poor' };

export function isOwned(save: SaveV1, id: DenItemId): boolean {
  return save.den.owned.includes(id);
}

/** Owned and not hidden: drawn in the den. */
export function isShown(save: SaveV1, id: DenItemId): boolean {
  return isOwned(save, id) && !save.den.hidden.includes(id);
}

export function canBuy(save: SaveV1, id: string): boolean {
  return isDenItemId(id) && !isOwned(save, id) && walletBalance(save) >= denItem(id).price;
}

/** Buys `id`: enough cans and never twice. The item is placed (shown). */
export function buy(save: SaveV1, id: string): BuyResult {
  if (!isDenItemId(id)) return { ok: false, reason: 'unknown' };
  if (isOwned(save, id)) return { ok: false, reason: 'owned' };
  const price = denItem(id).price;
  if (walletBalance(save) < price) return { ok: false, reason: 'poor' };
  return {
    ok: true,
    save: {
      ...save,
      cansSpent: save.cansSpent + price,
      den: { owned: [...save.den.owned, id], hidden: save.den.hidden },
    },
  };
}

/** Shows or hides an owned item; anything else leaves the save as it is. */
export function setShown(save: SaveV1, id: string, shown: boolean): SaveV1 {
  if (!isDenItemId(id) || !isOwned(save, id)) return save;
  const hidden = save.den.hidden.filter((h) => h !== id);
  if (!shown) hidden.push(id);
  return { ...save, den: { owned: save.den.owned, hidden } };
}

export function toggleShown(save: SaveV1, id: string): SaveV1 {
  return isDenItemId(id) ? setShown(save, id, !isShown(save, id)) : save;
}
