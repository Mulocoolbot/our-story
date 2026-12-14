import { NextResponse } from 'next/server';

import type { ExhibitMediaType } from '@/data/rooms.config';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  NO_STORE_HEADERS,
} from '@/lib/apiSchemas';
import { requireCuratorSession } from '@/lib/auth';
import { MediaStorageError, uploadMediaAsset } from '@/lib/mediaStorage';

export async function POST(request: Request) {
  const auth = await requireCuratorSession();
  if (!auth.authorized) {
    return auth.response;
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Invalid multipart form data.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const file = formData.get('file');
  if (!(file instanceof File) || file.size <= 0) {
    return NextResponse.json(
      { error: 'A non-empty file field is required.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const mimeType = file.type.toLowerCase();
  let mediaType: ExhibitMediaType;
  let maxBytes: number;

  if (ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    mediaType = 'image';
    maxBytes = MAX_IMAGE_BYTES;
  } else if (ALLOWED_VIDEO_MIME_TYPES.has(mimeType)) {
    mediaType = 'video';
    maxBytes = MAX_VIDEO_BYTES;
  } else {
    return NextResponse.json(
      {
        error:
          'Unsupported file type. Allowed formats: JPEG, PNG, WebP, MP4, WebM.',
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return NextResponse.json(
      {
        error: `File exceeds the ${maxMb} MB limit for ${mediaType} uploads.`,
      },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadMediaAsset({
      buffer,
      filename: file.name || 'exhibit-media',
      mimeType,
      mediaType,
    });

    return NextResponse.json(
      {
        url: uploaded.url,
        posterUrl: uploaded.posterUrl,
        publicId: uploaded.publicId,
        mediaType,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof MediaStorageError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: 'Failed to upload media asset.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
