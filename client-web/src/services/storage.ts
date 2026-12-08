import type { z } from 'zod';

/** Reads and validates a JSON value from localStorage; bad or missing data gives null. */
export function readStored<T extends z.ZodType>(key: string, schema: T): z.output<T> | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or disabled: the app still works, it just won't remember
  }
}
