import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { PropertyItem } from '../../types/models';
import { formatCompactINR, formatINR } from '../../utils/formatINR';
import { PropertyImage } from '../ui/PropertyImage';
import { StatusBadge } from '../ui/StatusBadge';

export function PropertyCard({ property }: { property: PropertyItem }) {
  const heroImage = property.images?.[0]?.url;

  return (
    <Link
      to={`/properties/${property.id}`}
      className="group flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden transition-all hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
        <PropertyImage
          src={heroImage}
          alt={property.title}
          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
        />
        <div className="absolute top-3 left-3">
          <StatusBadge status={property.status} />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <span>{property.city}</span>
          <span aria-hidden="true">·</span>
          <span className="capitalize">{property.type.toLowerCase()}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{property.areaSqft.toLocaleString('en-IN')} sq ft</span>
        </div>

        <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-slate-100 line-clamp-1 group-hover:text-[#0F2A4A] dark:group-hover:text-emerald-400">
          {property.title}
        </h3>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
          <div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">Unit Price</span>
            <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatINR(property.unitPrice)}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">Valuation</span>
            <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatCompactINR(property.valuation)}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">Est. Return</span>
            <span className="font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {(property.expectedAppreciationPct + property.rentalYieldPct).toFixed(1)}%/yr
            </span>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-600 dark:text-slate-400">
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                {property.unitsSold.toLocaleString('en-IN')}
              </span>{' '}
              / {property.totalUnits.toLocaleString('en-IN')} units
            </span>
            <span className="font-mono font-semibold text-[#0F2A4A] dark:text-emerald-400 tabular-nums">
              {property.fundingPct}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                property.fundingPct >= 100 ? 'bg-emerald-500' : 'bg-[#0F2A4A] dark:bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, property.fundingPct)}%` }}
            />
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-medium text-[#0F2A4A] dark:text-emerald-400">
          <span>{property.status === 'LIVE' ? `${property.remainingUnits} units available` : 'View property details'}</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </Link>
  );
}
