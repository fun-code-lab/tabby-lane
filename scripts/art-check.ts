// `npm run art:check`: validates the palette and every registered sprite sheet, tileset, tilemap
// and rig (SPEC §7.1). Prints one readable line per problem and exits 1 if there is any.
import { fileURLToPath } from 'node:url';
import { artRegistry } from '../src/art/index';
import type { ArtRegistry } from '../src/art/index';
import { formatProblem, validateRegistry } from '../src/art/format/validate';

export interface ArtCheckResult {
  readonly ok: boolean;
  readonly lines: readonly string[];
}

export function checkArt(registry: ArtRegistry): ArtCheckResult {
  const problems = validateRegistry(registry);
  const counts =
    `${registry.sheets.length} sheets, ${registry.tilesets.length} tilesets, ` +
    `${registry.tilemaps.length} tilemaps, ${registry.rigs.length} rigs`;
  if (problems.length === 0) return { ok: true, lines: [`art:check passed (${counts}).`] };
  return {
    ok: false,
    lines: [...problems.map(formatProblem), `art:check failed: ${problems.length} problem(s).`],
  };
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = checkArt(artRegistry);
  for (const line of result.lines) console.log(line);
  process.exitCode = result.ok ? 0 : 1;
}
