import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Image as ImageIcon,
  Send,
  Loader2,
  RefreshCw,
  X,
  MapPin,
  AlertCircle,
  CheckCircle2,
  Play,
  Wrench,
  MessageSquare,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import ProblemChatPanel from '@/components/ProblemChatPanel';
import { apiRequest } from '@/lib/api';

const CATEGORIES = [
  ['wall_concrete', 'Wall / Concrete'],
  ['water_leakage', 'Water Leakage'],
  ['plumbing', 'Plumbing'],
  ['electrical', 'Electrical'],
  ['material_damage', 'Material Damage'],
  ['safety', 'Safety Hazard'],
  ['other_unidentified', 'Other / Unidentified'],
];

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES);

const STATUS_BADGE = {
  submitted: ['Submitted', 'bg-slate-100 text-slate-700'],
  ai_processing: ['AI Analyzing', 'bg-sky-100 text-sky-800'],
  ai_completed: ['AI Reviewed', 'bg-indigo-100 text-indigo-800'],
  ai_failed: ['AI Failed', 'bg-amber-100 text-amber-800'],
  under_review: ['Under Review', 'bg-amber-100 text-amber-800'],
  assigned: ['Assigned', 'bg-sky-100 text-sky-800'],
  in_progress: ['In Progress', 'bg-amber-100 text-amber-900'],
  resolved: ['Resolved', 'bg-emerald-100 text-emerald-800'],
  closed: ['Closed', 'bg-emerald-200 text-emerald-900'],
  rejected: ['Rejected', 'bg-rose-100 text-rose-700'],
};

