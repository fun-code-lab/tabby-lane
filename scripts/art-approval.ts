// Art approval gate (FR-30, DECISIONS #15): P2 starts only when DECISIONS.md has a `###` heading
// containing "Art spike approved". Nothing in the code base writes that entry.

/** True when `decisionsText` has a markdown `###` heading containing "Art spike approved". */
export function isArtApproved(decisionsText: string): boolean {
  return decisionsText
    .split(/\r?\n/)
    .some((line) => /^###(?!#)/.test(line) && line.toLowerCase().includes('art spike approved'));
}
