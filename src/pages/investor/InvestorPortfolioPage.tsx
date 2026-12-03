import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Repeat, X } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { PropertyImage } from '../../components/ui/PropertyImage';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { HoldingSummary, PortfolioSummary } from '../../types/models';
import { formatINR } from '../../utils/formatINR';

export function InvestorPortfolioPage() {
  const toast = useToast();
  const [summary, setSummary] = useState<PortfolioSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<HoldingSummary | null>(null);

  // Secondary listing modal state
  const [listUnits, setListUnits] = useState(1);
  const [listPriceRupees, setListPriceRupees] = useState('');
  const [listingBusy, setListingBusy] = useState(false);

  const load = () => {
    setLoading(true);
    apiRequest<PortfolioSummary>('/portfolio/summary')
      .then(setSummary)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openHolding = (h: HoldingSummary) => {
    setSelected(h);
    setListUnits(Math.min(10, h.units));
    const suggestedUnitPriceRupees = Math.round(h.investedAmount / h.units / 100);
    setListPriceRupees(String(suggestedUnitPriceRupees));
  };

  const handleCreateSecondaryListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setListingBusy(true);
    try {
      await apiRequest('/secondary', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: selected.propertyId,
          units: listUnits,
          pricePerUnit: Math.round(Number(listPriceRupees) * 100),
        }),
      });
      toast.success('Units listed on Secondary Market');
      setSelected(null);
      load();
    } catch (err: any) {
      toast.error(err.message || 'Could not create secondary listing');
    } finally {
      setListingBusy(false);
    }
  };

  return (
    <DashboardLayout
      title="My Holdings & Portfolio"
      breadcrumb="Investor / Portfolio"
      action={
        <Link
          to="/properties"
          className="rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
        >
          Explore Properties
        </Link>
      }
    >
      {loading || !summary ? (
        <TableSkeleton rows={5} />
      ) : summary.holdings.length === 0 ? (
        <EmptyState
          title="Your portfolio is empty"
          description="Once you purchase units in a LIVE property, your ownership percentage, estimated value, and payouts will appear here."
          action={
            <Link
              to="/properties"
              className="rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm font-medium text-white"
            >
              Browse Live Properties
            </Link>
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Property</th>
                  <th className="px-4 py-3 font-medium text-right">Units</th>
                  <th className="px-4 py-3 font-medium text-right">Ownership</th>
                  <th className="px-4 py-3 font-medium text-right">Invested</th>
                  <th className="px-4 py-3 font-medium text-right">Est. Value / Payout</th>
                  <th className="px-4 py-3 font-medium text-right">ROI</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {summary.holdings.map((h) => {
                  const displayValue = h.propertyStatus === 'SOLD' ? h.payoutReceived : h.estimatedValue;
                  return (
                    <tr
                      key={h.propertyId}
                      onClick={() => openHolding(h)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-14 rounded-md overflow-hidden shrink-0 bg-slate-100">
                            <PropertyImage src={h.image} alt={h.title} className="h-full w-full" />
                          </div>
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">{h.title}</p>
                            <p className="text-xs text-slate-500">
                              {h.city} · {h.type}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                        {h.units} / {h.totalUnits}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums">
                        {h.ownershipPct}%
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                        {formatINR(h.investedAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-medium tabular-nums">
                        {formatINR(displayValue)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono font-semibold tabular-nums ${
                          h.roiPct < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {h.roiPct > 0 ? `+${h.roiPct}%` : `${h.roiPct}%`}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={h.propertyStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Holding Detail & Secondary Market Listing Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <StatusBadge status={selected.propertyStatus} />
                <h3 className="mt-2 font-display text-lg font-bold">{selected.title}</h3>
                <p className="text-xs text-slate-500">
                  {selected.city} · {selected.units} units ({selected.ownershipPct}% ownership)
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 p-4 text-xs">
              <div>
                <span className="text-slate-500 block">Invested</span>
                <span className="font-mono font-semibold tabular-nums">{formatINR(selected.investedAmount)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">
                  {selected.propertyStatus === 'SOLD' ? 'Payout Credited' : 'Est. Value'}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(selected.propertyStatus === 'SOLD' ? selected.payoutReceived : selected.estimatedValue)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">ROI</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    selected.roiPct < 0 ? 'text-red-600' : 'text-emerald-600'
                  }`}
                >
                  {selected.roiPct > 0 ? `+${selected.roiPct}%` : `${selected.roiPct}%`}
                </span>
              </div>
            </div>

            {['FUNDED', 'HOLDING'].includes(selected.propertyStatus) && (
              <form onSubmit={handleCreateSecondaryListing} className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Repeat className="w-4 h-4 text-[#0F2A4A] dark:text-emerald-400" />
                  Offer Units on Secondary Market
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Units (max {selected.units})</label>
                    <input
                      type="number"
                      min={1}
                      max={selected.units}
                      value={listUnits}
                      onChange={(e) => setListUnits(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Ask Price / Unit (₹)</label>
                    <input
                      type="number"
                      min={100}
                      required
                      value={listPriceRupees}
                      onChange={(e) => setListPriceRupees(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={listingBusy}
                  className="w-full rounded-lg border border-[#0F2A4A] dark:border-emerald-500 px-4 py-2 text-sm font-medium text-[#0F2A4A] dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {listingBusy ? 'Listing...' : 'List Units for Transfer'}
                </button>
              </form>
            )}

            <div className="mt-5 flex justify-end">
              <Link
                to={`/properties/${selected.propertyId}`}
                className="text-xs font-semibold text-[#0F2A4A] dark:text-emerald-400 hover:underline"
              >
                Open Full Property Page →
              </Link>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
