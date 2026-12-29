import { useEffect, useState } from 'react';
import { History, Loader2, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';

function formatSnapshot(val) {
  if (!val) return 'None (unmarked)';
  const parts = [`Status: ${val.status}`];
  if (val.checkInTime) parts.push(`In: ${val.checkInTime}`);
  if (val.checkOutTime) parts.push(`Out: ${val.checkOutTime}`);
  if (val.hoursWorked) parts.push(`${val.hoursWorked}h`);
  return parts.join(' · ');
}

export default function AuditLogModal({ attendanceId, workerName, date, onClose }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiRequest(`/attendance/${attendanceId}/audit-logs`);
        if (active) setLogs(data.logs || []);
      } catch (err) {
        if (active) setError(err.message || 'Could not load audit logs.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attendanceId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-amber-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Audit Log</h2>
              <p className="text-xs text-slate-500">
                {workerName} · {date}
              </p>
            </div>
          </div>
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

        <div className="mt-4 max-h-96 space-y-3 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-amber-600" />
              Loading audit trail...
            </div>
          ) : logs.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No manual changes recorded for this entry (original QR + GPS record).
            </p>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-semibold text-slate-900">
                    {log.action === 'manual_mark' ? 'Manual Mark' : 'Manual Correction'}
                  </span>
                  <span className="text-slate-500">
                    {new Date(log.createdAt).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">
                  By: <strong>{log.performedBy?.name || 'User'}</strong> ({log.performedByRole})
                </p>
                <p className="mt-1 text-slate-700">
                  Reason: <em>"{log.reason}"</em>
                </p>
                <div className="mt-2 grid gap-1.5 rounded border border-slate-200 bg-white p-2">
                  <p>
                    <span className="font-semibold text-rose-700">Old:</span>{' '}
                    {formatSnapshot(log.oldValue)}
                  </p>
                  <p>
                    <span className="font-semibold text-emerald-700">New:</span>{' '}
                    {formatSnapshot(log.newValue)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
