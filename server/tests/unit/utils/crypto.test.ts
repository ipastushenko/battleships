import { describe, expect, it } from 'vitest';

import { generateRoomCode, generateSecret, hashSecret } from '../../../src/utils/crypto.js';
import { roomCodeSchema, secretSchema } from '../../../src/validators/common.validators.js';

describe('crypto utils', () => {
  it('generates unique 256-bit URL-safe secrets that pass validation', () => {
    const a = generateSecret();
    const b = generateSecret();
    expect(a).not.toBe(b);
    expect(secretSchema.safeParse(a).success).toBe(true);
  });

  it('hashes deterministically to 32 bytes', () => {
    expect(hashSecret('x').equals(hashSecret('x'))).toBe(true);
    expect(hashSecret('x')).toHaveLength(32);
  });

  it('generates room codes without confusable characters', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateRoomCode();
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/u);
      expect(roomCodeSchema.parse(code.toLowerCase())).toBe(code);
    }
  });
});
