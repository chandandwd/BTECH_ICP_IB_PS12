import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Edit3, PlusCircle, Send } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { PropertyItem } from '../../types/models';
import { formatCompactINR } from '../../utils/formatINR';

export function BrokerPropertiesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    apiRequest<PropertyItem[]>('/broker/properties')
      .then(setItems)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmitForApproval = async (id: string) => {
    try {
      await apiRequest(`/properties/${id}/submit`, { method: 'POST' });
      toast.success('Property submitted for Admin approval');
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <DashboardLayout
      title="My Property Listings"
      breadcrumb="Broker / Properties"
      action={
        user?.brokerApproved ? (
          <Link
            to="/broker/properties/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
          >
            <PlusCircle className="w-4 h-4" /> Create Listing
          </Link>
        ) : undefined
      }
    >
      {loading ? (
        <TableSkeleton rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No property listings yet"
          description="Create a draft listing with valuation, unit structure, photos, and legal documents."
          action={
            user?.brokerApproved ? (
              <Link to="/broker/properties/new" className="rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm text-white">
                Create First Listing
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Property</th>
                  <th className="px-4 py-3 font-medium text-right">Valuation</th>
                  <th className="px-4 py-3 font-medium text-right">Funding</th>
                  <th className="px-4 py-3 font-medium text-right">Investors</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{p.title}</p>
                      <p className="text-xs text-slate-500">
                        {p.city} · {p.type}
                      </p>
                      {p.status === 'REJECTED' && p.rejectionReason && (
                        <p className="mt-1 text-xs text-red-600">Rejected: {p.rejectionReason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {formatCompactINR(p.valuation)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">{p.fundingPct}%</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">{p.investorCount}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      {['DRAFT', 'REJECTED'].includes(p.status) && (
                        <>
                          <Link
                            to={`/broker/properties/${p.id}/edit`}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleSubmitForApproval(p.id)}
                            className="inline-flex items-center gap-1 rounded bg-[#0F2A4A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#173d6b]"
                          >
                            <Send className="w-3 h-3" /> Submit
                          </button>
                        </>
                      )}
                      <Link
                        to={`/broker/properties/${p.id}`}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                      >
                        <BarChart3 className="w-3 h-3" /> Analytics
                      </Link>
                    </td>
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
