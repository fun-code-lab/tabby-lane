// The pictures behind the menus that have no game behind them (title, settings, credits): a
// stretch of the street with the cat sitting on the pavement, each at another hour. Only data, no
// Phaser: the boot scene draws it, with the art the game already has (no image files).

export interface Point {
  readonly x: number;
  readonly y: number;
}

export type BackdropKind = 'title' | 'settings' | 'credits';

export interface Backdrop {
  /** How far along the street the view starts. */
  readonly scroll: number;
  /** 0 is day, 1 is night, as on the street. */
  readonly night: number;
  /** Where the cat's feet go on the field, and how many times its size it is drawn. */
  readonly cat: { readonly at: Point; readonly scale: number };
  readonly pigeons: readonly Point[];
}

/** The widest menu card (the settings) covers this column of the field at the usual zooms. */
export const MENU_LEFT = 90;
export const MENU_RIGHT = 390;

export const BACKDROPS: Readonly<Record<BackdropKind, Backdrop>> = {
  // Day, at the lobby end. The title card is short: the cat sits under it.
  title: {
    scroll: 40,
    night: 0,
    cat: { at: { x: 240, y: 261 }, scale: 2 },
    pigeons: [
      { x: 92, y: 256 },
      { x: 392, y: 250 },
      { x: 420, y: 262 },
    ],
  },
  // Evening, by the library. This card and the credits are tall: the cat sits beside them.
  settings: {
    scroll: 1950,
    night: 0.5,
    cat: { at: { x: 48, y: 262 }, scale: 2 },
    pigeons: [{ x: 404, y: 256 }],
  },
  // Night, among the lamps at the far end.
  credits: {
    scroll: 2860,
    night: 1,
    cat: { at: { x: 430, y: 262 }, scale: 2 },
    pigeons: [{ x: 70, y: 256 }],
  },
};

/** The picture for a stack of screens at the title: the top menu's own, or the title's. */
export function backdropFor(screens: readonly string[]): BackdropKind {
  const top = screens[screens.length - 1];
  return top === 'settings' || top === 'credits' ? top : 'title';
}
