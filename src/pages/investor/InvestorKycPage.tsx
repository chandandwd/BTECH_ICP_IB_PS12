import { useState } from 'react';
import { Upload } from 'lucide-react';
import { apiRequest, uploadFile } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function InvestorKycPage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  const [idType, setIdType] = useState<'PAN_DEMO' | 'AADHAAR_DEMO' | 'PASSPORT_DEMO'>('PAN_DEMO');
  const [idLabel, setIdLabel] = useState('DEMO-ID-2026-001');
  const [idDocUrl, setIdDocUrl] = useState('/src/assets/images/prop_noida_apartment_1796297200305.jpg');
  const [selfieUrl, setSelfieUrl] = useState('/src/assets/images/hero_modern_skyline_1796297200793.jpg');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleUpload = async (file: File | undefined, target: 'id' | 'selfie') => {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadFile(file);
      if (target === 'id') setIdDocUrl(uploaded.url);
      else setSelfieUrl(uploaded.url);
      toast.success('Document uploaded');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/kyc', {
        method: 'POST',
        body: JSON.stringify({
          idType,
          idLabel,
          docs: [
            { url: idDocUrl, name: `${idType} Document` },
            { url: selfieUrl, name: 'Applicant Selfie Verification' },
          ],
        }),
      });
      await refreshUser();
      toast.success('KYC submitted for Admin review');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout title="KYC Verification" breadcrumb="Investor / KYC">
      <div className="max-w-2xl space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold">Verification Status</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Academic dummy KYC flow — never enter real Aadhaar, PAN, or government ID numbers.
              </p>
            </div>
            <StatusBadge status={user?.kycStatus || 'NOT_SUBMITTED'} />
          </div>

          {user?.kycStatus === 'REJECTED' && user.kycReason && (
            <div className="mt-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
              Rejection Reason: {user.kycReason}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
        >
          <h3 className="font-display text-base font-semibold">
            {user?.kycStatus === 'APPROVED' ? 'Submitted KYC Record' : 'Submit Dummy KYC Documents'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Document Type</label>
              <select
                value={idType}
                onChange={(e) => setIdType(e.target.value as any)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="PAN_DEMO">PAN Card (Demo)</option>
                <option value="AADHAAR_DEMO">Aadhaar (Demo)</option>
                <option value="PASSPORT_DEMO">Passport (Demo)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Dummy Reference Label</label>
              <input
                type="text"
                required
                value={idLabel}
                onChange={(e) => setIdLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4">
              <span className="block text-xs font-medium text-slate-600 mb-2">1. ID Proof Image / PDF</span>
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-slate-50">
                <Upload className="w-3.5 h-3.5" /> Upload File
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files?.[0], 'id')}
                />
              </label>
              <p className="mt-2 text-[11px] text-slate-400 truncate">Attached: {idDocUrl}</p>
            </div>

            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4">
              <span className="block text-xs font-medium text-slate-600 mb-2">2. Selfie Verification Photo</span>
              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-slate-50">
                <Upload className="w-3.5 h-3.5" /> Upload Photo
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files?.[0], 'selfie')}
                />
              </label>
              <p className="mt-2 text-[11px] text-slate-400 truncate">Attached: {selfieUrl}</p>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || uploading}
            className="rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit KYC for Approval'}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
