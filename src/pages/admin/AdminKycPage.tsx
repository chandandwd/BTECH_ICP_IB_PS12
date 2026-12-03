import { useEffect, useState } from 'react';
import { apiRequest } from '../../api/client';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { PropertyImage } from '../../components/ui/PropertyImage';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { formatDateTime } from '../../utils/formatINR';

export function AdminKycPage() {
  const toast = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [filter, setFilter] = useState('PENDING');
  const [loading, setLoading] = useState(true);
  const [rejectUser, setRejectUser] = useState<any | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    apiRequest<any[]>(`/admin/kyc?status=${filter}`)
      .then(setItems)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [filter]);

  const decide = async (userId: string, decision: 'APPROVED' | 'REJECTED', rejReason?: string) => {
    setBusy(true);
    try {
      await apiRequest(`/admin/kyc/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, reason: rejReason }),
      });
      toast.success(`KYC ${decision.toLowerCase()}`);
      setRejectUser(null);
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
      title="Investor KYC Verification Queue"
      breadcrumb="Admin / KYC"
      action={
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="PENDING">Pending Review</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="ALL">All Investors</option>
        </select>
      }
    >
      {loading ? (
        <TableSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState title="No KYC records in this queue" description="All pending investor verifications have been processed." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {items.map((u) => (
            <div
              key={u.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold">{u.name}</h3>
                  <p className="text-xs text-slate-500">
                    {u.email} · {u.phone}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Updated {formatDateTime(u.updatedAt)}</p>
                </div>
                <StatusBadge status={u.kycStatus} />
              </div>

              {u.kycDocs?.length > 0 && (
                <div className="grid grid-cols-2 gap-3">
                  {u.kycDocs.map((doc: any, idx: number) => (
                    <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <div className="aspect-[16/10] bg-slate-100">
                        <PropertyImage src={doc.url} alt={doc.name || 'KYC Doc'} className="h-full w-full" />
                      </div>
                      <div className="px-2.5 py-1.5 text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {doc.idLabel ? `${doc.idLabel} · ` : ''}
                        {doc.name}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {u.kycStatus === 'PENDING' && (
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setRejectUser(u)}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decide(u.id, 'APPROVED')}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Approve KYC
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(rejectUser)}
        title="Reject KYC Submission"
        description={`Specify why ${rejectUser?.name || ''}'s KYC documents were rejected.`}
        confirmLabel="Reject KYC"
        destructive
        loading={busy}
        onConfirm={() => rejectUser && decide(rejectUser.id, 'REJECTED', reason)}
        onCancel={() => setRejectUser(null)}
      >
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Document image blurred, please re-upload..."
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
        />
      </ConfirmModal>
    </DashboardLayout>
  );
}
