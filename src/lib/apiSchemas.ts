import { NextResponse } from 'next/server';
import { z } from 'zod';

export const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const;

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
]);

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

const slugIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(96)
  .regex(
    /^[a-z0-9-]+$/,
    'Identifier may contain only lowercase letters, numbers, and hyphens.'
  );

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .url()
  .max(2048)
  .refine(
    (url) => /^https?:\/\//i.test(url),
    'URL must use http or https protocol.'
  );

export const createRoomSchema = z.object({
  id: slugIdSchema.optional(),
  code: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(160),
  subtitle: z.string().trim().max(240).optional().default(''),
  locationTag: z.string().trim().min(1).max(160),
  dateRange: z.string().trim().max(120).optional().default(''),
  floor: z.number().int().min(1).max(20).optional().default(1),
  sortOrder: z.number().int().min(0).max(10000).optional().default(0),
});

export const updateRoomSchema = z
  .object({
    code: z.string().trim().min(1).max(40).optional(),
    title: z.string().trim().min(1).max(160).optional(),
    subtitle: z.string().trim().max(240).optional(),
    locationTag: z.string().trim().min(1).max(160).optional(),
    dateRange: z.string().trim().max(120).optional(),
    floor: z.number().int().min(1).max(20).optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided.',
  });

export const createExhibitSchema = z.object({
  id: slugIdSchema.optional(),
  roomId: z.string().trim().min(1).max(96),
  code: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(160),
  dateLabel: z.string().trim().max(120).optional().default(''),
  locationLabel: z.string().trim().max(160).optional().default(''),
  caption: z.string().trim().max(2000).optional().default(''),
  mediaType: z.enum(['image', 'video']),
  aspectRatio: z.enum(['4:5', '16:9', '1:1', '9:16']),
  src: safeHttpUrlSchema.nullable().optional(),
  posterUrl: safeHttpUrlSchema.nullable().optional(),
  storagePublicId: z.string().trim().min(1).max(512).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional().default(0),
});

export const updateExhibitSchema = z
  .object({
    roomId: z.string().trim().min(1).max(96).optional(),
    code: z.string().trim().min(1).max(40).optional(),
    title: z.string().trim().min(1).max(160).optional(),
    dateLabel: z.string().trim().max(120).optional(),
    locationLabel: z.string().trim().max(160).optional(),
    caption: z.string().trim().max(2000).optional(),
    mediaType: z.enum(['image', 'video']).optional(),
    aspectRatio: z.enum(['4:5', '16:9', '1:1', '9:16']).optional(),
    src: safeHttpUrlSchema.nullable().optional(),
    posterUrl: safeHttpUrlSchema.nullable().optional(),
    storagePublicId: z.string().trim().min(1).max(512).nullable().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided.',
  });

export const WISHLIST_CATEGORIES = [
  'place',
  'activity',
  'food',
  'milestone',
] as const;

export const createWishlistSchema = z.object({
  title: z.string().trim().min(1).max(120),
  location: z.string().trim().max(120).optional().default(''),
  category: z.enum(WISHLIST_CATEGORIES).optional().default('place'),
  targetNote: z.string().trim().max(400).optional().default(''),
});

export const updateWishlistSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    location: z.string().trim().max(120).optional(),
    category: z.enum(WISHLIST_CATEGORIES).optional(),
    targetNote: z.string().trim().max(400).optional(),
    status: z.enum(['upcoming', 'unlocked']).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided.',
  });

export async function parseJsonBody(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false }> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return { ok: false };
  }
}

export function getPgErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null) {
    if ('code' in error && typeof error.code === 'string') {
      return error.code;
    }
    if ('cause' in error) {
      return getPgErrorCode(error.cause);
    }
  }
  return undefined;
}

export function validationErrorResponse(issueMessage?: string) {
  return NextResponse.json(
    { error: issueMessage ?? 'Invalid request payload.' },
    { status: 400, headers: NO_STORE_HEADERS }
  );
}
