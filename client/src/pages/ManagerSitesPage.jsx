import { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  FolderKanban,
  Calendar,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import SiteLocationMap from '@/components/maps/SiteLocationMap';
import { ProjectStatusBadge } from '@/pages/AdminProjectsPage';
import { apiRequest } from '@/lib/api';

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function ManagerSitesPage() {
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mapPreviewSite, setMapPreviewSite] = useState(null);

  const loadSites = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/sites/my');
      setSites(data.sites);
    } catch (err) {
      setError(err.message || 'Could not load your assigned sites.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSites();
  }, [loadSites]);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              My Sites
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Only construction sites assigned to you are visible here. Project budgets are restricted to Company Admins.
            </p>
          </div>
          <button
            type="button"
            onClick={loadSites}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500 shadow-sm">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading your sites...
          </div>
        ) : sites.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <MapPin className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              No sites assigned yet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Ask your Company Admin to assign you to a construction site.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {sites.map((site) => (
              <div
                key={site.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                        {site.code}
                      </p>
                      <h2 className="text-lg font-bold text-slate-900">
                        {site.name}
                      </h2>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      {site.attendanceRadiusMeters}m radius
                    </span>
                  </div>

                  <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{site.address}</span>
                  </p>

                  {site.project && (
                    <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <FolderKanban className="h-4 w-4 text-amber-600" />
                          {site.project.name}
                        </p>
                        <ProjectStatusBadge status={site.project.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Client: {site.project.clientName}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(site.project.startDate)} –{' '}
                        {formatDate(site.project.endDate)}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-400">
                    GPS: {Number(site.latitude).toFixed(5)},{' '}
                    {Number(site.longitude).toFixed(5)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMapPreviewSite(site)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    View map &amp; radius
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {mapPreviewSite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {mapPreviewSite.name}
                </h2>
                <p className="text-xs text-slate-500">
                  {mapPreviewSite.address} · Attendance radius:{' '}
                  <strong>{mapPreviewSite.attendanceRadiusMeters}m</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMapPreviewSite(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SiteLocationMap
              latitude={mapPreviewSite.latitude}
              longitude={mapPreviewSite.longitude}
              radiusMeters={mapPreviewSite.attendanceRadiusMeters}
              readOnly
              heightClass="h-80"
            />
          </div>
        </div>
      )}
    </AppLayout>
  );
}
