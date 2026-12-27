import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import SiteLocationMap from '@/components/maps/SiteLocationMap';
import { apiRequest } from '@/lib/api';

export default function SiteFormModal({ projectId, site, onClose, onSaved }) {
  const isEdit = Boolean(site);

  const [managers, setManagers] = useState([]);
  const [loadingManagers, setLoadingManagers] = useState(true);
  const [form, setForm] = useState({
    name: site?.name || '',
    code: site?.code || '',
    address: site?.address || '',
    latitude: site?.latitude ?? 23.0225,
    longitude: site?.longitude ?? 72.5714,
    attendanceRadiusMeters: site?.attendanceRadiusMeters ?? 100,
    assignedManagerId: site?.assignedManagerId || '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiRequest('/users?role=site_manager&isActive=true');
        if (!active) return;
        setManagers(data.users);
        if (!isEdit && !form.assignedManagerId && data.users.length > 0) {
          setForm((prev) => ({
            ...prev,
            assignedManagerId: data.users[0].id,
          }));
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Could not load active Site Managers.');
        }
      } finally {
        if (active) setLoadingManagers(false);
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

  const handleMapChange = ({ latitude, longitude }) => {
    setForm((prev) => ({ ...prev, latitude, longitude }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const radius = Number(form.attendanceRadiusMeters);
    if (!Number.isFinite(radius) || radius <= 0) {
      setError('Attendance radius must be greater than 0 metres.');
      return;
    }

    if (!form.assignedManagerId) {
      setError('Please select an active Site Manager.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(isEdit ? {} : { projectId }),
        name: form.name.trim(),
        ...(form.code.trim() ? { code: form.code.trim().toUpperCase() } : {}),
        address: form.address.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        attendanceRadiusMeters: radius,
        assignedManagerId: form.assignedManagerId,
      };

      const data = isEdit
        ? await apiRequest(`/sites/${site.id}`, {
            method: 'PATCH',
            body: payload,
          })
        : await apiRequest('/sites', {
            method: 'POST',
            body: payload,
          });

      onSaved(data);
    } catch (err) {
      setError(err.message || 'Could not save site.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:items-center">
      <div className="my-6 w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {isEdit ? 'Edit Construction Site' : 'Add Construction Site'}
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
                Site name
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={update('name')}
                placeholder="e.g. Tower A Block"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Site code{' '}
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

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Address
              </label>
              <input
                type="text"
                required
                value={form.address}
                onChange={update('address')}
                placeholder="Full street address or landmark"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Assigned Site Manager
              </label>
              {loadingManagers ? (
                <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                  Loading managers...
                </div>
              ) : managers.length === 0 ? (
                <p className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  No active Site Managers found. Create one in <strong>Users</strong> first.
                </p>
              ) : (
                <select
                  required
                  value={form.assignedManagerId}
                  onChange={update('assignedManagerId')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                >
                  <option value="">Select manager...</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.email})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Attendance radius (metres)
              </label>
              <input
                type="number"
                required
                min="1"
                max="5000"
                step="1"
                value={form.attendanceRadiusMeters}
                onChange={update('attendanceRadiusMeters')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Pick site location on map
            </label>
            <SiteLocationMap
              latitude={form.latitude}
              longitude={form.longitude}
              radiusMeters={form.attendanceRadiusMeters}
              onChange={handleMapChange}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Latitude
              </label>
              <input
                type="number"
                required
                min="-90"
                max="90"
                step="any"
                value={form.latitude}
                onChange={update('latitude')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Longitude
              </label>
              <input
                type="number"
                required
                min="-180"
                max="180"
                step="any"
                value={form.longitude}
                onChange={update('longitude')}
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
              disabled={submitting || (!loadingManagers && managers.length === 0)}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? 'Save site' : 'Create site'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
