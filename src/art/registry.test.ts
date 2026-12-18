import { describe, expect, it } from 'vitest';
import { artRegistry, formatProblem, validateRegistry } from './index';

describe('art registry', () => {
  it('every registered sheet, tileset and rig is valid', () => {
    const problems = validateRegistry(artRegistry).map(formatProblem);
    expect(problems).toEqual([]);
  });
});
