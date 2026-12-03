import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { TableSkeleton } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { PropertyItem } from '../../types/models';
import { formatDateTime, formatINR } from '../../utils/formatINR';

export function BrokerPropertyAnalyticsPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();

  const [property, setProperty] = useState<PropertyItem | null>(null);
  const [investors, setInvestors] = useState<any[]>([]);
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = () => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      apiRequest<PropertyItem>(`/properties/${id}`),
      apiRequest<{ investors: any[] }>(`/properties/${id}/investors`),
      apiRequest<any[]>(`/enquiries?propertyId=${id}`),
    ])
      .then(([prop, inv, enq]) => {
        setProperty(prop);
        setInvestors(inv.investors);
        setEnquiries(enq);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleReply = async (enqId: string) => {
    const text = (replies[enqId] || '').trim();
    if (!text) return;
    try {
      await apiRequest(`/enquiries/${enqId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setReplies((p) => ({ ...p, [enqId]: '' }));
      toast.success('Reply sent');
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <DashboardLayout title={property?.title || 'Property Analytics'} breadcrumb="Broker / Analytics">
      <Link
        to="/broker/properties"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0F2A4A]"
      >
        <ArrowLeft className="w-4 h-4" /> Back to My Properties
      </Link>

      {loading || !property ? (
        <TableSkeleton rows={5} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Status</span>
              <div className="mt-2">
                <StatusBadge status={property.status} />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Funding Progress</span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">{property.fundingPct}%</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Capital Raised</span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                {formatINR(property.unitsSold * property.unitPrice)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Total Investors</span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">{investors.length}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Investors Table */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-display text-base font-semibold">Subscriber Cap Table (Privacy Masked)</h2>
              </div>
              {investors.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No investors subscribed yet.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-5 py-3 font-medium">Investor</th>
                      <th className="px-4 py-3 font-medium text-right">Units</th>
                      <th className="px-4 py-3 font-medium text-right">Ownership</th>
                      <th className="px-5 py-3 font-medium text-right">Subscribed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {investors.map((inv) => (
                      <tr key={inv.investorId}>
                        <td className="px-5 py-3">
                          <p className="font-medium">{inv.name}</p>
                          <p className="text-xs text-slate-400">{inv.email}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{inv.units}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                          {inv.ownershipPct}%
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{formatINR(inv.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Property Enquiries */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-display text-base font-semibold mb-4">Investor Enquiries</h2>
              {enquiries.length === 0 ? (
                <p className="text-sm text-slate-500">No enquiries on this property yet.</p>
              ) : (
                <div className="space-y-4">
                  {enquiries.map((e) => (
                    <div key={e.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold">{e.investorName}</span>
                        <StatusBadge status={e.status} />
                      </div>
                      <div className="space-y-2 text-xs">
                        {e.messages.map((m: any, i: number) => (
                          <div key={i} className="rounded bg-slate-50 dark:bg-slate-800/60 p-2.5">
                            <span className="font-semibold">{m.senderName}: </span>
                            <span>{m.text}</span>
                            <span className="block text-[10px] text-slate-400 mt-1">{formatDateTime(m.at)}</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={replies[e.id] || ''}
                          onChange={(ev) => setReplies((p) => ({ ...p, [e.id]: ev.target.value }))}
                          placeholder="Reply to investor..."
                          className="flex-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleReply(e.id)}
                          className="inline-flex items-center gap-1 rounded bg-[#0F2A4A] px-3 py-1.5 text-xs text-white"
                        >
                          <Send className="w-3 h-3" /> Send
                        </button>
                      </div>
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
