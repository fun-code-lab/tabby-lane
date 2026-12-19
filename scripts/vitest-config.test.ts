import { describe, expect, it } from 'vitest';
import config from '../vitest.config';

describe('vitest config', () => {
  it('times the performance budgets after the other test files, not beside them', () => {
    const projects = (config.test?.projects ?? []).map((project) => {
      if (typeof project !== 'object' || !('test' in project)) throw new Error('inline projects');
      return project.test ?? {};
    });
    const unit = projects.find((test) => test.name === 'unit');
    const timing = projects.find((test) => test.name === 'timing');
    expect(timing?.include).toContain('tests/performance.int.test.ts');
    expect(unit?.exclude).toContain('tests/performance.int.test.ts');
    expect(timing?.sequence?.groupOrder).toBeGreaterThan(unit?.sequence?.groupOrder ?? 0);
  });
});
