import { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Plus,
  RefreshCw,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  X,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { apiRequest } from '@/lib/api';

const CHECKLIST_FIELDS = [
  ['helmet', 'Safety Helmet'],
  ['safetyShoes', 'Safety Shoes'],
  ['gloves', 'Protective Gloves'],
  ['harness', 'Safety Harness'],
  ['clearWorkArea', 'Clear Work Area'],
];

const SEVERITY_BADGE = {
  Low: 'bg-slate-100 text-slate-700',
  Medium: 'bg-amber-100 text-amber-800',
  High: 'bg-orange-100 text-orange-800',
  Critical: 'bg-rose-100 text-rose-700',
};

function todayInputIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function fmtDate(val) {
  if (!val) return '—';
  return new Date(val).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function makeDefaultItems() {
  return {
    helmet: { status: 'compliant', notes: '' },
    safetyShoes: { status: 'compliant', notes: '' },
    gloves: { status: 'compliant', notes: '' },
    harness: { status: 'na', notes: '' },
    clearWorkArea: { status: 'compliant', notes: '' },
  };
}

export default function SafetyPage() {
  const [tab, setTab] = useState('checklists');
  const [sites, setSites] = useState([]);
  const [checklists, setChecklists] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [openIncidents, setOpenIncidents] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [siteFilter, setSiteFilter] = useState('');
  const [incStatusFilter, setIncStatusFilter] = useState('');
  const [incSeverityFilter, setIncSeverityFilter] = useState('');

  // Checklist form
  const [clSiteId, setClSiteId] = useState('');
  const [clDate, setClDate] = useState(todayInputIST());
  const [clItems, setClItems] = useState(makeDefaultItems());
  const [clNotes, setClNotes] = useState('');

  // Incident modal
  const [showIncModal, setShowIncModal] = useState(false);
  const [editingInc, setEditingInc] = useState(null);
  const [incSiteId, setIncSiteId] = useState('');
  const [incDate, setIncDate] = useState(todayInputIST());
  const [incDesc, setIncDesc] = useState('');
  const [incSeverity, setIncSeverity] = useState('Medium');
  const [incAction, setIncAction] = useState('');
  const [incAssigned, setIncAssigned] = useState('');
  const [incStatus, setIncStatus] = useState('Open');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const clParams = new URLSearchParams();
      if (siteFilter) clParams.set('siteId', siteFilter);
      const incParams = new URLSearchParams();
      if (siteFilter) incParams.set('siteId', siteFilter);
      if (incStatusFilter) incParams.set('status', incStatusFilter);
      if (incSeverityFilter) incParams.set('severity', incSeverityFilter);

      const [siteRes, clRes, incRes] = await Promise.all([
        apiRequest('/sites'),
        apiRequest(`/safety/checklists${clParams.toString() ? `?${clParams}` : ''}`),
        apiRequest(`/safety/incidents${incParams.toString() ? `?${incParams}` : ''}`),
      ]);
      const siteList = siteRes.sites || [];
      setSites(siteList);
      setClSiteId((prev) => prev || siteList[0]?.id || '');
      setChecklists(clRes.checklists || []);
      setIncidents(incRes.incidents || []);
      setOpenIncidents(incRes.openCount || 0);
    } catch (err) {
      setError(err.message || 'Could not load safety records.');
    } finally {
      setLoading(false);
    }
  }, [siteFilter, incStatusFilter, incSeverityFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveChecklist = async (e) => {
    e.preventDefault();
    if (!clSiteId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest('/safety/checklists', {
        method: 'POST',
        body: {
          siteId: clSiteId,
          date: clDate,
          items: clItems,
          overallNotes: clNotes.trim(),
        },
      });
      setNotice(data.message);
      setClNotes('');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not save safety checklist.');
    } finally {
      setBusy(false);
    }
  };

  const openCreateInc = () => {
    setEditingInc(null);
    setIncSiteId(siteFilter || sites[0]?.id || '');
    setIncDate(todayInputIST());
    setIncDesc('');
    setIncSeverity('Medium');
    setIncAction('');
    setIncAssigned('');
    setIncStatus('Open');
    setShowIncModal(true);
  };

  const openEditInc = (inc) => {
    setEditingInc(inc);
    setIncSiteId(inc.siteId);
    setIncDate(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(inc.incidentDate))
    );
    setIncDesc(inc.description);
    setIncSeverity(inc.severity);
    setIncAction(inc.correctiveAction || '');
    setIncAssigned(inc.assignedPerson || '');
    setIncStatus(inc.status);
    setShowIncModal(true);
  };

  const handleSaveIncident = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = editingInc
        ? {
            incidentDate: incDate,
            description: incDesc.trim(),
            severity: incSeverity,
            correctiveAction: incAction.trim(),
            assignedPerson: incAssigned.trim(),
            status: incStatus,
          }
        : {
            siteId: incSiteId,
            incidentDate: incDate,
            description: incDesc.trim(),
            severity: incSeverity,
            correctiveAction: incAction.trim(),
            assignedPerson: incAssigned.trim(),
            status: incStatus,
          };
      const data = editingInc
        ? await apiRequest(`/safety/incidents/${editingInc.id}`, {
            method: 'PATCH',
            body: payload,
          })
        : await apiRequest('/safety/incidents', {
            method: 'POST',
            body: payload,
          });
      setShowIncModal(false);
      setNotice(data.message);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not save incident.');
    } finally {
      setBusy(false);
    }
  };

  const toggleIncidentStatus = async (inc) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const next = inc.status === 'Open' ? 'Closed' : 'Open';
      const data = await apiRequest(`/safety/incidents/${inc.id}`, {
        method: 'PATCH',
        body: { status: next },
      });
      setNotice(data.message);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not update incident status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Site Safety
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Complete daily PPE &amp; work-area inspections and track safety incidents with corrective actions.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateInc}
              disabled={sites.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Report Incident
            </button>
          </div>
        </div>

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

        {/* Tabs + Site filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('checklists')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tab === 'checklists'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Daily Checklists ({checklists.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('incidents')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tab === 'incidents'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Incidents ({incidents.length})
              {openIncidents > 0 && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">
                  {openIncidents} open
                </span>
              )}
            </button>
          </div>
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="">All sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* TAB 1: DAILY CHECKLISTS */}
        {tab === 'checklists' && (
          <div className="space-y-6">
            <form
              onSubmit={handleSaveChecklist}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-amber-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Record Daily Site Inspection
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    required
                    value={clSiteId}
                    onChange={(e) => setClSiteId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">Select site...</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    required
                    value={clDate}
                    onChange={(e) => setClDate(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {CHECKLIST_FIELDS.map(([key, label]) => (
                  <div
                    key={key}
                    className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 sm:items-center"
                  >
                    <span className="text-sm font-semibold text-slate-800 sm:col-span-3">
                      {label}
                    </span>
                    <div className="flex flex-wrap gap-1.5 sm:col-span-4">
                      {[
                        ['compliant', 'Compliant', 'bg-emerald-600 text-white border-emerald-600'],
                        ['non_compliant', 'Non-Compliant', 'bg-rose-600 text-white border-rose-600'],
                        ['na', 'N/A', 'bg-slate-600 text-white border-slate-600'],
                      ].map(([val, text, activeCls]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            setClItems((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], status: val },
                            }))
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                            clItems[key]?.status === val
                              ? activeCls
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={clItems[key]?.notes || ''}
                      onChange={(e) =>
                        setClItems((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], notes: e.target.value },
                        }))
                      }
                      placeholder="Notes (optional)"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-5"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={clNotes}
                  onChange={(e) => setClNotes(e.target.value)}
                  placeholder="Overall inspection notes (optional)"
                  className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy || !clSiteId}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Daily Inspection
                </button>
              </div>
            </form>

            {/* Inspection History */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-base font-bold text-slate-900">Inspection History</h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date &amp; Site</th>
                    <th className="px-4 py-3">Helmet</th>
                    <th className="px-4 py-3">Shoes</th>
                    <th className="px-4 py-3">Gloves</th>
                    <th className="px-4 py-3">Harness</th>
                    <th className="px-4 py-3">Clear Area</th>
                    <th className="px-4 py-3">Compliance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {checklists.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No safety inspections recorded yet.
                      </td>
                    </tr>
                  ) : (
                    checklists.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{c.date}</p>
                          <p className="text-slate-500">{c.site?.name || '—'}</p>
                          {c.overallNotes && (
                            <p className="text-[11px] italic text-slate-400">{c.overallNotes}</p>
                          )}
                        </td>
                        {CHECKLIST_FIELDS.map(([k]) => {
                          const st = c.items?.[k]?.status || 'na';
                          const note = c.items?.[k]?.notes;
                          return (
                            <td key={k} className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  st === 'compliant'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : st === 'non_compliant'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {st === 'compliant'
                                  ? 'OK'
                                  : st === 'non_compliant'
                                  ? 'Non-Comp.'
                                  : 'N/A'}
                              </span>
                              {note && (
                                <p className="mt-0.5 text-[10px] text-slate-400">{note}</p>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {c.compliancePercent}%
                          {c.nonCompliantCount > 0 && (
                            <span className="block text-[10px] font-medium text-rose-600">
                              {c.nonCompliantCount} issue(s)
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: INCIDENTS */}
        {tab === 'incidents' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <select
                value={incStatusFilter}
                onChange={(e) => setIncStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
              >
                <option value="">All statuses</option>
                <option value="Open">Open</option>
                <option value="Closed">Closed</option>
              </select>
              <select
                value={incSeverityFilter}
                onChange={(e) => setIncSeverityFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
              >
                <option value="">All severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            {incidents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
                <AlertTriangle className="mx-auto mb-2 h-7 w-7 text-amber-600" />
                No safety incidents recorded.
              </div>
            ) : (
              <div className="space-y-3">
                {incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className={`rounded-xl border bg-white p-4 shadow-sm ${
                      inc.status === 'Open' ? 'border-amber-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              inc.status === 'Open'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {inc.status}
                          </span>
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              SEVERITY_BADGE[inc.severity] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {inc.severity}
                          </span>
                          <span className="text-xs text-slate-500">
                            {fmtDate(inc.incidentDate)} · <strong>{inc.site?.name}</strong>
                          </span>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {inc.description}
                        </p>
                        {inc.correctiveAction && (
                          <p className="mt-1 text-xs text-slate-600">
                            <strong>Corrective Action:</strong> {inc.correctiveAction}
                          </p>
                        )}
                        {inc.assignedPerson && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            Assigned to: <strong>{inc.assignedPerson}</strong>
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => toggleIncidentStatus(inc)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                            inc.status === 'Open'
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {inc.status === 'Open' ? 'Close' : 'Reopen'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditInc(inc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Incident Modal */}
      {showIncModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingInc ? 'Edit Safety Incident' : 'Report Safety Incident'}
              </h2>
              <button type="button" onClick={() => setShowIncModal(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveIncident} className="mt-4 space-y-3">
              {!editingInc && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">Site</label>
                  <select
                    required
                    value={incSiteId}
                    onChange={(e) => setIncSiteId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select site...</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Date</label>
                  <input
                    type="date"
                    required
                    value={incDate}
                    onChange={(e) => setIncDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Severity</label>
                  <select
                    value={incSeverity}
                    onChange={(e) => setIncSeverity(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Description</label>
                <textarea
                  required
                  minLength={3}
                  rows={2}
                  value={incDesc}
                  onChange={(e) => setIncDesc(e.target.value)}
                  placeholder="Describe what happened..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Corrective Action</label>
                <textarea
                  rows={2}
                  value={incAction}
                  onChange={(e) => setIncAction(e.target.value)}
                  placeholder="Action taken or required to prevent recurrence"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Assigned Person</label>
                  <input
                    type="text"
                    value={incAssigned}
                    onChange={(e) => setIncAssigned(e.target.value)}
                    placeholder="e.g. Site Supervisor"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Status</label>
                  <select
                    value={incStatus}
                    onChange={(e) => setIncStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Open">Open</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowIncModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60">
                  {editingInc ? 'Save Incident' : 'Record Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
