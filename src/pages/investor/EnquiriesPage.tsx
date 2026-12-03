import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { formatDateTime } from '../../utils/formatINR';

interface EnquiryThread {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  investorName: string;
  brokerName: string;
  status: string;
  messages: Array<{ from: string; senderName: string; text: string; at: string }>;
  updatedAt: string;
}

export function EnquiriesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [threads, setThreads] = useState<EnquiryThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [replies, setReplies] = useState<Record<string, string>>({});

  const load = () => {
    setLoading(true);
    apiRequest<EnquiryThread[]>('/enquiries')
      .then(setThreads)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleReply = async (threadId: string) => {
    const text = (replies[threadId] || '').trim();
    if (text.length < 2) return;
    try {
      await apiRequest(`/enquiries/${threadId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setReplies((prev) => ({ ...prev, [threadId]: '' }));
      toast.success('Reply sent');
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <DashboardLayout
      title="Property Enquiries"
      breadcrumb={`${user?.role === 'BROKER' ? 'Broker' : 'Investor'} / Enquiries`}
    >
      {loading ? (
        <TableSkeleton rows={4} />
      ) : threads.length === 0 ? (
        <EmptyState
          title="No enquiry threads yet"
          description={
            user?.role === 'BROKER'
              ? 'Investor questions on your listings will appear here.'
              : 'Open any property page and ask the broker a question to start a thread.'
          }
        />
      ) : (
        <div className="space-y-4">
          {threads.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-display text-base font-semibold">{t.propertyTitle}</h3>
                  <p className="text-xs text-slate-500">
                    {t.propertyCity} · Investor: {t.investorName} · Broker: {t.brokerName}
                  </p>
                </div>
                <StatusBadge status={t.status} />
              </div>

              <div className="mt-4 space-y-3">
                {t.messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg p-3 text-sm ${
                      m.from === user?.role
                        ? 'bg-[#0F2A4A]/5 dark:bg-emerald-950/30 ml-6'
                        : 'bg-slate-50 dark:bg-slate-800/60 mr-6'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {m.senderName} ({m.from})
                      </span>
                      <span>{formatDateTime(m.at)}</span>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200">{m.text}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={replies[t.id] || ''}
                  onChange={(e) => setReplies((prev) => ({ ...prev, [t.id]: e.target.value }))}
                  placeholder="Write a reply..."
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => handleReply(t.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
                >
                  <Send className="w-3.5 h-3.5" /> Reply
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
