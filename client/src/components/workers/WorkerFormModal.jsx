import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';

function toDateInput(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function todayDateInput() {
  return new Date().toISOString().slice(0, 10);
}

export default function WorkerFormModal({ worker, onClose, onSaved }) {
  const isEdit = Boolean(worker);

  const [sites, setSites] = useState([]);
  const [logins, setLogins] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [form, setForm] = useState({
    workerCode: worker?.workerCode || '',
    name: worker?.name || '',
    phone: worker?.phone || '',
    address: worker?.address || '',
    designation: worker?.designation || '',
    joiningDate: toDateInput(worker?.joiningDate) || todayDateInput(),
    workerType: worker?.workerType || 'daily',
    wageAmount: worker?.wageAmount ?? '',
    wageEffectiveDate: isEdit ? todayDateInput() : '',
    wageNotes: '',
    assignedSiteId: worker?.assignedSiteId || '',
    userId: worker?.userId || '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const loginQuery = isEdit ? `?workerId=${worker.id}` : '';
        const [siteRes, loginRes] = await Promise.all([
          apiRequest('/sites'),
          apiRequest(`/workers/available-logins${loginQuery}`),
        ]);
        if (!active) return;
        setSites(siteRes.sites || []);
        setLogins(loginRes.users || []);
        if (!isEdit && !form.assignedSiteId && siteRes.sites?.length > 0) {
          setForm((prev) => ({
            ...prev,
            assignedSiteId: siteRes.sites[0].id,
          }));
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Could not load sites or available worker logins.');
        }
      } finally {
        if (active) setLoadingOptions(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const wageChanged =
    isEdit &&
    (form.workerType !== worker.workerType ||
      Number(form.wageAmount) !== Number(worker.wageAmount));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const wage = Number(form.wageAmount);
    if (!Number.isFinite(wage) || wage <= 0) {
      setError('Wage / salary must be greater than 0.');
      return;
    }

    if (!form.assignedSiteId) {
      setError('Please select an active construction site.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(form.workerCode.trim()
          ? { workerCode: form.workerCode.trim().toUpperCase() }
          : {}),
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        designation: form.designation.trim(),
        joiningDate: form.joiningDate,
        workerType: form.workerType,
        wageAmount: wage,
        assignedSiteId: form.assignedSiteId,
        userId: form.userId ? form.userId : null,
        ...(!isEdit || wageChanged
          ? {
              ...(form.wageEffectiveDate
                ? { wageEffectiveDate: form.wageEffectiveDate }
                : {}),
              ...(form.wageNotes.trim()
                ? { wageNotes: form.wageNotes.trim() }
                : {}),
            }
          : {}),
      };

      const data = isEdit
        ? await apiRequest(`/workers/${worker.id}`, {
            method: 'PATCH',
            body: payload,
          })
        : await apiRequest('/workers', {
            method: 'POST',
            body: payload,
          });

      onSaved(data);
    } catch (err) {
      setError(err.message || 'Could not save worker profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:items-center">
      <div className="my-6 w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {isEdit ? 'Edit Worker Profile' : 'Add Worker'}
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
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Full name
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={update('name')}
                placeholder="e.g. Mahesh Patel"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Worker code{' '}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                value={form.workerCode}
                onChange={update('workerCode')}
                placeholder="Auto-generated"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 placeholder:normal-case focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Phone number
              </label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={update('phone')}
                placeholder="e.g. 9876543210"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Designation
              </label>
              <input
                type="text"
                required
                value={form.designation}
                onChange={update('designation')}
                placeholder="e.g. Mason, Electrician, Helper"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Address{' '}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                value={form.address}
                onChange={update('address')}
                placeholder="Residential address or village/area"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Joining date
              </label>
              <input
                type="date"
                required
                value={form.joiningDate}
                onChange={update('joiningDate')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Assigned site
              </label>
              {loadingOptions ? (
                <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                  Loading sites...
                </div>
              ) : sites.length === 0 ? (
                <p className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  No active sites found. Add a project &amp; site first.
                </p>
              ) : (
                <select
                  required
                  value={form.assignedSiteId}
                  onChange={update('assignedSiteId')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                >
                  <option value="">Select site...</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.project ? ` — ${s.project.name}` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Worker type
              </label>
              <select
                value={form.workerType}
                onChange={update('workerType')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="daily">Daily wage</option>
                <option value="monthly">Monthly salary</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                {form.workerType === 'monthly'
                  ? 'Monthly salary (INR)'
                  : 'Daily wage (INR)'}
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="any"
                value={form.wageAmount}
                onChange={update('wageAmount')}
                placeholder={form.workerType === 'monthly' ? 'e.g. 22000' : 'e.g. 650'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            {(!isEdit || wageChanged) && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Effective date{' '}
                    <span className="font-normal text-slate-400">
                      ({isEdit ? 'new wage rate' : 'defaults to joining date'})
                    </span>
                  </label>
                  <input
                    type="date"
                    value={form.wageEffectiveDate}
                    onChange={update('wageEffectiveDate')}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Wage note{' '}
                    <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={form.wageNotes}
                    onChange={update('wageNotes')}
                    placeholder={isEdit ? 'e.g. Annual increment' : 'e.g. Initial rate'}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Linked app login{' '}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <select
                value={form.userId}
                onChange={update('userId')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="">None (worker has no app login)</option>
                {logins.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} — {u.email}
                    {!u.isActive ? ' (deactivated)' : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                Only unlinked Worker login accounts in your company appear here. Each login can link to at most one worker profile.
              </p>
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
              disabled={submitting || (!loadingOptions && sites.length === 0)}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? 'Save changes' : 'Add worker'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
