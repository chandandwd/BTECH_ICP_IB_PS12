import { Download } from 'lucide-react';
import { PublicLayout } from '../../layouts/PublicLayout';

const ENDPOINTS = [
  { group: 'Auth', method: 'POST', path: '/api/v1/auth/register', access: 'Public', desc: 'Register INVESTOR or BROKER account' },
  { group: 'Auth', method: 'POST', path: '/api/v1/auth/login', access: 'Public', desc: 'Authenticate and receive Bearer accessToken + httpOnly refresh cookie' },
  { group: 'Auth', method: 'POST', path: '/api/v1/auth/refresh', access: 'Cookie', desc: 'Rotate httpOnly refresh token and issue fresh accessToken' },
  { group: 'Auth', method: 'POST', path: '/api/v1/auth/logout', access: 'Auth', desc: 'Revoke refresh token and clear cookie' },
  { group: 'Auth', method: 'GET', path: '/api/v1/auth/me', access: 'Auth', desc: 'Get current authenticated user profile' },
  { group: 'Auth', method: 'POST', path: '/api/v1/auth/forgot-password', access: 'Public', desc: 'Generate password reset token' },
  { group: 'Auth', method: 'POST', path: '/api/v1/auth/reset-password/:token', access: 'Public', desc: 'Complete password reset' },
  { group: 'Properties', method: 'GET', path: '/api/v1/properties', access: 'Public', desc: 'List marketplace properties with filter, search, sort & pagination' },
  { group: 'Properties', method: 'GET', path: '/api/v1/properties/:id', access: 'Public', desc: 'Full property detail with fundingPct, investorCount, rentals & payout' },
  { group: 'Properties', method: 'POST', path: '/api/v1/properties', access: 'Broker, Admin', desc: 'Create DRAFT property (validates unitPrice whole-rupee divisibility)' },
  { group: 'Properties', method: 'PATCH', path: '/api/v1/properties/:id', access: 'Owner Broker, Admin', desc: 'Update property (financial fields locked 403 once LIVE/invested)' },
  { group: 'Properties', method: 'POST', path: '/api/v1/properties/:id/submit', access: 'Owner Broker, Admin', desc: 'Transition DRAFT/REJECTED -> PENDING_APPROVAL' },
  { group: 'Properties', method: 'POST', path: '/api/v1/properties/:id/approve', access: 'Admin', desc: 'Transition PENDING_APPROVAL -> LIVE' },
  { group: 'Properties', method: 'POST', path: '/api/v1/properties/:id/reject', access: 'Admin', desc: 'Transition PENDING_APPROVAL -> REJECTED with reason' },
  { group: 'Properties', method: 'POST', path: '/api/v1/properties/:id/status', access: 'Admin', desc: 'FUNDED -> HOLDING or LIVE -> CANCELLED (100% refunds)' },
  { group: 'Properties', method: 'GET', path: '/api/v1/properties/:id/payout-preview?salePrice=', access: 'Admin', desc: 'Pure integer-paise payout preview without DB writes' },
  { group: 'Properties', method: 'POST', path: '/api/v1/properties/:id/sell', access: 'Admin', desc: 'Idempotent sale execution: credit payouts + FEE -> SOLD' },
  { group: 'Properties', method: 'POST', path: '/api/v1/properties/:id/rental', access: 'Admin', desc: 'Distribute monthly rental yield proportionally to HOLDING investors' },
  { group: 'Properties', method: 'GET', path: '/api/v1/properties/:id/investors', access: 'Owner Broker, Admin', desc: 'List property investors and units owned' },
  { group: 'Investments', method: 'POST', path: '/api/v1/investments', access: 'Investor (KYC OK)', desc: 'Atomic unit purchase with conditional oversell guard & auto-FUNDED' },
  { group: 'Investments', method: 'GET', path: '/api/v1/investments/me', access: 'Investor', desc: 'List own investment records' },
  { group: 'Investments', method: 'GET', path: '/api/v1/portfolio/summary', access: 'Investor', desc: 'Portfolio KPIs, ROI, allocation chart, aggregated holdings' },
  { group: 'Secondary', method: 'GET', path: '/api/v1/secondary', access: 'Public', desc: 'List open secondary unit offers' },
  { group: 'Secondary', method: 'POST', path: '/api/v1/secondary', access: 'Investor', desc: 'List active units of FUNDED/HOLDING property for resale' },
  { group: 'Secondary', method: 'POST', path: '/api/v1/secondary/:id/buy', access: 'Investor (KYC OK)', desc: 'Atomic secondary unit transfer & wallet settlement' },
  { group: 'Wallet', method: 'GET', path: '/api/v1/wallet', access: 'Auth', desc: 'Ledger-derived wallet balance and summary' },
  { group: 'Wallet', method: 'POST', path: '/api/v1/wallet/topup/order', access: 'Investor', desc: 'Create Razorpay test-mode top-up order' },
  { group: 'Wallet', method: 'POST', path: '/api/v1/wallet/topup/verify', access: 'Investor', desc: 'Verify HMAC signature, prevent replay, credit TOPUP ledger' },
  { group: 'Wallet', method: 'POST', path: '/api/v1/wallet/withdraw', access: 'Investor, Broker', desc: 'Create PENDING withdrawal request' },
  { group: 'Wallet', method: 'GET', path: '/api/v1/transactions', access: 'Auth', desc: 'Append-only ledger history with filters' },
  { group: 'Admin', method: 'GET', path: '/api/v1/admin/stats', access: 'Admin', desc: 'Platform AUM, users, raised funds, fees, pending queues' },
  { group: 'Admin', method: 'GET/PATCH', path: '/api/v1/admin/users[/:id]', access: 'Admin', desc: 'Manage users, activate/deactivate, approve brokers' },
  { group: 'Admin', method: 'GET/PATCH', path: '/api/v1/admin/kyc[/:userId]', access: 'Admin', desc: 'Review & approve/reject investor KYC' },
  { group: 'Admin', method: 'GET/PATCH', path: '/api/v1/admin/withdrawals[/:id]', access: 'Admin', desc: 'Approve/reject withdrawals with ledger debit' },
  { group: 'Admin', method: 'GET/PATCH', path: '/api/v1/admin/settings', access: 'Admin', desc: 'Configure platformFeePct, brokerCommissionPct, maxOwnershipPct' },
  { group: 'Engagement', method: 'POST', path: '/api/v1/kyc', access: 'Investor', desc: 'Submit dummy KYC documents' },
  { group: 'Engagement', method: 'GET/POST', path: '/api/v1/enquiries', access: 'Investor, Broker', desc: 'Property enquiries and reply threads' },
  { group: 'Engagement', method: 'GET/PATCH', path: '/api/v1/notifications', access: 'Auth', desc: 'In-app notifications & read state' },
];

