import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { neon } from '@neondatabase/serverless';

dotenv.config({ path: '.env.local' });
dotenv.config();

const SCRYPT_KEY_LENGTH = 64;

/**
 * Hash a password using Node crypto.scryptSync with a 16-byte random salt.
 * Output format: "<saltHex>:<hashHex>" (default scrypt cost N=16384, r=8, p=1).
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(password, salt, SCRYPT_KEY_LENGTH).toString('hex');
  return `${salt}:${hashHex}`;
}

function readCuratorSlot(prefix, { required }) {
  const emailVar = `${prefix}_EMAIL`;
  const passwordVar = `${prefix}_PASSWORD`;
  const nameVar = `${prefix}_NAME`;

  const email = (process.env[emailVar] ?? '').trim().toLowerCase();
  const password = process.env[passwordVar] ?? '';
  const displayName = (process.env[nameVar] ?? '').trim();

  const allEmpty = !email && !password && !displayName;

  if (!required && allEmpty) {
    console.info(
      `[seed:curators] ${prefix}_* is not configured — skipping optional secondary curator. ` +
        'Add these variables later and re-run `npm run seed:curators` when ready.'
    );
    return null;
  }

  const missing = [];
  if (!email) missing.push(emailVar);
  if (!password) missing.push(passwordVar);
  if (!displayName) missing.push(nameVar);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s) for ${prefix}: ${missing.join(', ')}`
    );
  }

  if (!email.includes('@')) {
    throw new Error(`Invalid email format in ${emailVar}.`);
  }

  if (password.length < 8) {
    throw new Error(
      `${passwordVar} must be at least 8 characters long.`
    );
  }

  return {
    slot: prefix,
    email,
    password,
    displayName,
  };
}

async function main() {
  const databaseUrl = (process.env.DATABASE_URL ?? '').trim();
  if (!databaseUrl) {
    console.error(
      '[seed:curators] DATABASE_URL is missing. Configure DATABASE_URL in .env.local before running this script.'
    );
    process.exit(1);
  }

  const curatorsToSeed = [];

  try {
    const curator1 = readCuratorSlot('CURATOR_1', { required: true });
    if (curator1) curatorsToSeed.push(curator1);

    const curator2 = readCuratorSlot('CURATOR_2', { required: false });
    if (curator2) {
      if (curator1 && curator2.email === curator1.email) {
        throw new Error(
          'CURATOR_1_EMAIL and CURATOR_2_EMAIL must be distinct email addresses.'
        );
      }
      curatorsToSeed.push(curator2);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid curator configuration.';
    console.error(`[seed:curators] Configuration error: ${message}`);
    process.exit(1);
  }

  const sql = neon(databaseUrl);

  for (const curator of curatorsToSeed) {
    const id = crypto.randomUUID();
    const passwordHash = hashPassword(curator.password);

    try {
      await sql`
        INSERT INTO curators (id, email, display_name, password_hash)
        VALUES (${id}, ${curator.email}, ${curator.displayName}, ${passwordHash})
        ON CONFLICT (email) DO UPDATE
        SET
          display_name = EXCLUDED.display_name,
          password_hash = EXCLUDED.password_hash
      `;

      console.info(
        `[seed:curators] Upserted ${curator.slot}: ${curator.email} (${curator.displayName})`
      );
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? err.code : undefined;
      if (code === '42P01') {
        console.error(
          '[seed:curators] Table "curators" does not exist yet. Run `npm run db:push` before seeding.'
        );
      } else {
        const safeMessage =
          err instanceof Error ? err.message : 'Unknown database error.';
        console.error(
          `[seed:curators] Failed to upsert ${curator.slot} (${curator.email}): ${safeMessage}`
        );
      }
      process.exit(1);
    }
  }

  console.info(`[seed:curators] Done. Processed ${curatorsToSeed.length} curator account(s).`);
}

main();
