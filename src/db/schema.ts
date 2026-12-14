import { relations } from 'drizzle-orm';
import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

import type { ExhibitAspectRatio, ExhibitMediaType } from '../data/rooms.config';

export type WishlistStatus = 'upcoming' | 'completed';

export const curators = pgTable('curators', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const rooms = pgTable('rooms', {
  id: text('id').primaryKey(),
  code: text('code').notNull(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  locationTag: text('location_tag').notNull(),
  dateRange: text('date_range').notNull().default(''),
  floor: integer('floor').notNull().default(1),
  sortOrder: integer('sort_order').notNull().default(0),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const exhibits = pgTable(
  'exhibits',
  {
    id: text('id').primaryKey(),
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    title: text('title').notNull(),
    dateLabel: text('date_label').notNull().default(''),
    locationLabel: text('location_label').notNull().default(''),
    caption: text('caption').notNull().default(''),
    mediaType: text('media_type').$type<ExhibitMediaType>().notNull(),
    aspectRatio: text('aspect_ratio').$type<ExhibitAspectRatio>().notNull(),
    src: text('src'),
    posterUrl: text('poster_url'),
    storagePublicId: text('storage_public_id'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('exhibits_room_id_idx').on(table.roomId)]
);

export const wishlistItems = pgTable('wishlist_items', {
  id: text('id').primaryKey(),
  serialCode: text('serial_code').notNull(),
  title: text('title').notNull(),
  location: text('location').notNull().default(''),
  category: text('category').notNull().default('general'),
  status: text('status').$type<WishlistStatus>().notNull().default('upcoming'),
  targetNote: text('target_note').notNull().default(''),
  completedDate: text('completed_date'),
  imageUrl: text('image_url'),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const roomsRelations = relations(rooms, ({ many }) => ({
  exhibits: many(exhibits),
}));

export const exhibitsRelations = relations(exhibits, ({ one }) => ({
  room: one(rooms, {
    fields: [exhibits.roomId],
    references: [rooms.id],
  }),
}));

export type CuratorRow = typeof curators.$inferSelect;
export type NewCuratorRow = typeof curators.$inferInsert;

export type RoomRow = typeof rooms.$inferSelect;
export type NewRoomRow = typeof rooms.$inferInsert;

export type ExhibitRow = typeof exhibits.$inferSelect;
export type NewExhibitRow = typeof exhibits.$inferInsert;

export type WishlistItemRow = typeof wishlistItems.$inferSelect;
export type NewWishlistItemRow = typeof wishlistItems.$inferInsert;
