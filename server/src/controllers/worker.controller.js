import crypto from 'crypto';
import mongoose from 'mongoose';
import Site from '../models/site.model.js';
import User from '../models/user.model.js';
import Worker, {
  WORKER_STATUSES,
  WORKER_TYPES,
} from '../models/worker.model.js';
import { AppError } from '../utils/errors.js';

function generateWorkerCode() {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `WRK-${suffix}`;
}

function assertValidObjectId(id, label = 'worker ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

async function validateSiteInCompany(companyId, siteId) {
  assertValidObjectId(siteId, 'assigned site ID');
  const site = await Site.findOne({
    _id: siteId,
    companyId,
    isArchived: false,
  });
  if (!site) {
    throw new AppError(
      400,
      'Assigned site must be an active (non-archived) site from your company.'
    );
  }
  return site;
}

async function validateLinkableWorkerUser(companyId, userId, currentWorkerId = null) {
  if (!userId) return null;
  assertValidObjectId(userId, 'linked login user ID');

  const user = await User.findOne({
    _id: userId,
    companyId,
    role: 'worker',
  });
  if (!user) {
    throw new AppError(
      400,
      'Linked login must be a Worker account from your company.'
    );
  }

  const existingFilter = { userId: user._id };
  if (currentWorkerId) {
    existingFilter._id = { $ne: currentWorkerId };
  }
  const existingLink = await Worker.findOne(existingFilter).select('_id name workerCode');
  if (existingLink) {
    throw new AppError(
      409,
      `This login account is already linked to worker ${existingLink.name} (${existingLink.workerCode}).`
    );
  }

  return user;
}

function serializeWorker(worker, { includeWage = false } = {}) {
  const siteObj =
    worker.assignedSiteId &&
    typeof worker.assignedSiteId === 'object' &&
    worker.assignedSiteId._id
      ? worker.assignedSiteId
      : null;

  const projectObj =
    siteObj?.projectId &&
    typeof siteObj.projectId === 'object' &&
    siteObj.projectId._id
      ? siteObj.projectId
      : null;

  const userObj =
    worker.userId && typeof worker.userId === 'object' && worker.userId._id
      ? worker.userId
      : null;

  const base = {
    id: worker._id,
    companyId: worker.companyId,
    workerCode: worker.workerCode,
    name: worker.name,
    phone: worker.phone,
    address: worker.address,
    designation: worker.designation,
    joiningDate: worker.joiningDate,
    workerType: worker.workerType,
    status: worker.status,
    deactivatedAt: worker.deactivatedAt,
    assignedSiteId: siteObj ? siteObj._id : worker.assignedSiteId,
    assignedSite: siteObj
      ? {
          id: siteObj._id,
          name: siteObj.name,
          code: siteObj.code,
          address: siteObj.address,
          isArchived: siteObj.isArchived,
        }
      : null,
    // Project always comes from the assigned site (never includes budget).
    project: projectObj
      ? {
          id: projectObj._id,
          name: projectObj.name,
          code: projectObj.code,
          clientName: projectObj.clientName,
          status: projectObj.status,
        }
      : null,
    userId: userObj ? userObj._id : worker.userId || null,
    linkedUser: userObj
      ? {
          id: userObj._id,
          name: userObj.name,
          email: userObj.email,
          isActive: userObj.isActive,
        }
      : null,
    createdAt: worker.createdAt,
    updatedAt: worker.updatedAt,
  };

  if (includeWage) {
    base.wageAmount = worker.wageAmount;
    const history = Array.isArray(worker.wageHistory) ? [...worker.wageHistory] : [];
    history.sort(
      (a, b) => new Date(b.effectiveFrom) - new Date(a.effectiveFrom)
    );
    base.wageHistory = history.map((entry) => ({
      id: entry._id,
      workerType: entry.workerType,
      amount: entry.amount,
      effectiveFrom: entry.effectiveFrom,
      notes: entry.notes,
      updatedBy:
        entry.updatedBy &&
        typeof entry.updatedBy === 'object' &&
        entry.updatedBy._id
          ? {
              id: entry.updatedBy._id,
              name: entry.updatedBy.name,
            }
          : null,
      createdAt: entry.createdAt,
    }));
  }

  return base;
}

const workerPopulate = [
  {
    path: 'assignedSiteId',
    select: 'name code address projectId isArchived',
    populate: {
      path: 'projectId',
      select: 'name code clientName status',
    },
  },
  {
    path: 'userId',
    select: 'name email isActive',
  },
  {
    path: 'wageHistory.updatedBy',
    select: 'name',
  },
];

async function getManagerAssignedSiteIds(companyId, managerId) {
  return Site.distinct('_id', {
    companyId,
    assignedManagerId: managerId,
    isArchived: false,
  });
}

export async function listAvailableLogins(req, res) {
  const { workerId } = req.query;
  if (workerId) {
    assertValidObjectId(String(workerId), 'worker ID');
  }

  const linkedFilter = { companyId: req.companyId, userId: { $ne: null } };
  if (workerId) {
    linkedFilter._id = { $ne: workerId };
  }

  const takenUserIds = await Worker.distinct('userId', linkedFilter);

  const users = await User.find({
    companyId: req.companyId,
    role: 'worker',
    _id: { $nin: takenUserIds },
  })
    .select('name email phone isActive')
    .sort({ name: 1 });

  return res.json({
    count: users.length,
    users: users.map((u) => ({
      id: u._id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      isActive: u.isActive,
    })),
  });
}

export async function listWorkers(req, res) {
  const isAdmin = req.user.role === 'company_admin';
  const filter = { companyId: req.companyId };

  if (!isAdmin) {
    // Site Manager: strictly assigned non-archived sites only.
    const assignedSiteIds = await getManagerAssignedSiteIds(
      req.companyId,
      req.user._id
    );
    if (req.query.siteId) {
      const requestedSiteId = String(req.query.siteId);
      assertValidObjectId(requestedSiteId, 'site ID');
      const allowed = assignedSiteIds.some(
        (sid) => String(sid) === requestedSiteId
      );
      if (!allowed) {
        throw new AppError(
          403,
          'Access denied. You are not assigned to this site.'
        );
      }
      filter.assignedSiteId = requestedSiteId;
    } else {
      filter.assignedSiteId = { $in: assignedSiteIds };
    }
  } else if (req.query.siteId) {
    assertValidObjectId(String(req.query.siteId), 'site ID');
    filter.assignedSiteId = req.query.siteId;
  }

  if (req.query.workerType) {
    const wt = String(req.query.workerType);
    if (!WORKER_TYPES.includes(wt)) {
      throw new AppError(400, 'Invalid workerType filter (monthly or daily).');
    }
    filter.workerType = wt;
  }

  if (req.query.status) {
    const st = String(req.query.status);
    if (!WORKER_STATUSES.includes(st)) {
      throw new AppError(400, 'Invalid status filter (active or inactive).');
    }
    filter.status = st;
  }

  if (req.query.search) {
    const raw = String(req.query.search).trim();
    if (raw) {
      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { name: regex },
        { workerCode: regex },
        { phone: regex },
        { designation: regex },
      ];
    }
  }

  const query = Worker.find(filter).sort({ createdAt: -1 });
  if (!isAdmin) {
    // Defense in depth: never load wage fields for Site Managers.
    query.select('-wageAmount -wageHistory');
  }
  const populateConfig = isAdmin
    ? workerPopulate
    : workerPopulate.filter((p) => p.path !== 'wageHistory.updatedBy');

  const workers = await query.populate(populateConfig);

  return res.json({
    count: workers.length,
    workers: workers.map((w) => serializeWorker(w, { includeWage: isAdmin })),
  });
}

