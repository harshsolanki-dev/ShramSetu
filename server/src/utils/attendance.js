import crypto from 'crypto';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

const EARTH_RADIUS_METERS = 6371000;

function getQrSigningSecret() {
  const secret = env.qrSecret || env.jwtSecret;
  if (!secret || secret.length < 16) {
    throw new AppError(
      500,
      'QR signing secret is not configured. Set QR_SECRET in server/.env.'
    );
  }
  return secret;
}

export function signSiteQrToken({ siteId, companyId, ttlSeconds = env.qrTtlSeconds }) {
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + ttlSeconds;

  const payload = {
    typ: 'shramsetu_site_qr',
    sid: String(siteId),
    cid: String(companyId),
    iat: nowSec,
    exp: expSec,
    n: crypto.randomBytes(6).toString('hex'),
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getQrSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  return {
    token: `${payloadB64}.${signature}`,
    issuedAt: new Date(nowSec * 1000).toISOString(),
    expiresAt: new Date(expSec * 1000).toISOString(),
    ttlSeconds,
  };
}

export function verifySiteQrToken(token) {
  if (!token || typeof token !== 'string') {
    throw new AppError(400, 'QR code data is required.');
  }

  const parts = token.trim().split('.');
  if (parts.length !== 2) {
    throw new AppError(400, 'Invalid QR code format. Please scan a valid ShramSetu site QR.');
  }

  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getQrSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    throw new AppError(400, 'Invalid or tampered QR code. Please scan the official site QR.');
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw new AppError(400, 'Could not read QR code payload.');
  }

  if (payload?.typ !== 'shramsetu_site_qr' || !payload.sid || !payload.cid) {
    throw new AppError(400, 'This QR code is not a valid ShramSetu site QR.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || nowSec > payload.exp) {
    throw new AppError(
      400,
      'This QR code has expired. Please scan the latest QR displayed at the site.'
    );
  }

  return payload;
}

export function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 10) / 10;
}

export function getLocalDateString(date = new Date(), timeZone = env.attendanceTimezone) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date); // YYYY-MM-DD
}

export function getLocalTimeString(date = new Date(), timeZone = env.attendanceTimezone) {
  if (!date) return null;
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(date); // HH:mm
}

export function getLocalMinutesOfDay(date = new Date(), timeZone = env.attendanceTimezone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return (hour === 24 ? 0 : hour) * 60 + minute;
}

export function parseTimeToMinutes(hhmm) {
  const match = String(hhmm || '').trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

// Converts YYYY-MM-DD + HH:mm in Asia/Kolkata (+05:30) to a UTC Date.
export function buildKolkataDate(dateStr, hhmm) {
  const match = String(hhmm || '').trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  const iso = `${dateStr}T${match[1]}:${match[2]}:00+05:30`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getAttendancePolicy(company) {
  const settings = company?.settings || {};
  return {
    timezone: env.attendanceTimezone || 'Asia/Kolkata',
    shiftStartTime: settings.shiftStartTime || env.shiftStartTime || '09:00',
    lateGraceMinutes:
      settings.lateGraceMinutes !== undefined
        ? Number(settings.lateGraceMinutes)
        : env.lateGraceMinutes,
    halfDayHours:
      settings.halfDayHours !== undefined
        ? Number(settings.halfDayHours)
        : env.halfDayHours,
    fullDayHours:
      settings.defaultShiftHours !== undefined
        ? Number(settings.defaultShiftHours)
        : env.fullDayHours,
    qrTtlSeconds: env.qrTtlSeconds,
    maxGpsAccuracyMeters: env.maxGpsAccuracyMeters,
  };
}

export function computeLateInfo(checkInDate, policy) {
  if (!checkInDate) return { isLate: false, lateMinutes: 0 };
  const shiftStartMin = parseTimeToMinutes(policy.shiftStartTime) ?? 9 * 60;
  const checkInMin = getLocalMinutesOfDay(checkInDate, policy.timezone);
  const diff = checkInMin - shiftStartMin;
  const grace = Number(policy.lateGraceMinutes) || 0;

  if (diff > grace) {
    return { isLate: true, lateMinutes: diff };
  }
  return { isLate: false, lateMinutes: 0 };
}

export function computeWorkMetrics(checkInDate, checkOutDate, policy) {
  if (!checkInDate || !checkOutDate) {
    return { hoursWorked: 0, overtimeHours: 0, suggestedStatus: 'present' };
  }

  const diffMs = checkOutDate.getTime() - checkInDate.getTime();
  if (diffMs <= 0) {
    return { hoursWorked: 0, overtimeHours: 0, suggestedStatus: 'absent' };
  }

  const hoursWorked = Math.round((diffMs / 3600000) * 100) / 100;
  const fullDay = Number(policy.fullDayHours) || 8;
  const halfDay = Number(policy.halfDayHours) || 4;
  const overtimeHours =
    hoursWorked > fullDay ? Math.round((hoursWorked - fullDay) * 100) / 100 : 0;

  let suggestedStatus = 'absent';
  if (hoursWorked >= fullDay) suggestedStatus = 'present';
  else if (hoursWorked >= halfDay) suggestedStatus = 'half_day';

  return { hoursWorked, overtimeHours, suggestedStatus };
}
