import { useEffect, useState } from 'react';
import { apiRequest } from '../../api/client';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { formatDateTime, formatINR } from '../../utils/formatINR';

export function AdminWithdrawalsPage() {
  const toast = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [filter, setFilter] = useState('PENDING');
  const [loading, setLoading] = useState(true);
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    apiRequest<any[]>(`/admin/withdrawals?status=${filter}`)
      .then(setItems)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [filter]);

  const decide = async (id: string, decision: 'APPROVED' | 'REJECTED', rejReason?: string) => {
    setBusy(true);
    try {
      await apiRequest(`/admin/withdrawals/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, reason: rejReason }),
      });
      toast.success(`Withdrawal ${decision.toLowerCase()}`);
      setRejectTarget(null);
      setReason('');
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardLayout
      title="Withdrawal Requests"
      breadcrumb="Admin / Withdrawals"
      action={
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="ALL">All</option>
        </select>
      }
    >
      {loading ? (
        <TableSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState title="No withdrawal requests" description="No requests match the selected status filter." />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Bank Details</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium">Requested</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((w) => (
                <tr key={w.id}>
                  <td className="px-5 py-3">
                    <p className="font-medium">{w.userName}</p>
                    <p className="text-xs text-slate-500">
                      {w.userEmail} · {w.userRole}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium">{w.bankDetails?.bankName}</p>
                    <p className="text-slate-500 font-mono">
                      ****{w.bankDetails?.accountNumberLast4} · {w.bankDetails?.ifsc}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                    {formatINR(w.amount)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(w.createdAt)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={w.status} />
                  </td>
                  <td className="px-5 py-3 text-right space-x-2">
                    {w.status === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => decide(w.id, 'APPROVED')}
                          className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Approve & Debit
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectTarget(w)}
                          className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        open={Boolean(rejectTarget)}
        title="Reject Withdrawal Request"
        description={`Reject withdrawal of ${formatINR(rejectTarget?.amount || 0)} for ${rejectTarget?.userName || ''}?`}
        confirmLabel="Confirm Reject"
        destructive
        loading={busy}
        onConfirm={() => rejectTarget && decide(rejectTarget.id, 'REJECTED', reason)}
        onCancel={() => setRejectTarget(null)}
      >
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Rejection reason..."
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
      </ConfirmModal>
    </DashboardLayout>
  );
}