export async function listMySiteWorkers(req, res) {
  const assignedSiteIds = await getManagerAssignedSiteIds(
    req.companyId,
    req.user._id
  );

  const filter = {
    companyId: req.companyId,
    assignedSiteId: { $in: assignedSiteIds },
  };

  if (req.query.status && WORKER_STATUSES.includes(String(req.query.status))) {
    filter.status = String(req.query.status);
  }
  if (
    req.query.workerType &&
    WORKER_TYPES.includes(String(req.query.workerType))
  ) {
    filter.workerType = String(req.query.workerType);
  }
  if (req.query.siteId) {
    const requestedSiteId = String(req.query.siteId);
    assertValidObjectId(requestedSiteId, 'site ID');
    const allowed = assignedSiteIds.some(
      (sid) => String(sid) === requestedSiteId
    );
    if (!allowed) {
      throw new AppError(
        403,
        'Access denied. You are not assigned to this site.'
      );
    }
    filter.assignedSiteId = requestedSiteId;
  }
  if (req.query.search) {
    const raw = String(req.query.search).trim();
    if (raw) {
      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { name: regex },
        { workerCode: regex },
        { phone: regex },
        { designation: regex },
      ];
    }
  }

  const workers = await Worker.find(filter)
    .select('-wageAmount -wageHistory')
    .populate(workerPopulate.filter((p) => p.path !== 'wageHistory.updatedBy'))
    .sort({ createdAt: -1 });

  return res.json({
    count: workers.length,
    workers: workers.map((w) => serializeWorker(w, { includeWage: false })),
  });
}

