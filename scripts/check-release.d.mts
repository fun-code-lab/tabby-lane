// Type declarations for check-release.mjs so that the TypeScript tests can import it.

export const BUDGET_GZIP_BYTES: number;
export const ALLOWED_LICENCES: readonly string[];
export const FORBIDDEN_STRINGS: readonly string[];
export const FORBIDDEN_FILES: readonly string[];

export function gzipSize(bytes: Uint8Array): number;
export function initialScriptPaths(indexHtml: string): string[];
export function checkBundleBudget(files: Map<string, Uint8Array>, budget?: number): string[];
export function checkForbiddenContent(files: Map<string, Uint8Array>): string[];
export function checkBinaryAssets(files: Map<string, Uint8Array>): string[];
export function licenceAllowed(expression: string | undefined): boolean;
export function checkLicences(
  dependencies: { name: string; license: string | undefined }[],
): string[];
export function readProductionLicences(
  root: string,
): { name: string; license: string | undefined }[];
export function runReleaseChecks(root: string): string[];
