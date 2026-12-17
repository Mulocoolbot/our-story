export type WishlistStatus = 'upcoming' | 'unlocked';
export type WishlistCategory = 'place' | 'activity' | 'food' | 'milestone';

export interface WishlistItem {
  id: string;
  serialCode: string;
  title: string;
  location: string;
  category: string;
  status: WishlistStatus;
  targetNote: string;
  completedDate?: string | null;
  imageUrl?: string | null;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export const WISHLIST_ITEMS: WishlistItem[] = [];
