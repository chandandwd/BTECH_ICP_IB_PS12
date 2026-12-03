import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../../api/client';
import { PropertyCard } from '../../components/property/PropertyCard';
import { EmptyState, TableSkeleton } from '../../components/ui/EmptyState';
import { PublicLayout } from '../../layouts/PublicLayout';
import type { PaginatedResponse, PropertyItem } from '../../types/models';

export function MarketplacePage() {
  const [items, setItems] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [type, setType] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [maxPriceRupees, setMaxPriceRupees] = useState('');
  const [minFunding, setMinFunding] = useState('');
  const [sort, setSort] = useState('-createdAt');

  const fetchProperties = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: '9',
        sort,
      });
      if (search.trim()) params.set('search', search.trim());
      if (city.trim()) params.set('city', city.trim());
      if (type !== 'ALL') params.set('type', type);
      if (status !== 'ALL') params.set('status', status);
      if (maxPriceRupees) params.set('maxPrice', String(Number(maxPriceRupees) * 100));
      if (minFunding) params.set('minFunding', minFunding);

      const res = await apiRequest<PaginatedResponse<PropertyItem>>(`/properties?${params.toString()}`);
      setItems(res.items);
      setTotalPages(res.totalPages);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProperties(page);
  }, [page, type, status, sort]);

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchProperties(1);
  };

  const resetFilters = () => {
    setSearch('');
    setCity('');
    setType('ALL');
    setStatus('ALL');
    setMaxPriceRupees('');
    setMinFunding('');
    setSort('-createdAt');
    setPage(1);
    setTimeout(() => fetchProperties(1), 0);
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F2A4A] dark:text-white">
              Property Marketplace
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Browse live, funded, holding, and exited fractional real estate assets.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 tabular-nums">{total} properties</span>
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              aria-label="Sort properties"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-200"
            >
              <option value="-createdAt">Newest Listed</option>
              <option value="unitPrice">Unit Price: Low to High</option>
              <option value="-unitPrice">Unit Price: High to Low</option>
              <option value="-fundingPct">Funding Progress</option>
              <option value="-expectedAppreciationPct">Highest Appreciation</option>
            </select>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Filters Sidebar */}
          <aside className="lg:col-span-3">
            <form
              onSubmit={handleApplyFilters}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <SlidersHorizontal className="w-4 h-4" /> Filters
                </span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-slate-500 hover:text-[#0F2A4A] dark:hover:text-emerald-400"
                >
                  Reset
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Search
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Noida, Villa, Whitefield..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  City
                </label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="">All Cities</option>
                  <option value="Noida">Noida</option>
                  <option value="Bengaluru">Bengaluru</option>
                  <option value="North Goa">North Goa</option>
                  <option value="Pune">Pune</option>
                  <option value="Gurugram">Gurugram</option>
                  <option value="Hyderabad">Hyderabad</option>
                  <option value="Mumbai">Mumbai</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Property Type
                </label>
                <select
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="ALL">All Types</option>
                  <option value="APARTMENT">Apartment</option>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="VILLA">Villa</option>
                  <option value="WAREHOUSE">Warehouse</option>
                  <option value="PLOT">Plot</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Lifecycle Status
                </label>
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="ALL">All Public Listings</option>
                  <option value="LIVE">Live (Accepting Units)</option>
                  <option value="FUNDED">Funded (100%)</option>
                  <option value="HOLDING">Holding</option>
                  <option value="SOLD">Sold (Exited)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Max Unit Price (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxPriceRupees}
                  onChange={(e) => setMaxPriceRupees(e.target.value)}
                  placeholder="e.g. 25000"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Min Funding %
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={minFunding}
                  onChange={(e) => setMinFunding(e.target.value)}
                  placeholder="e.g. 25"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-[#173d6b] dark:hover:bg-emerald-700"
              >
                Apply Filters
              </button>
            </form>
          </aside>

          {/* Grid */}
          <div className="lg:col-span-9">
            {loading ? (
              <TableSkeleton rows={6} />
            ) : items.length === 0 ? (
              <EmptyState
                title="No properties match your filters"
                description="Try clearing your price ceiling or switching lifecycle status."
                action={
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm font-medium text-white"
                  >
                    Clear Filters
                  </button>
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {items.map((prop) => (
                    <PropertyCard key={prop.id} property={prop} />
                  ))}
                </div>

                {totalPages > 1 && (
                  <div className="mt-8 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-sm disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="text-sm text-slate-600 dark:text-slate-400 tabular-nums px-2">
                      Page {page} of {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-sm disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
