import { describe, expect, it } from 'vitest';
import { isArtApproved } from './art-approval';

describe('art-approval', () => {
  it('detects the approval heading', () => {
    expect(isArtApproved('# D\n\n### #30 — Art spike approved\n- x')).toBe(true);
    expect(isArtApproved('### art SPIKE APPROVED\r\nbody')).toBe(true);
  });

  it('ignores the word in other text', () => {
    expect(isArtApproved('')).toBe(false);
    expect(isArtApproved('Until "Art spike approved" appears, stop.')).toBe(false);
    expect(isArtApproved('- **Decision:** ... Art spike approved ...')).toBe(false);
    expect(isArtApproved('## Art spike approved')).toBe(false);
    expect(isArtApproved('#### Art spike approved')).toBe(false);
    expect(isArtApproved('### #15 — Art review gate')).toBe(false);
  });
});
