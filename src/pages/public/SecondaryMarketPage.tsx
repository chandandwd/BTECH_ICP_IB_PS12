import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Repeat } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { PropertyImage } from '../../components/ui/PropertyImage';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PublicLayout } from '../../layouts/PublicLayout';
import { formatDate, formatINR } from '../../utils/formatINR';

interface SecondaryListing {
  id: string;
  sellerId: string;
  sellerName: string;
  propertyId: string;
  propertyTitle: string;
  city: string;
  type: string;
  image: string;
  units: number;
  totalUnits: number;
  ownershipPct: number;
  pricePerUnit: number;
  originalUnitPrice: number;
  totalPrice: number;
  status: string;
  createdAt: string;
}

export function SecondaryMarketPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [listings, setListings] = useState<SecondaryListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<SecondaryListing | null>(null);
  const [buying, setBuying] = useState(false);

  const load = () => {
    setLoading(true);
    apiRequest<SecondaryListing[]>('/secondary')
      .then(setListings)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const confirmBuy = async () => {
    if (!selected) return;
    setBuying(true);
    try {
      await apiRequest(`/secondary/${selected.id}/buy`, { method: 'POST' });
      toast.success(`Acquired ${selected.units} units of ${selected.propertyTitle}`);
      setSelected(null);
      load();
    } catch (err: any) {
      toast.error(err.message || 'Purchase failed');
    } finally {
      setBuying(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2A4A] dark:text-white">
              Secondary Unit Market
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Peer-to-peer transfer of active units in funded and holding properties.
            </p>
          </div>
          {user?.role === 'INVESTOR' && (
            <Link
              to="/investor/portfolio"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium hover:bg-slate-50"
            >
              <Repeat className="w-4 h-4" /> List Units From Portfolio
            </Link>
          )}
        </div>

        <div className="mt-8">
          {loading ? (
            <TableSkeleton rows={4} />
          ) : listings.length === 0 ? (
            <EmptyState
              title="No open secondary listings"
              description="Investors holding FUNDED or HOLDING properties can list units for transfer from their portfolio."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {listings.map((item) => {
                const isOwn = user?.id === item.sellerId;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/9] w-full bg-slate-100 dark:bg-slate-800">
                      <PropertyImage src={item.image} alt={item.propertyTitle} className="h-full w-full" />
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="text-xs text-slate-500">
                        {item.city} · {item.type} · Seller: {item.sellerName}
                      </div>
                      <Link
                        to={`/properties/${item.propertyId}`}
                        className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white hover:underline"
                      >
                        {item.propertyTitle}
                      </Link>

                      <div className="mt-4 grid grid-cols-2 gap-3 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                        <div>
                          <span className="text-slate-500 block">Units Offered</span>
                          <span className="font-mono font-semibold tabular-nums">
                            {item.units} ({item.ownershipPct}%)
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Ask Price / Unit</span>
                          <span className="font-mono font-semibold tabular-nums">
                            {formatINR(item.pricePerUnit)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Total Ask</span>
                          <span className="font-mono font-bold text-[#0F2A4A] dark:text-emerald-400 tabular-nums">
                            {formatINR(item.totalPrice)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Listed On</span>
                          <span>{formatDate(item.createdAt)}</span>
                        </div>
                      </div>

                      <div className="mt-5">
                        {user?.role === 'INVESTOR' ? (
                          isOwn ? (
                            <span className="block text-center text-xs font-medium text-slate-400 py-2">
                              Your active listing
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelected(item)}
                              className="w-full rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-[#173d6b]"
                            >
                              Buy {item.units} Units
                            </button>
                          )
                        ) : (
                          <Link
                            to="/login"
                            className="block w-full text-center rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium"
                          >
                            Sign In as Investor to Buy
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <ConfirmModal
          open={Boolean(selected)}
          title="Confirm Secondary Market Purchase"
          description={
            selected
              ? `Buy ${selected.units} units (${selected.ownershipPct}%) of ${selected.propertyTitle} for ${formatINR(selected.totalPrice)} from ${selected.sellerName}?`
              : ''
          }
          confirmLabel="Confirm & Debit Wallet"
          loading={buying}
          onConfirm={confirmBuy}
          onCancel={() => setSelected(null)}
        />
      </div>
    </PublicLayout>
  );
}
