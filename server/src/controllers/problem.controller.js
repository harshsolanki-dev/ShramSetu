import mongoose from 'mongoose';
import { emitToUser } from '../config/socket.js';
import ProblemActivityLog from '../models/problemActivityLog.model.js';
import ProblemAssignment from '../models/problemAssignment.model.js';
import ProblemMessage from '../models/problemMessage.model.js';
import ProblemReport, {
  PROBLEM_CATEGORIES,
  PROBLEM_STATUSES,
} from '../models/problemReport.model.js';
import Site from '../models/site.model.js';
import Task from '../models/task.model.js';
import User from '../models/user.model.js';
import Worker from '../models/worker.model.js';
import {
  attachSignedUrls,
  isCloudinaryConfigured,
  uploadPrivateProblemImage,
} from '../services/cloudinary.service.js';
import {
  getProblemParticipantUserIds,
  notifyProblemEvent,
  notifyWorkersForTask,
} from '../services/notification.service.js';
import { analyzeProblemReportWithVision } from '../services/problemVision.service.js';
import { AppError } from '../utils/errors.js';

function assertValidObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}.`);
  }
}

const reportPopulate = [
  { path: 'projectId', select: 'name code' },
  { path: 'siteId', select: 'name code address assignedManagerId' },
  { path: 'reportedByUserId', select: 'name role' },
  { path: 'reportedByWorkerId', select: 'workerCode name designation' },
  { path: 'currentAssigneeUserId', select: 'name role' },
  { path: 'currentAssigneeWorkerId', select: 'workerCode name designation' },
  { path: 'adminReview.reviewedBy', select: 'name role' },
  { path: 'resolution.resolvedByUserId', select: 'name role' },
  { path: 'resolution.verifiedByAdminId', select: 'name role' },
];

export function serializeProblemReport(doc, { viewerRole = 'worker' } = {}) {
  const project =
    doc.projectId && typeof doc.projectId === 'object' && doc.projectId._id
      ? doc.projectId
      : null;
  const site =
    doc.siteId && typeof doc.siteId === 'object' && doc.siteId._id
      ? doc.siteId
      : null;

  const ai = doc.aiAnalysis ? { ...(doc.aiAnalysis.toObject?.() ?? doc.aiAnalysis) } : {};
  // Safety rule: NEVER give workers repair or technical inspection steps
  if (viewerRole === 'worker') {
    ai.inspectionSteps = [];
  }

  return {
    id: doc._id,
    companyId: doc.companyId,
    projectId: project ? project._id : doc.projectId,
    project: project ? { id: project._id, name: project.name, code: project.code } : null,
    siteId: site ? site._id : doc.siteId,
    site: site
      ? { id: site._id, name: site.name, code: site.code, address: site.address }
      : null,
    reportedBy:
      doc.reportedByUserId && typeof doc.reportedByUserId === 'object' && doc.reportedByUserId._id
        ? {
            id: doc.reportedByUserId._id,
            name: doc.reportedByUserId.name,
            role: doc.reportedByUserId.role,
          }
        : null,
    reportedByWorker:
      doc.reportedByWorkerId &&
      typeof doc.reportedByWorkerId === 'object' &&
      doc.reportedByWorkerId._id
        ? {
            id: doc.reportedByWorkerId._id,
            workerCode: doc.reportedByWorkerId.workerCode,
            name: doc.reportedByWorkerId.name,
            designation: doc.reportedByWorkerId.designation,
          }
        : null,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    status: doc.status,
    photos: attachSignedUrls(doc.photos),
    aiAnalysis: ai,
    adminReview: doc.adminReview || {},
    currentAssigneeType: doc.currentAssigneeType || null,
    currentAssigneeUser:
      doc.currentAssigneeUserId &&
      typeof doc.currentAssigneeUserId === 'object' &&
      doc.currentAssigneeUserId._id
        ? {
            id: doc.currentAssigneeUserId._id,
            name: doc.currentAssigneeUserId.name,
            role: doc.currentAssigneeUserId.role,
          }
        : null,
    currentAssigneeWorker:
      doc.currentAssigneeWorkerId &&
      typeof doc.currentAssigneeWorkerId === 'object' &&
      doc.currentAssigneeWorkerId._id
        ? {
            id: doc.currentAssigneeWorkerId._id,
            workerCode: doc.currentAssigneeWorkerId.workerCode,
            name: doc.currentAssigneeWorkerId.name,
            designation: doc.currentAssigneeWorkerId.designation,
          }
        : null,
    resolution: {
      ...(doc.resolution?.toObject?.() ?? doc.resolution ?? {}),
      afterPhotos: attachSignedUrls(doc.resolution?.afterPhotos || []),
    },
    linkedTaskId: doc.linkedTaskId || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function getManagerAssignedSiteIds(companyId, userId) {
  const sites = await Site.find({
    companyId,
    assignedManagerId: userId,
    isArchived: false,
  }).select('_id');
  return sites.map((s) => s._id);
}

// --- GET /api/problems/config ---
export async function getProblemModuleConfig(_req, res) {
  return res.json({
    cloudinaryConfigured: isCloudinaryConfigured(),
    categories: PROBLEM_CATEGORIES,
    statuses: PROBLEM_STATUSES,
    maxPhotos: 5,
    maxPhotoMb: 5,
  });
}

// --- POST /api/problems (Worker / Site Manager / Admin) ---
export async function createProblemReport(req, res) {
  const { title, description, category, siteId: requestedSiteId } = req.validatedBody;
  const files = req.files || [];

  let site = null;
  let workerDoc = null;

  if (req.user.role === 'worker') {
    // Worker: site, project, and worker are ALWAYS taken strictly from worker assignment
    workerDoc = await Worker.findOne({
      companyId: req.companyId,
      userId: req.user._id,
    }).populate('assignedSiteId');

    if (!workerDoc) {
      throw new AppError(
        404,
        'No worker profile is linked to your account yet. Contact your Company Admin.'
      );
    }
    if (workerDoc.status !== 'active') {
      throw new AppError(403, 'Inactive workers cannot submit problem reports.');
    }
    if (!workerDoc.assignedSiteId || workerDoc.assignedSiteId.isArchived) {
      throw new AppError(
        400,
        'You are not assigned to an active construction site.'
      );
    }
    if (
      requestedSiteId &&
      String(requestedSiteId) !== String(workerDoc.assignedSiteId._id)
    ) {
      throw new AppError(
        403,
        'Workers can only report problems for their own assigned site.'
      );
    }
    site = workerDoc.assignedSiteId;
  } else {
    // Admin or Site Manager
    if (!requestedSiteId) {
      throw new AppError(400, 'Please select a construction site.');
    }
    assertValidObjectId(requestedSiteId, 'site ID');
    site = await Site.findOne({
      _id: requestedSiteId,
      companyId: req.companyId,
      isArchived: false,
    });
    if (!site) {
      throw new AppError(404, 'Site not found in your company or is archived.');
    }
    if (
      req.user.role === 'site_manager' &&
      String(site.assignedManagerId) !== String(req.user._id)
    ) {
      throw new AppError(
        403,
        'Site Managers can only report problems for their assigned sites.'
      );
    }
  }

  // Pre-generate report ObjectId so Cloudinary folder uses the real reportId
  const reportId = new mongoose.Types.ObjectId();
  const uploadedPhotos = [];

  if (files.length > 0) {
    if (!isCloudinaryConfigured()) {
      throw new AppError(
        503,
        'Cloudinary is not configured yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to server/.env to upload photos.'
      );
    }

    for (const file of files) {
      const ref = await uploadPrivateProblemImage({
        buffer: file.buffer,
        companyId: req.companyId,
        reportId,
        folderSuffix: 'initial',
        uploadedBy: req.user._id,
      });
      uploadedPhotos.push(ref);
    }
  }

  const report = await ProblemReport.create({
    _id: reportId,
    companyId: req.companyId,
    projectId: site.projectId,
    siteId: site._id,
    reportedByUserId: req.user._id,
    reportedByWorkerId: workerDoc ? workerDoc._id : null,
    title,
    description,
    category,
    photos: uploadedPhotos,
    status: 'ai_processing',
    aiAnalysis: { status: 'processing' },
  });

  await ProblemActivityLog.create({
    companyId: req.companyId,
    problemReportId: report._id,
    action: 'report_submitted',
    fromStatus: null,
    toStatus: 'submitted',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason: `Submitted with ${uploadedPhotos.length} photo(s)`,
    metadata: { category, photoCount: uploadedPhotos.length },
  });

  // Run Gemini Vision analysis (if it fails, report stays safely saved as ai_failed!)
  const imageBuffers = files.map((f) => ({
    buffer: f.buffer,
    mime: f.detectedMime || f.mimetype || 'image/jpeg',
  }));
  const aiResult = await analyzeProblemReportWithVision({
    title,
    description,
    category,
    imageBuffers,
  });

  if (aiResult.ok) {
    report.status = 'ai_completed';
    report.aiAnalysis = aiResult.analysis;
    await report.save();
    await ProblemActivityLog.create({
      companyId: req.companyId,
      problemReportId: report._id,
      action: 'ai_analysis_completed',
      fromStatus: 'ai_processing',
      toStatus: 'ai_completed',
      performedBy: req.user._id,
      performedByRole: req.user.role,
      reason: `AI suggested ${aiResult.analysis.category} (${aiResult.analysis.severity})`,
    });
  } else {
    report.status = 'ai_failed';
    report.aiAnalysis = {
      ...(report.aiAnalysis?.toObject?.() ?? {}),
      status: 'failed',
      errorMessage: aiResult.errorMessage,
      humanReviewRequired: true,
    };
    await report.save();
    await ProblemActivityLog.create({
      companyId: req.companyId,
      problemReportId: report._id,
      action: 'ai_analysis_failed',
      fromStatus: 'ai_processing',
      toStatus: 'ai_failed',
      performedBy: req.user._id,
      performedByRole: req.user.role,
      reason: String(aiResult.errorMessage || 'AI analysis failed').slice(0, 300),
    });
  }

  await report.populate(reportPopulate);

  await notifyProblemEvent({
    companyId: req.companyId,
    report,
    type: 'problem_reported',
    title: 'New Site Problem Reported',
    message: `${req.user.name} reported "${report.title}" at ${site.name}.`,
    excludeUserId: req.user._id,
  });

  return res.status(201).json({
    message: aiResult.ok
      ? 'Problem report submitted and AI triage suggestion completed.'
      : 'Problem report saved, but AI analysis failed. You can retry AI analysis or wait for supervisor review.',
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}

// --- POST /api/problems/:id/retry-ai (Retry failed/pending AI analysis) ---
export async function retryProblemAiAnalysis(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'problem report ID');

  const report = await ProblemReport.findOne({
    _id: id,
    companyId: req.companyId,
  }).populate('siteId', 'assignedManagerId');

  if (!report) {
    throw new AppError(404, 'Problem report not found.');
  }

  if (req.user.role === 'site_manager') {
    const managerId = report.siteId?.assignedManagerId;
    if (!managerId || String(managerId) !== String(req.user._id)) {
      throw new AppError(403, 'Access denied. You are not assigned to this site.');
    }
  } else if (req.user.role === 'worker') {
    if (String(report.reportedByUserId) !== String(req.user._id)) {
      throw new AppError(403, 'Workers can only retry AI analysis on their own reports.');
    }
  }

  if (!['submitted', 'ai_failed'].includes(report.status)) {
    throw new AppError(
      400,
      `AI analysis can only be retried when status is submitted or ai_failed (current: ${report.status}).`
    );
  }

  const prevStatus = report.status;
  report.status = 'ai_processing';
  report.aiAnalysis = {
    ...(report.aiAnalysis?.toObject?.() ?? {}),
    status: 'processing',
    errorMessage: '',
  };
  await report.save();

  const aiResult = await analyzeProblemReportWithVision({
    title: report.title,
    description: report.description,
    category: report.category,
    photoRefs: report.photos || [],
  });

  if (aiResult.ok) {
    report.status = 'ai_completed';
    report.aiAnalysis = aiResult.analysis;
    await report.save();
    await ProblemActivityLog.create({
      companyId: req.companyId,
      problemReportId: report._id,
      action: 'ai_analysis_retried_success',
      fromStatus: prevStatus,
      toStatus: 'ai_completed',
      performedBy: req.user._id,
      performedByRole: req.user.role,
      reason: `AI retry suggested ${aiResult.analysis.category} (${aiResult.analysis.severity})`,
    });
  } else {
    report.status = 'ai_failed';
    report.aiAnalysis = {
      ...(report.aiAnalysis?.toObject?.() ?? {}),
      status: 'failed',
      errorMessage: aiResult.errorMessage,
      humanReviewRequired: true,
    };
    await report.save();
    await ProblemActivityLog.create({
      companyId: req.companyId,
      problemReportId: report._id,
      action: 'ai_analysis_retried_failed',
      fromStatus: prevStatus,
      toStatus: 'ai_failed',
      performedBy: req.user._id,
      performedByRole: req.user.role,
      reason: String(aiResult.errorMessage || 'AI retry failed').slice(0, 300),
    });
  }

  await report.populate(reportPopulate);

  return res.json({
    message: aiResult.ok
      ? 'AI triage suggestion completed.'
      : `AI analysis failed again: ${aiResult.errorMessage}`,
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}

// --- GET /api/problems/my (Worker: own reports + reports assigned to them) ---
export async function listMyProblemReports(req, res) {
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).populate({
    path: 'assignedSiteId',
    select: 'name code address projectId',
    populate: { path: 'projectId', select: 'name code' },
  });

  if (!worker) {
    throw new AppError(
      404,
      'No worker profile is linked to your account yet. Contact your Company Admin.'
    );
  }

  const filter = {
    companyId: req.companyId,
    $or: [
      { reportedByUserId: req.user._id },
      { currentAssigneeUserId: req.user._id },
      { currentAssigneeWorkerId: worker._id },
    ],
  };

  if (req.query.status) {
    const st = String(req.query.status);
    if (!PROBLEM_STATUSES.includes(st)) {
      throw new AppError(400, 'Invalid status filter.');
    }
    filter.status = st;
  }

  const reports = await ProblemReport.find(filter)
    .populate(reportPopulate)
    .sort({ createdAt: -1 })
    .limit(100);

  return res.json({
    count: reports.length,
    cloudinaryConfigured: isCloudinaryConfigured(),
    workerContext: {
      workerId: worker._id,
      workerCode: worker.workerCode,
      workerName: worker.name,
      site: worker.assignedSiteId
        ? {
            id: worker.assignedSiteId._id,
            name: worker.assignedSiteId.name,
            code: worker.assignedSiteId.code,
          }
        : null,
      project: worker.assignedSiteId?.projectId
        ? {
            id: worker.assignedSiteId.projectId._id,
            name: worker.assignedSiteId.projectId.name,
            code: worker.assignedSiteId.projectId.code,
          }
        : null,
    },
    reports: reports.map((r) =>
      serializeProblemReport(r, { viewerRole: 'worker' })
    ),
  });
}

// --- GET /api/problems (Admin: all company; Site Manager: assigned sites only) ---
export async function listProblemReports(req, res) {
  const filter = { companyId: req.companyId };

  if (req.user.role === 'site_manager') {
    const allowedSiteIds = await getManagerAssignedSiteIds(
      req.companyId,
      req.user._id
    );
    if (allowedSiteIds.length === 0) {
      return res.json({ count: 0, reports: [] });
    }
    if (req.query.siteId) {
      const sid = String(req.query.siteId);
      assertValidObjectId(sid, 'site ID');
      if (!allowedSiteIds.some((id) => String(id) === sid)) {
        throw new AppError(403, 'Access denied. You are not assigned to this site.');
      }
      filter.siteId = sid;
    } else {
      filter.siteId = { $in: allowedSiteIds };
    }
  } else if (req.query.siteId) {
    assertValidObjectId(String(req.query.siteId), 'site ID');
    filter.siteId = String(req.query.siteId);
  }

  if (req.query.status) {
    const st = String(req.query.status);
    if (!PROBLEM_STATUSES.includes(st)) {
      throw new AppError(400, 'Invalid status filter.');
    }
    filter.status = st;
  }

  if (req.query.category) {
    const cat = String(req.query.category);
    if (!PROBLEM_CATEGORIES.includes(cat)) {
      throw new AppError(400, 'Invalid category filter.');
    }
    filter.category = cat;
  }

  if (req.query.search && String(req.query.search).trim()) {
    const q = String(req.query.search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { title: { $regex: q, $options: 'i' } },
      { description: { $regex: q, $options: 'i' } },
    ];
  }

  const [reports, statusAgg] = await Promise.all([
    ProblemReport.find(filter)
      .populate(reportPopulate)
      .sort({ createdAt: -1 })
      .limit(150),
    ProblemReport.aggregate([
      {
        $match: {
          companyId: new mongoose.Types.ObjectId(req.companyId),
          ...(req.user.role === 'site_manager' && filter.siteId
            ? {
                siteId:
                  typeof filter.siteId === 'string'
                    ? new mongoose.Types.ObjectId(filter.siteId)
                    : filter.siteId,
              }
            : {}),
        },
      },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const countsByStatus = Object.fromEntries(PROBLEM_STATUSES.map((s) => [s, 0]));
  for (const row of statusAgg) {
    countsByStatus[row._id] = row.count;
  }

  return res.json({
    count: reports.length,
    countsByStatus,
    cloudinaryConfigured: isCloudinaryConfigured(),
    reports: reports.map((r) =>
      serializeProblemReport(r, { viewerRole: req.user.role })
    ),
  });
}

// --- GET /api/problems/:id (RBAC-checked single report + activity log) ---
export async function getProblemReportById(req, res) {
  const { id } = req.params;
  assertValidObjectId(id, 'problem report ID');

  const report = await ProblemReport.findOne({
    _id: id,
    companyId: req.companyId,
  }).populate(reportPopulate);

  if (!report) {
    throw new AppError(404, 'Problem report not found.');
  }

  if (req.user.role === 'site_manager') {
    const managerId = report.siteId?.assignedManagerId;
    if (!managerId || String(managerId) !== String(req.user._id)) {
      throw new AppError(
        403,
        'Access denied. You can only view problem reports for your assigned sites.'
      );
    }
  } else if (req.user.role === 'worker') {
    const worker = await Worker.findOne({
      companyId: req.companyId,
      userId: req.user._id,
    }).select('_id');

    const isReporter =
      String(report.reportedByUserId?._id || report.reportedByUserId) ===
      String(req.user._id);
    const isAssignedUser =
      report.currentAssigneeUserId &&
      String(report.currentAssigneeUserId._id || report.currentAssigneeUserId) ===
        String(req.user._id);
    const isAssignedWorker =
      worker &&
      report.currentAssigneeWorkerId &&
      String(report.currentAssigneeWorkerId._id || report.currentAssigneeWorkerId) ===
        String(worker._id);

    if (!isReporter && !isAssignedUser && !isAssignedWorker) {
      throw new AppError(
        403,
        'Access denied. You can only view your own reports or reports assigned to you.'
      );
    }
  }

  const [activityLogs, assignments] = await Promise.all([
    ProblemActivityLog.find({
      companyId: req.companyId,
      problemReportId: report._id,
    })
      .populate('performedBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(50),
    ProblemAssignment.find({
      companyId: req.companyId,
      problemReportId: report._id,
    })
      .populate('assigneeUserId', 'name role')
      .populate('assigneeWorkerId', 'workerCode name designation')
      .populate('assignedBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(20),
  ]);

  return res.json({
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
    activityLogs: activityLogs.map((l) => l.toJSON()),
    assignments: assignments.map((a) => a.toJSON()),
  });
}

// --- Helper: assert Admin or assigned Site Manager access ---
async function loadReportForSupervisor(req, id) {
  assertValidObjectId(id, 'problem report ID');
  const report = await ProblemReport.findOne({
    _id: id,
    companyId: req.companyId,
  }).populate('siteId', 'name assignedManagerId');
  if (!report) throw new AppError(404, 'Problem report not found.');
  if (
    req.user.role === 'site_manager' &&
    String(report.siteId?.assignedManagerId) !== String(req.user._id)
  ) {
    throw new AppError(
      403,
      'Access denied. Site Managers can only manage problem reports on their assigned sites.'
    );
  }
  return report;
}

// --- Helper: assert assignee or supervisor access (for start / resolve) ---
async function loadReportForAssigneeOrSupervisor(req, id) {
  assertValidObjectId(id, 'problem report ID');
  const report = await ProblemReport.findOne({
    _id: id,
    companyId: req.companyId,
  }).populate('siteId', 'name assignedManagerId');
  if (!report) throw new AppError(404, 'Problem report not found.');

  if (req.user.role === 'company_admin') return report;

  if (req.user.role === 'site_manager') {
    if (String(report.siteId?.assignedManagerId) !== String(req.user._id)) {
      throw new AppError(
        403,
        'Access denied. You are not assigned to this site.'
      );
    }
    return report;
  }

  // Worker: ONLY if assigned to this report!
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).select('_id');
  const isAssignedUser =
    report.currentAssigneeUserId &&
    String(report.currentAssigneeUserId) === String(req.user._id);
  const isAssignedWorker =
    worker &&
    report.currentAssigneeWorkerId &&
    String(report.currentAssigneeWorkerId) === String(worker._id);

  if (!isAssignedUser && !isAssignedWorker) {
    throw new AppError(
      403,
      'Access denied. Workers can only update problem reports assigned to them.'
    );
  }
  return report;
}

// --- PATCH /api/problems/:id/review (Admin or assigned Site Manager; works even if ai_failed!) ---
export async function reviewProblemReport(req, res) {
  const report = await loadReportForSupervisor(req, req.params.id);
  const { correctedCategory, correctedSeverity, reviewNotes } = req.validatedBody;

  if (['closed', 'rejected'].includes(report.status)) {
    throw new AppError(
      400,
      `Cannot review a report that is already ${report.status}.`
    );
  }

  const prevStatus = report.status;
  report.adminReview = {
    ...(report.adminReview?.toObject?.() ?? {}),
    reviewedBy: req.user._id,
    reviewedAt: new Date(),
    correctedCategory: correctedCategory || report.adminReview?.correctedCategory || '',
    correctedSeverity: correctedSeverity || report.adminReview?.correctedSeverity || '',
    reviewNotes: reviewNotes ?? report.adminReview?.reviewNotes ?? '',
  };

  if (['submitted', 'ai_processing', 'ai_completed', 'ai_failed'].includes(report.status)) {
    report.status = 'under_review';
  }

  await report.save();
  await ProblemActivityLog.create({
    companyId: req.companyId,
    problemReportId: report._id,
    action: 'admin_reviewed',
    fromStatus: prevStatus,
    toStatus: report.status,
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason: reviewNotes || 'Reviewed problem report',
    metadata: {
      correctedCategory: report.adminReview.correctedCategory,
      correctedSeverity: report.adminReview.correctedSeverity,
    },
  });

  await report.populate(reportPopulate);
  return res.json({
    message: 'Review saved (AI suggestion preserved separately).',
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}

// --- POST /api/problems/:id/assign (Admin or assigned Site Manager) ---
export async function assignProblemReport(req, res) {
  const report = await loadReportForSupervisor(req, req.params.id);
  const { assigneeType, assigneeId, notes } = req.validatedBody;
  assertValidObjectId(assigneeId, 'assignee ID');

  if (['resolved', 'closed', 'rejected'].includes(report.status)) {
    throw new AppError(
      400,
      `Cannot assign a report that is already ${report.status}.`
    );
  }

  let assigneeUserId = null;
  let assigneeWorkerId = null;
  let assigneeLabel = '';

  if (assigneeType === 'site_manager') {
    const mgr = await User.findOne({
      _id: assigneeId,
      companyId: req.companyId,
      role: 'site_manager',
      isActive: true,
    }).select('_id name');
    if (!mgr) {
      throw new AppError(400, 'Selected Site Manager not found or is inactive.');
    }
    assigneeUserId = mgr._id;
    assigneeLabel = `${mgr.name} (Site Manager)`;
  } else {
    const worker = await Worker.findOne({
      _id: assigneeId,
      companyId: req.companyId,
      status: 'active',
    }).select('_id name workerCode assignedSiteId userId');
    if (!worker) {
      throw new AppError(400, 'Selected worker not found or is inactive.');
    }
    const reportSiteId = report.siteId?._id || report.siteId;
    if (String(worker.assignedSiteId) !== String(reportSiteId)) {
      throw new AppError(
        400,
        `Worker ${worker.name} is not assigned to this site. Assign an active worker from the same site.`
      );
    }
    assigneeWorkerId = worker._id;
    assigneeUserId = worker.userId || null;
    assigneeLabel = `${worker.name} (${worker.workerCode})`;
  }

  await ProblemAssignment.updateMany(
    { companyId: req.companyId, problemReportId: report._id, isActive: true },
    { $set: { isActive: false } }
  );

  await ProblemAssignment.create({
    companyId: req.companyId,
    problemReportId: report._id,
    assigneeType,
    assigneeUserId,
    assigneeWorkerId,
    assignedBy: req.user._id,
    notes: notes || '',
    isActive: true,
  });

  const prevStatus = report.status;
  report.currentAssigneeType = assigneeType;
  report.currentAssigneeUserId = assigneeUserId;
  report.currentAssigneeWorkerId = assigneeWorkerId;
  if (report.status !== 'in_progress') {
    report.status = 'assigned';
  }
  await report.save();

  await ProblemActivityLog.create({
    companyId: req.companyId,
    problemReportId: report._id,
    action: 'problem_assigned',
    fromStatus: prevStatus,
    toStatus: report.status,
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason: notes || `Assigned to ${assigneeLabel}`,
    metadata: { assigneeType, assigneeUserId, assigneeWorkerId },
  });

  await report.populate(reportPopulate);

  await notifyProblemEvent({
    companyId: req.companyId,
    report,
    type: 'problem_assigned',
    title: 'Problem Report Assigned',
    message: `"${report.title}" was assigned to ${assigneeLabel}.`,
    excludeUserId: req.user._id,
  });

  return res.json({
    message: `Assigned to ${assigneeLabel}.`,
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}

// --- POST /api/problems/:id/start (Assigned Worker, assigned Site Manager, or Admin) ---
export async function startProblemProgress(req, res) {
  const report = await loadReportForAssigneeOrSupervisor(req, req.params.id);

  const allowedFrom =
    req.user.role === 'worker'
      ? ['assigned']
      : ['assigned', 'under_review'];

  if (!allowedFrom.includes(report.status)) {
    throw new AppError(
      400,
      `Cannot start work from status "${report.status}".`
    );
  }

  const prevStatus = report.status;
  report.status = 'in_progress';
  await report.save();

  await ProblemActivityLog.create({
    companyId: req.companyId,
    problemReportId: report._id,
    action: 'work_started',
    fromStatus: prevStatus,
    toStatus: 'in_progress',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason: 'Moved problem report to In Progress',
  });

  await report.populate(reportPopulate);
  return res.json({
    message: 'Problem report marked In Progress.',
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}

// --- POST /api/problems/:id/resolve (Assigned Worker, assigned Site Manager, or Admin) ---
export async function resolveProblemReport(req, res) {
  const report = await loadReportForAssigneeOrSupervisor(req, req.params.id);
  const { notes } = req.validatedBody;
  const files = req.files || [];

  const allowedFrom =
    req.user.role === 'worker'
      ? ['in_progress']
      : ['in_progress', 'assigned'];

  if (!allowedFrom.includes(report.status)) {
    throw new AppError(
      400,
      `Cannot mark resolved from status "${report.status}". Move it to In Progress first.`
    );
  }

  const afterPhotos = [];
  if (files.length > 0) {
    if (!isCloudinaryConfigured()) {
      throw new AppError(
        503,
        'Cloudinary is not configured yet for after-repair photo uploads.'
      );
    }
    for (const file of files) {
      const ref = await uploadPrivateProblemImage({
        buffer: file.buffer,
        companyId: req.companyId,
        reportId: report._id,
        folderSuffix: 'resolution',
        uploadedBy: req.user._id,
      });
      afterPhotos.push(ref);
    }
  }

  const prevStatus = report.status;
  report.status = 'resolved';
  report.resolution = {
    ...(report.resolution?.toObject?.() ?? {}),
    notes,
    afterPhotos: [
      ...(report.resolution?.afterPhotos || []),
      ...afterPhotos,
    ].slice(0, 5),
    resolvedByUserId: req.user._id,
    resolvedAt: new Date(),
  };
  await report.save();

  await ProblemActivityLog.create({
    companyId: req.companyId,
    problemReportId: report._id,
    action: 'problem_resolved',
    fromStatus: prevStatus,
    toStatus: 'resolved',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason: notes,
    metadata: { afterPhotoCount: afterPhotos.length },
  });

  await report.populate(reportPopulate);

  await notifyProblemEvent({
    companyId: req.companyId,
    report,
    type: 'problem_resolved',
    title: 'Problem Report Resolved',
    message: `${req.user.name} marked "${report.title}" as Resolved. Ready for Admin verification.`,
    excludeUserId: req.user._id,
  });

  return res.json({
    message: 'Problem marked as Resolved. Awaiting Company Admin verification to close.',
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}

// --- POST /api/problems/:id/verify-close (COMPANY ADMIN ONLY!) ---
export async function verifyAndCloseProblemReport(req, res) {
  const report = await loadReportForSupervisor(req, req.params.id);
  const { notes } = req.validatedBody;

  if (report.status !== 'resolved') {
    throw new AppError(
      400,
      `Only a Resolved report can be verified and closed (current status: ${report.status}).`
    );
  }

  const now = new Date();
  report.status = 'closed';
  report.resolution = {
    ...(report.resolution?.toObject?.() ?? {}),
    verifiedByAdminId: req.user._id,
    verifiedAt: now,
    closedAt: now,
  };
  await report.save();

  await ProblemActivityLog.create({
    companyId: req.companyId,
    problemReportId: report._id,
    action: 'admin_verified_closed',
    fromStatus: 'resolved',
    toStatus: 'closed',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason: notes || 'Verified resolution and closed report',
  });

  await report.populate(reportPopulate);

  await notifyProblemEvent({
    companyId: req.companyId,
    report,
    type: 'problem_closed',
    title: 'Problem Report Verified & Closed',
    message: `Admin verified and closed "${report.title}".`,
    excludeUserId: req.user._id,
  });

  return res.json({
    message: 'Problem report verified and closed.',
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}

// --- POST /api/problems/:id/reopen (Admin or assigned Site Manager; requires reason) ---
export async function reopenProblemReport(req, res) {
  const report = await loadReportForSupervisor(req, req.params.id);
  const { reason } = req.validatedBody;

  if (report.status !== 'resolved') {
    throw new AppError(
      400,
      'Only a Resolved report can be reopened to In Progress.'
    );
  }

  report.status = 'in_progress';
  await report.save();

  await ProblemActivityLog.create({
    companyId: req.companyId,
    problemReportId: report._id,
    action: 'problem_reopened',
    fromStatus: 'resolved',
    toStatus: 'in_progress',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason,
  });

  await report.populate(reportPopulate);
  return res.json({
    message: 'Problem report reopened to In Progress.',
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}

// --- POST /api/problems/:id/reject (Admin or assigned Site Manager; requires reason) ---
export async function rejectProblemReport(req, res) {
  const report = await loadReportForSupervisor(req, req.params.id);
  const { reason } = req.validatedBody;

  const rejectable = [
    'submitted',
    'ai_completed',
    'ai_failed',
    'under_review',
    'assigned',
  ];
  if (!rejectable.includes(report.status)) {
    throw new AppError(
      400,
      `Cannot reject a report with status "${report.status}".`
    );
  }

  const prevStatus = report.status;
  report.status = 'rejected';
  report.adminReview = {
    ...(report.adminReview?.toObject?.() ?? {}),
    reviewedBy: req.user._id,
    reviewedAt: new Date(),
    rejectionReason: reason,
  };
  await report.save();

  await ProblemActivityLog.create({
    companyId: req.companyId,
    problemReportId: report._id,
    action: 'problem_rejected',
    fromStatus: prevStatus,
    toStatus: 'rejected',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason,
  });

  await report.populate(reportPopulate);

  await notifyProblemEvent({
    companyId: req.companyId,
    report,
    type: 'problem_status_updated',
    title: 'Problem Report Rejected',
    message: `"${report.title}" was rejected: ${reason}`,
    excludeUserId: req.user._id,
  });

  return res.json({
    message: 'Problem report rejected.',
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}

// ============================================================================
// STAGE 4: PER-REPORT MESSAGING (Text + Private Images + Read Status + Socket.IO)
// ============================================================================

async function assertProblemParticipant(req, reportId) {
  assertValidObjectId(reportId, 'problem report ID');
  const report = await ProblemReport.findOne({
    _id: reportId,
    companyId: req.companyId,
  }).populate('siteId', 'name assignedManagerId');

  if (!report) throw new AppError(404, 'Problem report not found.');

  if (req.user.role === 'company_admin') return report;

  if (req.user.role === 'site_manager') {
    if (String(report.siteId?.assignedManagerId) !== String(req.user._id)) {
      throw new AppError(
        403,
        'Access denied. You can only access chat for reports on your assigned sites.'
      );
    }
    return report;
  }

  // Worker: ONLY if reporter OR current assignee!
  const worker = await Worker.findOne({
    companyId: req.companyId,
    userId: req.user._id,
  }).select('_id');

  const isReporter = String(report.reportedByUserId) === String(req.user._id);
  const isAssignedUser =
    report.currentAssigneeUserId &&
    String(report.currentAssigneeUserId) === String(req.user._id);
  const isAssignedWorker =
    worker &&
    report.currentAssigneeWorkerId &&
    String(report.currentAssigneeWorkerId) === String(worker._id);

  if (!isReporter && !isAssignedUser && !isAssignedWorker) {
    throw new AppError(
      403,
      'Access denied. You can only view or send messages on your own or assigned problem reports.'
    );
  }
  return report;
}

function serializeProblemMessage(m) {
  return {
    id: m._id,
    problemReportId: m.problemReportId,
    sender:
      m.senderId && typeof m.senderId === 'object' && m.senderId._id
        ? { id: m.senderId._id, name: m.senderId.name, role: m.senderId.role }
        : { id: m.senderId, name: 'User', role: m.senderRole },
    senderRole: m.senderRole,
    text: m.text || '',
    attachments: attachSignedUrls(m.attachments || []),
    readBy: (m.readBy || []).map((r) => ({
      userId: String(r.userId?._id || r.userId),
      readAt: r.readAt,
    })),
    createdAt: m.createdAt,
  };
}

// --- GET /api/problems/:id/messages ---
export async function listProblemMessages(req, res) {
  const report = await assertProblemParticipant(req, req.params.id);

  const messages = await ProblemMessage.find({
    companyId: req.companyId,
    problemReportId: report._id,
  })
    .populate('senderId', 'name role')
    .sort({ createdAt: 1 })
    .limit(200);

  return res.json({
    count: messages.length,
    messages: messages.map(serializeProblemMessage),
  });
}

// --- POST /api/problems/:id/messages (Text + up to 5 private images) ---
export async function sendProblemMessage(req, res) {
  const report = await assertProblemParticipant(req, req.params.id);
  const text = String(req.body?.text || '').trim();
  const files = req.files || [];

  if (!text && files.length === 0) {
    throw new AppError(400, 'Please enter a message or attach at least one image.');
  }
  if (text.length > 2000) {
    throw new AppError(400, 'Message cannot exceed 2000 characters.');
  }

  const uploadedAttachments = [];
  if (files.length > 0) {
    if (!isCloudinaryConfigured()) {
      throw new AppError(
        503,
        'Cloudinary is not configured yet for chat image uploads.'
      );
    }
    for (const file of files) {
      const ref = await uploadPrivateProblemImage({
        buffer: file.buffer,
        companyId: req.companyId,
        reportId: report._id,
        folderSuffix: 'chat',
        uploadedBy: req.user._id,
      });
      uploadedAttachments.push(ref);
    }
  }

  const msg = await ProblemMessage.create({
    companyId: req.companyId,
    problemReportId: report._id,
    senderId: req.user._id,
    senderRole: req.user.role,
    text,
    attachments: uploadedAttachments,
    readBy: [{ userId: req.user._id, readAt: new Date() }],
  });

  await msg.populate('senderId', 'name role');
  const serialized = serializeProblemMessage(msg);

  // Real-time Socket.IO delivery to all server-authorized participants
  try {
    const { allIds } = await getProblemParticipantUserIds({
      companyId: req.companyId,
      report,
    });
    for (const uid of allIds) {
      emitToUser(uid, 'problem:message', serialized);
    }
  } catch (err) {
    console.error('[PROBLEM CHAT EMIT ERROR]', err.message);
  }

  // Notification to other participants
  const preview = text ? text.slice(0, 80) : `Sent ${uploadedAttachments.length} photo(s)`;
  await notifyProblemEvent({
    companyId: req.companyId,
    report,
    type: 'problem_message',
    title: `New message on "${report.title.slice(0, 40)}"`,
    message: `${req.user.name}: ${preview}`,
    excludeUserId: req.user._id,
  });

  return res.status(201).json({
    message: 'Message sent.',
    data: serialized,
  });
}

// --- PATCH /api/problems/:id/messages/read ---
export async function markProblemMessagesRead(req, res) {
  const report = await assertProblemParticipant(req, req.params.id);
  const now = new Date();

  await ProblemMessage.updateMany(
    {
      companyId: req.companyId,
      problemReportId: report._id,
      'readBy.userId': { $ne: req.user._id },
    },
    {
      $push: { readBy: { userId: req.user._id, readAt: now } },
    }
  );

  try {
    const { allIds } = await getProblemParticipantUserIds({
      companyId: req.companyId,
      report,
    });
    for (const uid of allIds) {
      emitToUser(uid, 'problem:messages_read', {
        problemReportId: String(report._id),
        userId: String(req.user._id),
        readAt: now.toISOString(),
      });
    }
  } catch {
    // ignore
  }

  return res.json({ message: 'Messages marked as read.' });
}

// ============================================================================
// STAGE 5: CREATE LINKED REPAIR TASK FROM PROBLEM REPORT
// ============================================================================
export async function createLinkedTaskFromProblem(req, res) {
  const report = await loadReportForSupervisor(req, req.params.id);

  if (report.linkedTaskId) {
    throw new AppError(
      409,
      'A repair task is already linked to this problem report.'
    );
  }
  if (['closed', 'rejected'].includes(report.status)) {
    throw new AppError(
      400,
      `Cannot create a repair task for a ${report.status} report.`
    );
  }

  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const startDate = req.body?.startDate ? new Date(req.body.startDate) : new Date(todayStr);
  const defaultDeadline = new Date(startDate.getTime() + 3 * 86400000);
  const deadline = req.body?.deadline ? new Date(req.body.deadline) : defaultDeadline;

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(deadline.getTime())) {
    throw new AppError(400, 'Invalid start date or deadline.');
  }
  if (deadline < startDate) {
    throw new AppError(400, 'Deadline cannot be before start date.');
  }

  const effectiveSeverity =
    report.adminReview?.correctedSeverity || report.aiAnalysis?.severity || 'Medium';
  const priorityMap = {
    Low: 'Low',
    Medium: 'Medium',
    High: 'High',
    Critical: 'Urgent',
  };
  const priority = priorityMap[effectiveSeverity] || 'Medium';

  const assignedWorkerIds = report.currentAssigneeWorkerId
    ? [report.currentAssigneeWorkerId]
    : [];

  const task = await Task.create({
    companyId: req.companyId,
    projectId: report.projectId,
    siteId: report.siteId?._id || report.siteId,
    title: `Repair: ${report.title}`.slice(0, 150),
    description: report.description,
    assignedWorkerIds,
    priority,
    startDate,
    deadline,
    status: assignedWorkerIds.length > 0 ? 'Assigned' : 'Pending',
    createdBy: req.user._id,
    problemReportId: report._id,
  });

  report.linkedTaskId = task._id;
  await report.save();

  await ProblemActivityLog.create({
    companyId: req.companyId,
    problemReportId: report._id,
    action: 'repair_task_created',
    fromStatus: report.status,
    toStatus: report.status,
    performedBy: req.user._id,
    performedByRole: req.user.role,
    reason: `Created linked repair task "${task.title}"`,
    metadata: { taskId: String(task._id) },
  });

  if (assignedWorkerIds.length > 0) {
    await notifyWorkersForTask({
      companyId: req.companyId,
      workerIds: assignedWorkerIds,
      type: 'task_assigned',
      taskTitle: task.title,
      status: task.status,
    });
  }

  await report.populate(reportPopulate);
  return res.status(201).json({
    message: 'Linked repair task created in Task Management.',
    task: task.toJSON(),
    report: serializeProblemReport(report, { viewerRole: req.user.role }),
  });
}