export async function getMyWorkerProfile(req, res) {
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).populate(workerPopulate);

  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your login account yet. Please contact your company admin.'
    );
  }

  return res.json({
    worker: serializeWorker(worker, { includeWage: true }),
  });
}

export async function getWorkerById(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const role = req.user.role;
  const isAdmin = role === 'company_admin';
  const isManager = role === 'site_manager';

  // Scoped strictly by companyId so cross-company IDs always return 404.
  const query = Worker.findOne({ _id: id, companyId: req.companyId });
  if (isManager) {
    query.select('-wageAmount -wageHistory');
  }
  const populateConfig = isManager
    ? workerPopulate.filter((p) => p.path !== 'wageHistory.updatedBy')
    : workerPopulate;

  const worker = await query.populate(populateConfig);
  if (!worker) {
    throw new AppError(404, 'Worker not found.');
  }

  if (role === 'worker') {
    const linkedUserId = worker.userId?._id || worker.userId;
    if (!linkedUserId || String(linkedUserId) !== String(req.user._id)) {
      throw new AppError(
        403,
        'Access denied. Workers can only view their own profile.'
      );
    }
    return res.json({ worker: serializeWorker(worker, { includeWage: true }) });
  }

  if (isManager) {
    const assignedSiteIds = await getManagerAssignedSiteIds(
      req.companyId,
      req.user._id
    );
    const workerSiteId = String(worker.assignedSiteId?._id || worker.assignedSiteId);
    const isAllowed = assignedSiteIds.some((sid) => String(sid) === workerSiteId);
    if (!isAllowed) {
      throw new AppError(
        403,
        "Access denied. You are not assigned to this worker's site."
      );
    }
    return res.json({
      worker: serializeWorker(worker, { includeWage: false }),
    });
  }

  return res.json({ worker: serializeWorker(worker, { includeWage: isAdmin }) });
}

export async function createWorker(req, res) {
  const {
    workerCode,
    name,
    phone,
    address,
    designation,
    joiningDate,
    workerType,
    wageAmount,
    wageEffectiveDate,
    wageNotes,
    assignedSiteId,
    userId,
  } = req.validatedBody;

  const site = await validateSiteInCompany(req.companyId, assignedSiteId);
  const linkedUser = await validateLinkableWorkerUser(
    req.companyId,
    userId || null
  );

  const finalCode = workerCode || generateWorkerCode();
  const joinDateObj = new Date(joiningDate);
  const effectiveDateObj = wageEffectiveDate
    ? new Date(wageEffectiveDate)
    : joinDateObj;

  const worker = await Worker.create({
    companyId: req.companyId,
    workerCode: finalCode,
    name,
    phone,
    address: address || '',
    designation,
    joiningDate: joinDateObj,
    workerType,
    wageAmount,
    wageHistory: [
      {
        workerType,
        amount: wageAmount,
        effectiveFrom: effectiveDateObj,
        notes: wageNotes || 'Initial wage rate',
        updatedBy: req.user._id,
      },
    ],
    assignedSiteId: site._id,
    userId: linkedUser ? linkedUser._id : null,
    status: 'active',
    createdBy: req.user._id,
  });

  if (linkedUser) {
    await User.updateOne(
      { _id: linkedUser._id, companyId: req.companyId },
      { $set: { workerId: worker._id } }
    );
  }

  await worker.populate(workerPopulate);

  return res.status(201).json({
    message: 'Worker profile created successfully.',
    worker: serializeWorker(worker, { includeWage: true }),
  });
}

