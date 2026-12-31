import { env } from '../config/env.js';
import Site from '../models/site.model.js';
import { getAllowedAiToolNames } from '../services/aiTools.service.js';
import { runAiAssistant } from '../services/gemini.service.js';

export const EXAMPLE_QUESTIONS = [
  "Give me today's attendance summary.",
  'What is our payroll total and pending salary balance this month?',
  'Summarize salary advances for this month.',
  'Which materials are low in stock right now?',
  'Show delayed milestones and site progress percentages.',
  'List overdue tasks and open safety incidents.',
  'Summarize open site problem reports and high-severity issues.',
];

export const MANAGER_EXAMPLE_QUESTIONS = [
  "Give me today's attendance summary for my assigned sites.",
  'Which materials are low in stock at my sites?',
  'Show delayed milestones and site progress for my sites.',
  'List overdue tasks and open safety incidents at my sites.',
  'Summarize open site problem reports for my assigned sites.',
];

// GET /api/ai/status (Company Admin & Site Manager)
export async function getAiStatus(req, res) {
  const isManager = req.user.role === 'site_manager';
  return res.json({
    configured: Boolean(env.geminiApiKey),
    model: env.geminiModel,
    readOnly: true,
    scope: isManager ? 'assigned_sites' : 'company',
    availableTools: getAllowedAiToolNames(req.user.role),
    exampleQuestions: isManager ? MANAGER_EXAMPLE_QUESTIONS : EXAMPLE_QUESTIONS,
  });
}

// POST /api/ai/chat (Company Admin & Site Manager, rate-limited)
export async function chatWithAi(req, res) {
  const { question } = req.validatedBody;
  const isManager = req.user.role === 'site_manager';

  // Hard read-only refusal before even calling Gemini if the user explicitly asks to delete/modify records
  const destructivePattern =
    /\b(delete|remove|drop|wipe|erase|truncate|update|modify|edit|change|approve|reopen|reverse|insert|create)\b.*\b(record|records|worker|workers|payroll|payment|payments|advance|advances|task|tasks|milestone|milestones|stock|inventory|incident|incidents|user|users|database|data)\b/i;

  if (destructivePattern.test(question)) {
    return res.json({
      answer:
        'I am a strictly read-only assistant and cannot create, modify, approve, reverse, or delete any records. Please make changes directly in the corresponding ShramSetu module page.',
      toolsUsed: [],
      model: env.geminiModel,
      readOnlyRefusal: true,
      asOf: new Date().toISOString(),
    });
  }

  // Hard financial-data refusal for Site Managers before calling Gemini
  if (
    isManager &&
    /\b(payroll|salary|salaries|wage|wages|advance|advances|budget|budgets|payment|payments|pay slip|payslip|purchase price|cost)\b/i.test(
      question
    )
  ) {
    return res.json({
      answer:
        'Payroll, wages, salary payments, advances, and budgets are restricted to Company Admins. As a Site Manager, you can ask me about attendance, low stock, milestones, tasks, safety incidents, and site problem reports for your assigned sites.',
      toolsUsed: [],
      model: env.geminiModel,
      readOnlyRefusal: true,
      asOf: new Date().toISOString(),
    });
  }

  let assignedSiteIds = null;
  if (isManager) {
    const sites = await Site.find({
      companyId: req.companyId,
      assignedManagerId: req.user._id,
      isArchived: false,
    }).select('_id');
    assignedSiteIds = sites.map((s) => s._id);
  }

  const result = await runAiAssistant({
    question,
    companyId: req.companyId, // ALWAYS from authenticated user, never from request body
    companyName: req.company?.name || 'Your Company',
    role: req.user.role,
    assignedSiteIds,
  });

  return res.json({
    answer: result.answer,
    toolsUsed: result.toolsUsed,
    model: result.model,
    asOf: new Date().toISOString(),
  });
}
