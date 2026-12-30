import mongoose from 'mongoose';
import SafetyChecklist from '../models/safetyChecklist.model.js';
import SafetyIncident, {
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '../models/safetyIncident.model.js';
import Site from '../models/site.model.js';
import { notifySafetyIncidentCreated } from '../services/notification.service.js';
import { AppError } from '../utils/errors.js';

function assertValidObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

async function getManagerAssignedSiteIds(companyId, userId) {
  const sites = await Site.find({
    companyId,
    assignedManagerId: userId,
    isArchived: false,
  }).select('_id');
  return sites.map((s) => s._id);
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
      'Access denied. Site Managers can only manage safety records on assigned sites.'
    );
  }
  return site;
}

function serializeChecklist(c) {
  const site = c.siteId && typeof c.siteId === 'object' && c.siteId._id ? c.siteId : null;
  const project =
    c.projectId && typeof c.projectId === 'object' && c.projectId._id
      ? c.projectId
      : null;

  const itemValues = Object.values(c.items || {});
  const compliantCount = itemValues.filter((i) => i?.status === 'compliant').length;
  const nonCompliantCount = itemValues.filter((i) => i?.status === 'non_compliant').length;
  const applicableCount = compliantCount + nonCompliantCount;
  const compliancePercent =
    applicableCount === 0
      ? 100
      : Math.round((compliantCount / applicableCount) * 100);

  return {
    id: c._id,
    companyId: c.companyId,
    siteId: site ? site._id : c.siteId,
    site: site ? { id: site._id, name: site.name, code: site.code } : null,
    projectId: project ? project._id : c.projectId,
    project: project ? { id: project._id, name: project.name, code: project.code } : null,
    date: c.date,
    items: c.items,
    overallNotes: c.overallNotes || '',
    compliantCount,
    nonCompliantCount,
    compliancePercent,
    inspectedBy:
      c.inspectedBy && typeof c.inspectedBy === 'object' && c.inspectedBy._id
        ? { id: c.inspectedBy._id, name: c.inspectedBy.name, role: c.inspectedBy.role }
        : null,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function serializeIncident(inc) {
  const site = inc.siteId && typeof inc.siteId === 'object' && inc.siteId._id ? inc.siteId : null;
  const project =
    inc.projectId && typeof inc.projectId === 'object' && inc.projectId._id
      ? inc.projectId
      : null;

  return {
    id: inc._id,
    companyId: inc.companyId,
    siteId: site ? site._id : inc.siteId,
    site: site ? { id: site._id, name: site.name, code: site.code } : null,
    projectId: project ? project._id : inc.projectId,
    project: project ? { id: project._id, name: project.name, code: project.code } : null,
    incidentDate: inc.incidentDate,
    description: inc.description,
    severity: inc.severity,
    correctiveAction: inc.correctiveAction || '',
    assignedPerson: inc.assignedPerson || '',
    status: inc.status,
    closedAt: inc.closedAt,
    closedBy:
      inc.closedBy && typeof inc.closedBy === 'object' && inc.closedBy._id
        ? { id: inc.closedBy._id, name: inc.closedBy.name }
        : null,
    reportedBy:
      inc.reportedBy && typeof inc.reportedBy === 'object' && inc.reportedBy._id
        ? { id: inc.reportedBy._id, name: inc.reportedBy.name, role: inc.reportedBy.role }
        : null,
    createdAt: inc.createdAt,
    updatedAt: inc.updatedAt,
  };
}

// --- DAILY SAFETY CHECKLISTS ---

export async function listChecklists(req, res) {
  const filter = { companyId: req.companyId };

  if (req.user.role === 'site_manager') {
    const allowedSiteIds = await getManagerAssignedSiteIds(req.companyId, req.user._id);
    if (allowedSiteIds.length === 0) {
      return res.json({ count: 0, checklists: [] });
    }
    if (req.query.siteId) {
      const reqSiteId = String(req.query.siteId);
      assertValidObjectId(reqSiteId, 'site ID');
      if (!allowedSiteIds.some((id) => String(id) === reqSiteId)) {
        throw new AppError(403, 'Access denied. You are not assigned to this site.');
      }
      filter.siteId = reqSiteId;
    } else {
      filter.siteId = { $in: allowedSiteIds };
    }
  } else if (req.query.siteId) {
    assertValidObjectId(String(req.query.siteId), 'site ID');
    filter.siteId = String(req.query.siteId);
  }

  if (req.query.date) {
    const d = String(req.query.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      throw new AppError(400, 'Date must be YYYY-MM-DD.');
    }
    filter.date = d;
  }

  const rows = await SafetyChecklist.find(filter)
    .populate('siteId', 'name code')
    .populate('projectId', 'name code')
    .populate('inspectedBy', 'name role')
    .sort({ date: -1, updatedAt: -1 })
    .limit(100);

  return res.json({
    count: rows.length,
    checklists: rows.map(serializeChecklist),
  });
}

export async function saveChecklist(req, res) {
  const { siteId, date, items, overallNotes } = req.validatedBody;
  const site = await assertSiteAccess({
    companyId: req.companyId,
    siteId,
    user: req.user,
  });

  const checklist = await SafetyChecklist.findOneAndUpdate(
    { companyId: req.companyId, siteId: site._id, date },
    {
      $set: {
        projectId: site.projectId,
        items,
        overallNotes: overallNotes || '',
        inspectedBy: req.user._id,
      },
      $setOnInsert: {
        companyId: req.companyId,
        siteId: site._id,
        date,
      },
    },
    { upsert: true, returnDocument: 'after' }
  )
    .populate('siteId', 'name code')
    .populate('projectId', 'name code')
    .populate('inspectedBy', 'name role');

  return res.status(201).json({
    message: `Daily safety checklist saved for ${site.name} (${date}).`,
    checklist: serializeChecklist(checklist),
  });
}

// --- SAFETY INCIDENTS ---

export async function listIncidents(req, res) {
  const filter = { companyId: req.companyId };

  if (req.user.role === 'site_manager') {
    const allowedSiteIds = await getManagerAssignedSiteIds(req.companyId, req.user._id);
    if (allowedSiteIds.length === 0) {
      return res.json({ count: 0, openCount: 0, incidents: [] });
    }
    if (req.query.siteId) {
      const reqSiteId = String(req.query.siteId);
      assertValidObjectId(reqSiteId, 'site ID');
      if (!allowedSiteIds.some((id) => String(id) === reqSiteId)) {
        throw new AppError(403, 'Access denied. You are not assigned to this site.');
      }
      filter.siteId = reqSiteId;
    } else {
      filter.siteId = { $in: allowedSiteIds };
    }
  } else if (req.query.siteId) {
    assertValidObjectId(String(req.query.siteId), 'site ID');
    filter.siteId = String(req.query.siteId);
  }

  if (req.query.status) {
    const st = String(req.query.status);
    if (!INCIDENT_STATUSES.includes(st)) {
      throw new AppError(400, 'Status must be Open or Closed.');
    }
    filter.status = st;
  }

  if (req.query.severity) {
    const sev = String(req.query.severity);
    if (!INCIDENT_SEVERITIES.includes(sev)) {
      throw new AppError(400, `Severity must be one of: ${INCIDENT_SEVERITIES.join(', ')}.`);
    }
    filter.severity = sev;
  }

  const rows = await SafetyIncident.find(filter)
    .populate('siteId', 'name code')
    .populate('projectId', 'name code')
    .populate('reportedBy', 'name role')
    .populate('closedBy', 'name')
    .sort({ incidentDate: -1, createdAt: -1 })
    .limit(150);

  const incidents = rows.map(serializeIncident);
  return res.json({
    count: incidents.length,
    openCount: incidents.filter((i) => i.status === 'Open').length,
    incidents,
  });
}

export async function createIncident(req, res) {
  const {
    siteId,
    incidentDate,
    description,
    severity,
    correctiveAction,
    assignedPerson,
    status,
  } = req.validatedBody;

  const site = await assertSiteAccess({
    companyId: req.companyId,
    siteId,
    user: req.user,
  });

  const incident = await SafetyIncident.create({
    companyId: req.companyId,
    projectId: site.projectId,
    siteId: site._id,
    incidentDate: new Date(incidentDate),
    description,
    severity: severity || 'Medium',
    correctiveAction: correctiveAction || '',
    assignedPerson: assignedPerson || '',
    status: status || 'Open',
    closedAt: status === 'Closed' ? new Date() : null,
    closedBy: status === 'Closed' ? req.user._id : null,
    reportedBy: req.user._id,
  });

  await incident.populate([
    { path: 'siteId', select: 'name code' },
    { path: 'projectId', select: 'name code' },
    { path: 'reportedBy', select: 'name role' },
    { path: 'closedBy', select: 'name' },
  ]);

  await notifySafetyIncidentCreated({
    companyId: req.companyId,
    siteId: site._id,
    siteName: site.name,
    severity: incident.severity,
    description: incident.description,
  });

  return res.status(201).json({
    message: 'Safety incident recorded.',
    incident: serializeIncident(incident),
  });
}

export async function updateIncident(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'incident ID');

  const incident = await SafetyIncident.findOne({
    _id: id,
    companyId: req.companyId,
  });
  if (!incident) throw new AppError(404, 'Safety incident not found.');

  await assertSiteAccess({
    companyId: req.companyId,
    siteId: incident.siteId,
    user: req.user,
  });

  const updates = req.validatedBody;
  if (updates.incidentDate !== undefined) {
    incident.incidentDate = new Date(updates.incidentDate);
  }
  if (updates.description !== undefined) incident.description = updates.description;
  if (updates.severity !== undefined) incident.severity = updates.severity;
  if (updates.correctiveAction !== undefined) {
    incident.correctiveAction = updates.correctiveAction;
  }
  if (updates.assignedPerson !== undefined) {
    incident.assignedPerson = updates.assignedPerson;
  }
  if (updates.status !== undefined) {
    incident.status = updates.status;
    if (updates.status === 'Closed') {
      incident.closedAt = incident.closedAt || new Date();
      incident.closedBy = incident.closedBy || req.user._id;
    } else {
      incident.closedAt = null;
      incident.closedBy = null;
    }
  }

  await incident.save();
  await incident.populate([
    { path: 'siteId', select: 'name code' },
    { path: 'projectId', select: 'name code' },
    { path: 'reportedBy', select: 'name role' },
    { path: 'closedBy', select: 'name' },
  ]);

  return res.json({
    message: 'Safety incident updated.',
    incident: serializeIncident(incident),
  });
}
