// Tiny helpers to build menus. Text is only ever set with `textContent` (NFR-5: stored data and
// translations are never parsed as HTML).

export interface ElOptions {
  readonly className?: string;
  readonly text?: string;
  readonly attrs?: Readonly<Record<string, string>>;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElOptions = {},
  children: readonly (Node | null)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className !== undefined) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  for (const [name, value] of Object.entries(options.attrs ?? {})) node.setAttribute(name, value);
  for (const child of children) if (child !== null) node.append(child);
  return node;
}

/** A `<button type="button">` that calls `onClick`. */
export function button(
  text: string,
  onClick: () => void,
  options: Omit<ElOptions, 'text'> = {},
): HTMLButtonElement {
  const node = el('button', { ...options, text, attrs: { type: 'button', ...options.attrs } });
  node.addEventListener('click', onClick);
  return node;
}

let nextId = 0;
/** A page-unique id for `aria-labelledby`. */
export function uniqueId(prefix: string): string {
  nextId += 1;
  return `${prefix}-${String(nextId)}`;
}

/** `seconds` as `m:ss` (never negative). */
export function formatSeconds(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(whole / 60);
  return `${String(minutes)}:${String(whole % 60).padStart(2, '0')}`;
}

export interface ShellOptions {
  /** `main`: a full page (title, settings); `dialog`: a card over the game. */
  readonly kind: 'main' | 'dialog';
  readonly title: string;
  readonly className?: string;
  /** The heading level; 1 for the title screen, 2 otherwise. */
  readonly level?: 1 | 2;
}

/** The frame every screen shares: a dimmed layer, a card, a heading naming it. */
export function shell(
  options: ShellOptions,
  body: readonly (Node | null)[],
): { root: HTMLElement; card: HTMLElement } {
  const headingId = uniqueId('screen-title');
  const heading = el(options.level === 1 ? 'h1' : 'h2', {
    className: 'screen-title',
    text: options.title,
    attrs: { id: headingId },
  });
  const card = el('div', { className: 'card' }, [heading, ...body]);
  const attrs: Record<string, string> =
    options.kind === 'dialog'
      ? { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': headingId }
      : { 'aria-labelledby': headingId };
  const root = el(
    options.kind === 'main' ? 'main' : 'div',
    { className: `screen ${options.className ?? ''}`.trim(), attrs },
    [card],
  );
  return { root, card };
}

/** A column of buttons. */
export function menu(buttons: readonly HTMLButtonElement[]): HTMLElement {
  return el('div', { className: 'menu' }, buttons);
}
