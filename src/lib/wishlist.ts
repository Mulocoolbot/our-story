import type { WishlistItem } from '@/data/wishlist.config';
import type { WishlistItemRow } from '@/db/schema';

export function serializeWishlistRow(row: WishlistItemRow): WishlistItem {
  const rawStatus = row.status as string;
  const status =
    rawStatus === 'unlocked' || rawStatus === 'completed'
      ? 'unlocked'
      : 'upcoming';

  return {
    id: row.id,
    serialCode: row.serialCode,
    title: row.title,
    location: row.location,
    category: row.category,
    status,
    targetNote: row.targetNote,
    completedDate: row.completedDate ?? null,
    imageUrl: row.imageUrl ?? null,
    createdBy: row.createdBy ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
