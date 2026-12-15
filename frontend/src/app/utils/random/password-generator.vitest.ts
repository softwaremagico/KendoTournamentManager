import {describe, expect, it, vi} from 'vitest';
import {Constants} from '../../constants';
import {PasswordGenerator} from './password-generator';

describe('PasswordGenerator (Vitest pilot)', () => {
  it('generates a password within the configured length range', () => {
    const password = PasswordGenerator.generate();

    expect(password.length).toBeGreaterThanOrEqual(Constants.PASSWORDS.MIN_LENGTH);
    expect(password.length).toBeLessThanOrEqual(Constants.PASSWORDS.MAX_LENGTH);
  });

  it('falls back to Math.random when Web Crypto is unavailable', () => {
    const crypto = vi.spyOn(globalThis, 'crypto', 'get').mockReturnValue(undefined as unknown as Crypto);
    try {
      expect(PasswordGenerator.generate().length).toBeGreaterThanOrEqual(Constants.PASSWORDS.MIN_LENGTH);
    } finally {
      crypto.mockRestore();
    }
  });
});
