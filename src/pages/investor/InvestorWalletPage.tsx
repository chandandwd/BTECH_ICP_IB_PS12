import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CreditCard, Landmark } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { LedgerTransaction, PaginatedResponse } from '../../types/models';
import { formatDateTime, formatINR } from '../../utils/formatINR';

interface WalletInfo {
  balance: number;
  pendingWithdrawals: number;
  availableToWithdraw: number;
  totalTopups: number;
  totalPayouts: number;
  totalCommissions: number;
  totalWithdrawn: number;
}

interface TopupOrder {
  orderId: string;
  razorpayOrderId: string;
  amount: number;
  keyId: string;
  simulatedPayment: {
    razorpayPaymentId: string;
    razorpaySignature: string;
  };
}

export function InvestorWalletPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isBroker = user?.role === 'BROKER';

  const [wallet, setWallet] = useState<WalletInfo | null>(null);
  const [txs, setTxs] = useState<LedgerTransaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  // Top-up modal state
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupRupees, setTopupRupees] = useState('100000');
  const [activeOrder, setActiveOrder] = useState<TopupOrder | null>(null);
  const [busyTopup, setBusyTopup] = useState(false);

  // Withdraw modal state
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawRupees, setWithdrawRupees] = useState('25000');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [accountHolder, setAccountHolder] = useState(user?.name || '');
  const [last4, setLast4] = useState('4821');
  const [ifsc, setIfsc] = useState('HDFC0000240');
  const [busyWithdraw, setBusyWithdraw] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const txQuery = typeFilter !== 'ALL' ? `&type=${typeFilter}` : '';
      const [w, t, wdr] = await Promise.all([
        apiRequest<WalletInfo>('/wallet'),
        apiRequest<PaginatedResponse<LedgerTransaction>>(`/transactions?scope=me&limit=50${txQuery}`),
        apiRequest<any[]>('/wallet/withdrawals'),
      ]);
      setWallet(w);
      setTxs(t.items);
      setWithdrawals(wdr);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [typeFilter]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyTopup(true);
    try {
      const amountPaise = Math.round(Number(topupRupees) * 100);
      const order = await apiRequest<TopupOrder>('/wallet/topup/order', {
        method: 'POST',
        body: JSON.stringify({ amount: amountPaise }),
      });
      setActiveOrder(order);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusyTopup(false);
    }
  };

  const handleAuthorizeSimulatedPayment = async () => {
    if (!activeOrder) return;
    setBusyTopup(true);
    try {
      await apiRequest('/wallet/topup/verify', {
        method: 'POST',
        body: JSON.stringify({
          razorpayOrderId: activeOrder.razorpayOrderId,
          razorpayPaymentId: activeOrder.simulatedPayment.razorpayPaymentId,
          razorpaySignature: activeOrder.simulatedPayment.razorpaySignature,
        }),
      });
      toast.success(`Added ${formatINR(activeOrder.amount)} to your wallet`);
      setActiveOrder(null);
      setTopupOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusyTopup(false);
    }
  };

  const handleWithdrawRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyWithdraw(true);
    try {
      await apiRequest('/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amount: Math.round(Number(withdrawRupees) * 100),
          bankDetails: {
            accountHolder,
            accountNumberLast4: last4,
            ifsc,
            bankName,
          },
        }),
      });
      toast.success('Withdrawal request submitted for Admin approval');
      setWithdrawOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusyWithdraw(false);
    }
  };

  return (
    <DashboardLayout
      title={isBroker ? 'Commission Wallet & Ledger' : 'Wallet & Transaction Ledger'}
      breadcrumb={isBroker ? 'Broker / Wallet' : 'Investor / Wallet'}
      action={
        <div className="flex items-center gap-2">
          {!isBroker && (
            <button
              type="button"
              onClick={() => setTopupOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-[#173d6b]"
            >
              <CreditCard className="w-4 h-4" /> Add Money
            </button>
          )}
          <button
            type="button"
            onClick={() => setWithdrawOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            <Landmark className="w-4 h-4" /> Withdraw
          </button>
        </div>
      }
    >
      {loading || !wallet ? (
        <TableSkeleton rows={5} />
      ) : (
        <div className="space-y-8">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Ledger Balance</span>
              <p className="mt-1 font-mono text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                {formatINR(wallet.balance)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Available to Withdraw</span>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                {formatINR(wallet.availableToWithdraw)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">
                {isBroker ? 'Total Commissions Earned' : 'Total Exit Payouts'}
              </span>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-600 tabular-nums">
                {formatINR(isBroker ? wallet.totalCommissions : wallet.totalPayouts)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <span className="text-xs text-slate-500">Pending Withdrawals</span>
              <p className="mt-1 font-mono text-xl font-bold text-amber-600 tabular-nums">
                {formatINR(wallet.pendingWithdrawals)}
              </p>
            </div>
          </div>

          {/* Pending/Past Withdrawals */}
          {withdrawals.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h2 className="font-display text-base font-semibold mb-3">Withdrawal Requests</h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {withdrawals.map((w) => (
                  <div key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-mono font-semibold tabular-nums">{formatINR(w.amount)}</span>
                      <span className="ml-2 text-xs text-slate-500">
                        {w.bankDetails?.bankName} · ****{w.bankDetails?.accountNumberLast4}
                      </span>
                      {w.rejectionReason && (
                        <p className="text-xs text-red-600 mt-0.5">Reason: {w.rejectionReason}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-400">{formatDateTime(w.createdAt)}</span>
                      <StatusBadge status={w.status} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ledger Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold">Append-Only Ledger Statement</h2>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              >
                <option value="ALL">All Transaction Types</option>
                <option value="TOPUP">Top-Up</option>
                <option value="INVESTMENT">Investment</option>
                <option value="PAYOUT">Sale Payout</option>
                <option value="RENTAL">Rental Yield</option>
                <option value="COMMISSION">Broker Commission</option>
                <option value="REFUND">Refund</option>
                <option value="WITHDRAWAL">Withdrawal</option>
              </select>
            </div>

            {txs.length === 0 ? (
              <div className="p-6">
                <EmptyState title="No transactions found" description="Try switching the transaction type filter." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-5 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Description</th>
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                      <th className="px-4 py-3 font-medium text-right">Amount</th>
                      <th className="px-5 py-3 font-medium text-right">Balance After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {txs.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="px-5 py-3">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                            {tx.direction === 'CREDIT' ? (
                              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                            )}
                            {tx.type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">{tx.note || tx.refType}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(tx.createdAt)}</td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                            tx.direction === 'CREDIT' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {tx.direction === 'CREDIT' ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          {formatINR(tx.balanceAfter)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Test-Mode Top-Up Modal */}
      {topupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <h3 className="font-display text-lg font-bold">Add Money (Razorpay Test Mode)</h3>
            <p className="mt-1 text-xs text-slate-500">
              Clearly labelled test-mode payment simulation using server-side HMAC signature verification.
            </p>

            {!activeOrder ? (
              <form onSubmit={handleCreateOrder} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min={100}
                    max={10000000}
                    required
                    value={topupRupees}
                    onChange={(e) => setTopupRupees(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm font-mono tabular-nums"
                  />
                  <div className="mt-2 flex gap-2">
                    {['50000', '200000', '500000'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTopupRupees(preset)}
                        className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-mono hover:bg-slate-50"
                      >
                        +₹{(Number(preset) / 100000).toFixed(1).replace('.0', '')}L
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setTopupOpen(false)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyTopup}
                    className="rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm font-medium text-white"
                  >
                    {busyTopup ? 'Creating order...' : 'Continue to Test Gateway'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Order ID</span>
                    <span className="font-mono">{activeOrder.razorpayOrderId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount</span>
                    <span className="font-mono font-bold text-sm">{formatINR(activeOrder.amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Mode</span>
                    <span className="font-semibold text-amber-600">Test Gateway Simulation</span>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveOrder(null)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={busyTopup}
                    onClick={handleAuthorizeSimulatedPayment}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    {busyTopup ? 'Verifying...' : 'Authorize Test Payment'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Withdraw Request Modal */}
      {withdrawOpen && wallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <h3 className="font-display text-lg font-bold">Request Bank Withdrawal</h3>
            <form onSubmit={handleWithdrawRequest} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Amount (₹) — Max {formatINR(wallet.availableToWithdraw)}
                </label>
                <input
                  type="number"
                  min={100}
                  max={Math.floor(wallet.availableToWithdraw / 100)}
                  required
                  value={withdrawRupees}
                  onChange={(e) => setWithdrawRupees(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Account Holder</label>
                <input
                  type="text"
                  required
                  value={accountHolder}
                  onChange={(e) => setAccountHolder(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Bank Name</label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Account Last 4</label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    pattern="\d{4}"
                    value={last4}
                    onChange={(e) => setLast4(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">IFSC Code</label>
                <input
                  type="text"
                  required
                  value={ifsc}
                  onChange={(e) => setIfsc(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setWithdrawOpen(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyWithdraw}
                  className="rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm font-medium text-white"
                >
                  {busyWithdraw ? 'Submitting...' : 'Submit Withdrawal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
