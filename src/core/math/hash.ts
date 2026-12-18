// Stable hash of plain data: sorted keys, numbers rounded to 1e-6 (golden runs, NFR-1).

function canonical(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  switch (typeof value) {
    case 'number': {
      if (!Number.isFinite(value)) return `n:${String(value)}`;
      const rounded = Math.round(value * 1e6) / 1e6;
      return `n:${Object.is(rounded, -0) ? '0' : String(rounded)}`;
    }
    case 'string':
      return `s:${JSON.stringify(value)}`;
    case 'boolean':
      return value ? 'true' : 'false';
    case 'object': {
      if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
      const obj = value as Record<string, unknown>;
      const keys = Object.keys(obj)
        .filter((k) => obj[k] !== undefined)
        .sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`).join(',')}}`;
    }
    default:
      return 'null';
  }
}

/** 32-bit FNV-1a of a string. */
export function hashString(text: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 16 hex characters (two independent 32-bit hashes) of plain data. */
export function hashData(data: unknown): string {
  const text = canonical(data);
  const a = hashString(text);
  const b = hashString(text, 0x9e3779b9);
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
