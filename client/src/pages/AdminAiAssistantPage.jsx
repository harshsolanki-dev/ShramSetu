import { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  Database,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import SafeMarkdown from '@/components/SafeMarkdown';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

const DEFAULT_EXAMPLES = [
  "Give me today's attendance summary.",
  'What is our payroll total and pending salary balance this month?',
  'Summarize salary advances for this month.',
  'Which materials are low in stock right now?',
  'Show delayed milestones and site progress percentages.',
  'List overdue tasks and open safety incidents.',
];

const DEFAULT_MANAGER_EXAMPLES = [
  "Give me today's attendance summary for my assigned sites.",
  'Which materials are low in stock at my sites?',
  'Show delayed milestones and site progress for my sites.',
  'List overdue tasks and open safety incidents at my sites.',
  'Summarize open site problem reports for my assigned sites.',
];

export default function AdminAiAssistantPage() {
  const { user, company } = useAuth();
  const isManager = user?.role === 'site_manager';
  const [status, setStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    apiRequest('/ai/status')
      .then((res) => setStatus(res))
      .catch((err) => setError(err.message || 'Could not check AI Assistant status.'))
      .finally(() => setStatusLoading(false));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const askQuestion = async (rawQuestion) => {
    const question = rawQuestion.trim();
    if (!question || sending) return;

    setError('');
    setInput('');
    setMessages((prev) => [
      ...prev,
      { id: `${Date.now()}-u`, role: 'user', text: question },
    ]);
    setSending(true);

    try {
      const res = await apiRequest('/ai/chat', {
        method: 'POST',
        body: { question },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          text: res.answer,
          toolsUsed: res.toolsUsed || [],
          readOnlyRefusal: Boolean(res.readOnlyRefusal),
          model: res.model,
        },
      ]);
    } catch (err) {
      setError(err.message || 'Could not get a response from AI Assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    askQuestion(input);
  };

  const examples =
    status?.exampleQuestions ||
    (isManager ? DEFAULT_MANAGER_EXAMPLES : DEFAULT_EXAMPLES);

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                AI Assistant
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                {isManager ? 'Read-Only · Assigned Sites Only' : 'Read-Only · Admin Only'}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {isManager ? (
                <>
                  Ask questions about your assigned sites in <strong>{company?.name}</strong>. All figures come from the backend (no financial/payroll data).
                </>
              ) : (
                <>
                  Ask questions about <strong>{company?.name}</strong>. All numbers are calculated by the backend from your company&apos;s records—the AI only explains them.
                </>
              )}
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chat
            </button>
          )}
        </div>

        {!statusLoading && status && !status.configured && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Gemini API key not configured yet</p>
              <p className="mt-0.5 text-xs text-amber-800">
                Add <code className="rounded bg-amber-100 px-1 py-0.5">GEMINI_API_KEY=...</code> (and optional{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5">GEMINI_MODEL=gemini-3.5-flash-lite</code>) to{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5">server/.env</code> and restart the backend server.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Chat Container */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="min-h-[380px] max-h-[540px] space-y-4 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="py-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h2 className="mt-3 text-base font-bold text-slate-900">
                  Ask ShramSetu AI
                </h2>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                  {isManager
                    ? 'Uses fixed read-only backend functions for your assigned sites: attendance, low stock, delayed milestones, overdue tasks, open safety incidents, and site problem reports.'
                    : 'Uses fixed read-only backend functions for attendance, payroll, pending payments, advances, low stock, delayed milestones, overdue tasks, open incidents, and site problem reports.'}
                </p>

                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {examples.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={sending}
                      onClick={() => askQuestion(q)}
                      className="rounded-full border border-amber-200 bg-amber-50/70 px-3.5 py-1.5 text-xs font-medium text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                      m.role === 'user'
                        ? 'bg-amber-600 text-white'
                        : m.readOnlyRefusal
                        ? 'border border-amber-200 bg-amber-50 text-amber-900'
                        : 'border border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    {m.role === 'assistant' ? (
                      <SafeMarkdown text={m.text} />
                    ) : (
                      <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                    )}
                    {m.role === 'assistant' && m.toolsUsed?.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2 text-[10px] text-slate-500">
                        <Database className="h-3 w-3 text-amber-600" />
                        <span>Backend data:</span>
                        {m.toolsUsed.map((t) => (
                          <span
                            key={t}
                            className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-700 ring-1 ring-slate-200"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                  Fetching backend figures &amp; generating explanation...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-slate-200 bg-slate-50/60 p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={600}
              placeholder={
                isManager
                  ? 'Ask about attendance, low stock, milestones, tasks, safety incidents, or site problems...'
                  : 'Ask about attendance, payroll, pending salary, advances, low stock, milestones, tasks, safety, or site problems...'
              }
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
            <button
              type="submit"
              disabled={sending || input.trim().length < 3}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Ask
            </button>
          </form>
        </div>

        {/* Example chips always reachable */}
        {messages.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {examples.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => askQuestion(q)}
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-600 hover:border-amber-300 hover:text-amber-800 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
