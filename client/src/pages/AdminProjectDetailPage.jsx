import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Pencil,
  Archive,
  RotateCcw,
  Plus,
  MapPin,
  Calendar,
  UserCheck,
  Loader2,
  X,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import SiteLocationMap from '@/components/maps/SiteLocationMap';
import ProjectFormModal from '@/components/projects/ProjectFormModal';
import SiteFormModal from '@/components/projects/SiteFormModal';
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

function formatBudget(amount) {
  if (amount === undefined || amount === null) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function AdminProjectDetailPage() {
  const { id } = useParams();

  const [project, setProject] = useState(null);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [includeArchivedSites, setIncludeArchivedSites] = useState(false);

  const [showEditProject, setShowEditProject] = useState(false);
  const [showSiteModal, setShowSiteModal] = useState(false);
  const [editingSite, setEditingSite] = useState(null);
  const [mapPreviewSite, setMapPreviewSite] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = includeArchivedSites ? '?includeArchived=true' : '';
      const data = await apiRequest(`/projects/${id}${query}`);
      setProject(data.project);
      setSites(data.sites);
    } catch (err) {
      setError(err.message || 'Could not load project details.');
    } finally {
      setLoading(false);
    }
  }, [id, includeArchivedSites]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleArchiveProject = async () => {
    if (!project) return;
    const nextArchived = !project.isArchived;
    const confirmMsg = nextArchived
      ? `Archive "${project.name}"? Its active sites will also be archived (no data is permanently deleted).`
      : `Restore "${project.name}"?`;

    if (!window.confirm(confirmMsg)) return;

    setActionBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/projects/${project.id}/archive`, {
        method: 'PATCH',
        body: { isArchived: nextArchived },
      });
      setNotice(data.message);
      await loadProject();
    } catch (err) {
      setError(err.message || 'Could not update project status.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleArchiveSite = async (site) => {
    const nextArchived = !site.isArchived;
    const confirmMsg = nextArchived
      ? `Archive site "${site.name}"? (No data is permanently deleted.)`
      : `Restore site "${site.name}"?`;

    if (!window.confirm(confirmMsg)) return;

    setActionBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/sites/${site.id}/archive`, {
        method: 'PATCH',
        body: { isArchived: nextArchived },
      });
      setNotice(data.message);
      await loadProject();
    } catch (err) {
      setError(err.message || 'Could not update site status.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <Link
          to="/admin/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-amber-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to projects
        </Link>

        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500 shadow-sm">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading project details...
          </div>
        ) : !project ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
            Project not found.
          </div>
        ) : (
          <>
            {/* Project header card */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {project.code}
                    </span>
                    <ProjectStatusBadge status={project.status} />
                    {project.isArchived && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        <Archive className="h-3 w-3" />
                        Archived
                      </span>
                    )}
                  </div>
                  <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                    {project.name}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Client: <strong className="text-slate-900">{project.clientName}</strong>
                  </p>
                  {project.description && (
                    <p className="mt-2 max-w-2xl text-sm text-slate-500">
                      {project.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEditProject(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleArchiveProject}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition disabled:opacity-60 ${
                      project.isArchived
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    {project.isArchived ? (
                      <>
                        <RotateCcw className="h-4 w-4" />
                        Restore
                      </>
                    ) : (
                      <>
                        <Archive className="h-4 w-4" />
                        Archive
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Schedule
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Calendar className="h-4 w-4 text-amber-600" />
                    {formatDate(project.startDate)} – {formatDate(project.endDate)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Budget
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {formatBudget(project.budget)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Active Sites
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {project.siteCount ?? 0}
                  </p>
                </div>
              </div>
            </div>

            {/* Sites section */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">
                  Construction Sites
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={includeArchivedSites}
                      onChange={(e) => setIncludeArchivedSites(e.target.checked)}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    Show archived
                  </label>
                  {!project.isArchived && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSite(null);
                        setShowSiteModal(true);
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
                    >
                      <Plus className="h-4 w-4" />
                      Add Site
                    </button>
                  )}
                </div>
              </div>

              {sites.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">
                    No sites added yet
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Add a construction site with a GPS pin, attendance radius, and assigned Site Manager.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {sites.map((site) => (
                    <div
                      key={site.id}
                      className={`rounded-xl border bg-white p-5 shadow-sm ${
                        site.isArchived ? 'border-slate-200 opacity-75' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                            {site.code}
                          </p>
                          <h3 className="text-base font-bold text-slate-900">
                            {site.name}
                          </h3>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            site.isArchived
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {site.isArchived ? 'Archived' : `${site.attendanceRadiusMeters}m radius`}
                        </span>
                      </div>

                      <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <span>{site.address}</span>
                      </p>

                      <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
                        <UserCheck className="h-4 w-4 text-sky-600" />
                        Manager:{' '}
                        <strong className="text-slate-900">
                          {site.assignedManager?.name || 'Unassigned'}
                        </strong>
                        {site.assignedManager && !site.assignedManager.isActive && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-medium text-rose-700">
                            Deactivated
                          </span>
                        )}
                      </p>

                      <p className="mt-1.5 text-xs text-slate-400">
                        GPS: {Number(site.latitude).toFixed(5)}, {Number(site.longitude).toFixed(5)}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => setMapPreviewSite(site)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <MapPin className="h-3.5 w-3.5 text-amber-600" />
                          View map
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSite(site);
                            setShowSiteModal(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => handleArchiveSite(site)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
                            site.isArchived
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                          }`}
                        >
                          {site.isArchived ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Restore
                            </>
                          ) : (
                            <>
                              <Archive className="h-3.5 w-3.5" />
                              Archive
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {showEditProject && project && (
        <ProjectFormModal
          project={project}
          onClose={() => setShowEditProject(false)}
          onSaved={async (data) => {
            setShowEditProject(false);
            setNotice(data.message || 'Project updated successfully.');
            await loadProject();
          }}
        />
      )}

      {showSiteModal && project && (
        <SiteFormModal
          projectId={project.id}
          site={editingSite}
          onClose={() => {
            setShowSiteModal(false);
            setEditingSite(null);
          }}
          onSaved={async (data) => {
            setShowSiteModal(false);
            setEditingSite(null);
            setNotice(data.message || 'Site saved successfully.');
            await loadProject();
          }}
        />
      )}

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
