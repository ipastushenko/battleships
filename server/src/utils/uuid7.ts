/** Creation time (ms since epoch) encoded in the first 48 bits of a UUID v7. */
export function uuid7Timestamp(uid: string): number {
  return Number.parseInt(uid.replaceAll('-', '').slice(0, 12), 16);
}
