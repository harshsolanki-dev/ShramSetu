import mongoose from 'mongoose';
import Milestone, { MILESTONE_STATUSES } from '../models/milestone.model.js';
import Project from '../models/project.model.js';
import Site from '../models/site.model.js';
import { AppError } from '../utils/errors.js';

function assertValidObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

function getISTDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function roundPct(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

function computeProgress(completedWeight, totalWeight) {
  if (!totalWeight || totalWeight <= 0) return 0;
  return roundPct((completedWeight / totalWeight) * 100);
}

function computeDelayed(m) {
  if (!m.deadline || m.status === 'Completed') {
    return { isDelayed: false, daysDelayed: 0 };
  }
  const todayStr = getISTDateString(new Date());
  const deadlineStr = getISTDateString(new Date(m.deadline));
  if (deadlineStr >= todayStr) {
    return { isDelayed: false, daysDelayed: 0 };
  }
  const daysDelayed = Math.max(
    1,
    Math.round(
      (Date.parse(`${todayStr}T00:00:00Z`) - Date.parse(`${deadlineStr}T00:00:00Z`)) /
        86400000
    )
  );
  return { isDelayed: true, daysDelayed };
}

async function assertSiteAccess({ companyId, siteId, user }) {
  assertValidObjectId(siteId, 'site ID');
  const site = await Site.findOne({ _id: siteId, companyId, isArchived: false });
  if (!site) {
    throw new AppError(404, 'Site not found in your company or is archived.');
  }
  if (
    user.role === 'site_manager' &&
    String(site.assignedManagerId) !== String(user._id)
  ) {
    throw new AppError(
      403,
      'Access denied. Site Managers can only manage milestones on assigned sites.'
    );
  }
  return site;
}

function serializeMilestone(m) {
  const site = m.siteId && typeof m.siteId === 'object' && m.siteId._id ? m.siteId : null;
  const project =
    m.projectId && typeof m.projectId === 'object' && m.projectId._id
      ? m.projectId
      : null;
  const { isDelayed, daysDelayed } = computeDelayed(m);

  return {
    id: m._id,
    companyId: m.companyId,
    projectId: project ? project._id : m.projectId,
    project: project ? { id: project._id, name: project.name, code: project.code } : null,
    siteId: site ? site._id : m.siteId,
    site: site ? { id: site._id, name: site.name, code: site.code } : null,
    title: m.title,
    description: m.description || '',
    deadline: m.deadline,
    weight: Number(m.weight),
    status: m.status,
    completedDate: m.completedDate,
    isDelayed,
    daysDelayed,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

// --- Progress Summary (Projects + Sites + Milestones, server-calculated) ---
export async function getProgressSummary(req, res) {
  const isManager = req.user.role === 'site_manager';
  const siteFilter = { companyId: req.companyId, isArchived: false };
  if (isManager) {
    siteFilter.assignedManagerId = req.user._id;
  }

  const allowedSites = await Site.find(siteFilter)
    .select('_id name code projectId')
    .sort({ name: 1 });
  const allowedSiteIds = allowedSites.map((s) => s._id);

  if (req.query.siteId) {
    const reqSiteId = String(req.query.siteId);
    assertValidObjectId(reqSiteId, 'site ID');
    if (isManager && !allowedSiteIds.some((id) => String(id) === reqSiteId)) {
      throw new AppError(403, 'Access denied. You are not assigned to this site.');
    }
  }

  const allowedProjectIds = [
    ...new Set(allowedSites.map((s) => String(s.projectId))),
  ];
  const projectFilter = { companyId: req.companyId, isArchived: false };
  if (isManager) {
    projectFilter._id = { $in: allowedProjectIds };
  }

  const [projects, allMilestones] = await Promise.all([
    Project.find(projectFilter).select('_id name code status').sort({ name: 1 }),
    Milestone.find({
      companyId: req.companyId,
      ...(isManager ? { siteId: { $in: allowedSiteIds } } : {}),
    })
      .populate('siteId', 'name code')
      .populate('projectId', 'name code')
      .sort({ deadline: 1, createdAt: 1 }),
  ]);

  const serializedAll = allMilestones.map(serializeMilestone);

  // Per-site progress calculation
  const siteMap = new Map();
  for (const s of allowedSites) {
    siteMap.set(String(s._id), {
      siteId: s._id,
      siteName: s.name,
      siteCode: s.code,
      projectId: s.projectId,
      totalWeight: 0,
      completedWeight: 0,
      progressPercent: 0,
      milestoneCount: 0,
      completedCount: 0,
      delayedCount: 0,
    });
  }

  for (const m of serializedAll) {
    const entry = siteMap.get(String(m.siteId));
    if (!entry) continue;
    entry.milestoneCount += 1;
    entry.totalWeight = roundPct(entry.totalWeight + m.weight);
    if (m.status === 'Completed') {
      entry.completedCount += 1;
      entry.completedWeight = roundPct(entry.completedWeight + m.weight);
    }
    if (m.isDelayed) entry.delayedCount += 1;
  }

  for (const entry of siteMap.values()) {
    entry.progressPercent = computeProgress(entry.completedWeight, entry.totalWeight);
  }

  // Per-project progress calculation (completedWeight / totalWeight * 100 across project sites)
  const projectSummaries = projects.map((p) => {
    const pSites = [...siteMap.values()].filter(
      (s) => String(s.projectId) === String(p._id)
    );
    const totalWeight = roundPct(pSites.reduce((sum, s) => sum + s.totalWeight, 0));
    const completedWeight = roundPct(
      pSites.reduce((sum, s) => sum + s.completedWeight, 0)
    );
    const milestoneCount = pSites.reduce((sum, s) => sum + s.milestoneCount, 0);
    const completedCount = pSites.reduce((sum, s) => sum + s.completedCount, 0);
    const delayedCount = pSites.reduce((sum, s) => sum + s.delayedCount, 0);

    return {
      projectId: p._id,
      projectName: p.name,
      projectCode: p.code,
      status: p.status,
      totalWeight,
      completedWeight,
      progressPercent: computeProgress(completedWeight, totalWeight),
      milestoneCount,
      completedCount,
      delayedCount,
      sites: pSites,
    };
  });

  // Filtered milestone list for table display
  let filteredMilestones = serializedAll;
  if (req.query.siteId) {
    filteredMilestones = filteredMilestones.filter(
      (m) => String(m.siteId) === String(req.query.siteId)
    );
  }
  if (req.query.status) {
    const st = String(req.query.status);
    if (!MILESTONE_STATUSES.includes(st)) {
      throw new AppError(400, `Status must be one of: ${MILESTONE_STATUSES.join(', ')}.`);
    }
    filteredMilestones = filteredMilestones.filter((m) => m.status === st);
  }
  if (String(req.query.delayed) === 'true') {
    filteredMilestones = filteredMilestones.filter((m) => m.isDelayed);
  }

  return res.json({
    projects: projectSummaries,
    sites: [...siteMap.values()],
    milestones: filteredMilestones,
    totals: {
      milestoneCount: serializedAll.length,
      completedCount: serializedAll.filter((m) => m.status === 'Completed').length,
      delayedCount: serializedAll.filter((m) => m.isDelayed).length,
    },
  });
}

// --- Create Milestone ---
export async function createMilestone(req, res) {
  const { siteId, title, description, deadline, weight, status, completedDate } =
    req.validatedBody;

  const site = await assertSiteAccess({
    companyId: req.companyId,
    siteId,
    user: req.user,
  });

  const resolvedCompletedDate =
    status === 'Completed'
      ? completedDate
        ? new Date(completedDate)
        : new Date()
      : null;

  const milestone = await Milestone.create({
    companyId: req.companyId,
    projectId: site.projectId,
    siteId: site._id,
    title,
    description: description || '',
    deadline: new Date(deadline),
    weight: roundPct(weight),
    status: status || 'Pending',
    completedDate: resolvedCompletedDate,
    createdBy: req.user._id,
  });

  await milestone.populate([
    { path: 'siteId', select: 'name code' },
    { path: 'projectId', select: 'name code' },
  ]);

  return res.status(201).json({
    message: 'Milestone created.',
    milestone: serializeMilestone(milestone),
  });
}

// --- Update Milestone ---
export async function updateMilestone(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'milestone ID');

  const milestone = await Milestone.findOne({
    _id: id,
    companyId: req.companyId,
  });
  if (!milestone) throw new AppError(404, 'Milestone not found.');

  await assertSiteAccess({
    companyId: req.companyId,
    siteId: milestone.siteId,
    user: req.user,
  });

  const updates = req.validatedBody;
  if (updates.title !== undefined) milestone.title = updates.title;
  if (updates.description !== undefined) milestone.description = updates.description;
  if (updates.deadline !== undefined) milestone.deadline = new Date(updates.deadline);
  if (updates.weight !== undefined) milestone.weight = roundPct(updates.weight);

  if (updates.status !== undefined) {
    milestone.status = updates.status;
    if (updates.status === 'Completed') {
      milestone.completedDate = updates.completedDate
        ? new Date(updates.completedDate)
        : milestone.completedDate || new Date();
    } else {
      milestone.completedDate = null;
    }
  } else if (updates.completedDate !== undefined && milestone.status === 'Completed') {
    milestone.completedDate = updates.completedDate
      ? new Date(updates.completedDate)
      : new Date();
  }

  await milestone.save();
  await milestone.populate([
    { path: 'siteId', select: 'name code' },
    { path: 'projectId', select: 'name code' },
  ]);

  return res.json({
    message: 'Milestone updated.',
    milestone: serializeMilestone(milestone),
  });
}
