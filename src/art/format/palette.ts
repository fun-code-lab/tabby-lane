// The closed 32-colour palette (SPEC §7.1, DECISIONS #7). Original colours, designed for a warm,
// cosy street by day and a blue night. A pixel in sprite data is one character: `.` is
// transparent, `0`-`9` and `a`-`v` are the entries below, in this order.

export type PaletteRole =
  | 'outline' // darkest inks, the 1 px outline of characters and props
  | 'fur' // cat furs (orange tabby and ash grey)
  | 'skin' // human skin tones
  | 'clothes' // clothes, also usable for hair through the dark outline/fur-shade entries
  | 'warm' // warm interiors and brick
  | 'cool' // cool exteriors: dusk blues, pavement, sky
  | 'highlight'; // light sources, glints, white

export interface PaletteEntry {
  /** The character used in sprite data. */
  readonly char: string;
  readonly name: string;
  /** `#rrggbb`, lower case. */
  readonly hex: string;
  readonly role: PaletteRole;
  /** A darker shading tone of its material. Exempt from the outline-vs-fill contrast check. */
  readonly shade?: true;
  /** A distant-layer colour (far sky, haze): the cat never stands in front of it. */
  readonly far?: true;
}

export const TRANSPARENT = '.';

/** The palette characters in order: index 0 is `0`, index 31 is `v`. */
export const PALETTE_CHARS = '0123456789abcdefghijklmnopqrstuv';

const entries = [
  // Outlines (3): characters get ink; night and cocoa are for night scenes and warm props.
  { name: 'ink', hex: '#1b1420', role: 'outline' },
  { name: 'night-ink', hex: '#151d3a', role: 'outline' },
  { name: 'cocoa-ink', hex: '#2a1a1c', role: 'outline' },
  // Cat furs (7).
  { name: 'fur-shade', hex: '#8a4a22', role: 'fur', shade: true },
  { name: 'fur', hex: '#e07b2a', role: 'fur' },
  { name: 'fur-light', hex: '#f4a850', role: 'fur' },
  { name: 'cream', hex: '#f8e3b8', role: 'fur' },
  { name: 'ash-shade', hex: '#5d6272', role: 'fur', shade: true },
  { name: 'ash', hex: '#9aa1b0', role: 'fur' },
  { name: 'ash-light', hex: '#d4d8e0', role: 'fur' },
  // Skin tones (4), deepest to lightest.
  { name: 'skin-deep', hex: '#98633f', role: 'skin' },
  { name: 'skin-warm', hex: '#b87a4e', role: 'skin' },
  { name: 'skin-tan', hex: '#dca172', role: 'skin' },
  { name: 'skin-fair', hex: '#f4cfa4', role: 'skin' },
  // Clothes (6).
  { name: 'brick-red', hex: '#d2564a', role: 'clothes' },
  { name: 'mustard', hex: '#e0b030', role: 'clothes' },
  { name: 'teal', hex: '#34a89f', role: 'clothes' },
  { name: 'periwinkle', hex: '#6577d6', role: 'clothes' },
  { name: 'orchid', hex: '#b266b4', role: 'clothes' },
  { name: 'leaf', hex: '#6aac48', role: 'clothes' },
  // Warm interiors (4): walls, wood, floors, brick.
  { name: 'wall-deep', hex: '#46292a', role: 'warm' },
  { name: 'wall-plum', hex: '#573429', role: 'warm' },
  { name: 'wood-dark', hex: '#61392b', role: 'warm' },
  { name: 'floor-olive', hex: '#594428', role: 'warm' },
  // Cool exteriors (6): four near-layer dusk tones and two far sky tones.
  { name: 'dusk-deep', hex: '#232b4d', role: 'cool' },
  { name: 'dusk-blue', hex: '#2f3f66', role: 'cool' },
  { name: 'pavement', hex: '#324669', role: 'cool' },
  { name: 'slate-teal', hex: '#2e4a55', role: 'cool' },
  { name: 'sky', hex: '#8fb8d8', role: 'cool', far: true },
  { name: 'haze', hex: '#c4dce8', role: 'cool', far: true },
  // Highlights (2).
  { name: 'white', hex: '#fff6e0', role: 'highlight' },
  { name: 'lamp', hex: '#ffd75a', role: 'highlight' },
] as const satisfies readonly Omit<PaletteEntry, 'char'>[];

export const PALETTE: readonly PaletteEntry[] = entries.map((entry, index) => ({
  ...entry,
  char: PALETTE_CHARS.charAt(index),
}));

const byChar = new Map<string, PaletteEntry>(PALETTE.map((entry) => [entry.char, entry]));

/** True for the 32 palette characters. `.` (transparent) is not a palette character. */
export function isPaletteChar(char: string): boolean {
  return byChar.has(char);
}

/** The entry for a palette character, or `undefined` for `.` and anything illegal. */
export function paletteEntry(char: string): PaletteEntry | undefined {
  return byChar.get(char);
}

/** The entries of one role, in palette order. */
export function paletteRole(role: PaletteRole): readonly PaletteEntry[] {
  return PALETTE.filter((entry) => entry.role === role);
}

/** `[r, g, b]` of a `#rrggbb` string. */
export function hexToRgb(hex: string): readonly [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}
