import { useCallback, useEffect, useState } from 'react';
import {
  Boxes,
  Plus,
  RefreshCw,
  Loader2,
  AlertTriangle,
  ArrowRightLeft,
  Undo2,
  Pencil,
  Search,
  X,
} from 'lucide-react';
import AppLayout from '@/components/layout/AppLayout';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

const TX_BADGE = {
  opening: ['Opening', 'bg-slate-100 text-slate-700'],
  purchase: ['Purchase', 'bg-emerald-100 text-emerald-800'],
  usage: ['Usage', 'bg-orange-100 text-orange-800'],
  transfer: ['Transfer', 'bg-sky-100 text-sky-800'],
  adjustment: ['Adjustment', 'bg-purple-100 text-purple-800'],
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

function money(val) {
  if (val === null || val === undefined) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val));
}

export default function InventoryPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'company_admin';

  const [tab, setTab] = useState('stock');
  const [materials, setMaterials] = useState([]);
  const [sites, setSites] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [materialFilter, setMaterialFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Material modal (Admin only)
  const [showMatModal, setShowMatModal] = useState(false);
  const [editingMat, setEditingMat] = useState(null);
  const [matName, setMatName] = useState('');
  const [matCategory, setMatCategory] = useState('General');
  const [matUnit, setMatUnit] = useState('bags');
  const [matMinStock, setMatMinStock] = useState('10');

  // Transaction modal
  const [showTxModal, setShowTxModal] = useState(false);
  const [txType, setTxType] = useState(isAdmin ? 'purchase' : 'usage');
  const [txMaterialId, setTxMaterialId] = useState('');
  const [txSiteId, setTxSiteId] = useState('');
  const [txToSiteId, setTxToSiteId] = useState('');
  const [txDirection, setTxDirection] = useState('in');
  const [txQty, setTxQty] = useState('');
  const [txUnitPrice, setTxUnitPrice] = useState('');
  const [txSupplier, setTxSupplier] = useState('');
  const [txRef, setTxRef] = useState('');
  const [txReason, setTxReason] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [txDate, setTxDate] = useState(todayInputIST());

  // Reverse modal (Admin only)
  const [reverseTarget, setReverseTarget] = useState(null);
  const [reverseReason, setReverseReason] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const stockParams = new URLSearchParams();
      if (siteFilter) stockParams.set('siteId', siteFilter);
      if (materialFilter) stockParams.set('materialId', materialFilter);
      if (search.trim()) stockParams.set('search', search.trim());
      if (lowStockOnly) stockParams.set('lowStockOnly', 'true');

      const txParams = new URLSearchParams();
      if (siteFilter) txParams.set('siteId', siteFilter);
      if (materialFilter) txParams.set('materialId', materialFilter);
      if (typeFilter) txParams.set('type', typeFilter);
      if (statusFilter) txParams.set('status', statusFilter);

      const [matRes, siteRes, stockRes, txRes] = await Promise.all([
        apiRequest('/inventory/materials'),
        apiRequest('/sites'),
        apiRequest(`/inventory/stock${stockParams.toString() ? `?${stockParams}` : ''}`),
        apiRequest(`/inventory/transactions${txParams.toString() ? `?${txParams}` : ''}`),
      ]);
      setMaterials(matRes.materials || []);
      setSites(siteRes.sites || []);
      setStocks(stockRes.stocks || []);
      setLowStockCount(stockRes.lowStockCount || 0);
      setTransactions(txRes.transactions || []);
    } catch (err) {
      setError(err.message || 'Could not load inventory data.');
    } finally {
      setLoading(false);
    }
  }, [siteFilter, materialFilter, search, lowStockOnly, typeFilter, statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateMat = () => {
    setEditingMat(null);
    setMatName('');
    setMatCategory('General');
    setMatUnit('bags');
    setMatMinStock('10');
    setShowMatModal(true);
  };

  const openEditMat = (m) => {
    setEditingMat(m);
    setMatName(m.name);
    setMatCategory(m.category || 'General');
    setMatUnit(m.unit);
    setMatMinStock(String(m.minStockLevel ?? 0));
    setShowMatModal(true);
  };

  const handleSaveMat = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        name: matName.trim(),
        category: matCategory.trim() || 'General',
        unit: matUnit.trim(),
        minStockLevel: Number(matMinStock),
      };
      const data = editingMat
        ? await apiRequest(`/inventory/materials/${editingMat.id}`, {
            method: 'PATCH',
            body: payload,
          })
        : await apiRequest('/inventory/materials', {
            method: 'POST',
            body: payload,
          });
      setShowMatModal(false);
      setNotice(data.message);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not save material.');
    } finally {
      setBusy(false);
    }
  };

  const openTxModal = (defaultType) => {
    setTxType(isAdmin ? defaultType || 'purchase' : 'usage');
    setTxMaterialId(materialFilter || materials[0]?.id || '');
    setTxSiteId(siteFilter || sites[0]?.id || '');
    setTxToSiteId(sites[1]?.id || '');
    setTxDirection('in');
    setTxQty('');
    setTxUnitPrice('');
    setTxSupplier('');
    setTxRef('');
    setTxReason('');
    setTxNotes('');
    setTxDate(todayInputIST());
    setShowTxModal(true);
  };

  const handleRecordTx = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        materialId: txMaterialId,
        siteId: txSiteId,
        type: isAdmin ? txType : 'usage',
        quantity: Number(txQty),
        referenceNumber: txRef.trim(),
        notes: txNotes.trim(),
        transactionDate: txDate,
      };
      if (txType === 'transfer') payload.toSiteId = txToSiteId;
      if (txType === 'adjustment') {
        payload.direction = txDirection;
        payload.reason = txReason.trim();
      }
      if (isAdmin && txType === 'purchase') {
        if (txUnitPrice !== '') payload.unitPrice = Number(txUnitPrice);
        payload.supplierName = txSupplier.trim();
      }

      const data = await apiRequest('/inventory/transactions', {
        method: 'POST',
        body: payload,
      });
      setShowTxModal(false);
      setNotice(data.message);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not record inventory transaction.');
    } finally {
      setBusy(false);
    }
  };

  const handleReverseTx = async (e) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await apiRequest(`/inventory/transactions/${reverseTarget.id}/reverse`, {
        method: 'POST',
        body: { reason: reverseReason.trim() },
      });
      setReverseTarget(null);
      setReverseReason('');
      setNotice(data.message);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not reverse transaction.');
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
              Materials &amp; Inventory
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isAdmin
                ? 'Manage materials, site-wise stock, purchases, usage, atomic site transfers, and auditable reversals.'
                : 'View stock levels and record material usage for your assigned construction sites.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={openCreateMat}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100"
              >
                <Plus className="h-4 w-4" />
                Add Material
              </button>
            )}
            <button
              type="button"
              onClick={() => openTxModal(isAdmin ? 'purchase' : 'usage')}
              disabled={materials.length === 0 || sites.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {isAdmin ? 'Record Transaction' : 'Record Usage'}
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

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">Materials Catalog</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{materials.length}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">Tracked Site Stocks</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{stocks.length}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setTab('stock');
              setLowStockOnly((v) => !v);
            }}
            className={`rounded-xl border p-4 text-left shadow-sm transition ${
              lowStockOnly
                ? 'border-rose-400 bg-rose-50 ring-2 ring-rose-500/20'
                : lowStockCount > 0
                ? 'border-amber-300 bg-amber-50/60 hover:border-amber-400'
                : 'border-slate-200 bg-white'
            }`}
          >
            <p className="flex items-center gap-1 text-xs font-medium text-rose-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              Low Stock Warnings
            </p>
            <p className="mt-1 text-xl font-bold text-rose-700">{lowStockCount}</p>
          </button>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">Transactions Shown</p>
            <p className="mt-1 text-xl font-bold text-amber-700">{transactions.length}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {[
            ['stock', 'Stock by Site'],
            ['history', 'Transaction History'],
            ['materials', 'Materials Catalog'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tab === key
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Shared Filter Bar */}
        {tab !== 'materials' && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            {tab === 'stock' && (
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search material or site..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
                />
              </div>
            )}
            <select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="">All sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={materialFilter}
              onChange={(e) => setMaterialFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="">All materials</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.unit})
                </option>
              ))}
            </select>
            {tab === 'stock' && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={(e) => setLowStockOnly(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600"
                />
                Low stock only
              </label>
            )}
            {tab === 'history' && (
              <>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <option value="">All types</option>
                  <option value="opening">Opening</option>
                  <option value="purchase">Purchase</option>
                  <option value="usage">Usage</option>
                  <option value="transfer">Transfer</option>
                  <option value="adjustment">Adjustment</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <option value="">All statuses</option>
                  <option value="completed">Completed</option>
                  <option value="reversed">Reversed</option>
                </select>
              </>
            )}
          </div>
        )}

        {/* TAB 1: STOCK BY SITE */}
        {tab === 'stock' && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Material &amp; Site</th>
                  <th className="px-4 py-3">Open / Purch / Trf In</th>
                  <th className="px-4 py-3">Used / Trf Out / Adj</th>
                  <th className="px-4 py-3">Current Stock</th>
                  <th className="px-4 py-3">Min Level</th>
                  <th className="px-4 py-3">Alert</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-600" />
                    </td>
                  </tr>
                ) : stocks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                      No stock records yet. Add a material and record opening stock or a purchase.
                    </td>
                  </tr>
                ) : (
                  stocks.map((s) => (
                    <tr key={s.id} className={s.isLowStock ? 'bg-rose-50/40' : ''}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{s.material.name}</p>
                        <p className="text-xs text-slate-500">
                          {s.site.name} {s.project?.name ? `· ${s.project.name}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {s.openingQty} / +{s.purchasedQty} / +{s.transferredInQty}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        -{s.usedQty} / -{s.transferredOutQty} /{' '}
                        {s.adjustmentNetQty >= 0 ? `+${s.adjustmentNetQty}` : s.adjustmentNetQty}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {s.quantity} <span className="text-xs font-normal text-slate-500">{s.material.unit}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {s.minStockLevel} {s.material.unit}
                      </td>
                      <td className="px-4 py-3">
                        {s.isLowStock ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            Low Stock
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                            OK
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: TRANSACTION HISTORY */}
        {tab === 'history' && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Material &amp; Site</th>
                  <th className="px-4 py-3">Quantity</th>
                  {isAdmin && <th className="px-4 py-3">Price</th>}
                  <th className="px-4 py-3">Details / Reason</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 6} className="px-4 py-12 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-600" />
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 8 : 6} className="px-4 py-12 text-center text-slate-500">
                      No inventory transactions match your filters.
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => {
                    const [tLabel, tCls] = TX_BADGE[tx.type] || [tx.type, 'bg-slate-100 text-slate-700'];
                    const isRev = tx.status === 'reversed';
                    return (
                      <tr key={tx.id} className={isRev ? 'bg-rose-50/40' : ''}>
                        <td className="px-4 py-3 text-slate-600">{fmtDate(tx.transactionDate)}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${tCls}`}>
                            {tLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{tx.material?.name || '—'}</p>
                          <p className="text-[11px] text-slate-500">
                            {tx.type === 'transfer' ? (
                              <span className="inline-flex items-center gap-1">
                                {tx.site?.name} <ArrowRightLeft className="h-3 w-3" /> {tx.toSite?.name}
                              </span>
                            ) : (
                              tx.site?.name || '—'
                            )}
                          </p>
                        </td>
                        <td
                          className={`px-4 py-3 font-bold ${
                            isRev
                              ? 'text-slate-400 line-through'
                              : tx.direction === 'out'
                              ? 'text-orange-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {tx.type === 'transfer'
                            ? `${tx.quantity}`
                            : tx.direction === 'out'
                            ? `-${tx.quantity}`
                            : `+${tx.quantity}`}{' '}
                          {tx.material?.unit || ''}
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-3 text-slate-700">
                            {tx.totalPrice !== null && tx.totalPrice !== undefined ? (
                              <>
                                <p className="font-semibold">{money(tx.totalPrice)}</p>
                                <p className="text-[10px] text-slate-400">
                                  @{money(tx.unitPrice)}/{tx.material?.unit}
                                </p>
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3 text-slate-600">
                          {tx.reason && <p>{tx.reason}</p>}
                          {tx.supplierName && <p className="text-[11px]">Supplier: {tx.supplierName}</p>}
                          {tx.referenceNumber && <p className="text-[11px] text-slate-400">Ref: {tx.referenceNumber}</p>}
                          {tx.notes && <p className="text-[11px] text-slate-400">{tx.notes}</p>}
                          {isRev && (
                            <p className="mt-0.5 font-medium text-rose-700">
                              Reversed: {tx.reversalReason}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              isRev
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isRev ? 'Reversed' : 'Completed'}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-3 text-right">
                            {!isRev && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  setReverseTarget(tx);
                                  setReverseReason('');
                                }}
                                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                              >
                                <Undo2 className="h-3 w-3" />
                                Reverse
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: MATERIALS CATALOG */}
        {tab === 'materials' && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Material Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Min Stock Level</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materials.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 5 : 4} className="px-4 py-12 text-center text-slate-500">
                      <Boxes className="mx-auto mb-2 h-7 w-7 text-amber-600" />
                      No materials created yet.
                    </td>
                  </tr>
                ) : (
                  materials.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{m.name}</td>
                      <td className="px-4 py-3 text-slate-600">{m.category}</td>
                      <td className="px-4 py-3 text-slate-700">{m.unit}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {m.minStockLevel} {m.unit}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditMat(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Material Modal (Admin) */}
      {showMatModal && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingMat ? 'Edit Material' : 'Add Material'}
              </h2>
              <button type="button" onClick={() => setShowMatModal(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMat} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">Material Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={matName}
                  onChange={(e) => setMatName(e.target.value)}
                  placeholder="e.g. OPC 53 Grade Cement"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Unit</label>
                  <input
                    type="text"
                    required
                    value={matUnit}
                    onChange={(e) => setMatUnit(e.target.value)}
                    placeholder="bags, kg, tons, nos"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Min Stock Level</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={matMinStock}
                    onChange={(e) => setMatMinStock(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Category</label>
                <input
                  type="text"
                  value={matCategory}
                  onChange={(e) => setMatCategory(e.target.value)}
                  placeholder="e.g. Cement, Steel, Aggregates"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowMatModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60">
                  {editingMat ? 'Save Material' : 'Create Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Transaction Modal */}
      {showTxModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
          <div className="my-8 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {isAdmin ? 'Record Inventory Transaction' : 'Record Material Usage'}
              </h2>
              <button type="button" onClick={() => setShowTxModal(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRecordTx} className="mt-4 space-y-3">
              {isAdmin && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">Transaction Type</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="opening">Opening Stock (+)</option>
                    <option value="purchase">Purchase (+)</option>
                    <option value="usage">Site Usage (-)</option>
                    <option value="transfer">Site-to-Site Transfer</option>
                    <option value="adjustment">Stock Adjustment (+/-)</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Material</label>
                  <select
                    required
                    value={txMaterialId}
                    onChange={(e) => setTxMaterialId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select material...</option>
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    {txType === 'transfer' ? 'From Site' : 'Site'}
                  </label>
                  <select
                    required
                    value={txSiteId}
                    onChange={(e) => setTxSiteId(e.target.value)}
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
              </div>

              {isAdmin && txType === 'transfer' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">To Site (Destination)</label>
                  <select
                    required
                    value={txToSiteId}
                    onChange={(e) => setTxToSiteId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select destination site...</option>
                    {sites
                      .filter((s) => s.id !== txSiteId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {isAdmin && txType === 'adjustment' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">Adjustment Direction</label>
                  <select
                    value={txDirection}
                    onChange={(e) => setTxDirection(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="in">Increase Stock (+)</option>
                    <option value="out">Decrease Stock (-)</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Quantity</label>
                  <input
                    type="number"
                    required
                    min="0.001"
                    step="any"
                    value={txQty}
                    onChange={(e) => setTxQty(e.target.value)}
                    placeholder="e.g. 50"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Date</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {isAdmin && txType === 'purchase' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Unit Price (INR) <span className="font-normal text-slate-400">(opt.)</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={txUnitPrice}
                      onChange={(e) => setTxUnitPrice(e.target.value)}
                      placeholder="e.g. 380"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Supplier <span className="font-normal text-slate-400">(opt.)</span>
                    </label>
                    <input
                      type="text"
                      value={txSupplier}
                      onChange={(e) => setTxSupplier(e.target.value)}
                      placeholder="e.g. Patel Hardware"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {isAdmin && txType === 'adjustment' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Adjustment Reason (required)
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={txReason}
                    onChange={(e) => setTxReason(e.target.value)}
                    placeholder="e.g. Physical audit count / rain damage"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Ref / Challan <span className="font-normal text-slate-400">(opt.)</span>
                  </label>
                  <input
                    type="text"
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                    placeholder="Bill / challan no."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Notes <span className="font-normal text-slate-400">(opt.)</span>
                  </label>
                  <input
                    type="text"
                    value={txNotes}
                    onChange={(e) => setTxNotes(e.target.value)}
                    placeholder="e.g. 2nd floor slab"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowTxModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Transaction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reverse Transaction Modal (Admin only) */}
      {reverseTarget && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Reverse Inventory Transaction</h2>
              <button type="button" onClick={() => setReverseTarget(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              Transactions are never deleted. Reversing marks this {reverseTarget.type} ({reverseTarget.quantity}{' '}
              {reverseTarget.material?.unit}) as <strong>Reversed</strong> and atomically restores site stock.
            </p>
            <form onSubmit={handleReverseTx} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Reason for reversal (required)
                </label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  placeholder="e.g. Entered wrong quantity on challan"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReverseTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60">
                  Confirm Reversal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
