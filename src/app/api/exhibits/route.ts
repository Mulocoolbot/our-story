import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { exhibits, getDb, isDatabaseConfigured, rooms } from '@/db';
import {
  createExhibitSchema,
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

  const parsed = createExhibitSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error.issues[0]?.message);
  }

  const id = parsed.data.id ?? crypto.randomUUID();

  try {
    const db = getDb();

    const [parentRoom] = await db
      .select({ id: rooms.id })
      .from(rooms)
      .where(eq(rooms.id, parsed.data.roomId))
      .limit(1);

    if (!parentRoom) {
      return NextResponse.json(
        { error: 'Target room not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const [created] = await db
      .insert(exhibits)
      .values({
        id,
        roomId: parsed.data.roomId,
        code: parsed.data.code,
        title: parsed.data.title,
        dateLabel: parsed.data.dateLabel,
        locationLabel: parsed.data.locationLabel,
        caption: parsed.data.caption,
        mediaType: parsed.data.mediaType,
        aspectRatio: parsed.data.aspectRatio,
        src: parsed.data.src ?? null,
        posterUrl: parsed.data.posterUrl ?? null,
        storagePublicId: parsed.data.storagePublicId ?? null,
        sortOrder: parsed.data.sortOrder,
        createdBy: auth.session.id,
      })
      .returning();

    return NextResponse.json(
      { exhibit: created },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const pgCode = getPgErrorCode(err);
    if (pgCode === '23505') {
      return NextResponse.json(
        { error: 'An exhibit with this identifier already exists.' },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    if (pgCode === '23503') {
      return NextResponse.json(
        { error: 'Target room not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: 'Failed to create exhibit.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
