const VARIANTS = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200/80',
  info: 'bg-sky-50 text-sky-800 ring-sky-200/80',
  success: 'bg-emerald-50 text-emerald-800 ring-emerald-200/80',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200/80',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200/80',
  accent: 'bg-orange-50 text-orange-800 ring-orange-200/80',
};

export default function StatusBadge({ children, variant = 'neutral', className = '' }) {
  const cls = VARIANTS[variant] || VARIANTS.neutral;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls} ${className}`}
    >
      {children}
    </span>
  );
}
