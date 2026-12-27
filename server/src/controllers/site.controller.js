import crypto from 'crypto';
import mongoose from 'mongoose';
import Project from '../models/project.model.js';
import Site from '../models/site.model.js';
import User from '../models/user.model.js';
import { AppError } from '../utils/errors.js';

function generateSiteCode(name) {
  const prefix = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)
    .padEnd(3, 'X');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `S-${prefix}-${suffix}`;
}

function assertValidObjectId(id, label = 'site ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

async function validateActiveSiteManager(companyId, managerId) {
  assertValidObjectId(managerId, 'assigned manager ID');

  const manager = await User.findOne({
    _id: managerId,
    companyId,
    role: 'site_manager',
    isActive: true,
  });

  if (!manager) {
    throw new AppError(
      400,
      'Assigned manager must be an active Site Manager from your company.'
    );
  }

  return manager;
}

async function validateProjectInCompany(companyId, projectId) {
  assertValidObjectId(projectId, 'project ID');

  const project = await Project.findOne({
    _id: projectId,
    companyId,
    isArchived: false,
  });

  if (!project) {
    throw new AppError(404, 'Active project not found in your company.');
  }

  return project;
}

function serializeSite(site) {
  const project =
    site.projectId && typeof site.projectId === 'object' && site.projectId._id
      ? {
          id: site.projectId._id,
          name: site.projectId.name,
          code: site.projectId.code,
          clientName: site.projectId.clientName,
          status: site.projectId.status,
          startDate: site.projectId.startDate,
          endDate: site.projectId.endDate,
          isArchived: site.projectId.isArchived,
        }
      : null;

  const manager =
    site.assignedManagerId &&
    typeof site.assignedManagerId === 'object' &&
    site.assignedManagerId._id
      ? {
          id: site.assignedManagerId._id,
          name: site.assignedManagerId.name,
          email: site.assignedManagerId.email,
          phone: site.assignedManagerId.phone,
          isActive: site.assignedManagerId.isActive,
        }
      : null;

  return {
    id: site._id,
    companyId: site.companyId,
    projectId: project ? project.id : site.projectId,
    project,
    name: site.name,
    code: site.code,
    address: site.address,
    latitude: site.location?.coordinates?.[1],
    longitude: site.location?.coordinates?.[0],
    attendanceRadiusMeters: site.attendanceRadiusMeters,
    assignedManagerId: manager ? manager.id : site.assignedManagerId,
    assignedManager: manager,
    isArchived: site.isArchived,
    archivedAt: site.archivedAt,
    createdAt: site.createdAt,
    updatedAt: site.updatedAt,
  };
}

export async function listSites(req, res) {
  const isAdmin = req.user.role === 'company_admin';
  const filter = { companyId: req.companyId };

  if (isAdmin) {
    if (req.query.includeArchived !== 'true') {
      filter.isArchived = false;
    }
  } else {
    filter.assignedManagerId = req.user._id;
    filter.isArchived = false;
  }

  if (req.query.projectId) {
    assertValidObjectId(String(req.query.projectId), 'project ID');
    filter.projectId = req.query.projectId;
  }

  if (req.query.search) {
    const raw = String(req.query.search).trim();
    if (raw) {
      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { code: regex }, { address: regex }];
    }
  }

  const sites = await Site.find(filter)
    // Explicitly exclude project budget on all site queries.
    .populate(
      'projectId',
      'name code clientName status startDate endDate isArchived'
    )
    .populate('assignedManagerId', 'name email phone isActive')
    .sort({ createdAt: -1 });

  return res.json({
    count: sites.length,
    sites: sites.map(serializeSite),
  });
}

export async function listMySites(req, res) {
  const sites = await Site.find({
    companyId: req.companyId,
    assignedManagerId: req.user._id,
    isArchived: false,
  })
    .populate(
      'projectId',
      'name code clientName status startDate endDate isArchived'
    )
    .populate('assignedManagerId', 'name email phone isActive')
    .sort({ createdAt: -1 });

  return res.json({
    count: sites.length,
    sites: sites.map(serializeSite),
  });
}

export async function getSiteById(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const isAdmin = req.user.role === 'company_admin';

  // Scoped strictly by companyId so other companies' site IDs return 404.
  const site = await Site.findOne({ _id: id, companyId: req.companyId })
    .populate(
      'projectId',
      'name code clientName status startDate endDate isArchived'
    )
    .populate('assignedManagerId', 'name email phone isActive');

  if (!site || (!isAdmin && site.isArchived)) {
    throw new AppError(404, 'Site not found.');
  }

  const managerId = site.assignedManagerId?._id || site.assignedManagerId;
  if (!isAdmin && String(managerId) !== String(req.user._id)) {
    throw new AppError(
      403,
      'Access denied. You are not assigned to this site.'
    );
  }

  return res.json({ site: serializeSite(site) });
}

