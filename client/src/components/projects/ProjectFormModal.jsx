import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';

const STATUS_OPTIONS = ['Planning', 'Ongoing', 'On Hold', 'Completed'];

function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export default function ProjectFormModal({ project, onClose, onSaved }) {
  const isEdit = Boolean(project);
  const [form, setForm] = useState({
    name: project?.name || '',
    code: project?.code || '',
    clientName: project?.clientName || '',
    status: project?.status || 'Planning',
    startDate: toDateInput(project?.startDate),
    endDate: toDateInput(project?.endDate),
    budget: project?.budget ?? '',
    description: project?.description || '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const update = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.startDate && form.endDate && new Date(form.endDate) <= new Date(form.startDate)) {
      setError('End date must be after start date.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        ...(form.code.trim() ? { code: form.code.trim().toUpperCase() } : {}),
        clientName: form.clientName.trim(),
        status: form.status,
        startDate: form.startDate,
        endDate: form.endDate,
        budget: Number(form.budget),
        description: form.description.trim(),
      };

      const data = isEdit
        ? await apiRequest(`/projects/${project.id}`, {
            method: 'PATCH',
            body: payload,
          })
        : await apiRequest('/projects', {
            method: 'POST',
            body: payload,
          });

      onSaved(data);
    } catch (err) {
      setError(err.message || 'Could not save project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {isEdit ? 'Edit Project' : 'New Project'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Project name
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={update('name')}
                placeholder="e.g. Skyline Residency"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Client name
              </label>
              <input
                type="text"
                required
                value={form.clientName}
                onChange={update('clientName')}
                placeholder="e.g. Apex Developers"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Project code{' '}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                value={form.code}
                onChange={update('code')}
                placeholder="Auto-generated"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 placeholder:normal-case focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Start date
              </label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={update('startDate')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                End date
              </label>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={update('endDate')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Budget (INR)
              </label>
              <input
                type="number"
                required
                min="0"
                step="any"
                value={form.budget}
                onChange={update('budget')}
                placeholder="e.g. 5000000"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Status
              </label>
              <select
                value={form.status}
                onChange={update('status')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              >
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Description{' '}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={update('description')}
                placeholder="Brief project scope or notes..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? 'Save changes' : 'Create project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
