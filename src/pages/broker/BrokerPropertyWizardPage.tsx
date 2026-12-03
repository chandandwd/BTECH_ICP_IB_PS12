import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Plus, Trash2, Upload } from 'lucide-react';
import { apiRequest, uploadFile } from '../../api/client';
import { PropertyImage } from '../../components/ui/PropertyImage';
import { useToast } from '../../context/ToastContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import type { MediaAsset, PropertyItem, PropertyType } from '../../types/models';
import { formatINR } from '../../utils/formatINR';

const SAMPLE_PHOTOS: MediaAsset[] = [
  { url: '/src/assets/images/prop_noida_apartment_1796297200305.jpg', name: 'Facade Perspective' },
  { url: '/src/assets/images/hero_modern_skyline_1796297200793.jpg', name: 'Skyline & Podium View' },
  { url: '/src/assets/images/prop_gurugram_penthouse_1796297203462.jpg', name: 'Courtyard & Terrace' },
];

const STEPS = ['Basics', 'Location', 'Financials', 'Media & Docs', 'Review & Submit'];

export function BrokerPropertyWizardPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<PropertyType>('APARTMENT');
  const [areaSqft, setAreaSqft] = useState('1450');

  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Noida');
  const [state, setState] = useState('Uttar Pradesh');
  const [pincode, setPincode] = useState('201310');
  const [geoLat, setGeoLat] = useState('28.4316');
  const [geoLng, setGeoLng] = useState('77.4932');

  const [valuationRupees, setValuationRupees] = useState('10000000');
  const [totalUnits, setTotalUnits] = useState('1000');
  const [minUnits, setMinUnits] = useState('1');
  const [maxUnitsPerInvestor, setMaxUnitsPerInvestor] = useState('490');
  const [expectedAppreciationPct, setExpectedAppreciationPct] = useState('12');
  const [rentalYieldPct, setRentalYieldPct] = useState('3.5');
  const [holdingPeriodMonths, setHoldingPeriodMonths] = useState('24');

  const [images, setImages] = useState<MediaAsset[]>(SAMPLE_PHOTOS);
  const [documents, setDocuments] = useState<MediaAsset[]>([
    { url: '#doc-rera', name: 'RERA & Title Certificate.pdf' },
    { url: '#doc-valuation', name: 'Independent Valuation Report.pdf' },
  ]);

  useEffect(() => {
    if (!id) return;
    apiRequest<PropertyItem>(`/properties/${id}`)
      .then((p) => {
        setTitle(p.title);
        setDescription(p.description);
        setType(p.type);
        setAreaSqft(String(p.areaSqft));
        setAddress(p.address);
        setCity(p.city);
        setState(p.state);
        setPincode(p.pincode);
        setGeoLat(String(p.geo.lat));
        setGeoLng(String(p.geo.lng));
        setValuationRupees(String(Math.round(p.valuation / 100)));
        setTotalUnits(String(p.totalUnits));
        setMinUnits(String(p.minUnits));
        setMaxUnitsPerInvestor(String(p.maxUnitsPerInvestor));
        setExpectedAppreciationPct(String(p.expectedAppreciationPct));
        setRentalYieldPct(String(p.rentalYieldPct));
        setHoldingPeriodMonths(String(p.holdingPeriodMonths));
        setImages(p.images || []);
        setDocuments(p.documents || []);
      })
      .catch((err) => toast.error(err.message));
  }, [id]);

  const valuationPaise = Math.round(Number(valuationRupees || 0) * 100);
  const unitsNum = Number(totalUnits || 0);
  const dividesExactly =
    valuationPaise > 0 && unitsNum > 0 && valuationPaise % unitsNum === 0 && (valuationPaise / unitsNum) % 100 === 0;
  const computedUnitPricePaise = dividesExactly ? valuationPaise / unitsNum : 0;

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadFile(file);
      setImages((prev) => [...prev, uploaded]);
      toast.success('Image uploaded');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDocUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadFile(file);
      setDocuments((prev) => [...prev, uploaded]);
      toast.success('Document uploaded');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const buildPayload = () => ({
    title: title.trim(),
    description: description.trim(),
    type,
    areaSqft: Number(areaSqft),
    address: address.trim(),
    city: city.trim(),
    state: state.trim(),
    pincode: pincode.trim(),
    geoLat: Number(geoLat),
    geoLng: Number(geoLng),
    valuation: valuationPaise,
    totalUnits: unitsNum,
    minUnits: Number(minUnits),
    maxUnitsPerInvestor: Number(maxUnitsPerInvestor),
    expectedAppreciationPct: Number(expectedAppreciationPct),
    rentalYieldPct: Number(rentalYieldPct),
    holdingPeriodMonths: Number(holdingPeriodMonths),
    images,
    documents,
  });

  const saveProperty = async (alsoSubmit: boolean) => {
    if (!dividesExactly) {
      toast.error('Total units must divide valuation into an exact whole-rupee unit price');
      setStep(2);
      return;
    }
    if (alsoSubmit && images.length < 3) {
      toast.error('Attach at least 3 property images before submitting for approval');
      setStep(3);
      return;
    }

    setSaving(true);
    try {
      const payload = buildPayload();
      const saved = isEdit
        ? await apiRequest<PropertyItem>(`/properties/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest<PropertyItem>('/properties', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (alsoSubmit) {
        await apiRequest(`/properties/${saved.id}/submit`, { method: 'POST' });
        toast.success('Property saved and submitted for Admin approval');
      } else {
        toast.success('Property draft saved');
      }
      navigate('/broker/properties');
    } catch (err: any) {
      toast.error(err.message || 'Could not save property');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title={isEdit ? 'Edit Property Listing' : 'Create Property Listing'}
      breadcrumb={`Broker / ${isEdit ? 'Edit' : 'New Listing'}`}
    >
      <div className="max-w-4xl space-y-6">
        {/* Progress Indicator */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                step === idx
                  ? 'border-[#0F2A4A] bg-[#0F2A4A] text-white dark:border-emerald-500 dark:bg-emerald-600'
                  : idx < step
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600'
              }`}
            >
              <span className="font-mono">{idx < step ? <Check className="w-3.5 h-3.5" /> : `0${idx + 1}`}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          {step === 0 && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-semibold">01. Property Basics</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Listing Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. 2BHK Residence, Sector 150, Noida"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Property Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as PropertyType)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="APARTMENT">Apartment</option>
                    <option value="VILLA">Villa</option>
                    <option value="COMMERCIAL">Commercial</option>
                    <option value="WAREHOUSE">Warehouse</option>
                    <option value="PLOT">Plot</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Area (sq ft)</label>
                  <input
                    type="number"
                    min={100}
                    value={areaSqft}
                    onChange={(e) => setAreaSqft(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Investment Thesis & Overview (min 20 chars)
                  </label>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe asset quality, tenant profile, micro-market demand, and exit rationale..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-semibold">02. Location & Coordinates</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Street Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Plot SC-02, Sector 150"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">State</label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Pincode</label>
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Latitude</label>
                    <input
                      type="number"
                      step="0.0001"
                      value={geoLat}
                      onChange={(e) => setGeoLat(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Longitude</label>
                    <input
                      type="number"
                      step="0.0001"
                      value={geoLng}
                      onChange={(e) => setGeoLng(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-semibold">03. Financials & Unitization</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Total Valuation (₹)</label>
                  <input
                    type="number"
                    min={100000}
                    value={valuationRupees}
                    onChange={(e) => setValuationRupees(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Total Fractional Units</label>
                  <input
                    type="number"
                    min={10}
                    value={totalUnits}
                    onChange={(e) => setTotalUnits(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 p-4 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-500 block">Auto-Calculated Price Per Unit (Read-Only)</span>
                    {!dividesExactly && (
                      <span className="text-xs text-red-600 font-medium">
                        Choose units that divide valuation into an exact whole rupee amount.
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-lg font-bold text-[#0F2A4A] dark:text-emerald-400 tabular-nums">
                    {dividesExactly ? formatINR(computedUnitPricePaise) : 'Invalid Split'}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Minimum Units / Order</label>
                  <input
                    type="number"
                    min={1}
                    value={minUnits}
                    onChange={(e) => setMinUnits(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Max Units Per Investor</label>
                  <input
                    type="number"
                    min={1}
                    value={maxUnitsPerInvestor}
                    onChange={(e) => setMaxUnitsPerInvestor(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Expected Appreciation (% / yr)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={expectedAppreciationPct}
                    onChange={(e) => setExpectedAppreciationPct(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Rental Yield (% / yr)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={rentalYieldPct}
                    onChange={(e) => setRentalYieldPct(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Holding Period (Months)</label>
                  <input
                    type="number"
                    min={3}
                    value={holdingPeriodMonths}
                    onChange={(e) => setHoldingPeriodMonths(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold">04. Property Photos (Min 3 to submit)</h2>
                    <p className="text-xs text-slate-500">Upload JPG/PNG/WEBP images (max 5 MB) or manage attached views.</p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5" /> {uploading ? 'Uploading...' : 'Upload Image'}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {images.map((img, i) => (
                    <div key={i} className="relative rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <div className="aspect-[4/3]">
                        <PropertyImage src={img.url} alt={img.name || `Image ${i + 1}`} className="h-full w-full" />
                      </div>
                      <button
                        type="button"
                        onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-2 right-2 rounded bg-white/90 p-1 text-red-600 hover:bg-white"
                        aria-label="Remove image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-sm font-semibold">Due Diligence Documents (PDF)</h3>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-slate-50">
                    <Plus className="w-3.5 h-3.5" /> Upload PDF
                    <input
                      type="file"
                      accept=".pdf"
                      className="hidden"
                      onChange={(e) => handleDocUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
                <div className="space-y-2">
                  {documents.map((doc, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
                    >
                      <span>{doc.name}</span>
                      <button
                        type="button"
                        onClick={() => setDocuments((prev) => prev.filter((_, idx) => idx !== i))}
                        className="text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-semibold">05. Review & Submit</h2>
              <div className="grid grid-cols-2 gap-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 p-4 text-sm">
                <div>
                  <span className="text-xs text-slate-500 block">Title</span>
                  <span className="font-semibold">{title || '—'}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Location</span>
                  <span>
                    {city}, {state}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Valuation & Split</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatINR(valuationPaise)} ÷ {unitsNum} units = {formatINR(computedUnitPricePaise)}/unit
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Attachments</span>
                  <span>
                    {images.length} images · {documents.length} documents
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium"
                >
                  Previous
                </button>
              )}
              {step < STEPS.length - 1 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => s + 1)}
                  className="rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm font-medium text-white"
                >
                  Next Step
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => saveProperty(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save as Draft'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => saveProperty(true)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Submitting...' : 'Save & Submit for Approval'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
