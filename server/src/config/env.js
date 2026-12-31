import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (value) =>
  value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const nodeEnv = process.env.NODE_ENV || 'development';

export const env = {
  nodeEnv,
  port: Number(process.env.PORT) || 5000,
  clientUrls: parseOrigins(process.env.CLIENT_URL || 'http://localhost:5173'),
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'shramsetu_token',
  cookieSecure:
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : nodeEnv === 'production',
  loginRateLimitWindowMs:
    Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  loginRateLimitMax: Number(process.env.LOGIN_RATE_LIMIT_MAX) || 10,

  // Attendance (Module 5)
  qrSecret: process.env.QR_SECRET || '',
  qrTtlSeconds: Number(process.env.QR_TTL_SECONDS) || 60,
  attendanceTimezone: process.env.ATTENDANCE_TIMEZONE || 'Asia/Kolkata',
  maxGpsAccuracyMeters: Number(process.env.MAX_GPS_ACCURACY_METERS) || 100,
  shiftStartTime: process.env.SHIFT_START_TIME || '09:00',
  lateGraceMinutes: Number(process.env.LATE_GRACE_MINUTES ?? 15),
  halfDayHours: Number(process.env.HALF_DAY_HOURS) || 4,
  fullDayHours: Number(process.env.FULL_DAY_HOURS) || 8,

  // AI Assistant - Gemini API (Module 11, server-side only)
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  geminiVisionModel: (
    process.env.GEMINI_VISION_MODEL ||
    process.env.GEMINI_MODEL ||
    'gemini-3.5-flash-lite'
  ).trim(),
  aiRateLimitWindowMs: Number(process.env.AI_RATE_LIMIT_WINDOW_MS) || 60 * 1000,
  aiRateLimitMax: Number(process.env.AI_RATE_LIMIT_MAX) || 15,

  // Cloudinary Private Image Storage (Problem Reporting)
  cloudinaryCloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
  cloudinaryApiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
  cloudinaryApiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  cloudinaryUrlTtlSeconds: Number(process.env.CLOUDINARY_URL_TTL_SECONDS) || 900,
};