const MAX_PHOTOS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function fmtDateTime(val) {
  if (!val) return '—';
  return new Date(val).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function WorkerProblemsPage() {
  const [reports, setReports] = useState([]);
  const [workerContext, setWorkerContext] = useState(null);
  const [cloudinaryConfigured, setCloudinaryConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [notLinked, setNotLinked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState(null);
  const [resolvingId, setResolvingId] = useState(null);
  const [openChatId, setOpenChatId] = useState(null);
  const [resolveNotes, setResolveNotes] = useState('');
  const [resolvePhotos, setResolvePhotos] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('wall_concrete');
  const [description, setDescription] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]); // [{ file, previewUrl }]
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotLinked(false);
    try {
      const data = await apiRequest('/problems/my');
      setReports(data.reports || []);
      setWorkerContext(data.workerContext || null);
      setCloudinaryConfigured(Boolean(data.cloudinaryConfigured));
    } catch (err) {
      if (err.status === 404) setNotLinked(true);
      else setError(err.message || 'Could not load your problem reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      selectedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
    };
  }, [selectedFiles]);

  const handleAddFiles = (fileList) => {
    setError('');
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const next = [...selectedFiles];
    for (const file of incoming) {
      if (next.length >= MAX_PHOTOS) {
        setError(`You can attach up to ${MAX_PHOTOS} photos per report.`);
        break;
      }
      if (!ALLOWED_TYPES.has(file.type)) {
        setError(`"${file.name}" skipped — only JPG, PNG, and WEBP images are allowed.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError(`"${file.name}" skipped — each photo must be 5 MB or smaller.`);
        continue;
      }
      next.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    setSelectedFiles(next);
  };

  const removeFile = (idx) => {
    setSelectedFiles((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(idx, 1);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return copy;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('category', category);
      fd.append('description', description.trim());
      for (const item of selectedFiles) {
        fd.append('photos', item.file);
      }

      const data = await apiRequest('/problems', {
        method: 'POST',
        body: fd,
      });

      setNotice(data.message || 'Problem report submitted.');
      setTitle('');
      setDescription('');
      setCategory('wall_concrete');
      selectedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      setSelectedFiles([]);
      await loadReports();
    } catch (err) {
      setError(err.message || 'Could not submit problem report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryAi = async (reportId) => {
    setRetryingId(reportId);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/problems/${reportId}/retry-ai`, {
        method: 'POST',
      });
      setNotice(data.message);
      await loadReports();
    } catch (err) {
      setError(err.message || 'Could not retry AI analysis.');
    } finally {
      setRetryingId(null);
    }
  };

  const handleWorkerStart = async (reportId) => {
    setRetryingId(reportId);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/problems/${reportId}/start`, { method: 'POST' });
      setNotice(data.message);
      await loadReports();
    } catch (err) {
      setError(err.message || 'Could not start work on report.');
    } finally {
      setRetryingId(null);
    }
  };

  const handleWorkerResolve = async (e, reportId) => {
    e.preventDefault();
    setRetryingId(reportId);
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('notes', resolveNotes.trim());
      for (const f of resolvePhotos) fd.append('afterPhotos', f);
      const data = await apiRequest(`/problems/${reportId}/resolve`, {
        method: 'POST',
        body: fd,
      });
      setResolvingId(null);
      setResolveNotes('');
      setResolvePhotos([]);
      setNotice(data.message);
      await loadReports();
    } catch (err) {
      setError(err.message || 'Could not submit resolution.');
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Report Site Problem
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Submit site issues with up to 5 photos from your camera or gallery and track resolution.
            </p>
          </div>
          <button
            type="button"
            onClick={loadReports}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {notice && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading && !workerContext ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading your site details...
          </div>
        ) : notLinked ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-amber-700" />
            <h2 className="mt-3 text-base font-bold text-slate-900">
              No worker profile linked yet
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ask your Company Admin to link your login account to your worker profile and site.
            </p>
          </div>
        ) : (
          <>
            {/* Auto-filled assignment context */}
            {workerContext && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
                <MapPin className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Worker: <strong>{workerContext.workerName}</strong> ({workerContext.workerCode})
                </span>
                <span>·</span>
                <span>
                  Site: <strong>{workerContext.site?.name || 'Not assigned'}</strong>
                </span>
                {workerContext.project?.name && (
                  <>
                    <span>·</span>
                    <span>
                      Project: <strong>{workerContext.project.name}</strong>
                    </span>
                  </>
                )}
              </div>
            )}

            {!cloudinaryConfigured && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>Photo storage not configured yet:</strong> You can submit text-only reports now. Once your admin adds Cloudinary credentials in{' '}
                  <code>server/.env</code>, private photo uploads will be active.
                </span>
              </div>
            )}

            {/* Mobile-friendly submission form */}
            <form
              onSubmit={handleSubmit}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
            >
              <h2 className="text-base font-bold text-slate-900">New Problem Report</h2>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Problem Title
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Water leaking from 2nd floor ceiling pipe"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {CATEGORIES.map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  required
                  minLength={5}
                  maxLength={2000}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe where the problem is and what you noticed..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {/* Camera & Gallery Upload */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-slate-700">
                    Photos ({selectedFiles.length}/{MAX_PHOTOS})
                  </label>
                  <span className="text-[11px] text-slate-400">
                    JPG, PNG, WEBP · max 5 MB each
                  </span>
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handleAddFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleAddFiles(e.target.files);
                    e.target.value = '';
                  }}
                />

                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={selectedFiles.length >= MAX_PHOTOS}
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 sm:flex-none"
                  >
                    <Camera className="h-4 w-4" />
                    Take Photo
                  </button>
                  <button
                    type="button"
                    disabled={selectedFiles.length >= MAX_PHOTOS}
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 sm:flex-none"
                  >
                    <ImageIcon className="h-4 w-4" />
                    Choose from Gallery
                  </button>
                </div>

                {selectedFiles.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {selectedFiles.map((item, idx) => (
                      <div
                        key={item.previewUrl}
                        className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-square"
                      >
                        <img
                          src={item.previewUrl}
                          alt={`Selected ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeFile(idx)}
                          className="absolute right-1 top-1 rounded-full bg-slate-900/70 p-1 text-white hover:bg-rose-600"
                          aria-label="Remove photo"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || !workerContext?.site}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50 sm:w-auto"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Submit Problem Report
              </button>
            </form>

            {/* Report History */}
            <div className="space-y-3">
              <h2 className="text-base font-bold text-slate-900">
                My Problem Reports ({reports.length})
              </h2>

              {reports.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-sm text-slate-500">
                  No problem reports submitted or assigned to you yet.
                </div>
              ) : (
                reports.map((r) => {
                  const [stLabel, stCls] = STATUS_BADGE[r.status] || [
                    r.status,
                    'bg-slate-100 text-slate-700',
                  ];
                  return (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${stCls}`}>
                            {stLabel}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {CATEGORY_LABELS[r.category] || r.category}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {fmtDateTime(r.createdAt)}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-900">{r.title}</h3>
                      <p className="text-xs text-slate-600">{r.description}</p>

                      {/* AI Triage Suggestion (never a certified engineering diagnosis) */}
                      {r.aiAnalysis?.status === 'completed' && (
                        <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-indigo-900">
                              AI Suggestion ({CATEGORY_LABELS[r.aiAnalysis.category] || r.aiAnalysis.category} · {r.aiAnalysis.severity})
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                              Not a certified diagnosis
                            </span>
                          </div>

                          {r.aiAnalysis.isDangerous && (
                            <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-rose-800">
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                              <span className="font-semibold">
                                {r.aiAnalysis.workerSafetyNotice ||
                                  'DANGER: Keep away from this area immediately and inform your Site Manager or Supervisor. Do not attempt repairs yourself.'}
                              </span>
                            </div>
                          )}

                          {r.aiAnalysis.visibleObservations?.length > 0 && (
                            <div>
                              <p className="font-semibold text-slate-700">Observations:</p>
                              <ul className="mt-0.5 list-disc pl-4 text-slate-600">
                                {r.aiAnalysis.visibleObservations.map((obs, i) => (
                                  <li key={i}>{obs}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {r.aiAnalysis.uncertainty && (
                            <p className="text-[11px] italic text-slate-500">
                              Note: {r.aiAnalysis.uncertainty}
                            </p>
                          )}
                        </div>
                      )}

                      {r.status === 'ai_failed' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          <span>
                            AI analysis could not finish ({r.aiAnalysis?.errorMessage || 'temporary error'}). Your report is safely saved.
                          </span>
                          <button
                            type="button"
                            disabled={retryingId === r.id}
                            onClick={() => handleRetryAi(r.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                          >
                            {retryingId === r.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            Retry AI
                          </button>
                        </div>
                      )}

                      {r.photos?.length > 0 && (
                        <div className="grid grid-cols-3 gap-2 pt-1 sm:grid-cols-5">
                          {r.photos.map((p, idx) =>
                            p.signedUrl ? (
                              <a
                                key={p.publicId || idx}
                                href={p.signedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="block overflow-hidden rounded-lg border border-slate-200 aspect-square"
                              >
                                <img
                                  src={p.signedUrl}
                                  alt={`Photo ${idx + 1}`}
                                  className="h-full w-full object-cover"
                                />
                              </a>
                            ) : (
                              <div
                                key={p.publicId || idx}
                                className="flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[10px] text-slate-400 aspect-square"
                              >
                                Private photo
                              </div>
                            )
                          )}
                        </div>
                      )}

                      {r.status === 'rejected' && r.adminReview?.rejectionReason && (
                        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          <strong>Rejected:</strong> {r.adminReview.rejectionReason}
                        </div>
                      )}

                      {r.resolution?.notes && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900 space-y-1.5">
                          <p className="font-bold">Resolution:</p>
                          <p>{r.resolution.notes}</p>
                        </div>
                      )}

                      {/* Assigned Worker Controls (Start / Resolve) */}
                      {workerContext &&
                        String(r.currentAssigneeWorker?.id || '') === String(workerContext.workerId) && (
                          <div className="border-t border-slate-100 pt-2.5">
                            {r.status === 'assigned' && (
                              <button
                                type="button"
                                disabled={retryingId === r.id}
                                onClick={() => handleWorkerStart(r.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                              >
                                <Play className="h-3.5 w-3.5" />
                                Start Working
                              </button>
                            )}
                            {r.status === 'in_progress' && resolvingId !== r.id && (
                              <button
                                type="button"
                                onClick={() => {
                                  setResolvingId(r.id);
                                  setResolveNotes('');
                                  setResolvePhotos([]);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <Wrench className="h-3.5 w-3.5" />
                                Submit Resolution
                              </button>
                            )}
                            {r.status === 'in_progress' && resolvingId === r.id && (
                              <form
                                onSubmit={(e) => handleWorkerResolve(e, r.id)}
                                className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3"
                              >
                                <textarea
                                  required
                                  minLength={3}
                                  rows={2}
                                  value={resolveNotes}
                                  onChange={(e) => setResolveNotes(e.target.value)}
                                  placeholder="Describe the repair completed..."
                                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                />
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  multiple
                                  onChange={(e) =>
                                    setResolvePhotos(Array.from(e.target.files || []).slice(0, 5))
                                  }
                                  className="block w-full text-xs text-slate-600"
                                />
                                <div className="flex gap-2">
                                  <button
                                    type="submit"
                                    disabled={retryingId === r.id}
                                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                                  >
                                    Submit Resolution
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setResolvingId(null)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        )}
                      {/* Per-report Chat Toggle (Stage 4) */}
                      <div className="border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenChatId((cur) => (cur === r.id ? null : r.id))
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-amber-600" />
                          {openChatId === r.id ? 'Hide Chat' : 'Open Report Chat'}
                        </button>
                        {openChatId === r.id && (
                          <div className="mt-2.5">
                            <ProblemChatPanel reportId={r.id} />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