export async function updateWorker(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const worker = await Worker.findOne({ _id: id, companyId: req.companyId });
  if (!worker) {
    throw new AppError(404, 'Worker not found.');
  }

  const updates = req.validatedBody;
  const previousUserId = worker.userId ? String(worker.userId) : null;

  if (updates.assignedSiteId !== undefined) {
    const site = await validateSiteInCompany(
      req.companyId,
      updates.assignedSiteId
    );
    worker.assignedSiteId = site._id;
  }

  if (updates.userId !== undefined) {
    const nextUserId = updates.userId || null;
    const linkedUser = await validateLinkableWorkerUser(
      req.companyId,
      nextUserId,
      worker._id
    );
    worker.userId = linkedUser ? linkedUser._id : null;
  }

  if (updates.workerCode !== undefined) worker.workerCode = updates.workerCode;
  if (updates.name !== undefined) worker.name = updates.name;
  if (updates.phone !== undefined) worker.phone = updates.phone;
  if (updates.address !== undefined) worker.address = updates.address;
  if (updates.designation !== undefined) worker.designation = updates.designation;
  if (updates.joiningDate !== undefined) {
    worker.joiningDate = new Date(updates.joiningDate);
  }

  const nextType = updates.workerType ?? worker.workerType;
  const nextWage = updates.wageAmount ?? worker.wageAmount;
  const wageChanged =
    nextType !== worker.workerType || nextWage !== worker.wageAmount;

  if (wageChanged) {
    const effectiveFrom = updates.wageEffectiveDate
      ? new Date(updates.wageEffectiveDate)
      : new Date();
    worker.workerType = nextType;
    worker.wageAmount = nextWage;
    worker.wageHistory.push({
      workerType: nextType,
      amount: nextWage,
      effectiveFrom,
      notes: updates.wageNotes || 'Wage rate updated',
      updatedBy: req.user._id,
    });
  }

  await worker.save();

  // Keep User.workerId strictly in sync when linking/unlinking.
  const nextUserIdStr = worker.userId ? String(worker.userId) : null;
  if (previousUserId !== nextUserIdStr) {
    if (previousUserId) {
      await User.updateOne(
        { _id: previousUserId, companyId: req.companyId },
        { $set: { workerId: null } }
      );
    }
    if (nextUserIdStr) {
      await User.updateOne(
        { _id: nextUserIdStr, companyId: req.companyId },
        { $set: { workerId: worker._id } }
      );
    }
  }

  await worker.populate(workerPopulate);

  return res.json({
    message: wageChanged
      ? 'Worker updated and new wage rate saved to history.'
      : 'Worker updated successfully.',
    worker: serializeWorker(worker, { includeWage: true }),
  });
}

export async function updateWorkerStatus(req, res) {
  const { id } = req.params;
  const { status } = req.validatedBody;
  assertValidObjectId(id);

  const worker = await Worker.findOne({ _id: id, companyId: req.companyId });
  if (!worker) {
    throw new AppError(404, 'Worker not found.');
  }

  worker.status = status;
  worker.deactivatedAt = status === 'inactive' ? new Date() : null;
  worker.deactivatedBy = status === 'inactive' ? req.user._id : null;
  await worker.save();

  await worker.populate(workerPopulate);

  return res.json({
    message:
      status === 'active'
        ? `${worker.name} has been reactivated.`
        : `${worker.name} has been deactivated.`,
    worker: serializeWorker(worker, { includeWage: true }),
  });
}
