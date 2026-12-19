import { describe, expect, it } from 'vitest';
import { HttpsError } from 'firebase-functions/v2/identity';
import {
  evaluateAllowlistSignup,
  normalizeEmail,
} from './beforeUserCreated.js';
import type { AllowlistEntry } from './beforeUserCreated.js';

describe('beforeUserCreated allowlist gate', () => {
  it('normalizes email casing and whitespace', () => {
    expect(normalizeEmail('  Owner@Example.COM  ')).toBe('owner@example.com');
    expect(normalizeEmail(undefined)).toBe('');
  });

  it('approves an allowlisted member and normalizes the lookup key', async () => {
    const seenKeys: string[] = [];
    const lookup = async (key: string): Promise<AllowlistEntry | null> => {
      seenKeys.push(key);
      if (key === 'friend@example.com') {
        return { email: key, role: 'member', revoked: false };
      }
      return null;
    };

    const result = await evaluateAllowlistSignup('  Friend@Example.com ', lookup);
    expect(seenKeys).toEqual(['friend@example.com']);
    expect(result).toEqual({
      customClaims: {
        approved: true,
        role: 'member',
      },
    });
  });

  it('preserves owner role claim when allowlist specifies owner', async () => {
    const result = await evaluateAllowlistSignup('boss@example.com', async () => ({
      email: 'boss@example.com',
      role: 'owner',
    }));

    expect(result.customClaims).toEqual({ approved: true, role: 'owner' });
  });

  it('rejects uninvited emails with permission-denied', async () => {
    await expect(
      evaluateAllowlistSignup('stranger@example.com', async () => null)
    ).rejects.toMatchObject({
      code: 'permission-denied',
    });

    await expect(
      evaluateAllowlistSignup('stranger@example.com', async () => null)
    ).rejects.toBeInstanceOf(HttpsError);
  });

  it('rejects revoked allowlist entries and missing emails', async () => {
    await expect(
      evaluateAllowlistSignup('revoked@example.com', async () => ({
        email: 'revoked@example.com',
        role: 'member',
        revoked: true,
      }))
    ).rejects.toMatchObject({ code: 'permission-denied' });

    await expect(
      evaluateAllowlistSignup(undefined, async () => null)
    ).rejects.toMatchObject({ code: 'permission-denied' });
  });
});