export async function createSite(req, res) {
  const {
    projectId,
    name,
    code,
    address,
    latitude,
    longitude,
    attendanceRadiusMeters,
    assignedManagerId,
  } = req.validatedBody;

  const project = await validateProjectInCompany(req.companyId, projectId);
  const manager = await validateActiveSiteManager(
    req.companyId,
    assignedManagerId
  );

  const finalCode = code || generateSiteCode(name);

  const site = await Site.create({
    companyId: req.companyId,
    projectId: project._id,
    name,
    code: finalCode,
    address,
    location: {
      type: 'Point',
      coordinates: [longitude, latitude],
    },
    attendanceRadiusMeters: attendanceRadiusMeters ?? 100,
    assignedManagerId: manager._id,
    createdBy: req.user._id,
  });

  await User.updateOne(
    { _id: manager._id, companyId: req.companyId },
    { $addToSet: { assignedSiteIds: site._id } }
  );

  await site.populate(
    'projectId',
    'name code clientName status startDate endDate isArchived'
  );
  await site.populate('assignedManagerId', 'name email phone isActive');

  return res.status(201).json({
    message: 'Construction site created successfully.',
    site: serializeSite(site),
  });
}

export async function updateSite(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const site = await Site.findOne({ _id: id, companyId: req.companyId });
  if (!site) {
    throw new AppError(404, 'Site not found.');
  }

  const updates = req.validatedBody;
  const previousManagerId = String(site.assignedManagerId);

  if (updates.projectId !== undefined) {
    const project = await validateProjectInCompany(
      req.companyId,
      updates.projectId
    );
    site.projectId = project._id;
  }

  if (updates.assignedManagerId !== undefined) {
    const manager = await validateActiveSiteManager(
      req.companyId,
      updates.assignedManagerId
    );
    site.assignedManagerId = manager._id;
  }

  if (updates.name !== undefined) site.name = updates.name;
  if (updates.code !== undefined) site.code = updates.code;
  if (updates.address !== undefined) site.address = updates.address;
  if (updates.attendanceRadiusMeters !== undefined) {
    site.attendanceRadiusMeters = updates.attendanceRadiusMeters;
  }

  if (updates.latitude !== undefined || updates.longitude !== undefined) {
    const nextLng =
      updates.longitude !== undefined
        ? updates.longitude
        : site.location.coordinates[0];
    const nextLat =
      updates.latitude !== undefined
        ? updates.latitude
        : site.location.coordinates[1];
    site.location = {
      type: 'Point',
      coordinates: [nextLng, nextLat],
    };
  }

  await site.save();

  const nextManagerId = String(site.assignedManagerId);
  if (nextManagerId !== previousManagerId) {
    await User.updateOne(
      { _id: previousManagerId, companyId: req.companyId },
      { $pull: { assignedSiteIds: site._id } }
    );
    if (!site.isArchived) {
      await User.updateOne(
        { _id: nextManagerId, companyId: req.companyId },
        { $addToSet: { assignedSiteIds: site._id } }
      );
    }
  }

  await site.populate(
    'projectId',
    'name code clientName status startDate endDate isArchived'
  );
  await site.populate('assignedManagerId', 'name email phone isActive');

  return res.json({
    message: 'Site updated successfully.',
    site: serializeSite(site),
  });
}

export async function archiveSite(req, res) {
  const { id } = req.params;
  const { isArchived } = req.validatedBody;
  assertValidObjectId(id);

  const site = await Site.findOne({ _id: id, companyId: req.companyId });
  if (!site) {
    throw new AppError(404, 'Site not found.');
  }

  if (!isArchived) {
    const parentProject = await Project.findOne({
      _id: site.projectId,
      companyId: req.companyId,
    });
    if (!parentProject || parentProject.isArchived) {
      throw new AppError(
        400,
        'Restore the parent project first before restoring this site.'
      );
    }
  }

  site.isArchived = isArchived;
  site.archivedAt = isArchived ? new Date() : null;
  site.archivedBy = isArchived ? req.user._id : null;
  await site.save();

  if (isArchived) {
    await User.updateOne(
      { _id: site.assignedManagerId, companyId: req.companyId },
      { $pull: { assignedSiteIds: site._id } }
    );
  } else {
    await User.updateOne(
      { _id: site.assignedManagerId, companyId: req.companyId },
      { $addToSet: { assignedSiteIds: site._id } }
    );
  }

  await site.populate(
    'projectId',
    'name code clientName status startDate endDate isArchived'
  );
  await site.populate('assignedManagerId', 'name email phone isActive');

  return res.json({
    message: isArchived
      ? `Site "${site.name}" has been archived.`
      : `Site "${site.name}" has been restored.`,
    site: serializeSite(site),
  });
}
