/**
 * Content-Security-Policy of the built page (NFR-4). Pure, so it can be tested and reused by the
 * Vite plugin in `vite.config.ts`. Never add `unsafe-eval` or a script `unsafe-inline`.
 */
export function buildCsp(): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'style-src': ["'self'"],
    'script-src': ["'self'"],
    'connect-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ');
}
