import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

let configured = false;

export function isCloudinaryConfigured() {
  return Boolean(
    env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret
  );
}

function ensureCloudinaryConfigured() {
  if (!isCloudinaryConfigured()) {
    throw new AppError(
      503,
      'Cloudinary image storage is not configured on the server. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to server/.env and restart.'
    );
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: env.cloudinaryCloudName,
      api_key: env.cloudinaryApiKey,
      api_secret: env.cloudinaryApiSecret,
      secure: true,
    });
    configured = true;
  }
}

/**
 * Uploads an image buffer privately (type: 'authenticated') to Cloudinary.
 * Returns only the reference metadata to store in MongoDB (never a public URL).
 */
export async function uploadPrivateProblemImage({
  buffer,
  companyId,
  reportId,
  folderSuffix = 'report',
  uploadedBy,
}) {
  ensureCloudinaryConfigured();

  const folder = `shramsetu/${String(companyId)}/problems/${String(reportId)}/${folderSuffix}`;

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        type: 'authenticated',
        overwrite: false,
        unique_filename: true,
      },
      (error, res) => {
        if (error) return reject(error);
        return resolve(res);
      }
    );
    stream.end(buffer);
  });

  return {
    publicId: result.public_id,
    format: result.format || 'jpg',
    bytes: result.bytes || buffer.length,
    width: result.width || 0,
    height: result.height || 0,
    uploadedAt: new Date(),
    uploadedBy,
  };
}

/**
 * Generates a short-lived signed expiring URL for a private Cloudinary image.
 */
export function getSignedProblemImageUrl(publicId, format = 'jpg') {
  if (!publicId || !isCloudinaryConfigured()) return null;
  ensureCloudinaryConfigured();

  const expiresAt =
    Math.floor(Date.now() / 1000) + Math.max(60, env.cloudinaryUrlTtlSeconds);

  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: 'image',
    type: 'authenticated',
    expires_at: expiresAt,
  });
}

export function attachSignedUrls(photoRefs = []) {
  return (photoRefs || []).map((p) => ({
    publicId: p.publicId,
    format: p.format,
    bytes: p.bytes,
    width: p.width,
    height: p.height,
    uploadedAt: p.uploadedAt,
    signedUrl: getSignedProblemImageUrl(p.publicId, p.format),
  }));
}
