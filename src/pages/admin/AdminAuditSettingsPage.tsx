import { useEffect, useState } from 'react';
import { apiRequest } from '../../api/client';
import { TableSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { LedgerTransaction, PaginatedResponse } from '../../types/models';
import { formatDateTime, formatINR } from '../../utils/formatINR';

export function AdminSettingsPage() {
  const toast = useToast();
  const [platformFeePct, setPlatformFeePct] = useState('2');
  const [brokerCommissionPct, setBrokerCommissionPct] = useState('1');
  const [maxOwnershipPct, setMaxOwnershipPct] = useState('49');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ platformFeePct: number; brokerCommissionPct: number; maxOwnershipPct: number }>('/admin/settings')
      .then((s) => {
        setPlatformFeePct(String(s.platformFeePct));
        setBrokerCommissionPct(String(s.brokerCommissionPct));
        setMaxOwnershipPct(String(s.maxOwnershipPct));
      })
      .catch((err) => toast.error(err.message));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          platformFeePct: Number(platformFeePct),
          brokerCommissionPct: Number(brokerCommissionPct),
          maxOwnershipPct: Number(maxOwnershipPct),
        }),
      });
      toast.success('Platform parameters updated');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="Platform Fee & Cap Settings" breadcrumb="Admin / Settings">
      <form
        onSubmit={handleSave}
        className="max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Platform Exit Fee (% of property sale price)
          </label>
          <input
            type="number"
            step="0.1"
            min={0}
            max={20}
            value={platformFeePct}
            onChange={(e) => setPlatformFeePct(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Broker Commission (% of valuation credited at 100% funded)
          </label>
          <input
            type="number"
            step="0.1"
            min={0}
            max={20}
            value={brokerCommissionPct}
            onChange={(e) => setBrokerCommissionPct(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Max Ownership Per Investor Per Property (%)
          </label>
          <input
            type="number"
            min={1}
            max={100}
            value={maxOwnershipPct}
            onChange={(e) => setMaxOwnershipPct(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          {saving ? 'Saving...' : 'Save Platform Settings'}
        </button>
      </form>
    </DashboardLayout>
  );
}

export function AdminAuditPage() {
  const toast = useToast();
  const [txs, setTxs] = useState<LedgerTransaction[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [tab, setTab] = useState<'ledger' | 'audit'>('ledger');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<PaginatedResponse<LedgerTransaction>>('/transactions?limit=50'),
      apiRequest<any[]>('/admin/audit-logs'),
    ])
      .then(([t, l]) => {
        setTxs(t.items);
        setLogs(l);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout
      title="Platform Ledger & Audit Log"
      breadcrumb="Admin / Ledger & Audit"
      action={
        <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'ledger' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All Ledger Entries
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'audit' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Admin Audit Trail
          </button>
        </div>
      }
    >
      {loading ? (
        <TableSkeleton rows={6} />
      ) : tab === 'ledger' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Note</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-5 py-3 font-medium text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {txs.map((t) => (
                  <tr key={t.id}>
                    <td className="px-5 py-3 text-xs">
                      <p className="font-medium">{t.userName}</p>
                      <p className="text-slate-400">{t.userEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{t.type}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{t.note}</td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                        t.direction === 'CREDIT' ? 'text-emerald-600' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {t.direction === 'CREDIT' ? '+' : '-'}
                      {formatINR(t.amount)}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-400">{formatDateTime(t.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Admin</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                  <th className="px-5 py-3 font-medium text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-5 py-3 text-xs font-medium">{l.actorName}</td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{l.action}</td>
                    <td className="px-4 py-3 text-xs">
                      {l.targetType} ({l.targetId.slice(0, 12)})
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                      {JSON.stringify(l.details)}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-400">{formatDateTime(l.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
