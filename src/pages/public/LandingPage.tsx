import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { PropertyCard } from '../../components/property/PropertyCard';
import { PublicLayout } from '../../layouts/PublicLayout';
import type { PaginatedResponse, PropertyItem } from '../../types/models';
import { formatCompactINR } from '../../utils/formatINR';

const FAQS = [
  {
    q: 'How is ownership calculated when multiple investors buy a property?',
    a: 'Every property is divided into fixed integer units (for example, 1,000 units of ₹10,000 each for a ₹1 Cr asset). Your ownership percentage equals (units owned ÷ total units) × 100.',
  },
  {
    q: 'What prevents two investors from buying the last remaining units simultaneously?',
    a: 'All unit purchases run inside an atomic database transaction with a conditional update checking remaining units. If two requests race for the final units, only one succeeds and the second receives a clean 409 conflict message.',
  },
  {
    q: 'How are sale payouts and platform fees settled?',
    a: 'When Admin records an exit sale, platform fees are deducted and the distributable proceeds are split strictly in integer paise proportional to units held. Any rounding remainder paise is assigned to the largest holder so total payouts equal the distributable amount to the exact paisa.',
  },
  {
    q: 'What happens if a LIVE property is cancelled before reaching 100% funding?',
    a: 'If an Admin cancels a LIVE listing, every active investor receives a 100% refund directly into their ledger wallet in a single transaction.',
  },
];

export function LandingPage() {
  const [featured, setFeatured] = useState<PropertyItem[]>([]);
  const [stats, setStats] = useState({ totalAum: 10500000000, liveCount: 3 });
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    apiRequest<PaginatedResponse<PropertyItem>>('/properties?limit=9')
      .then((res) => {
        const live = res.items.filter((p) => p.status === 'LIVE');
        setFeatured(live.slice(0, 3));
        const aum = res.items.reduce((sum, p) => sum + p.valuation, 0);
        if (aum > 0) {
          setStats({ totalAum: aum, liveCount: live.length });
        }
      })
      .catch(() => {});
  }, []);

  return (
    <PublicLayout>
      {/* Hero Split Section */}
      <section className="mx-auto max-w-7xl px-6 pt-12 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-4">
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Fractional Real Estate Ownership · Starting at ₹10,000 per unit
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#0F2A4A] dark:text-white leading-[1.12] [text-wrap:balance]">
              Own a verified slice of prime Indian real estate.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
              Co-invest in Grade-A apartments, commercial IT floors, and coastal villas. Every rupee moves through an append-only ledger from wallet top-up to exit payout.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/properties"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-[#173d6b] dark:hover:bg-emerald-700 transition-colors whitespace-nowrap"
              >
                Explore Live Properties
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                Create Account
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm">
              <img
                src="/src/assets/images/hero_modern_skyline_1796297200793.jpg"
                alt="Modern glass residential and commercial real estate tower in India at golden hour"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column KPI proof bar */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">Assets Under Listing</span>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums">
              {formatCompactINR(stats.totalAum)}
            </p>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">Live Offerings</span>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums">
              {stats.liveCount} Active
            </p>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">Minimum Slice</span>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              ₹10,000
            </p>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">Ledger Precision</span>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums">
              100% Paise Exact
            </p>
          </div>
        </div>
      </section>

      {/* How It Works — 4 Editorial Steps */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-6 py-14 border-t border-slate-200/80 dark:border-slate-800">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2A4A] dark:text-white">
            From broker listing to investor payout in four controlled stages
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Every stage is governed by server-side state transitions, KYC verification, and an immutable transaction ledger.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              num: '01.',
              title: 'Verify KYC & Fund Wallet',
              body: 'Upload KYC documents for Admin review and add funds via test-mode gateway into your ledger-backed wallet.',
            },
            {
              num: '02.',
              title: 'Buy Fractional Units',
              body: 'Select any LIVE property, preview your exact ownership percentage and projected value, and lock units atomically.',
            },
            {
              num: '03.',
              title: 'Hold & Earn Rental Yield',
              body: 'Once 100% funded, broker commissions settle and Admin transitions the asset to HOLDING with periodic rental payouts.',
            },
            {
              num: '04.',
              title: 'Receive Exit Sale Payout',
              body: 'When the asset sells, proceeds minus platform fee distribute automatically to every investor wallet to the exact paisa.',
            },
          ].map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6"
            >
              <span className="font-mono text-sm font-semibold text-[#D4A017]">{step.num}</span>
              <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                {step.title}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured LIVE Properties */}
      <section className="mx-auto max-w-7xl px-6 py-14 border-t border-slate-200/80 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2A4A] dark:text-white">
              Live fractional opportunities
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Vetted listings currently open for primary unit subscription.
            </p>
          </div>
          <Link
            to="/properties"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2A4A] dark:text-emerald-400 hover:underline whitespace-nowrap"
          >
            View all properties <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featured.map((prop) => (
            <PropertyCard key={prop.id} property={prop} />
          ))}
        </div>
      </section>

      {/* FAQs */}
      <section className="mx-auto max-w-4xl px-6 py-14 border-t border-slate-200/80 dark:border-slate-800">
        <h2 className="font-display text-2xl font-bold text-[#0F2A4A] dark:text-white text-center">
          Frequently asked questions
        </h2>
        <div className="mt-8 divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-slate-100"
                >
                  <span>{item.q}</span>
                  {isOpen ? <ChevronUp className="w-4 h-4 shrink-0 text-slate-400" /> : <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />}
                </button>
                {isOpen && (
                  <p className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </PublicLayout>
  );
}
