#!/usr/bin/env node
/**
 * Invite-only allowlist management script for MunkyCharts V2.
 *
 * Adds or updates `allowlist/{normalizedEmail}` in Firestore and, if a Firebase Auth
 * user already exists for that email, updates their custom claims `{ approved, role }`.
 *
 * Usage:
 *   node scripts/invite.mjs <email> [--role owner|member] [--revoke] [--dry-run]
 *
 * Prerequisites:
 *   - Set GOOGLE_APPLICATION_CREDENTIALS to a Firebase service account JSON key
 *     (or authenticate via `gcloud auth application-default login`).
 *   - `firebase-admin` installed (available in `functions/node_modules/firebase-admin`).
 */

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function parseArgs(argv) {
  let email = '';
  let role = 'member';
  let revoke = false;
  let dryRun = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--role') {
      const next = argv[i + 1];
      if (next !== 'owner' && next !== 'member') {
        throw new Error('Invalid --role value. Expected "owner" or "member".');
      }
      role = next;
      i += 1;
    } else if (arg === '--revoke') {
      revoke = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else if (!arg.startsWith('-') && !email) {
      email = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    throw new Error('A valid email address is required.');
  }

  return { email: normalized, role, revoke, dryRun };
}

function printUsage() {
  console.log(
    [
      'Usage: node scripts/invite.mjs <email> [--role owner|member] [--revoke] [--dry-run]',
      '',
      'Options:',
      '  --role owner|member   Role claim to assign (default: member)',
      '  --revoke              Mark the invite revoked and set approved=false on existing Auth user',
      '  --dry-run             Print the planned Firestore & Auth changes without writing',
    ].join('\n')
  );
}

function loadFirebaseAdmin() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const functionsReq = createRequire(path.resolve(__dirname, '../functions/package.json'));
  try {
    return {
      app: functionsReq('firebase-admin/app'),
      auth: functionsReq('firebase-admin/auth'),
      firestore: functionsReq('firebase-admin/firestore'),
    };
  } catch {
    const rootReq = createRequire(import.meta.url);
    return {
      app: rootReq('firebase-admin/app'),
      auth: rootReq('firebase-admin/auth'),
      firestore: rootReq('firebase-admin/firestore'),
    };
  }
}

async function main() {
  const { email, role, revoke, dryRun } = parseArgs(process.argv.slice(2));
  const payload = {
    email,
    role,
    revoked: revoke,
    updatedAt: Date.now(),
  };

  if (dryRun) {
    console.log('[dry-run] Would write allowlist/%s:', email, JSON.stringify(payload, null, 2));
    console.log('[dry-run] Would set custom claims on existing user: %s', JSON.stringify({ approved: !revoke, role }));
    return;
  }

  const { app, auth, firestore } = loadFirebaseAdmin();
  if (app.getApps().length === 0) {
    app.initializeApp();
  }

  const db = firestore.getFirestore();
  await db.collection('allowlist').doc(email).set(payload, { merge: true });
  console.log(`Updated allowlist/${email} (role=${role}, revoked=${revoke}).`);

  try {
    const userRecord = await auth.getAuth().getUserByEmail(email);
    await auth.getAuth().setCustomUserClaims(userRecord.uid, {
      approved: !revoke,
      role,
    });
    console.log(`Updated custom claims for existing Auth user ${userRecord.uid}.`);
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? err.code : '';
    if (code === 'auth/user-not-found') {
      console.log('No existing Auth user yet; claims will be stamped on first sign-in by beforeUserCreated.');
    } else {
      throw err;
    }
  }
}

main().catch((err) => {
  console.error('invite failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