export function ApiDocsPage() {
  const downloadPostman = () => {
    const collection = {
      info: {
        name: 'PropSlice Fractional Real Estate API v1',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
      },
      variable: [
        { key: 'baseUrl', value: `${window.location.origin}/api/v1` },
        { key: 'token', value: '' },
      ],
      item: ENDPOINTS.map((ep) => ({
        name: `${ep.method} ${ep.path}`,
        request: {
          method: ep.method.split('/')[0],
          header: [
            { key: 'Content-Type', value: 'application/json' },
            { key: 'Authorization', value: 'Bearer {{token}}' },
          ],
          url: {
            raw: `{{baseUrl}}${ep.path.replace('/api/v1', '')}`,
            host: ['{{baseUrl}}'],
            path: ep.path.replace('/api/v1/', '').split('/'),
          },
          description: `${ep.access} — ${ep.desc}`,
        },
      })),
    };

    const blob = new Blob([JSON.stringify(collection, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'propslice.postman_collection.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2A4A] dark:text-white">
              REST API v1 Specification
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              All endpoints return consistent JSON envelopes and enforce RBAC + integer-paise accounting on the server.
            </p>
          </div>
          <button
            type="button"
            onClick={downloadPostman}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-[#173d6b] whitespace-nowrap"
          >
            <Download className="w-4 h-4" /> Export Postman Collection
          </button>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-medium">Group</th>
                  <th className="px-4 py-3 font-medium">Method</th>
                  <th className="px-4 py-3 font-medium">Endpoint</th>
                  <th className="px-4 py-3 font-medium">Access</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ENDPOINTS.map((ep, i) => (
                  <tr key={i} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 text-xs font-medium text-slate-500">{ep.group}</td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0F2A4A] dark:text-emerald-400">
                      {ep.method}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{ep.path}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-300">{ep.access}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{ep.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
