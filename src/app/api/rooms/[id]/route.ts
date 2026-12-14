import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { exhibits, getDb, isDatabaseConfigured, rooms } from '@/db';
import {
  NO_STORE_HEADERS,
  parseJsonBody,
  updateRoomSchema,
  validationErrorResponse,
} from '@/lib/apiSchemas';
import { requireCuratorSession } from '@/lib/auth';
import { deleteMediaAsset } from '@/lib/mediaStorage';

interface RoomRouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RoomRouteContext) {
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

  const { id } = await context.params;
  if (!id.trim()) {
    return validationErrorResponse('Room identifier is required.');
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return validationErrorResponse('Invalid JSON payload.');
  }

  const parsed = updateRoomSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error.issues[0]?.message);
  }

  try {
    const db = getDb();
    const [updated] = await db
      .update(rooms)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: 'Room not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { room: updated },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to update room.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(_request: Request, context: RoomRouteContext) {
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

  const { id } = await context.params;
  if (!id.trim()) {
    return validationErrorResponse('Room identifier is required.');
  }

  try {
    const db = getDb();

    const childExhibits = await db
      .select({
        storagePublicId: exhibits.storagePublicId,
        mediaType: exhibits.mediaType,
      })
      .from(exhibits)
      .where(eq(exhibits.roomId, id));

    const [deleted] = await db
      .delete(rooms)
      .where(eq(rooms.id, id))
      .returning({ id: rooms.id });

    if (!deleted) {
      return NextResponse.json(
        { error: 'Room not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    await Promise.allSettled(
      childExhibits
        .filter((item) => Boolean(item.storagePublicId))
        .map((item) =>
          deleteMediaAsset(item.storagePublicId, item.mediaType)
        )
    );

    return NextResponse.json(
      { deleted: true, id: deleted.id },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete room.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
