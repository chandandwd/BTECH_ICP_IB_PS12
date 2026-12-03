import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RotateCcw } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { TableSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { formatCompactINR } from '../../utils/formatINR';

interface AdminStats {
  totalAum: number;
  totalRaised: number;
  platformFeesEarned: number;
  usersByRole: Record<string, number>;
  propertiesByStatus: Record<string, number>;
  pendingQueues: {
    properties: number;
    kyc: number;
    brokers: number;
    withdrawals: number;
  };
  raisedChart: Array<{ name: string; raisedLakhs: number; targetLakhs: number }>;
}

export function AdminDashboardPage() {
  const toast = useToast();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const load = () => {
    setLoading(true);
    apiRequest<AdminStats>('/admin/stats')
      .then(setStats)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await apiRequest('/admin/reset-seed', { method: 'POST' });
      toast.success('Database reset to fresh exam seed state');
      setResetOpen(false);
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setResetting(false);
    }
  };

  const totalUsers = stats
    ? Object.values(stats.usersByRole).reduce((a, b) => a + b, 0)
    : 0;

  return (
    <DashboardLayout
      title="Platform Administration"
      breadcrumb="Admin / Overview"
      action={
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium hover:bg-slate-50"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
        </button>
      }
    >
      {loading || !stats ? (
        <TableSkeleton rows={6} />
      ) : (
        <div className="space-y-8">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Total AUM</span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatCompactINR(stats.totalAum)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Total Capital Raised</span>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-600 tabular-nums">
                {formatCompactINR(stats.totalRaised)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Platform Fees Earned</span>
              <p className="mt-1 font-mono text-xl font-bold text-[#D4A017] tabular-nums">
                {formatCompactINR(stats.platformFeesEarned)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Live Offerings</span>
              <p className="mt-1 font-mono text-xl font-bold text-blue-600 tabular-nums">
                {stats.propertiesByStatus.LIVE || 0}
              </p>
            </div>
            <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Registered Users</span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">{totalUsers}</p>
              <span className="text-[11px] text-slate-400">
                {stats.usersByRole.INVESTOR || 0} Investors · {stats.usersByRole.BROKER || 0} Brokers
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Raised Chart */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-base font-semibold mb-4">
                Capital Raised vs Target Valuation (₹ Crores)
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.raisedChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="raisedLakhs" name="Raised (Cr)" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="targetLakhs" name="Valuation (Cr)" fill="#0F2A4A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Approval Queues */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-base font-semibold mb-4">Pending Approval Queues</h2>
              <div className="space-y-3">
                {[
                  {
                    label: 'Property Listings Awaiting Review',
                    count: stats.pendingQueues.properties,
                    to: '/admin/properties',
                  },
                  {
                    label: 'Investor KYC Submissions',
                    count: stats.pendingQueues.kyc,
                    to: '/admin/kyc',
                  },
                  {
                    label: 'Broker Account Approvals',
                    count: stats.pendingQueues.brokers,
                    to: '/admin/users',
                  },
                  {
                    label: 'Bank Withdrawal Requests',
                    count: stats.pendingQueues.withdrawals,
                    to: '/admin/withdrawals',
                  },
                ].map((q) => (
                  <Link
                    key={q.label}
                    to={q.to}
                    className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <span className="text-sm font-medium">{q.label}</span>
                    <span
                      className={`font-mono text-sm font-bold px-2 py-0.5 rounded ${
                        q.count > 0
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                      }`}
                    >
                      {q.count}
                    </span>
                  </Link>
                ))}
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-medium text-slate-500 block mb-2">Properties by Status</span>
                <div className="flex flex-wrap gap-3 text-xs">
                  {Object.entries(stats.propertiesByStatus).map(([st, cnt]) => (
                    <span key={st} className="font-mono text-slate-700 dark:text-slate-300">
                      {st}: <strong>{cnt}</strong>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={resetOpen}
        title="Reset Demo Database?"
        description="This restores all 9 seeded properties, users, ledger transactions, and payouts to their initial exam state."
        confirmLabel="Reset Seed Data"
        destructive
        loading={resetting}
        onConfirm={handleResetDemo}
        onCancel={() => setResetOpen(false)}
      />
    </DashboardLayout>
  );
}
