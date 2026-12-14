import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';

import type { ExhibitMediaType } from '@/data/rooms.config';

export class MediaStorageError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'MediaStorageError';
    this.statusCode = statusCode;
  }
}

export interface UploadMediaInput {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  mediaType: ExhibitMediaType;
}

export interface UploadMediaResult {
  url: string;
  posterUrl: string | null;
  publicId: string;
}

function getCloudinaryCredentials() {
  return {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? '',
    apiKey: process.env.CLOUDINARY_API_KEY?.trim() ?? '',
    apiSecret: process.env.CLOUDINARY_API_SECRET?.trim() ?? '',
  };
}

export function isCloudinaryConfigured(): boolean {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return Boolean(cloudName && apiKey && apiSecret);
}

function configureCloudinary(): void {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

function uploadBufferToCloudinary(
  buffer: Buffer,
  mediaType: ExhibitMediaType
): Promise<UploadApiResponse> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'our-story/exhibits',
        resource_type: mediaType === 'video' ? 'video' : 'image',
        unique_filename: true,
        overwrite: false,
      },
      (error, result) => {
        if (error || !result) {
          reject(new MediaStorageError('Failed to upload media asset.', 502));
          return;
        }
        resolve(result);
      }
    );

    stream.on('error', () => {
      reject(new MediaStorageError('Failed to upload media asset.', 502));
    });

    stream.end(buffer);
  });
}

export async function uploadMediaAsset({
  buffer,
  filename,
  mimeType,
  mediaType,
}: UploadMediaInput): Promise<UploadMediaResult> {
  if (!isCloudinaryConfigured()) {
    const message =
      process.env.NODE_ENV !== 'production'
        ? 'Cloudinary storage is not configured in .env.local'
        : 'Media storage is not configured.';
    throw new MediaStorageError(message, 503);
  }

  if (buffer.length === 0 || !filename.trim() || !mimeType.trim()) {
    throw new MediaStorageError('Invalid media payload.', 400);
  }

  configureCloudinary();

  const uploadResult = await uploadBufferToCloudinary(buffer, mediaType);
  const publicId = uploadResult.public_id;

  if (mediaType === 'video') {
    const url = cloudinary.url(publicId, {
      resource_type: 'video',
      secure: true,
      version: uploadResult.version,
      raw_transformation: 'f_mp4,q_auto,vc_auto',
    });

    const posterUrl = cloudinary.url(publicId, {
      resource_type: 'video',
      format: 'jpg',
      secure: true,
      version: uploadResult.version,
      raw_transformation: 'so_0,f_jpg,q_auto,w_1280,c_limit',
    });

    return { url, posterUrl, publicId };
  }

  const url = cloudinary.url(publicId, {
    resource_type: 'image',
    secure: true,
    version: uploadResult.version,
    raw_transformation: 'f_auto,q_auto,w_1920,c_limit',
  });

  return {
    url,
    posterUrl: null,
    publicId,
  };
}

export async function deleteMediaAsset(
  publicId: string | null | undefined,
  mediaType: ExhibitMediaType
): Promise<void> {
  const trimmedPublicId = publicId?.trim();
  if (!trimmedPublicId || !isCloudinaryConfigured()) {
    return;
  }

  configureCloudinary();

  try {
    await cloudinary.uploader.destroy(trimmedPublicId, {
      resource_type: mediaType === 'video' ? 'video' : 'image',
      invalidate: true,
    });
  } catch {
    // Ignore remote cleanup failures so database deletion remains clean.
  }
}
