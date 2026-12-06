export type WishlistStatus = 'upcoming' | 'unlocked';

export interface WishlistItem {
  id: string;
  serialCode: string;
  title: string;
  location: string;
  category: string;
  status: WishlistStatus;
  targetNote: string;
  completedDate?: string;
  imageUrl?: string;
}

export const WISHLIST_ITEMS: WishlistItem[] = [];
