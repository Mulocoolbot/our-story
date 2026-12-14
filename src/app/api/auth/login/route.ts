import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { z } from 'zod';

import { curators, getDb, isDatabaseConfigured } from '@/db';
import {
  createSessionCookieOptions,
  createSessionToken,
  isSessionSecretConfigured,
  SESSION_COOKIE_NAME,
  verifyPassword,
  type CuratorSession,
} from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(256),
});

// Pre-sized dummy scrypt digest so unknown emails incur the same CPU cost as valid ones.
const DUMMY_SCRYPT_HASH = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

function invalidCredentialsResponse() {
  return NextResponse.json(
    { error: 'Invalid credentials.' },
    { status: 401, headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return invalidCredentialsResponse();
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return invalidCredentialsResponse();
  }

  if (!isDatabaseConfigured()) {
    return invalidCredentialsResponse();
  }

  if (!isSessionSecretConfigured()) {
    return NextResponse.json(
      { error: 'Authentication service is unavailable.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();

  try {
    const db = getDb();
    const [curatorRow] = await db
      .select({
        id: curators.id,
        email: curators.email,
        displayName: curators.displayName,
        passwordHash: curators.passwordHash,
      })
      .from(curators)
      .where(eq(curators.email, normalizedEmail))
      .limit(1);

    if (!curatorRow) {
      verifyPassword(parsed.data.password, DUMMY_SCRYPT_HASH);
      return invalidCredentialsResponse();
    }

    const passwordMatches = verifyPassword(
      parsed.data.password,
      curatorRow.passwordHash
    );
    if (!passwordMatches) {
      return invalidCredentialsResponse();
    }

    const curator: CuratorSession = {
      id: curatorRow.id,
      email: curatorRow.email,
      displayName: curatorRow.displayName,
    };

    const token = createSessionToken(curator);
    const response = NextResponse.json(
      { authenticated: true, curator },
      { status: 200, headers: NO_STORE_HEADERS }
    );
    response.cookies.set(
      SESSION_COOKIE_NAME,
      token,
      createSessionCookieOptions()
    );
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Authentication service is unavailable.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
