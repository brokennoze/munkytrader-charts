import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import {
  HttpsError,
  beforeUserCreated as registerBeforeUserCreated,
} from 'firebase-functions/v2/identity';

export type AllowlistRole = 'owner' | 'member';

export interface AllowlistEntry {
  email: string;
  role: AllowlistRole;
  revoked?: boolean;
}

export interface ApprovedClaimsResult {
  customClaims: {
    approved: true;
    role: AllowlistRole;
  };
}

export type AllowlistLookup = (normalizedEmail: string) => Promise<AllowlistEntry | null>;

export function normalizeEmail(email: string | undefined | null): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

/**
 * Pure allowlist gatekeeper for Identity Platform `beforeUserCreated`.
 * Rejects missing, uninvited, or revoked emails with `HttpsError('permission-denied', ...)`.
 */
export async function evaluateAllowlistSignup(
  email: string | undefined | null,
  lookupAllowlist: AllowlistLookup
): Promise<ApprovedClaimsResult> {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes('@')) {
    throw new HttpsError(
      'permission-denied',
      'A valid email address is required to sign in.'
    );
  }

  const entry = await lookupAllowlist(normalized);
  if (!entry || entry.revoked === true) {
    throw new HttpsError(
      'permission-denied',
      'This application is invite-only. Your email is not on the allowlist.'
    );
  }

  const role: AllowlistRole = entry.role === 'owner' ? 'owner' : 'member';
  return {
    customClaims: {
      approved: true,
      role,
    },
  };
}

async function lookupAllowlistInFirestore(normalizedEmail: string): Promise<AllowlistEntry | null> {
  if (getApps().length === 0) {
    initializeApp();
  }
  const snap = await getFirestore().collection('allowlist').doc(normalizedEmail).get();
  if (!snap.exists) return null;
  const data = snap.data() as Record<string, unknown> | undefined;
  if (!data) return null;

  const role: AllowlistRole = data['role'] === 'owner' ? 'owner' : 'member';
  return {
    email: normalizedEmail,
    role,
    revoked: data['revoked'] === true,
  };
}

/**
 * Firebase Identity Platform blocking function.
 * Checks `allowlist/{normalizedEmail}` before creating a new Auth user and stamps
 * `{ approved: true, role }` into custom claims.
 */
export const beforeUserCreated = registerBeforeUserCreated(async (event) => {
  return evaluateAllowlistSignup(event.data?.email, lookupAllowlistInFirestore);
});
