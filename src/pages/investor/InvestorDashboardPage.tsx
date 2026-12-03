import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { PropertyCard } from '../../components/property/PropertyCard';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { LedgerTransaction, PaginatedResponse, PortfolioSummary, PropertyItem } from '../../types/models';
import { formatCompactINR, formatDate, formatINR } from '../../utils/formatINR';

const CHART_COLORS = ['#0F2A4A', '#10B981', '#D4A017', '#3B82F6', '#6366F1', '#0D9488'];

export function InvestorDashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [txs, setTxs] = useState<LedgerTransaction[]>([]);
  const [recommended, setRecommended] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<PortfolioSummary>('/portfolio/summary'),
      apiRequest<PaginatedResponse<LedgerTransaction>>('/transactions?scope=me&limit=5'),
      apiRequest<PaginatedResponse<PropertyItem>>('/properties?status=LIVE&limit=3'),
    ])
      .then(([port, txRes, propRes]) => {
        setSummary(port);
        setTxs(txRes.items);
        setRecommended(propRes.items);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout
      title="Investor Overview"
      breadcrumb="Investor / Dashboard"
      action={
        <Link
          to="/properties"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-[#173d6b]"
        >
          Browse Properties <ArrowRight className="w-4 h-4" />
        </Link>
      }
    >
      {user?.kycStatus !== 'APPROVED' && (
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                KYC status: {user?.kycStatus.replace('_', ' ')}
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                {user?.kycStatus === 'PENDING'
                  ? 'Your KYC submission is awaiting Admin approval before you can purchase property units.'
                  : 'Submit your KYC documents so Admin can verify your account for investing.'}
              </p>
            </div>
          </div>
          <Link
            to="/investor/kyc"
            className="shrink-0 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap"
          >
            {user?.kycStatus === 'PENDING' ? 'View KYC Status' : 'Complete KYC'}
          </Link>
        </div>
      )}

      {loading || !summary ? (
        <TableSkeleton rows={5} />
      ) : (
        <div className="space-y-8">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Total Invested</span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                {formatCompactINR(summary.totalInvested)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Active Est. Value</span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                {formatCompactINR(summary.currentValue)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Total Payouts</span>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatCompactINR(summary.totalPayouts)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Overall ROI</span>
              <p
                className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                  summary.overallRoiPct < 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {summary.overallRoiPct > 0 ? `+${summary.overallRoiPct}%` : `${summary.overallRoiPct}%`}
              </p>
            </div>
            <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Wallet Balance</span>
              <p className="mt-1 font-mono text-xl font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                {formatCompactINR(summary.walletBalance)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Allocation Donut */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-base font-semibold">Portfolio Allocation</h2>
              {summary.allocation.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  No active holdings yet. Explore live properties to start allocating.
                </div>
              ) : (
                <div className="mt-4">
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={summary.allocation}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={56}
                          outerRadius={84}
                          paddingAngle={2}
                        >
                          {summary.allocation.map((_, idx) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val) => formatINR(Number(val))} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-3 space-y-2">
                    {summary.allocation.map((item, idx) => (
                      <div key={item.name} className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-2 truncate max-w-[200px]">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="font-mono font-medium tabular-nums">{formatINR(item.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Recent Ledger Transactions */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-semibold">Recent Ledger Entries</h2>
                <Link to="/investor/wallet" className="text-xs font-semibold text-[#0F2A4A] dark:text-emerald-400 hover:underline">
                  Full Statement →
                </Link>
              </div>
              {txs.length === 0 ? (
                <EmptyState
                  title="No ledger activity"
                  description="Top up your wallet to fund your first fractional property investment."
                />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {txs.map((tx) => (
                    <div key={tx.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.note || tx.type}
                        </p>
                        <p className="text-xs text-slate-500">
                          {tx.type} · {formatDate(tx.createdAt)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            tx.direction === 'CREDIT' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {tx.direction === 'CREDIT' ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </span>
                        <span className="block text-[11px] font-mono text-slate-400 tabular-nums">
                          Bal: {formatINR(tx.balanceAfter)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recommended Live Properties */}
          {recommended.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-semibold">Live Offerings Open Now</h2>
                <Link to="/properties" className="text-xs font-semibold text-[#0F2A4A] dark:text-emerald-400 hover:underline">
                  View Marketplace →
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {recommended.map((prop) => (
                  <PropertyCard key={prop.id} property={prop} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
