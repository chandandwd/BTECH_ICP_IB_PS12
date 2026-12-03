import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { TableSkeleton } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function AdminUsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (role !== 'ALL') params.set('role', role);
    if (search.trim()) params.set('search', search.trim());
    apiRequest<any[]>(`/admin/users?${params.toString()}`)
      .then(setUsers)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [role]);

  const updateUser = async (id: string, patch: Record<string, unknown>) => {
    try {
      await apiRequest(`/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      toast.success('User updated');
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <DashboardLayout title="Users & Broker Approvals" breadcrumb="Admin / Users">
      <div className="mb-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search name, email, phone..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="ALL">All Roles</option>
          <option value="INVESTOR">Investors</option>
          <option value="BROKER">Brokers</option>
          <option value="ADMIN">Admins</option>
        </select>
        <button
          type="button"
          onClick={load}
          className="rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm font-medium text-white"
        >
          Search
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">KYC</th>
                  <th className="px-4 py-3 font-medium">Broker Status</th>
                  <th className="px-4 py-3 font-medium">Account</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3">
                      <p className="font-medium">{u.name}</p>
                      <p className="text-xs text-slate-500">
                        {u.email} · {u.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">{u.role}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.kycStatus} />
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {u.role === 'BROKER' ? (
                        u.brokerApproved ? (
                          <span className="text-emerald-600 font-medium">Approved</span>
                        ) : (
                          <span className="text-amber-600 font-medium">Pending Approval</span>
                        )
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium ${
                          u.isActive ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                      {u.role === 'BROKER' && !u.brokerApproved && (
                        <button
                          type="button"
                          onClick={() => updateUser(u.id, { brokerApproved: true })}
                          className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Approve Broker
                        </button>
                      )}
                      {u.role !== 'ADMIN' && (
                        <button
                          type="button"
                          onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                          className={`rounded border px-2.5 py-1 text-xs font-medium ${
                            u.isActive
                              ? 'border-red-200 text-red-600 hover:bg-red-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
