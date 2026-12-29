import { useCallback, useEffect, useState } from 'react';
import { Banknote, Download, Loader2, AlertCircle } from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { downloadSalarySlipPdf } from '@/lib/salarySlipPdf';

function money(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val || 0));
}

export default function WorkerPaySlipsPage() {
  const { company } = useAuth();
  const [slips, setSlips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notLinked, setNotLinked] = useState(false);

  const loadSlips = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotLinked(false);
    try {
      const data = await apiRequest('/payrolls/my');
      setSlips(data.payrolls || []);
    } catch (err) {
      if (err.status === 404) setNotLinked(true);
      else setError(err.message || 'Could not load your salary slips.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSlips();
  }, [loadSlips]);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Salary Slips
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Only approved salary slips are shown here. Draft payrolls are hidden until your Company Admin approves them.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-600" />
            Loading your salary slips...
          </div>
        ) : notLinked ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-amber-700" />
            <h2 className="mt-3 text-base font-bold text-slate-900">
              No worker profile linked yet
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ask your Company Admin to link your login account to your worker profile.
            </p>
          </div>
        ) : slips.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <Banknote className="mx-auto h-8 w-8 text-amber-600" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              No approved salary slips yet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Once your admin approves a month&apos;s payroll, your slip will appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {slips.map((slip) => (
              <div
                key={slip.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Month · {slip.month}
                    </p>
                    <h2 className="mt-0.5 text-xl font-bold text-amber-700">
                      {money(slip.finalPayableSalary ?? slip.netPay)}
                    </h2>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                      Approved
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        slip.paymentStatus === 'paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : slip.paymentStatus === 'partly_paid'
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {slip.paymentStatus === 'paid'
                        ? 'Paid'
                        : slip.paymentStatus === 'partly_paid'
                        ? 'Partly Paid'
                        : 'Unpaid'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  <span>Payable Days: <strong>{slip.payableDays}</strong></span>
                  <span>Gross Salary: <strong>{money(slip.grossPay)}</strong></span>
                  <span>Bonuses: <strong className="text-emerald-700">+{money(slip.bonusTotal)}</strong></span>
                  <span>Other Ded.: <strong className="text-rose-600">-{money(slip.deductionTotal)}</strong></span>
                  <span>Advance Deduction: <strong className="text-orange-700">-{money(slip.totalAdvancePaid || 0)}</strong></span>
                  <span>Paid / Balance: <strong>{money(slip.amountPaid || 0)} / {money(slip.balanceDue ?? 0)}</strong></span>
                </div>

                <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => downloadSalarySlipPdf({ payroll: slip, company })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    <Download className="h-4 w-4" />
                    Download PDF Slip
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
