// Moving the focus around a menu with the five game inputs (FR-2, FR-24): the device layer gives
// buttons, this module turns them into focus moves. Where the browser has laid the screen out,
// "down" goes to the nearest control below; without layout (tests) it follows the DOM order.
import type { ButtonId } from '../input/buttons';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export type Direction = 'up' | 'down' | 'left' | 'right';

export function isDirection(button: ButtonId): button is Direction {
  return button === 'up' || button === 'down' || button === 'left' || button === 'right';
}

/** The controls of `root` that can take focus, in DOM order. */
export function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (node) => !node.hidden && node.closest('[hidden]') === null,
  );
}

interface Spot {
  readonly node: HTMLElement;
  readonly cx: number;
  readonly cy: number;
  readonly rect: DOMRect;
}

function spotOf(node: HTMLElement): Spot {
  const rect = node.getBoundingClientRect();
  return { node, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, rect };
}

/**
 * The control to focus when `direction` is pressed with `current` focused, or null when there is
 * none (left/right at the edge of a row do nothing). Up and down wrap around the list.
 */
export function nextFocus(
  root: HTMLElement,
  current: HTMLElement | null,
  direction: Direction,
): HTMLElement | null {
  const all = focusables(root);
  if (all.length === 0) return null;
  const index = current === null ? -1 : all.indexOf(current);
  if (index < 0) return all[0] ?? null;

  const spots = all.map(spotOf);
  const here = spots[index];
  const laidOut = here !== undefined && (here.rect.width > 0 || here.rect.height > 0);
  const step = direction === 'up' || direction === 'left' ? -1 : 1;
  const linear = (wrap: boolean): HTMLElement | null => {
    const target = index + step;
    if (target >= 0 && target < all.length) return all[target] ?? null;
    return wrap ? (all[(target + all.length) % all.length] ?? null) : null;
  };
  if (!laidOut) return linear(direction === 'up' || direction === 'down');

  const vertical = direction === 'up' || direction === 'down';
  let best: Spot | null = null;
  let bestScore = Infinity;
  for (const spot of spots) {
    if (spot === here) continue;
    const along = vertical ? (spot.cy - here.cy) * step : (spot.cx - here.cx) * step;
    if (along <= 1) continue; // not in that direction
    const across = Math.abs(vertical ? spot.cx - here.cx : spot.cy - here.cy);
    const score = along + across * 2;
    if (score < bestScore) {
      bestScore = score;
      best = spot;
    }
  }
  if (best !== null) return best.node;
  if (!vertical) return null;
  // Nothing further that way: wrap to the far end, in the same column if there is one.
  let wrapped: Spot | null = null;
  let wrappedScore = Infinity;
  for (const spot of spots) {
    if (spot === here) continue;
    const score = step * spot.cy * 4 + Math.abs(spot.cx - here.cx);
    if (score < wrappedScore) {
      wrappedScore = score;
      wrapped = spot;
    }
  }
  return wrapped?.node ?? null;
}

/**
 * Keys that move around a menu: arrows and `W` `A` `S` `D`, `E`/`Z` to press, `Escape` to go
 * back. `Enter` and `Space` are left to the browser (they click the focused button), so a
 * control is never pressed twice.
 */
export function menuButtonForKey(code: string): ButtonId | null {
  switch (code) {
    case 'ArrowUp':
    case 'KeyW':
      return 'up';
    case 'ArrowDown':
    case 'KeyS':
      return 'down';
    case 'ArrowLeft':
    case 'KeyA':
      return 'left';
    case 'ArrowRight':
    case 'KeyD':
      return 'right';
    case 'KeyE':
    case 'KeyZ':
      return 'action';
    case 'Escape':
      return 'pause';
    default:
      return null;
  }
}
