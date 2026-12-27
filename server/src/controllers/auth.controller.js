import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import Company from '../models/company.model.js';
import User from '../models/user.model.js';
import { AppError } from '../utils/errors.js';
import {
  getAuthCookieOptions,
  getClearAuthCookieOptions,
  signAuthToken,
} from '../utils/jwt.js';

const BCRYPT_SALT_ROUNDS = 12;

function generateCompanyCode(companyName) {
  const prefix = companyName
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)
    .padEnd(3, 'X');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${suffix}`;
}

function isTransactionUnsupportedError(err) {
  const message = err?.message || '';
  return (
    err?.code === 20 ||
    message.includes('Transaction numbers are only allowed') ||
    message.includes('replica set')
  );
}

function serializeCompany(company) {
  return {
    id: company._id,
    name: company.name,
    code: company.code,
    email: company.email,
    phone: company.phone,
    status: company.status,
    settings: company.settings,
  };
}

function serializeUser(user) {
  return {
    id: user._id,
    companyId: user.companyId,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export async function register(req, res) {
  const { companyName, companyCode, name, email, phone, password } =
    req.validatedBody;

  const finalCompanyCode = companyCode || generateCompanyCode(companyName);

  const existingCompany = await Company.findOne({ code: finalCompanyCode });
  if (existingCompany) {
    throw new AppError(
      409,
      'A company with this code already exists. Public registration cannot join an existing company.'
    );
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  let company;
  let adminUser;
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const [createdCompany] = await Company.create(
        [
          {
            name: companyName,
            code: finalCompanyCode,
            email,
            phone: phone || '',
            status: 'active',
          },
        ],
        { session }
      );

      const [createdAdmin] = await User.create(
        [
          {
            companyId: createdCompany._id,
            name,
            email,
            phone: phone || '',
            passwordHash,
            // Hardcoded: public registration always creates a Company Admin of a new company.
            role: 'company_admin',
            isActive: true,
            lastLoginAt: new Date(),
          },
        ],
        { session }
      );

      company = createdCompany;
      adminUser = createdAdmin;
    });
  } catch (err) {
    if (!isTransactionUnsupportedError(err)) {
      throw err;
    }

    // Fallback for standalone local MongoDB without replica set support.
    company = await Company.create({
      name: companyName,
      code: finalCompanyCode,
      email,
      phone: phone || '',
      status: 'active',
    });

    try {
      adminUser = await User.create({
        companyId: company._id,
        name,
        email,
        phone: phone || '',
        passwordHash,
        role: 'company_admin',
        isActive: true,
        lastLoginAt: new Date(),
      });
    } catch (userErr) {
      await Company.deleteOne({ _id: company._id });
      throw userErr;
    }
  } finally {
    await session.endSession();
  }

  const token = signAuthToken(adminUser);
  res.cookie(env.cookieName, token, getAuthCookieOptions());

  return res.status(201).json({
    message: 'Company and admin account created successfully.',
    user: serializeUser(adminUser),
    company: serializeCompany(company),
  });
}

export async function login(req, res) {
  const { email, password, companyCode } = req.validatedBody;

  let candidates = [];

  if (companyCode) {
    const company = await Company.findOne({ code: companyCode });
    if (!company) {
      throw new AppError(401, 'Invalid email, password, or company code.');
    }

    const user = await User.findOne({
      companyId: company._id,
      email,
    }).select('+passwordHash');

    if (user) {
      candidates = [user];
    }
  } else {
    candidates = await User.find({ email }).select('+passwordHash').limit(2);

    if (candidates.length > 1) {
      throw new AppError(
        409,
        'Multiple companies use this email address. Please enter your Company Code to sign in.'
      );
    }
  }

  const user = candidates[0];
  if (!user) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError(401, 'Invalid email or password.');
  }

  if (!user.isActive) {
    throw new AppError(
      403,
      'Your account has been deactivated. Please contact your company admin.'
    );
  }

  const company = await Company.findById(user.companyId);
  if (!company || company.status !== 'active') {
    throw new AppError(
      403,
      'Your company workspace is suspended or unavailable.'
    );
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken(user);
  res.cookie(env.cookieName, token, getAuthCookieOptions());

  return res.json({
    message: 'Logged in successfully.',
    user: serializeUser(user),
    company: serializeCompany(company),
  });
}

export function logout(_req, res) {
  res.clearCookie(env.cookieName, getClearAuthCookieOptions());
  return res.json({ message: 'Logged out successfully.' });
}

export async function getMe(req, res) {
  return res.json({
    user: serializeUser(req.user),
    company: serializeCompany(req.company),
  });
}
