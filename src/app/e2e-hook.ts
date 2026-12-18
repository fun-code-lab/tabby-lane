/** Test hook, bundled only in `e2e` builds (SPEC §6.7, §8). Grows in P2.S11. */
export interface E2eHook {
  ready: boolean;
}

declare global {
  interface Window {
    __tabbylane?: E2eHook;
  }
}

export function installE2eHook(): void {
  window.__tabbylane = { ready: true };
}
