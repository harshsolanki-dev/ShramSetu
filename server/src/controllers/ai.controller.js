import { env } from '../config/env.js';
import { ALLOWED_AI_TOOL_NAMES } from '../services/aiTools.service.js';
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

// GET /api/ai/status (Company Admin only)
export async function getAiStatus(_req, res) {
  return res.json({
    configured: Boolean(env.geminiApiKey),
    model: env.geminiModel,
    readOnly: true,
    availableTools: ALLOWED_AI_TOOL_NAMES,
    exampleQuestions: EXAMPLE_QUESTIONS,
  });
}

// POST /api/ai/chat (Company Admin only, rate-limited)
export async function chatWithAi(req, res) {
  const { question } = req.validatedBody;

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

  const result = await runAiAssistant({
    question,
    companyId: req.companyId, // ALWAYS from authenticated admin, never from request body
    companyName: req.company?.name || 'Your Company',
  });

  return res.json({
    answer: result.answer,
    toolsUsed: result.toolsUsed,
    model: result.model,
    asOf: new Date().toISOString(),
  });
}
