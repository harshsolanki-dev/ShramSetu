import { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LogIn,
  LogOut,
  History,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import QrScanner from '@/components/attendance/QrScanner';
import { apiRequest } from '@/lib/api';

function getCurrentMonthIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
}

function getLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Your browser does not support GPS location.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        }),
      (err) => {
        if (err.code === 1) {
          reject(
            new Error(
              'Location permission was denied. Tap the lock/site-settings icon in your browser, set Location to Allow, and try again.'
            )
          );
        } else if (err.code === 2) {
          reject(
            new Error(
              'GPS position is unavailable. Turn on Location Services on your phone and move near an open sky.'
            )
          );
        } else if (err.code === 3) {
          reject(
            new Error(
              'Getting your GPS location timed out. Move outdoors and try again.'
            )
          );
        } else {
          reject(new Error(err.message || 'Could not read GPS location.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  });
}

function StatusBadge({ status }) {
  const map = {
    present: 'bg-emerald-100 text-emerald-800',
    half_day: 'bg-amber-100 text-amber-800',
    absent: 'bg-rose-100 text-rose-700',
    leave: 'bg-sky-100 text-sky-800',
  };
  const label = {
    present: 'Present',
    half_day: 'Half Day',
    absent: 'Absent',
    leave: 'Leave',
  };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${map[status] || 'bg-slate-100 text-slate-600'}`}>
      {label[status] || status}
    </span>
  );
}

export default function WorkerAttendancePage() {
  const [data, setData] = useState(null);
  const [month, setMonth] = useState(getCurrentMonthIST());
  const [loading, setLoading] = useState(true);
  const [notLinked, setNotLinked] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [punching, setPunching] = useState(false);
  const [punchStep, setPunchStep] = useState('');

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotLinked(false);
    try {
      const res = await apiRequest(`/attendance/me?month=${month}`);
      setData(res);
    } catch (err) {
      if (err.status === 404) {
        setNotLinked(true);
      } else {
        setError(err.message || 'Could not load your attendance.');
      }
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const todayRecord = data?.todayRecord;
  const hasCheckedIn = Boolean(todayRecord?.checkIn?.time);
  const hasCheckedOut = Boolean(todayRecord?.checkOut?.time);
  const nextAction = !hasCheckedIn ? 'check-in' : !hasCheckedOut ? 'check-out' : 'done';

  const handleScan = async (qrToken) => {
    if (nextAction === 'done') return;
    setError('');
    setNotice('');
    setPunching(true);
    setPunchStep('Getting high-accuracy GPS location...');

    try {
      const coords = await getLocation();
      setPunchStep(
        `Verifying QR & GPS (±${Math.round(coords.accuracy)}m) with server...`
      );

      const endpoint =
        nextAction === 'check-in'
          ? '/attendance/check-in'
          : '/attendance/check-out';

      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: {
          qrToken,
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
        },
      });

      setNotice(res.message);
      await loadAttendance();
    } catch (err) {
      setError(err.message || 'Attendance verification failed.');
    } finally {
      setPunching(false);
      setPunchStep('');
    }
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Attendance
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Scan the live Site QR code while inside the construction site radius to check in or out.
          </p>
        </div>

        {notice && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && !data ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500 shadow-sm">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading attendance...
          </div>
        ) : notLinked ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-amber-700" />
            <h2 className="mt-3 text-base font-bold text-slate-900">
              No worker profile linked yet
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ask your Company Admin to link your login account to your worker profile before scanning attendance.
            </p>
          </div>
        ) : !data ? null : (
          <>
            {/* Today's Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Today · {data.today} (IST)
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <MapPin className="h-4 w-4 text-amber-600" />
                    {data.worker.assignedSite?.name || 'No assigned site'}
                    {data.worker.assignedSite && (
                      <span className="text-xs font-normal text-slate-500">
                        ({data.worker.assignedSite.attendanceRadiusMeters}m radius)
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    Shift starts at {data.policy.shiftStartTime} (grace{' '}
                    {data.policy.lateGraceMinutes}m)
                  </p>
                </div>
                {todayRecord && <StatusBadge status={todayRecord.status} />}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Check-in</p>
                  <p className="font-bold text-slate-900">
                    {todayRecord?.checkIn?.localTime || '—'}
                  </p>
                  {todayRecord?.isLate && (
                    <p className="text-[11px] font-medium text-orange-700">
                      Late by {todayRecord.lateMinutes}m
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-slate-500">Check-out</p>
                  <p className="font-bold text-slate-900">
                    {todayRecord?.checkOut?.localTime || '—'}
                  </p>
                  {todayRecord?.hoursWorked > 0 && (
                    <p className="text-[11px] text-slate-500">
                      {todayRecord.hoursWorked}h worked
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Scanner Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              {nextAction === 'done' ? (
                <div className="py-6 text-center">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                  <h2 className="mt-2 text-base font-bold text-slate-900">
                    Attendance complete for today
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    You checked in at {todayRecord.checkIn.localTime} and checked out at{' '}
                    {todayRecord.checkOut.localTime} ({todayRecord.hoursWorked}h).
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    {nextAction === 'check-in' ? (
                      <LogIn className="h-5 w-5 text-amber-600" />
                    ) : (
                      <LogOut className="h-5 w-5 text-amber-600" />
                    )}
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {nextAction === 'check-in'
                          ? 'Scan QR to Check In'
                          : 'Scan QR to Check Out'}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Requires both camera permission (QR) and location permission (GPS).
                      </p>
                    </div>
                  </div>

                  {punching ? (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-amber-200 bg-amber-50 px-4 py-10 text-center">
                      <Loader2 className="h-7 w-7 animate-spin text-amber-600" />
                      <p className="mt-3 text-sm font-medium text-amber-900">
                        {punchStep}
                      </p>
                    </div>
                  ) : (
                    <QrScanner
                      onScan={handleScan}
                      disabled={data.worker.status !== 'active'}
                    />
                  )}
                </div>
              )}
            </div>

            {/* Monthly History */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div className="flex items-center gap-2">
                  <History className="h-5 w-5 text-amber-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    My History
                  </h2>
                </div>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div className="grid grid-cols-4 gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3 text-center text-xs">
                <div>
                  <p className="text-slate-500">Present</p>
                  <p className="font-bold text-emerald-700">{data.summary.present}</p>
                </div>
                <div>
                  <p className="text-slate-500">Half Day</p>
                  <p className="font-bold text-amber-700">{data.summary.half_day}</p>
                </div>
                <div>
                  <p className="text-slate-500">Absent</p>
                  <p className="font-bold text-rose-700">{data.summary.absent}</p>
                </div>
                <div>
                  <p className="text-slate-500">Hours</p>
                  <p className="font-bold text-slate-900">{data.summary.totalHours}</p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">In</th>
                      <th className="px-4 py-2.5">Out</th>
                      <th className="px-4 py-2.5">Hrs</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.records.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-slate-500"
                        >
                          No attendance records for {month}.
                        </td>
                      </tr>
                    ) : (
                      data.records.map((r) => (
                        <tr key={r.id}>
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {r.date}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {r.checkIn?.localTime || '—'}
                            {r.isLate && (
                              <span className="ml-1 text-[10px] font-semibold text-orange-700">
                                (L)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {r.checkOut?.localTime || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {r.hoursWorked ? `${r.hoursWorked}h` : '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={r.status} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
