import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calculator, FileText, MapPin, MessageSquare, Users } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { PropertyImage } from '../../components/ui/PropertyImage';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PublicLayout } from '../../layouts/PublicLayout';
import type { PropertyItem } from '../../types/models';
import { formatCompactINR, formatDate, formatINR } from '../../utils/formatINR';

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();

  const [property, setProperty] = useState<PropertyItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);

  // Return calculator state
  const [calcUnits, setCalcUnits] = useState(10);
  const [calcYears, setCalcYears] = useState(3);

  // Enquiry modal/form state
  const [enquiryText, setEnquiryText] = useState('');
  const [sendingEnquiry, setSendingEnquiry] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiRequest<PropertyItem>(`/properties/${id}`)
      .then((res) => {
        setProperty(res);
        setCalcUnits(Math.max(res.minUnits, Math.min(20, res.totalUnits)));
        setCalcYears(Math.max(1, Math.round(res.holdingPeriodMonths / 12)));
      })
      .catch((err) => toast.error(err.message || 'Unable to load property'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-7xl px-6 py-12 animate-pulse space-y-6">
          <div className="h-8 w-64 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-96 w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </PublicLayout>
    );
  }

  if (!property) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-3xl px-6 py-16 text-center">
          <h1 className="text-2xl font-bold">Property not found</h1>
          <Link to="/properties" className="mt-4 inline-block text-sm font-medium text-[#0F2A4A] underline">
            Back to Marketplace
          </Link>
        </div>
      </PublicLayout>
    );
  }

  const images = property.images || [];
  const mainImg = images[activeImage]?.url;

  const calcAmountPaise = calcUnits * property.unitPrice;
  const calcOwnershipPct = (calcUnits / property.totalUnits) * 100;
  const compoundedAppreciation =
    calcAmountPaise * Math.pow(1 + property.expectedAppreciationPct / 100, calcYears);
  const totalRentalIncome = calcAmountPaise * (property.rentalYieldPct / 100) * calcYears;
  const projectedTotal = Math.round(compoundedAppreciation + totalRentalIncome);
  const projectedGain = projectedTotal - calcAmountPaise;

  // OpenStreetMap bbox embed centered on geo coordinates
  const d = 0.015;
  const mapUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${property.geo.lng - d}%2C${property.geo.lat - d}%2C${property.geo.lng + d}%2C${property.geo.lat + d}&layer=mapnik&marker=${property.geo.lat}%2C${property.geo.lng}`;

  const handleEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryText.trim()) return;
    setSendingEnquiry(true);
    try {
      await apiRequest('/enquiries', {
        method: 'POST',
        body: JSON.stringify({ propertyId: property.id, message: enquiryText.trim() }),
      });
      toast.success('Enquiry sent to the property broker');
      setEnquiryText('');
    } catch (err: any) {
      toast.error(err.message || 'Could not send enquiry');
    } finally {
      setSendingEnquiry(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-6 py-8">
        <Link
          to="/properties"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-[#0F2A4A] dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Marketplace
        </Link>

        <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <StatusBadge status={property.status} />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {property.city}, {property.state} · {property.type} · {property.areaSqft.toLocaleString('en-IN')} sq ft
              </span>
            </div>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {property.title}
            </h1>
          </div>

          {property.status === 'LIVE' && (
            <div className="shrink-0">
              {user?.role === 'INVESTOR' ? (
                <Link
                  to={`/investor/invest/${property.id}`}
                  className="inline-flex items-center rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-[#173d6b] dark:hover:bg-emerald-700 whitespace-nowrap"
                >
                  Invest Now ({formatINR(property.unitPrice)} / unit)
                </Link>
              ) : user ? (
                <span className="text-xs text-slate-500">Switch to an Investor account to subscribe units</span>
              ) : (
                <Link
                  to="/login"
                  className="inline-flex items-center rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-[#173d6b] whitespace-nowrap"
                >
                  Sign In to Invest
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Gallery, Overview, Documents, Map */}
          <div className="lg:col-span-8 space-y-8">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="aspect-[16/9] w-full bg-slate-100 dark:bg-slate-800">
                <PropertyImage src={mainImg} alt={property.title} className="h-full w-full" />
              </div>
              {images.length > 1 && (
                <div className="flex items-center gap-3 p-3 border-t border-slate-100 dark:border-slate-800 overflow-x-auto">
                  {images.map((img, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveImage(i)}
                      className={`h-16 w-24 shrink-0 rounded-lg overflow-hidden border-2 transition-all ${
                        activeImage === i
                          ? 'border-[#0F2A4A] dark:border-emerald-400'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <PropertyImage src={img.url} alt={img.name || `View ${i + 1}`} className="h-full w-full" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Overview */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Asset Overview
              </h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {property.description}
              </p>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-xs text-slate-500">Address</span>
                  <p className="mt-0.5 text-sm font-medium">{property.address}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Broker</span>
                  <p className="mt-0.5 text-sm font-medium">{property.brokerName || 'Verified Broker'}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Target Holding</span>
                  <p className="mt-0.5 text-sm font-medium tabular-nums">{property.holdingPeriodMonths} months</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Min. Entry</span>
                  <p className="mt-0.5 text-sm font-medium font-mono tabular-nums">
                    {property.minUnits} unit ({formatINR(property.minUnits * property.unitPrice)})
                  </p>
                </div>
              </div>
            </div>

            {/* Exit Payout Summary if SOLD */}
            {property.status === 'SOLD' && property.payout && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-6">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Exit Sale Settled
                </h2>
                <div className="mt-4 grid grid-cols-3 gap-4">
                  <div>
                    <span className="text-xs text-slate-500">Gross Sale Price</span>
                    <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                      {formatINR(property.payout.salePrice)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Platform Fee</span>
                    <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                      {formatINR(property.payout.platformFee)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Distributed to Investors</span>
                    <p className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatINR(property.payout.distributable)}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Settled on {formatDate(property.payout.executedAt)}.
                </p>
              </div>
            )}

            {/* Documents */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Due Diligence Documents
              </h2>
              <div className="mt-4 space-y-2.5">
                {property.documents.length === 0 ? (
                  <p className="text-sm text-slate-500">No documents attached.</p>
                ) : (
                  property.documents.map((doc, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-3"
                    >
                      <span className="inline-flex items-center gap-2.5 text-sm font-medium">
                        <FileText className="w-4 h-4 text-[#0F2A4A] dark:text-emerald-400" />
                        {doc.name || `Property Document ${idx + 1}`}
                      </span>
                      {doc.url.startsWith('/uploads/') ? (
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-[#0F2A4A] dark:text-emerald-400 hover:underline"
                        >
                          Open PDF
                        </a>
                      ) : (
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Verified</span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Embedded Location Map */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  <MapPin className="w-4 h-4 text-[#0F2A4A] dark:text-emerald-400" /> Location Map
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {property.geo.lat.toFixed(4)}, {property.geo.lng.toFixed(4)}
                </span>
              </div>
              <div className="aspect-[16/9] w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100">
                <iframe
                  title={`Map for ${property.title}`}
                  src={mapUrl}
                  className="h-full w-full border-0"
                  loading="lazy"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Key Metrics, Funding Progress, Return Calculator, Enquiry */}
          <div className="lg:col-span-4 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Total Valuation</span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 tabular-nums">
                  <Users className="w-3.5 h-3.5" /> {property.investorCount} investors
                </span>
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                {formatINR(property.valuation)}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {formatCompactINR(property.valuation)} · {property.totalUnits.toLocaleString('en-IN')} units at{' '}
                {formatINR(property.unitPrice)}
              </p>

              <div className="mt-5">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                    {property.unitsSold.toLocaleString('en-IN')} / {property.totalUnits.toLocaleString('en-IN')} units sold
                  </span>
                  <span className="font-mono font-bold text-[#0F2A4A] dark:text-emerald-400 tabular-nums">
                    {property.fundingPct}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      property.fundingPct >= 100 ? 'bg-emerald-500' : 'bg-[#0F2A4A] dark:bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, property.fundingPct)}%` }}
                  />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-xs text-slate-500">Est. Appreciation</span>
                  <p className="font-mono text-base font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {property.expectedAppreciationPct}% / yr
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Rental Yield</span>
                  <p className="font-mono text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {property.rentalYieldPct}% / yr
                  </p>
                </div>
              </div>

              {property.myOwnedUnits ? (
                <div className="mt-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  You currently own {property.myOwnedUnits} units (
                  {((property.myOwnedUnits / property.totalUnits) * 100).toFixed(2)}%)
                </div>
              ) : null}

              {property.status === 'LIVE' && (
                <div className="mt-5">
                  {user?.role === 'INVESTOR' ? (
                    <Link
                      to={`/investor/invest/${property.id}`}
                      className="block w-full text-center rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173d6b] dark:hover:bg-emerald-700"
                    >
                      Proceed to Invest
                    </Link>
                  ) : !user ? (
                    <Link
                      to="/login"
                      className="block w-full text-center rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173d6b]"
                    >
                      Sign In as Investor to Buy Units
                    </Link>
                  ) : null}
                </div>
              )}
            </div>

            {/* Interactive Return Calculator */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#D4A017]" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Return Calculator
                </h3>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Units to simulate</span>
                    <span className="font-mono font-semibold tabular-nums">{calcUnits} units</span>
                  </div>
                  <input
                    type="range"
                    min={property.minUnits}
                    max={Math.max(property.minUnits, Math.min(property.maxUnitsPerInvestor, property.totalUnits))}
                    value={calcUnits}
                    onChange={(e) => setCalcUnits(Number(e.target.value))}
                    className="w-full accent-[#0F2A4A] dark:accent-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Holding horizon</span>
                    <span className="font-mono font-semibold tabular-nums">{calcYears} year(s)</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={calcYears}
                    onChange={(e) => setCalcYears(Number(e.target.value))}
                    className="w-full accent-[#0F2A4A] dark:accent-emerald-500"
                  />
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Investment Amount</span>
                    <span className="font-mono font-semibold tabular-nums">{formatINR(calcAmountPaise)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Ownership Share</span>
                    <span className="font-mono font-semibold tabular-nums">{calcOwnershipPct.toFixed(2)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Projected Total Value</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatINR(projectedTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500">Est. Gross Gain</span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +{formatINR(projectedGain)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Investor Enquiry Box */}
            {user?.role === 'INVESTOR' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h3 className="inline-flex items-center gap-2 font-display text-base font-semibold">
                  <MessageSquare className="w-4 h-4 text-[#0F2A4A] dark:text-emerald-400" />
                  Ask the Property Broker
                </h3>
                <form onSubmit={handleEnquiry} className="mt-3 space-y-3">
                  <textarea
                    rows={3}
                    value={enquiryText}
                    onChange={(e) => setEnquiryText(e.target.value)}
                    placeholder="Ask about lease tenure, RERA filings, or exit timeline..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sendingEnquiry || enquiryText.trim().length < 5}
                    className="w-full rounded-lg border border-[#0F2A4A] dark:border-emerald-500 px-4 py-2 text-sm font-medium text-[#0F2A4A] dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    {sendingEnquiry ? 'Sending...' : 'Send Enquiry'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
