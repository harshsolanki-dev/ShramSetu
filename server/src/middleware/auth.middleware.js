import { env } from '../config/env.js';
import Company from '../models/company.model.js';
import User from '../models/user.model.js';
import { AppError } from '../utils/errors.js';
import { getClearAuthCookieOptions, verifyAuthToken } from '../utils/jwt.js';

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[env.cookieName];

  if (!token) {
    return next(new AppError(401, 'Authentication required. Please log in.'));
  }

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch (err) {
    res.clearCookie(env.cookieName, getClearAuthCookieOptions());
    const message =
      err.name === 'TokenExpiredError'
        ? 'Your session has expired. Please log in again.'
        : 'Invalid authentication session. Please log in again.';
    return next(new AppError(401, message));
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    res.clearCookie(env.cookieName, getClearAuthCookieOptions());
    return next(new AppError(401, 'Account not found. Please log in again.'));
  }

  if (!user.isActive) {
    res.clearCookie(env.cookieName, getClearAuthCookieOptions());
    return next(
      new AppError(
        403,
        'Your account has been deactivated. Please contact your company admin.'
      )
    );
  }

  // Invalidate tokens issued before the most recent password reset.
  if (
    user.passwordChangedAt &&
    typeof payload.iat === 'number' &&
    payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000
  ) {
    res.clearCookie(env.cookieName, getClearAuthCookieOptions());
    return next(
      new AppError(
        401,
        'Your password was changed recently. Please log in again.'
      )
    );
  }

  const company = await Company.findById(user.companyId);
  if (!company) {
    res.clearCookie(env.cookieName, getClearAuthCookieOptions());
    return next(new AppError(401, 'Company workspace no longer exists.'));
  }

  if (company.status !== 'active') {
    res.clearCookie(env.cookieName, getClearAuthCookieOptions());
    return next(
      new AppError(403, 'Your company workspace is currently suspended.')
    );
  }

  // Always source companyId from the verified database user, never from req.body/query/params.
  req.user = user;
  req.company = company;
  req.companyId = user.companyId;
  return next();
}

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required. Please log in.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          `Access denied. This action requires role: ${allowedRoles.join(' or ')}.`
        )
      );
    }

    return next();
  };
}
