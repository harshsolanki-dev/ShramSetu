import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { apiRequest } from '@/lib/api';

export default function ManualAttendanceModal({
  worker,
  date,
  attendance,
  onClose,
  onSaved,
}) {
  const [status, setStatus] = useState(attendance?.status || 'present');
  const [checkInTime, setCheckInTime] = useState(
    attendance?.checkIn?.localTime || ''
  );
  const [checkOutTime, setCheckOutTime] = useState(
    attendance?.checkOut?.localTime || ''
  );
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (reason.trim().length < 3) {
      setError('Please enter a clear reason (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest('/attendance/manual', {
        method: 'POST',
        body: {
          workerId: worker.id,
          date,
          status,
          checkInTime: status === 'absent' ? '' : checkInTime,
          checkOutTime: status === 'absent' ? '' : checkOutTime,
          reason: reason.trim(),
        },
      });
      onSaved(data);
    } catch (err) {
      setError(err.message || 'Could not save manual attendance.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {attendance ? 'Correct Attendance' : 'Mark Attendance Manually'}
            </h2>
            <p className="text-xs text-slate-500">
              {worker.name} ({worker.workerCode}) · {date}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Every manual mark or edit saves the old and new values plus your reason in the Audit Log.
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            >
              <option value="present">Present</option>
              <option value="half_day">Half Day</option>
              <option value="absent">Absent</option>
            </select>
          </div>

          {status !== 'absent' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Check-in (IST){' '}
                  <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="time"
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Check-out (IST){' '}
                  <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="time"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Reason (required)
            </label>
            <textarea
              required
              rows={2}
              minLength={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Worker has no smartphone / GPS signal issue near basement"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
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
              Save attendance
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
