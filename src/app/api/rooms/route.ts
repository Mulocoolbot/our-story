import crypto from 'node:crypto';
import { NextResponse } from 'next/server';

import { getDb, isDatabaseConfigured, rooms } from '@/db';
import {
  createRoomSchema,
  getPgErrorCode,
  NO_STORE_HEADERS,
  parseJsonBody,
  validationErrorResponse,
} from '@/lib/apiSchemas';
import { requireCuratorSession } from '@/lib/auth';

export async function POST(request: Request) {
  const auth = await requireCuratorSession();
  if (!auth.authorized) {
    return auth.response;
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Database is not configured.' },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return validationErrorResponse('Invalid JSON payload.');
  }

  const parsed = createRoomSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error.issues[0]?.message);
  }

  const id = parsed.data.id ?? crypto.randomUUID();

  try {
    const db = getDb();
    const [created] = await db
      .insert(rooms)
      .values({
        id,
        code: parsed.data.code,
        title: parsed.data.title,
        subtitle: parsed.data.subtitle,
        locationTag: parsed.data.locationTag,
        dateRange: parsed.data.dateRange,
        floor: parsed.data.floor,
        sortOrder: parsed.data.sortOrder,
        createdBy: auth.session.id,
      })
      .returning();

    return NextResponse.json(
      { room: created },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (getPgErrorCode(err) === '23505') {
      return NextResponse.json(
        { error: 'A room with this identifier already exists.' },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: 'Failed to create room.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
