import crypto from 'crypto';
import mongoose from 'mongoose';
import Project, { PROJECT_STATUSES } from '../models/project.model.js';
import Site from '../models/site.model.js';
import User from '../models/user.model.js';
import { AppError } from '../utils/errors.js';

function generateProjectCode(name) {
  const prefix = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)
    .padEnd(3, 'X');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `P-${prefix}-${suffix}`;
}

function assertValidObjectId(id, label = 'project ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

function serializeProject(project, { includeBudget, siteCount } = {}) {
  const base = {
    id: project._id,
    companyId: project.companyId,
    name: project.name,
    code: project.code,
    clientName: project.clientName,
    description: project.description,
    startDate: project.startDate,
    endDate: project.endDate,
    status: project.status,
    isArchived: project.isArchived,
    archivedAt: project.archivedAt,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };

  if (includeBudget) {
    base.budget = project.budget;
  }
  if (siteCount !== undefined) {
    base.siteCount = siteCount;
  }

  return base;
}

function serializeSiteSummary(site) {
  const manager =
    site.assignedManagerId && typeof site.assignedManagerId === 'object' && site.assignedManagerId._id
      ? {
          id: site.assignedManagerId._id,
          name: site.assignedManagerId.name,
          email: site.assignedManagerId.email,
          phone: site.assignedManagerId.phone,
          isActive: site.assignedManagerId.isActive,
        }
      : site.assignedManagerId;

  return {
    id: site._id,
    companyId: site.companyId,
    projectId: site.projectId,
    name: site.name,
    code: site.code,
    address: site.address,
    latitude: site.location?.coordinates?.[1],
    longitude: site.location?.coordinates?.[0],
    attendanceRadiusMeters: site.attendanceRadiusMeters,
    assignedManagerId:
      typeof manager === 'object' && manager?.id ? manager.id : site.assignedManagerId,
    assignedManager:
      typeof manager === 'object' && manager?.id ? manager : null,
    isArchived: site.isArchived,
    archivedAt: site.archivedAt,
    createdAt: site.createdAt,
    updatedAt: site.updatedAt,
  };
}

export async function listProjects(req, res) {
  const isAdmin = req.user.role === 'company_admin';
  const filter = { companyId: req.companyId };

  if (isAdmin) {
    if (req.query.includeArchived !== 'true') {
      filter.isArchived = false;
    }
  } else {
    // Site Manager: only non-archived projects with at least one assigned non-archived site.
    const assignedProjectIds = await Site.distinct('projectId', {
      companyId: req.companyId,
      assignedManagerId: req.user._id,
      isArchived: false,
    });
    filter._id = { $in: assignedProjectIds };
    filter.isArchived = false;
  }

  if (req.query.status) {
    const status = String(req.query.status);
    if (!PROJECT_STATUSES.includes(status)) {
      throw new AppError(400, 'Invalid status filter.');
    }
    filter.status = status;
  }

  if (req.query.search) {
    const raw = String(req.query.search).trim();
    if (raw) {
      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { code: regex }, { clientName: regex }];
    }
  }

  const query = Project.find(filter).sort({ createdAt: -1 });
  if (!isAdmin) {
    query.select('-budget');
  }
  const projects = await query;

  // Count visible sites per project in a single aggregation query.
  const siteMatch = {
    companyId: req.companyId,
    projectId: { $in: projects.map((p) => p._id) },
    isArchived: false,
  };
  if (!isAdmin) {
    siteMatch.assignedManagerId = req.user._id;
  }

  const counts = await Site.aggregate([
    { $match: siteMatch },
    { $group: { _id: '$projectId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  return res.json({
    count: projects.length,
    projects: projects.map((project) =>
      serializeProject(project, {
        includeBudget: isAdmin,
        siteCount: countMap.get(String(project._id)) || 0,
      })
    ),
  });
}

export async function getProjectById(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const isAdmin = req.user.role === 'company_admin';
  const projectQuery = Project.findOne({ _id: id, companyId: req.companyId });
  if (!isAdmin) {
    projectQuery.select('-budget');
  }
  const project = await projectQuery;

  if (!project || (!isAdmin && project.isArchived)) {
    throw new AppError(404, 'Project not found.');
  }

  const siteFilter = {
    companyId: req.companyId,
    projectId: project._id,
  };

  if (isAdmin) {
    if (req.query.includeArchived !== 'true') {
      siteFilter.isArchived = false;
    }
  } else {
    siteFilter.assignedManagerId = req.user._id;
    siteFilter.isArchived = false;
  }

  const sites = await Site.find(siteFilter)
    .populate('assignedManagerId', 'name email phone isActive')
    .sort({ createdAt: -1 });

  if (!isAdmin && sites.length === 0) {
    throw new AppError(
      403,
      'Access denied. You are not assigned to any site under this project.'
    );
  }

  return res.json({
    project: serializeProject(project, {
      includeBudget: isAdmin,
      siteCount: sites.filter((s) => !s.isArchived).length,
    }),
    sites: sites.map(serializeSiteSummary),
  });
}

export async function createProject(req, res) {
  const { name, code, clientName, description, startDate, endDate, budget, status } =
    req.validatedBody;

  const finalCode = code || generateProjectCode(name);

  const project = await Project.create({
    companyId: req.companyId,
    name,
    code: finalCode,
    clientName,
    description: description || '',
    startDate: new Date(startDate),
    endDate: new Date(endDate),
    budget,
    status: status || 'Planning',
    createdBy: req.user._id,
  });

  return res.status(201).json({
    message: 'Project created successfully.',
    project: serializeProject(project, { includeBudget: true, siteCount: 0 }),
  });
}

export async function updateProject(req, res) {
  const { id } = req.params;
  assertValidObjectId(id);

  const project = await Project.findOne({ _id: id, companyId: req.companyId });
  if (!project) {
    throw new AppError(404, 'Project not found.');
  }

  const updates = req.validatedBody;
  const nextStart = updates.startDate
    ? new Date(updates.startDate)
    : project.startDate;
  const nextEnd = updates.endDate ? new Date(updates.endDate) : project.endDate;

  if (nextEnd <= nextStart) {
    throw new AppError(400, 'End date must be after start date.');
  }

  if (updates.name !== undefined) project.name = updates.name;
  if (updates.code !== undefined) project.code = updates.code;
  if (updates.clientName !== undefined) project.clientName = updates.clientName;
  if (updates.description !== undefined) project.description = updates.description;
  if (updates.startDate !== undefined) project.startDate = nextStart;
  if (updates.endDate !== undefined) project.endDate = nextEnd;
  if (updates.budget !== undefined) project.budget = updates.budget;
  if (updates.status !== undefined) project.status = updates.status;

  await project.save();

  const siteCount = await Site.countDocuments({
    companyId: req.companyId,
    projectId: project._id,
    isArchived: false,
  });

  return res.json({
    message: 'Project updated successfully.',
    project: serializeProject(project, { includeBudget: true, siteCount }),
  });
}

export async function archiveProject(req, res) {
  const { id } = req.params;
  const { isArchived } = req.validatedBody;
  assertValidObjectId(id);

  const project = await Project.findOne({ _id: id, companyId: req.companyId });
  if (!project) {
    throw new AppError(404, 'Project not found.');
  }

  project.isArchived = isArchived;
  project.archivedAt = isArchived ? new Date() : null;
  project.archivedBy = isArchived ? req.user._id : null;
  await project.save();

  if (isArchived) {
    const activeSites = await Site.find({
      companyId: req.companyId,
      projectId: project._id,
      isArchived: false,
    }).select('_id assignedManagerId');

    if (activeSites.length > 0) {
      const siteIds = activeSites.map((s) => s._id);
      await Site.updateMany(
        { _id: { $in: siteIds }, companyId: req.companyId },
        {
          $set: {
            isArchived: true,
            archivedAt: new Date(),
            archivedBy: req.user._id,
          },
        }
      );
      await User.updateMany(
        { companyId: req.companyId, assignedSiteIds: { $in: siteIds } },
        { $pull: { assignedSiteIds: { $in: siteIds } } }
      );
    }
  }

  const siteCount = await Site.countDocuments({
    companyId: req.companyId,
    projectId: project._id,
    isArchived: false,
  });

  return res.json({
    message: isArchived
      ? `Project "${project.name}" and its active sites have been archived.`
      : `Project "${project.name}" has been restored. Restore individual sites if needed.`,
    project: serializeProject(project, { includeBudget: true, siteCount }),
  });
}
