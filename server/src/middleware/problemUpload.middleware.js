import multer from 'multer';
import { AppError } from '../utils/errors.js';

export const MAX_PROBLEM_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB per image

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Inspects actual binary magic bytes to prevent spoofed file extensions.
 * Returns { format, mime } or null if not a valid JPEG, PNG, or WEBP image.
 */
export function detectImageTypeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { format: 'jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { format: 'png', mime: 'image/png' };
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { format: 'webp', mime: 'image/webp' };
  }

  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: MAX_PROBLEM_PHOTOS,
    fileSize: MAX_PHOTO_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(
        new AppError(
          400,
          'Only JPG, PNG, and WEBP image files are allowed.'
        )
      );
    }
    return cb(null, true);
  },
});

export function handleProblemPhotoUpload(fieldName = 'photos') {
  return (req, res, next) => {
    upload.array(fieldName, MAX_PROBLEM_PHOTOS)(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return next(
              new AppError(400, 'Each photo must be 5 MB or smaller.')
            );
          }
          if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
            return next(
              new AppError(
                400,
                `You can upload at most ${MAX_PROBLEM_PHOTOS} photos at a time.`
              )
            );
          }
          return next(new AppError(400, err.message));
        }
        return next(err);
      }

      // Real file-type check via binary magic bytes on every uploaded buffer
      const files = req.files || [];
      for (const file of files) {
        const detected = detectImageTypeFromBuffer(file.buffer);
        if (!detected) {
          return next(
            new AppError(
              400,
              `File "${file.originalname}" is not a valid JPG, PNG, or WEBP image (file content signature check failed).`
            )
          );
        }
        file.detectedFormat = detected.format;
        file.detectedMime = detected.mime;
      }

      return next();
    });
  };
}
