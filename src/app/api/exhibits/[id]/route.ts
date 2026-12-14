import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { exhibits, getDb, isDatabaseConfigured, rooms } from '@/db';
import {
  getPgErrorCode,
  NO_STORE_HEADERS,
  parseJsonBody,
  updateExhibitSchema,
  validationErrorResponse,
} from '@/lib/apiSchemas';
import { requireCuratorSession } from '@/lib/auth';
import { deleteMediaAsset } from '@/lib/mediaStorage';

interface ExhibitRouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: ExhibitRouteContext) {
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
    return validationErrorResponse('Exhibit identifier is required.');
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return validationErrorResponse('Invalid JSON payload.');
  }

  const parsed = updateExhibitSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error.issues[0]?.message);
  }

  try {
    const db = getDb();

    const [existing] = await db
      .select()
      .from(exhibits)
      .where(eq(exhibits.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: 'Exhibit not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (parsed.data.roomId && parsed.data.roomId !== existing.roomId) {
      const [targetRoom] = await db
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, parsed.data.roomId))
        .limit(1);

      if (!targetRoom) {
        return NextResponse.json(
          { error: 'Target room not found.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
    }

    const [updated] = await db
      .update(exhibits)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(exhibits.id, id))
      .returning();

    if (
      parsed.data.storagePublicId !== undefined &&
      existing.storagePublicId &&
      parsed.data.storagePublicId !== existing.storagePublicId
    ) {
      await deleteMediaAsset(existing.storagePublicId, existing.mediaType);
    }

    return NextResponse.json(
      { exhibit: updated },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (getPgErrorCode(err) === '23503') {
      return NextResponse.json(
        { error: 'Target room not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: 'Failed to update exhibit.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(_request: Request, context: ExhibitRouteContext) {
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
    return validationErrorResponse('Exhibit identifier is required.');
  }

  try {
    const db = getDb();

    const [deleted] = await db
      .delete(exhibits)
      .where(eq(exhibits.id, id))
      .returning({
        id: exhibits.id,
        storagePublicId: exhibits.storagePublicId,
        mediaType: exhibits.mediaType,
      });

    if (!deleted) {
      return NextResponse.json(
        { error: 'Exhibit not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (deleted.storagePublicId) {
      await deleteMediaAsset(deleted.storagePublicId, deleted.mediaType);
    }

    return NextResponse.json(
      { deleted: true, id: deleted.id },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete exhibit.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
