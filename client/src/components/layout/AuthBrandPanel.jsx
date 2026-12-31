import {
  MapPin,
  Banknote,
  Boxes,
  ShieldCheck,
} from 'lucide-react';

const CAPABILITIES = [
  {
    icon: MapPin,
    title: 'Verified QR + GPS Attendance',
    desc: 'Signed rotating site QR codes and geofenced check-ins with full audit history.',
  },
  {
    icon: Banknote,
    title: 'Wage-History Payroll & Advances',
    desc: 'Daily and monthly payroll calculated from effective wage rates, advances, and payments.',
  },
  {
    icon: Boxes,
    title: 'Site Inventory & Progress',
    desc: 'Per-site material balances, milestone weights, safety checklists, and incident logs.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-Scoped & Multi-Company',
    desc: 'Strict server-enforced access for Company Admins, Site Managers, and Field Workers.',
  },
];

export default function AuthBrandPanel() {
  return (
    <section className="ss-blueprint-grid relative hidden flex-col justify-between bg-[#0F172A] p-10 text-slate-200 lg:flex lg:w-[46%] xl:w-[44%] xl:p-14">
      <div>
        <div className="flex items-center gap-3">
          <img
            src="/shramsetu-icon.png"
            alt="ShramSetu"
            className="h-11 w-11 shrink-0 rounded-xl object-contain"
          />
          <div>
            <span className="text-lg font-bold tracking-tight text-white">
              ShramSetu
            </span>
            <p className="text-xs font-medium text-slate-400">
              Construction Workforce &amp; Site Management
            </p>
          </div>
        </div>

        <div className="mt-12 max-w-md">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#EA580C]">
            Field-Ready Operations Platform
          </p>
          <h2 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-white">
            Built for construction teams managing real sites.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Track workforce attendance, payroll, advances, site materials, progress milestones, safety inspections, and AI-assisted problem reports from one isolated company workspace.
          </p>
        </div>

        <div className="mt-10 space-y-4">
          {CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3.5 rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-[#EA580C] ring-1 ring-slate-700/80">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-10 border-t border-slate-800 pt-5 text-xs text-slate-500">
        ShramSetu · Role-Based Construction Management System
      </div>
    </section>
  );
}
