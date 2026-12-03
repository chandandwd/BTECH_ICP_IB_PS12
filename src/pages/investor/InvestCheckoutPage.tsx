import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { PropertyImage } from '../../components/ui/PropertyImage';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { PropertyItem } from '../../types/models';
import { formatINR } from '../../utils/formatINR';

export function InvestCheckoutPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();

  const [property, setProperty] = useState<PropertyItem | null>(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [units, setUnits] = useState(1);
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [successData, setSuccessData] = useState<{
    ownershipPct: number;
    units: number;
    amount: number;
    walletBalance: number;
    propertyStatus: string;
  } | null>(null);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      apiRequest<PropertyItem>(`/properties/${id}`),
      apiRequest<{ balance: number }>('/wallet'),
    ])
      .then(([prop, wal]) => {
        setProperty(prop);
        setWalletBalance(wal.balance);
        setUnits(Math.min(prop.minUnits, Math.max(1, prop.remainingUnits)));
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading || !property) {
    return (
      <DashboardLayout title="Investment Checkout" breadcrumb="Investor / Invest">
        <div className="h-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
      </DashboardLayout>
    );
  }

  const maxAllowedForInvestor = Math.max(
    0,
    Math.min(property.remainingUnits, property.maxUnitsPerInvestor - (property.myOwnedUnits || 0))
  );
  const amountPaise = units * property.unitPrice;
  const ownershipPct = (units / property.totalUnits) * 100;
  const shortfallPaise = Math.max(0, amountPaise - walletBalance);
  const isKycApproved = user?.kycStatus === 'APPROVED';
  const isLive = property.status === 'LIVE';
  const canInvest =
    isKycApproved &&
    isLive &&
    units >= property.minUnits &&
    units <= maxAllowedForInvestor &&
    shortfallPaise === 0 &&
    agreed;

  const projectedYears = Math.max(1, Math.round(property.holdingPeriodMonths / 12));
  const projectedValue = Math.round(
    amountPaise * Math.pow(1 + property.expectedAppreciationPct / 100, projectedYears)
  );

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        investment: { units: number; amount: number; ownershipPct: number };
        property: { status: string };
        walletBalance: number;
      }>('/investments', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: property.id,
          units,
          idempotencyKey,
        }),
      });
      setSuccessData({
        units: res.investment.units,
        amount: res.investment.amount,
        ownershipPct: res.investment.ownershipPct,
        walletBalance: res.walletBalance,
        propertyStatus: res.property.status,
      });
      setWalletBalance(res.walletBalance);
      setConfirmOpen(false);
      setIdempotencyKey(crypto.randomUUID());
      toast.success(`Invested in ${property.title}`);
    } catch (err: any) {
      toast.error(err.message || 'Investment failed');
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (successData) {
    return (
      <DashboardLayout title="Investment Confirmed" breadcrumb="Investor / Checkout / Success">
        <div className="mx-auto max-w-xl rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
            You now own {successData.ownershipPct}% of {property.title}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {successData.units} fractional unit(s) allocated atomically and debited from your ledger wallet.
          </p>

          <div className="mt-6 grid grid-cols-3 gap-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 text-xs">
            <div>
              <span className="text-slate-500 block">Amount Debited</span>
              <span className="font-mono font-bold tabular-nums">{formatINR(successData.amount)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Property Status</span>
              <span className="font-semibold">{successData.propertyStatus}</span>
            </div>
            <div>
              <span className="text-slate-500 block">New Wallet Balance</span>
              <span className="font-mono font-bold tabular-nums">{formatINR(successData.walletBalance)}</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to="/investor/portfolio"
              className="rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              View Portfolio
            </Link>
            <Link
              to={`/properties/${property.id}`}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-medium"
            >
              Back to Property
            </Link>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title={`Invest in ${property.title}`} breadcrumb="Investor / Checkout">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          {!isKycApproved && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-red-900 dark:text-red-200">KYC Approval Required</p>
                  <p className="text-xs text-red-700 dark:text-red-300">
                    Your KYC status is {user?.kycStatus}. Investments are blocked until Admin approves KYC.
                  </p>
                </div>
              </div>
              <Link to="/investor/kyc" className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shrink-0">
                Complete KYC
              </Link>
            </div>
          )}

          {!isLive && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              This property is currently <strong>{property.status}</strong> and is no longer accepting primary unit purchases.
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
            <div className="flex items-center gap-4">
              <div className="h-16 w-24 rounded-lg overflow-hidden shrink-0 bg-slate-100">
                <PropertyImage src={property.images?.[0]?.url} alt={property.title} className="h-full w-full" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold">{property.title}</h2>
                <p className="text-xs text-slate-500">
                  {property.city} · {formatINR(property.unitPrice)} per unit · {property.remainingUnits} units left
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium">Select Units to Purchase</label>
                <span className="text-xs text-slate-500 tabular-nums">
                  Min {property.minUnits} · Max {maxAllowedForInvestor} units available to you
                </span>
              </div>
              <div className="flex items-center gap-4">
                <input
                  type="range"
                  min={Math.min(property.minUnits, Math.max(1, maxAllowedForInvestor))}
                  max={Math.max(1, maxAllowedForInvestor)}
                  value={units}
                  disabled={maxAllowedForInvestor === 0}
                  onChange={(e) => setUnits(Number(e.target.value))}
                  className="flex-1 accent-[#0F2A4A] dark:accent-emerald-500"
                />
                <input
                  type="number"
                  min={property.minUnits}
                  max={Math.max(1, maxAllowedForInvestor)}
                  value={units}
                  disabled={maxAllowedForInvestor === 0}
                  onChange={(e) => setUnits(Math.max(1, Number(e.target.value)))}
                  className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono font-semibold text-right tabular-nums"
                />
              </div>
            </div>

            {shortfallPaise > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4">
                <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Wallet balance is short by{' '}
                    <strong className="font-mono">{formatINR(shortfallPaise)}</strong> for {units} unit(s).
                  </span>
                </div>
                <Link
                  to="/investor/wallet"
                  className="rounded-lg bg-[#0F2A4A] px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                >
                  Add Funds to Wallet
                </Link>
              </div>
            )}

            <label className="flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                I confirm that I have reviewed the property documents, understand fractional holding terms, and authorize an immediate ledger debit of{' '}
                <strong className="font-mono text-slate-900 dark:text-white">{formatINR(amountPaise)}</strong>.
              </span>
            </label>
          </div>
        </div>

        {/* Summary Card */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="font-display text-base font-semibold">Order Summary</h3>
            <div className="space-y-3 text-sm border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Units</span>
                <span className="font-mono font-semibold tabular-nums">{units}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Unit Price</span>
                <span className="font-mono tabular-nums">{formatINR(property.unitPrice)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Ownership Share</span>
                <span className="font-mono font-semibold text-[#0F2A4A] dark:text-emerald-400 tabular-nums">
                  {ownershipPct.toFixed(2)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Projected Value ({projectedYears} yrs)</span>
                <span className="font-mono font-semibold text-emerald-600 tabular-nums">
                  {formatINR(projectedValue)}
                </span>
              </div>
              <div className="flex justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="font-semibold">Total Payable</span>
                <span className="font-mono text-lg font-bold tabular-nums">{formatINR(amountPaise)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>Available Wallet Balance</span>
                <span className="font-mono tabular-nums">{formatINR(walletBalance)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={!canInvest || submitting}
              onClick={() => setConfirmOpen(true)}
              className="w-full rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-[#173d6b] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Review & Confirm Investment
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="Confirm Unit Purchase"
        description={`Debit ${formatINR(amountPaise)} from your wallet to acquire ${units} unit(s) (${ownershipPct.toFixed(2)}%) of ${property.title}?`}
        confirmLabel="Confirm & Invest"
        loading={submitting}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </DashboardLayout>
  );
}
