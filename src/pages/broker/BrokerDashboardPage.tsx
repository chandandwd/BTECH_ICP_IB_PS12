import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertCircle, PlusCircle } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { TableSkeleton } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { PropertyItem } from '../../types/models';
import { formatCompactINR } from '../../utils/formatINR';

interface BrokerStats {
  brokerApproved: boolean;
  totalListings: number;
  liveCount: number;
  fundedCount: number;
  pendingCount: number;
  totalRaised: number;
  commissionEarned: number;
  walletBalance: number;
  openEnquiries: number;
  fundingChart: Array<{ name: string; fundingPct: number; raisedLakhs: number }>;
}

export function BrokerDashboardPage() {
  const [stats, setStats] = useState<BrokerStats | null>(null);
  const [props, setProps] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<BrokerStats>('/broker/stats'),
      apiRequest<PropertyItem[]>('/broker/properties'),
    ])
      .then(([s, p]) => {
        setStats(s);
        setProps(p);
      })
      .finally(() => setLoading(false));
  }, []);

  const attentionList = props.filter((p) => ['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(p.status));

  return (
    <DashboardLayout
      title="Broker Dashboard"
      breadcrumb="Broker / Overview"
      action={
        stats?.brokerApproved ? (
          <Link
            to="/broker/properties/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
          >
            <PlusCircle className="w-4 h-4" /> New Listing
          </Link>
        ) : undefined
      }
    >
      {loading || !stats ? (
        <TableSkeleton rows={5} />
      ) : (
        <div className="space-y-8">
          {!stats.brokerApproved && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-900 dark:text-amber-200">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Broker account pending Admin approval</p>
                <p className="text-xs mt-0.5">
                  An Administrator must approve your broker profile before you can create or submit property listings.
                </p>
              </div>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Total Listings</span>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{stats.totalListings}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Live Offerings</span>
              <p className="mt-1 font-mono text-2xl font-bold text-blue-600 tabular-nums">{stats.liveCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Funded & Exited</span>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 tabular-nums">{stats.fundedCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Capital Raised</span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatCompactINR(stats.totalRaised)}</p>
            </div>
            <div className="col-span-2 lg:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Commission Earned</span>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-600 tabular-nums">
                {formatCompactINR(stats.commissionEarned)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Funding Progress Chart */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-base font-semibold mb-4">Funding Progress by Property (%)</h2>
              {stats.fundingChart.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500">No properties created yet.</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.fundingChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                      <Tooltip />
                      <Bar dataKey="fundingPct" name="Funded %" fill="#0F2A4A" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Drafts / Pending / Rejected */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-semibold">Submissions & Action Queue</h2>
                <Link to="/broker/properties" className="text-xs font-semibold text-[#0F2A4A] dark:text-emerald-400 hover:underline">
                  All Properties →
                </Link>
              </div>
              {attentionList.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  All your submitted listings are live or completed.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {attentionList.map((p) => (
                    <div key={p.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          to={`/broker/properties/${p.id}/edit`}
                          className="text-sm font-medium hover:underline truncate block"
                        >
                          {p.title}
                        </Link>
                        {p.rejectionReason && (
                          <p className="text-xs text-red-600 mt-0.5 line-clamp-2">{p.rejectionReason}</p>
                        )}
                      </div>
                      <StatusBadge status={p.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
