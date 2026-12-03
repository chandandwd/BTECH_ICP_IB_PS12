import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { PaginatedResponse, PropertyItem } from '../../types/models';
import { formatCompactINR } from '../../utils/formatINR';

export function AdminPropertiesPage() {
  const toast = useToast();
  const [items, setItems] = useState<PropertyItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const [rejectTarget, setRejectTarget] = useState<PropertyItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [cancelTarget, setCancelTarget] = useState<PropertyItem | null>(null);
  const [rentalTarget, setRentalTarget] = useState<PropertyItem | null>(null);
  const [rentRupees, setRentRupees] = useState('60000');
  const [monthLabel, setMonthLabel] = useState('Dec 2026');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    const q = statusFilter !== 'ALL' ? `&status=${statusFilter}` : '';
    apiRequest<PaginatedResponse<PropertyItem>>(`/properties?limit=50${q}`)
      .then((res) => setItems(res.items))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleApprove = async (id: string) => {
    try {
      await apiRequest(`/properties/${id}/approve`, { method: 'POST' });
      toast.success('Property approved and moved to LIVE');
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/properties/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason }),
      });
      toast.success('Property rejected with feedback');
      setRejectTarget(null);
      setRejectReason('');
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleMoveToHolding = async (id: string) => {
    try {
      await apiRequest(`/properties/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: 'HOLDING' }),
      });
      toast.success('Property moved to HOLDING');
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleCancelWithRefunds = async () => {
    if (!cancelTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/properties/${cancelTarget.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: 'CANCELLED' }),
      });
      toast.success('Property cancelled and all investors refunded 100%');
      setCancelTarget(null);
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDistributeRent = async () => {
    if (!rentalTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/properties/${rentalTarget.id}/rental`, {
        method: 'POST',
        body: JSON.stringify({
          totalRent: Math.round(Number(rentRupees) * 100),
          monthLabel,
        }),
      });
      toast.success(`Rental income distributed for ${monthLabel}`);
      setRentalTarget(null);
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardLayout
      title="All Properties & Lifecycle Control"
      breadcrumb="Admin / Properties"
      action={
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="ALL">All Statuses</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="LIVE">Live</option>
          <option value="FUNDED">Funded</option>
          <option value="HOLDING">Holding</option>
          <option value="SOLD">Sold</option>
          <option value="REJECTED">Rejected</option>
          <option value="DRAFT">Draft</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      }
    >
      {loading ? (
        <TableSkeleton rows={6} />
      ) : items.length === 0 ? (
        <EmptyState title="No properties in this status" description="Switch the status filter to inspect other listings." />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Property</th>
                  <th className="px-4 py-3 font-medium">Broker</th>
                  <th className="px-4 py-3 font-medium text-right">Valuation</th>
                  <th className="px-4 py-3 font-medium text-right">Funding</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Lifecycle Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3.5">
                      <Link to={`/properties/${p.id}`} className="font-medium hover:underline">
                        {p.title}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {p.city} · {p.type}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                      {p.brokerName || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      {formatCompactINR(p.valuation)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">{p.fundingPct}%</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      {p.status === 'PENDING_APPROVAL' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApprove(p.id)}
                            className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectTarget(p)}
                            className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {p.status === 'LIVE' && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(p)}
                          className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          Cancel & Refund
                        </button>
                      )}
                      {p.status === 'FUNDED' && (
                        <button
                          type="button"
                          onClick={() => handleMoveToHolding(p.id)}
                          className="rounded bg-[#0F2A4A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#173d6b]"
                        >
                          Move to Holding
                        </button>
                      )}
                      {p.status === 'HOLDING' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setRentalTarget(p)}
                            className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                          >
                            Distribute Rent
                          </button>
                          <Link
                            to={`/admin/properties/${p.id}/sell`}
                            className="inline-block rounded bg-[#0F2A4A] dark:bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
                          >
                            Record Sale
                          </Link>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      <ConfirmModal
        open={Boolean(rejectTarget)}
        title="Reject Property Listing"
        description={`Provide clear feedback for ${rejectTarget?.title || ''}. The broker can edit and resubmit.`}
        confirmLabel="Confirm Reject"
        destructive
        loading={busy}
        onConfirm={handleReject}
        onCancel={() => setRejectTarget(null)}
      >
        <textarea
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Explain why the listing was rejected (min 5 chars)..."
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
      </ConfirmModal>

      {/* Cancel LIVE Property Modal */}
      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancel Live Property & Refund Investors?"
        description={`Cancelling ${cancelTarget?.title || ''} will immediately refund 100% of invested funds back to every investor's wallet.`}
        confirmLabel="Cancel & Refund All"
        destructive
        loading={busy}
        onConfirm={handleCancelWithRefunds}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Rental Distribution Modal (P2) */}
      <ConfirmModal
        open={Boolean(rentalTarget)}
        title="Distribute Monthly Rental Income"
        description={`Split monthly rent across all unit holders of ${rentalTarget?.title || ''} proportional to ownership %.`}
        confirmLabel="Distribute Rent"
        loading={busy}
        onConfirm={handleDistributeRent}
        onCancel={() => setRentalTarget(null)}
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Month Label</label>
            <input
              type="text"
              value={monthLabel}
              onChange={(e) => setMonthLabel(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Total Net Rent (₹)</label>
            <input
              type="number"
              min={100}
              value={rentRupees}
              onChange={(e) => setRentRupees(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>
      </ConfirmModal>
    </DashboardLayout>
  );
}
