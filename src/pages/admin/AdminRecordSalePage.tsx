import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../../api/client';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { TableSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { PropertyItem } from '../../types/models';
import { formatINR } from '../../utils/formatINR';

interface PayoutPreview {
  propertyTitle: string;
  valuation: number;
  status: string;
  salePrice: number;
  platformFeePct: number;
  platformFee: number;
  distributable: number;
  totalUnits: number;
  remainderAssigned: number;
  items: Array<{
    investorId: string;
    investorName: string;
    investorEmail: string;
    units: number;
    investedAmount: number;
    ownershipPct: number;
    amount: number;
    roiPct: number;
  }>;
}

export function AdminRecordSalePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const [property, setProperty] = useState<PropertyItem | null>(null);
  const [salePriceRupees, setSalePriceRupees] = useState('');
  const [preview, setPreview] = useState<PayoutPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [executing, setExecuting] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<PropertyItem>(`/properties/${id}`)
      .then((p) => {
        setProperty(p);
        // Suggest 1.4x valuation as default preview input
        const defaultSaleRupees = Math.round((p.valuation * 1.4) / 100);
        setSalePriceRupees(String(defaultSaleRupees));
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const fetchPreview = async (rupeesStr: string) => {
    const rupees = Number(rupeesStr);
    if (!id || !Number.isFinite(rupees) || rupees <= 0) return;
    try {
      const paise = Math.round(rupees * 100);
      const data = await apiRequest<PayoutPreview>(`/properties/${id}/payout-preview?salePrice=${paise}`);
      setPreview(data);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  useEffect(() => {
    if (salePriceRupees && property) {
      const timer = setTimeout(() => fetchPreview(salePriceRupees), 250);
      return () => clearTimeout(timer);
    }
  }, [salePriceRupees, property?.id]);

  const handleExecute = async () => {
    if (!id || !preview) return;
    setExecuting(true);
    try {
      await apiRequest(`/properties/${id}/sell`, {
        method: 'POST',
        body: JSON.stringify({ salePrice: preview.salePrice }),
      });
      toast.success('Sale recorded and payouts credited to all investors');
      setConfirmOpen(false);
      navigate('/admin/properties');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setExecuting(false);
    }
  };

  return (
    <DashboardLayout title="Record Property Sale & Payouts" breadcrumb="Admin / Properties / Record Sale">
      {loading || !property ? (
        <TableSkeleton rows={5} />
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold">{property.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Purchase Valuation: <span className="font-mono font-semibold">{formatINR(property.valuation)}</span> ·{' '}
                  {property.totalUnits} units · Status: {property.status}
                </p>
              </div>
              <div className="w-full md:w-72">
                <label className="block text-xs font-medium text-slate-600 mb-1">Exit Sale Price (₹)</label>
                <input
                  type="number"
                  min={1000}
                  value={salePriceRupees}
                  onChange={(e) => setSalePriceRupees(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-base font-mono font-bold tabular-nums"
                />
              </div>
            </div>
          </div>

          {preview && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <span className="text-xs text-slate-500">Gross Sale Proceeds</span>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatINR(preview.salePrice)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <span className="text-xs text-slate-500">Platform Exit Fee ({preview.platformFeePct}%)</span>
                  <p className="mt-1 font-mono text-xl font-bold text-[#D4A017] tabular-nums">
                    - {formatINR(preview.platformFee)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <span className="text-xs text-slate-500">Exact Distributable Pool</span>
                  <p className="mt-1 font-mono text-xl font-bold text-emerald-600 tabular-nums">
                    {formatINR(preview.distributable)}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                  <h3 className="font-display text-base font-semibold">Investor Payout Preview</h3>
                  <span className="text-xs text-slate-500 font-mono">
                    Rounding remainder: {preview.remainderAssigned} paise (assigned to largest holder)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3 font-medium">Investor</th>
                        <th className="px-4 py-3 font-medium text-right">Units</th>
                        <th className="px-4 py-3 font-medium text-right">Share</th>
                        <th className="px-4 py-3 font-medium text-right">Invested</th>
                        <th className="px-4 py-3 font-medium text-right">Computed Payout</th>
                        <th className="px-5 py-3 font-medium text-right">Net ROI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {preview.items.map((item) => (
                        <tr key={item.investorId}>
                          <td className="px-5 py-3">
                            <p className="font-medium">{item.investorName}</p>
                            <p className="text-xs text-slate-400">{item.investorEmail}</p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{item.units}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{item.ownershipPct}%</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatINR(item.investedAmount)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {formatINR(item.amount)}
                          </td>
                          <td
                            className={`px-5 py-3 text-right font-mono font-bold tabular-nums ${
                              item.roiPct < 0 ? 'text-red-600' : 'text-emerald-600'
                            }`}
                          >
                            {item.roiPct > 0 ? `+${item.roiPct}%` : `${item.roiPct}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    Sum of payouts:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {formatINR(preview.items.reduce((s, i) => s + i.amount, 0))}
                    </strong>
                  </span>
                  <button
                    type="button"
                    disabled={property.status !== 'HOLDING'}
                    onClick={() => setConfirmOpen(true)}
                    className="rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173d6b] disabled:opacity-40"
                  >
                    {property.status === 'SOLD' ? 'Already Sold' : 'Execute Sale & Credit Payouts'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        title="Execute Exit Sale & Credit Investor Wallets?"
        description={`This will permanently mark ${property?.title || ''} as SOLD at ${formatINR(preview?.salePrice || 0)} and credit ${formatINR(preview?.distributable || 0)} across ${preview?.items.length || 0} investor wallets in one atomic transaction.`}
        confirmLabel="Execute Payouts"
        loading={executing}
        onConfirm={handleExecute}
        onCancel={() => setConfirmOpen(false)}
      />
    </DashboardLayout>
  );
}
