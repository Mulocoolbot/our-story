import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import {
  getDb,
  isDatabaseConfigured,
  wishlistItems,
  type WishlistStatus,
} from '@/db';
import {
  NO_STORE_HEADERS,
  parseJsonBody,
  updateWishlistSchema,
  validationErrorResponse,
} from '@/lib/apiSchemas';
import { requireCuratorSession } from '@/lib/auth';
import { serializeWishlistRow } from '@/lib/wishlist';

interface WishlistRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: WishlistRouteContext) {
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
    return validationErrorResponse('Wishlist identifier is required.');
  }

  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(wishlistItems)
      .where(eq(wishlistItems.id, id));

    if (!row) {
      return NextResponse.json(
        { error: 'Wishlist item not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { item: serializeWishlistRow(row) },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to load wishlist item.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(request: Request, context: WishlistRouteContext) {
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
    return validationErrorResponse('Wishlist identifier is required.');
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return validationErrorResponse('Invalid JSON payload.');
  }

  const parsed = updateWishlistSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error.issues[0]?.message);
  }

  const updatePayload: {
    title?: string;
    location?: string;
    category?: string;
    targetNote?: string;
    status?: WishlistStatus;
    completedDate?: string | null;
    updatedAt: Date;
  } = {
    updatedAt: new Date(),
  };

  if (parsed.data.title !== undefined) {
    updatePayload.title = parsed.data.title;
  }
  if (parsed.data.location !== undefined) {
    updatePayload.location = parsed.data.location;
  }
  if (parsed.data.category !== undefined) {
    updatePayload.category = parsed.data.category;
  }
  if (parsed.data.targetNote !== undefined) {
    updatePayload.targetNote = parsed.data.targetNote;
  }
  if (parsed.data.status !== undefined) {
    updatePayload.status = parsed.data.status;
    updatePayload.completedDate =
      parsed.data.status === 'unlocked'
        ? new Date().toISOString().slice(0, 10)
        : null;
  }

  try {
    const db = getDb();
    const [updated] = await db
      .update(wishlistItems)
      .set(updatePayload)
      .where(eq(wishlistItems.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: 'Wishlist item not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { item: serializeWishlistRow(updated) },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to update wishlist item.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(_request: Request, context: WishlistRouteContext) {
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
    return validationErrorResponse('Wishlist identifier is required.');
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(wishlistItems)
      .where(eq(wishlistItems.id, id))
      .returning({ id: wishlistItems.id });

    if (!deleted) {
      return NextResponse.json(
        { error: 'Wishlist item not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { deleted: true, id: deleted.id },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete wishlist item.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
