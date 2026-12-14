import { NextResponse } from 'next/server';

import {
  createSessionCookieOptions,
  createSessionToken,
  getCuratorSession,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function GET() {
  const session = await getCuratorSession();

  if (!session) {
    return NextResponse.json(
      { authenticated: false, curator: null },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const refreshedToken = createSessionToken(session);
  const response = NextResponse.json(
    { authenticated: true, curator: session },
    { status: 200, headers: NO_STORE_HEADERS }
  );
  response.cookies.set(
    SESSION_COOKIE_NAME,
    refreshedToken,
    createSessionCookieOptions()
  );
  return response;
}
