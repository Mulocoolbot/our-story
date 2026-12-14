import { NextResponse } from 'next/server';

import {
  createClearSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function POST() {
  const response = NextResponse.json(
    { authenticated: false },
    { status: 200, headers: NO_STORE_HEADERS }
  );
  response.cookies.set(
    SESSION_COOKIE_NAME,
    '',
    createClearSessionCookieOptions()
  );
  return response;
}
