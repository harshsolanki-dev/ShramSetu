import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { disconnectUserSockets } from '../config/socket.js';
import User, { USER_ROLES } from '../models/user.model.js';
import { AppError } from '../utils/errors.js';

const BCRYPT_SALT_ROUNDS = 12;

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
    updatedAt: user.updatedAt,
  };
}

function assertValidObjectId(id, label = 'user ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

export async function listUsers(req, res) {
  // Always scoped strictly to the logged-in admin's company.
  const filter = { companyId: req.companyId };

  if (req.query.role) {
    const role = String(req.query.role);
    if (!USER_ROLES.includes(role)) {
      throw new AppError(400, 'Invalid role filter.');
    }
    filter.role = role;
  }

  if (req.query.isActive !== undefined && req.query.isActive !== '') {
    if (req.query.isActive === 'true') filter.isActive = true;
    else if (req.query.isActive === 'false') filter.isActive = false;
    else throw new AppError(400, 'isActive filter must be true or false.');
  }

  if (req.query.search) {
    const raw = String(req.query.search).trim();
    if (raw) {
      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }
  }

  const users = await User.find(filter).sort({ createdAt: -1 });

  return res.json({
    count: users.length,
    users: users.map(serializeUser),
  });
}

export async function getUserById(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  // Scoped by companyId so admins cannot discover users from other companies.
  const user = await User.findOne({ _id: id, companyId: req.companyId });
  if (!user) {
    throw new AppError(404, 'User not found in your company.');
  }

  return res.json({ user: serializeUser(user) });
}

export async function createUser(req, res) {
  const { name, email, phone, password, role } = req.validatedBody;

  const existing = await User.findOne({
    companyId: req.companyId,
    email,
  });
  if (existing) {
    throw new AppError(
      409,
      'A user with this email already exists in your company.'
    );
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  const user = await User.create({
    companyId: req.companyId,
    name,
    email,
    phone: phone || '',
    passwordHash,
    role,
    isActive: true,
  });

  return res.status(201).json({
    message: `${role === 'site_manager' ? 'Site Manager' : 'Worker'} account created successfully.`,
    user: serializeUser(user),
  });
}

export async function resetUserPassword(req, res) {
  const { id } = req.params;
  const { newPassword } = req.validatedBody;
  assertValidObjectId(id);

  const user = await User.findOne({ _id: id, companyId: req.companyId }).select(
    '+passwordHash'
  );
  if (!user) {
    throw new AppError(404, 'User not found in your company.');
  }

  if (String(user._id) === String(req.user._id)) {
    throw new AppError(
      400,
      'Use a profile password change flow to update your own admin password.'
    );
  }

  if (user.role === 'company_admin') {
    throw new AppError(
      403,
      'You can only reset passwords for Site Manager or Worker accounts.'
    );
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  user.passwordChangedAt = new Date();
  await user.save();

  return res.json({
    message: `Password reset successfully for ${user.name}. Existing sessions have been signed out.`,
    user: serializeUser(user),
  });
}

export async function updateUserStatus(req, res) {
  const { id } = req.params;
  const { isActive } = req.validatedBody;
  assertValidObjectId(id);

  const user = await User.findOne({ _id: id, companyId: req.companyId });
  if (!user) {
    throw new AppError(404, 'User not found in your company.');
  }

  if (String(user._id) === String(req.user._id)) {
    throw new AppError(400, 'You cannot deactivate your own admin account.');
  }

  if (user.role === 'company_admin') {
    throw new AppError(
      403,
      'You can only change status for Site Manager or Worker accounts.'
    );
  }

  user.isActive = isActive;
  await user.save();

  if (!isActive) {
    disconnectUserSockets(user._id);
  }

  return res.json({
    message: isActive
      ? `${user.name} has been reactivated.`
      : `${user.name} has been deactivated and can no longer sign in.`,
    user: serializeUser(user),
  });
}
