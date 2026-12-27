import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

const UNIT_TO_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

export function parseDurationToMs(duration) {
  if (typeof duration === 'number' && Number.isFinite(duration)) {
    return duration * 1000;
  }

  if (typeof duration === 'string') {
    const match = duration.trim().match(/^(\d+)([smhd])$/i);
    if (match) {
      const value = Number(match[1]);
      const unit = match[2].toLowerCase();
      return value * UNIT_TO_MS[unit];
    }
  }

  return 7 * 24 * 60 * 60 * 1000;
}

function getJwtSecret() {
  if (!env.jwtSecret || env.jwtSecret.length < 16) {
    throw new AppError(
      500,
      'Server auth is not configured. Set JWT_SECRET (at least 16 characters) in server/.env.'
    );
  }
  return env.jwtSecret;
}

export function signAuthToken(user) {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      sub: String(user._id),
      companyId: String(user.companyId),
      role: user.role,
    },
    secret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export function verifyAuthToken(token) {
  const secret = getJwtSecret();
  return jwt.verify(token, secret);
}

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: parseDurationToMs(env.jwtExpiresIn),
  };
}

export function getClearAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    path: '/',
  };
}
