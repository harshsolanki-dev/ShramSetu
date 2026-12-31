import { Link } from 'react-router-dom';

const TONE_STYLES = {
  neutral: {
    card: 'border-slate-200/90 bg-white hover:border-slate-300',
    iconBox: 'bg-slate-100 text-slate-700',
    value: 'text-slate-900',
  },
  accent: {
    card: 'border-slate-200/90 bg-white hover:border-orange-300',
    iconBox: 'bg-orange-50 text-orange-600 ring-1 ring-orange-200/70',
    value: 'text-slate-900',
  },
  success: {
    card: 'border-slate-200/90 bg-white hover:border-emerald-300',
    iconBox: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70',
    value: 'text-emerald-700',
  },
  warning: {
    card: 'border-amber-200/90 bg-amber-50/40 hover:border-amber-300',
    iconBox: 'bg-amber-100/80 text-amber-800',
    value: 'text-amber-900',
  },
  danger: {
    card: 'border-rose-200/90 bg-rose-50/40 hover:border-rose-300',
    iconBox: 'bg-rose-100/80 text-rose-700',
    value: 'text-rose-700',
  },
};

export default function KpiCard({
  to,
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'neutral',
  className = '',
}) {
  const styles = TONE_STYLES[tone] || TONE_STYLES.neutral;

  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {label}
        </p>
        {Icon && (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${styles.iconBox}`}
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <p
        className={`mt-2.5 text-2xl font-bold tracking-tight tabular-nums ${styles.value}`}
      >
        {value}
      </p>
      {subtext && (
        <p className="mt-1 truncate text-xs text-slate-500">{subtext}</p>
      )}
    </>
  );

  const baseClass = `block rounded-xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition duration-150 ${styles.card} ${className}`;

  if (to) {
    return (
      <Link to={to} className={`${baseClass} hover:shadow-sm`}>
        {content}
      </Link>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
