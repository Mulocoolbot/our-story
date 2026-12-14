import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'our_story_curator_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;

const SCRYPT_KEY_LENGTH = 64;
const SALT_BYTES = 16;

export interface CuratorSession {
  id: string;
  email: string;
  displayName: string;
}

interface SessionTokenPayload {
  sub: string;
  email: string;
  displayName: string;
  iat: number;
  exp: number;
}

export type RequireCuratorSessionResult =
  | { authorized: true; session: CuratorSession }
  | { authorized: false; response: NextResponse };

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured.');
  }
  return secret;
}

export function isSessionSecretConfigured(): boolean {
  return Boolean(process.env.SESSION_SECRET?.trim());
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const hashHex = crypto
    .scryptSync(password, salt, SCRYPT_KEY_LENGTH)
    .toString('hex');
  return `${salt}:${hashHex}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }

  const [salt, expectedHashHex] = parts;
  if (
    !salt ||
    !expectedHashHex ||
    expectedHashHex.length !== SCRYPT_KEY_LENGTH * 2 ||
    !/^[0-9a-f]+$/i.test(expectedHashHex)
  ) {
    return false;
  }

  try {
    const derivedBuf = crypto.scryptSync(password, salt, SCRYPT_KEY_LENGTH);
    const expectedBuf = Buffer.from(expectedHashHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function createSessionToken(session: CuratorSession): string {
  const secret = getSessionSecret();
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + SESSION_MAX_AGE_SECONDS;

  const payload: SessionTokenPayload = {
    sub: session.id,
    email: session.email,
    displayName: session.displayName,
    iat,
    exp,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): CuratorSession | null {
  if (!isSessionSecretConfigured()) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) {
    return null;
  }

  try {
    const secret = getSessionSecret();
    const expectedBuf = crypto
      .createHmac('sha256', secret)
      .update(encodedPayload)
      .digest();
    const providedBuf = Buffer.from(providedSig, 'base64url');

    if (
      providedBuf.toString('base64url') !== providedSig ||
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return null;
    }

    const decodedJson = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(decodedJson);

    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }

    const record = parsed as Record<string, unknown>;
    if (
      typeof record.sub !== 'string' ||
      !record.sub ||
      typeof record.email !== 'string' ||
      !record.email ||
      typeof record.displayName !== 'string' ||
      !record.displayName ||
      typeof record.iat !== 'number' ||
      !Number.isFinite(record.iat) ||
      typeof record.exp !== 'number' ||
      !Number.isFinite(record.exp)
    ) {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (record.exp <= nowSeconds) {
      return null;
    }

    return {
      id: record.sub,
      email: record.email,
      displayName: record.displayName,
    };
  } catch {
    return null;
  }
}

export function createSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export function createClearSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  };
}

export async function getCuratorSession(): Promise<CuratorSession | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    return null;
  }
  return verifySessionToken(rawToken);
}

export async function requireCuratorSession(): Promise<RequireCuratorSessionResult> {
  const session = await getCuratorSession();
  if (!session) {
    return {
      authorized: false,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  return {
    authorized: true,
    session,
  };
}
