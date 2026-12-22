import { asc } from 'drizzle-orm';
import { connection, NextResponse } from 'next/server';

import {
  DEFAULT_FLOOR,
  ROOMS_CONFIG,
  type ExhibitItem,
  type RoomConfig,
} from '@/data/rooms.config';
import { exhibits, getDb, isDatabaseConfigured, rooms } from '@/db';
import { NO_STORE_HEADERS } from '@/lib/apiSchemas';

interface MuseumExhibitPayload extends ExhibitItem {
  roomId?: string;
  storagePublicId?: string;
  sortOrder?: number;
}

interface MuseumRoomPayload extends Omit<RoomConfig, 'exhibits'> {
  sortOrder?: number;
  exhibits: MuseumExhibitPayload[];
}

export async function GET() {
  await connection();

  if (!isDatabaseConfigured()) {
    if (process.env.OUR_STORY_E2E_FIXTURE === '1') {
      return NextResponse.json(
        { source: 'e2e-fixture', rooms: ROOMS_CONFIG },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { source: 'empty', rooms: [] },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const db = getDb();

    const roomRows = await db
      .select()
      .from(rooms)
      .orderBy(asc(rooms.floor), asc(rooms.sortOrder), asc(rooms.createdAt));

    if (roomRows.length === 0) {
      return NextResponse.json(
        { source: 'database', rooms: [] },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const exhibitRows = await db
      .select()
      .from(exhibits)
      .orderBy(asc(exhibits.sortOrder), asc(exhibits.createdAt));

    const exhibitsByRoom = new Map<string, MuseumExhibitPayload[]>();
    for (const row of exhibitRows) {
      const list = exhibitsByRoom.get(row.roomId) ?? [];
      list.push({
        id: row.id,
        roomId: row.roomId,
        code: row.code,
        title: row.title,
        dateLabel: row.dateLabel,
        locationLabel: row.locationLabel,
        caption: row.caption,
        mediaType: row.mediaType,
        aspectRatio: row.aspectRatio,
        src: row.src ?? undefined,
        posterUrl: row.posterUrl ?? undefined,
        storagePublicId: row.storagePublicId ?? undefined,
        sortOrder: row.sortOrder,
      });
      exhibitsByRoom.set(row.roomId, list);
    }

    const mappedRooms: MuseumRoomPayload[] = roomRows.map((row, idx) => ({
      id: row.id,
      index: idx + 1,
      type: 'gallery-wing',
      floor: row.floor || DEFAULT_FLOOR,
      code: row.code,
      title: row.title,
      subtitle: row.subtitle,
      locationTag: row.locationTag,
      dateRange: row.dateRange,
      themeMood: 'intimate-gallery',
      sortOrder: row.sortOrder,
      exhibits: exhibitsByRoom.get(row.id) ?? [],
    }));

    return NextResponse.json(
      { source: 'database', rooms: mappedRooms },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Failed to load museum archive.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
