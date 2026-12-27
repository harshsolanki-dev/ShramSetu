import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  HardHat,
  RefreshCw,
  Server,
  Database,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowLeft,
} from 'lucide-react';
import { fetchHealth } from '@/lib/api';
import { getDashboardPath, useAuth } from '@/context/AuthContext';

function StatusBadge({ state }) {
  if (state === 'ok') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Healthy
      </span>
    );
  }

  if (state === 'degraded') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
        <AlertTriangle className="h-3.5 w-3.5" />
        Degraded (DB disconnected)
      </span>
    );
  }

  if (state === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-medium text-rose-800">
        <XCircle className="h-3.5 w-3.5" />
        API Unreachable
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
      Checking...
    </span>
  );
}

export default function HealthPage() {
  const { user } = useAuth();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchHealth();
      setResult(response);
    } catch (err) {
      setResult(null);
      setError(err.message || 'Unable to reach backend API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const apiData = result?.data;
  const overallState = loading
    ? 'loading'
    : error || !apiData
      ? 'error'
      : apiData.status === 'ok'
        ? 'ok'
        : 'degraded';

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4">
          <Link
            to={user ? getDashboardPath(user.role) : '/login'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-amber-700"
          >
            <ArrowLeft className="h-4 w-4" />
            {user ? 'Back to dashboard' : 'Go to login'}
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-600 text-white">
                <HardHat className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  ShramSetu
                </h1>
                <p className="text-sm text-slate-500">
                  System health-check dashboard
                </p>
              </div>
            </div>
            <StatusBadge state={overallState} />
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <Server className="h-4 w-4 text-amber-600" />
                Backend API
              </div>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                {loading
                  ? 'Checking...'
                  : error
                    ? 'Offline'
                    : `Online (HTTP ${result.httpStatus})`}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {apiData
                  ? `Env: ${apiData.environment} · Uptime: ${apiData.uptimeSeconds}s`
                  : 'Ensure the Express server is running on port 5000'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <Database className="h-4 w-4 text-amber-600" />
                MongoDB
              </div>
              <p className="mt-2 text-lg font-semibold capitalize text-slate-900">
                {loading
                  ? 'Checking...'
                  : apiData?.database?.status || 'Unknown'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {apiData?.database?.pingOk
                  ? `DB: ${apiData.database.name} · Ping: ${apiData.database.latencyMs}ms`
                  : 'Check MongoDB Atlas IP whitelist or MONGODB_URI in server/.env'}
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Module 1 (Auth &amp; RBAC) is active. Modules 2–13 are planned next.
            </p>
            <button
              type="button"
              onClick={checkHealth}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Re-check health
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
