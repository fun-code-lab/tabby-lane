import { describe, expect, it } from 'vitest';
import { script } from './script';

describe('script', () => {
  it('builds per-step input from hold, tap and wait', () => {
    const s = script().hold('right', 2).tap('jump').wait(1).hold(['left', 'run'], 1).build();
    expect(s.map((x) => [...x].sort().join('+'))).toEqual([
      'right',
      'right',
      'jump',
      '',
      '',
      'left+run',
    ]);
    expect(script().hold('a', 1).then(script().wait(2)).length).toBe(3);
  });
});
