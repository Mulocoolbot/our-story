import crypto from 'node:crypto';
import { asc } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { getDb, isDatabaseConfigured, wishlistItems } from '@/db';
import {
  createWishlistSchema,
  NO_STORE_HEADERS,
  parseJsonBody,
  validationErrorResponse,
} from '@/lib/apiSchemas';
import { requireCuratorSession } from '@/lib/auth';
import { serializeWishlistRow } from '@/lib/wishlist';

export async function GET() {
  const auth = await requireCuratorSession();
  if (!auth.authorized) {
    return auth.response;
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { items: [] },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(wishlistItems)
      .orderBy(asc(wishlistItems.createdAt));

    return NextResponse.json(
      { items: rows.map(serializeWishlistRow) },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to load wishlist items.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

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

  const parsed = createWishlistSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error.issues[0]?.message);
  }

  try {
    const db = getDb();
    const existing = await db
      .select({ serialCode: wishlistItems.serialCode })
      .from(wishlistItems);

    let maxSequence = 0;
    for (const row of existing) {
      const match = /^WL-(\d+)$/i.exec(row.serialCode.trim());
      if (match) {
        const parsedSeq = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsedSeq) && parsedSeq > maxSequence) {
          maxSequence = parsedSeq;
        }
      }
    }

    const nextNumber = Math.max(existing.length, maxSequence) + 1;
    const serialCode = `WL-${String(nextNumber).padStart(3, '0')}`;
    const id = crypto.randomUUID();

    const [created] = await db
      .insert(wishlistItems)
      .values({
        id,
        serialCode,
        title: parsed.data.title,
        location: parsed.data.location,
        category: parsed.data.category,
        status: 'upcoming',
        targetNote: parsed.data.targetNote,
        completedDate: null,
        createdBy: auth.session.displayName,
      })
      .returning();

    return NextResponse.json(
      { item: serializeWishlistRow(created) },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to create wishlist item.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
