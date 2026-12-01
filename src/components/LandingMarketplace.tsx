import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { KARNATAKA_DISTRICTS } from '../i18n/translations.ts';
import { Category, Product } from '../types/index.ts';
import { ProduceVisual } from './ProduceVisual.tsx';
import { ProductDetailModal } from './ProductDetailModal.tsx';

export const LandingMarketplace: React.FC = () => {
  const { setActiveView, addToCart, language, t, notify } = useApp();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<number | 'all'>('all');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('all');
  const [seasonalOnly, setSeasonalOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest');

  // Selected quantity per product card
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (selectedCategory !== 'all') params.set('categoryId', String(selectedCategory));
        if (selectedDistrict !== 'all') params.set('district', selectedDistrict);
        if (seasonalOnly) params.set('seasonal', 'true');
        params.set('sort', sortBy);

        const [catRes, prodRes] = await Promise.all([
          fetch('/api/categories'),
          fetch(`/api/products?${params.toString()}`),
        ]);

        if (!catRes.ok || !prodRes.ok) {
          throw new Error('Unable to load marketplace listings.');
        }

        const catJson = await catRes.json();
        const prodJson = await prodRes.json();

        if (!active) return;
        setCategories(catJson.categories || []);
        setProducts(prodJson.products || []);
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load marketplace.');
      } finally {
        if (active) setLoading(false);
      }
    }
    const timer = setTimeout(() => {
      void load();
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery, selectedCategory, selectedDistrict, seasonalOnly, sortBy]);

  const seasonalSpotlight = useMemo(
    () => products.filter((p) => p.isSeasonal).slice(0, 3),
    [products]
  );

  const getQty = (product: Product) => {
    const step = product.unit === 'g' ? 250 : 1;
    return quantities[product.id] ?? step;
  };

  const adjustQty = (product: Product, delta: number) => {
    const step = product.unit === 'g' ? 250 : 1;
    const current = getQty(product);
    const next = Math.round((current + delta * step) * 100) / 100;
    if (next < step) return;
    if (next > product.availableQty) {
      notify(`Maximum ${product.availableQty} ${product.unit} available from this farmer.`, 'info');
      return;
    }
    setQuantities((prev) => ({ ...prev, [product.id]: next }));
  };

  const handleAdd = async (product: Product) => {
    const qty = getQty(product);
    if (qty > product.availableQty) {
      notify(`Only ${product.availableQty} ${product.unit} available.`, 'error');
      return;
    }
    setBusyProductId(product.id);
    try {
      await addToCart(product.id, qty);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not add to cart.', 'error');
    } finally {
      setBusyProductId(null);
    }
  };

  const scrollToCatalog = () => {
    document.getElementById('marketplace-catalog')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="pb-16">
      {/* Editorial Hero Split */}
      <section className="mx-auto max-w-7xl px-4 pt-8 pb-6 sm:px-6">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8E1] bg-white p-7 sm:p-10 lg:col-span-6">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#1B6B3A]">
                {t.heroKicker}
              </p>
              <h1
                className="mt-3 text-3xl font-semibold leading-[1.15] tracking-tight text-[#132217] sm:text-4xl lg:text-[2.65rem]"
                style={{ textWrap: 'balance' }}
              >
                {t.heroTitle}
              </h1>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#526356]">
                {t.heroSubtitle}
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={scrollToCatalog}
                className="cursor-pointer rounded-lg bg-[#1B6B3A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D] whitespace-nowrap"
              >
                {t.browseProduce}
              </button>
              <button
                type="button"
                onClick={() => setActiveView('auth')}
                className="cursor-pointer rounded-lg border border-[#C9D6C7] bg-[#F6F9F5] px-5 py-2.5 text-sm font-semibold text-[#132217] transition-colors hover:bg-[#EAF1E8] whitespace-nowrap"
              >
                {t.sellAsFarmer}
              </button>
              <button
                type="button"
                onClick={() => setActiveView('compare')}
                className="cursor-pointer px-3 py-2 text-sm font-semibold text-[#1B6B3A] hover:underline whitespace-nowrap"
              >
                {t.comparePrices}
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E2E8E1] bg-[#EEF3EC] lg:col-span-6">
            <img
              src="/src/assets/images/hero_karnataka_harvest_1796129010042.jpg"
              alt="Fresh morning vegetable harvest in Karnataka"
              referrerPolicy="no-referrer"
              className="h-72 w-full object-cover lg:h-full"
            />
          </div>
        </div>

        {/* 4-column Interactive Quick-Action Strip */}
        <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8E1] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={scrollToCatalog}
            className="cursor-pointer rounded-lg border border-transparent p-2.5 text-left transition-colors hover:border-[#D4DFD2] hover:bg-[#FAFBF9]"
          >
            <p className="text-xs font-medium text-[#1B6B3A]">
              {language === 'kn' ? '01 · ಗ್ರಾಹಕರಿಗೆ' : '01 · For Consumers'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#132217]">
              {language === 'kn' ? 'ಹೊಲದ ಬೆಲೆಯಲ್ಲಿ ತಾಜಾ ತರಕಾರಿ ಖರೀದಿಸಿ' : 'Shop Direct Farm-Gate Produce'}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('compare')}
            className="cursor-pointer rounded-lg border border-transparent p-2.5 text-left transition-colors hover:border-[#D4DFD2] hover:bg-[#FAFBF9]"
          >
            <p className="text-xs font-medium text-[#1B6B3A]">
              {language === 'kn' ? '02 · ಬೆಲೆ ಪಾರದರ್ಶಕತೆ' : '02 · Price Transparency'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#132217]">
              {language === 'kn' ? 'ರೈತರ ಮತ್ತು ಮಂಡಿ ಬೆಲೆ ಹೋಲಿಸಿ' : 'Compare Farmer vs. Mandi Rates'}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('farmer')}
            className="cursor-pointer rounded-lg border border-transparent p-2.5 text-left transition-colors hover:border-[#D4DFD2] hover:bg-[#FAFBF9]"
          >
            <p className="text-xs font-medium text-[#1B6B3A]">
              {language === 'kn' ? '03 · ರೈತರಿಗೆ' : '03 · For Farmers'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#132217]">
              {language === 'kn' ? 'ಮಧ್ಯವರ್ತಿಗಳಿಲ್ಲದೆ ಬೆಳೆ ಮಾರಾಟ ಮಾಡಿ' : 'List Harvest & Accept Orders'}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('orders')}
            className="cursor-pointer rounded-lg border border-transparent p-2.5 text-left transition-colors hover:border-[#D4DFD2] hover:bg-[#FAFBF9]"
          >
            <p className="text-xs font-medium text-[#1B6B3A]">
              {language === 'kn' ? '04 · ಆರ್ಡರ್ ಟ್ರ್ಯಾಕಿಂಗ್' : '04 · Live Tracking'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#132217]">
              {language === 'kn' ? '6 ಹಂತಗಳಲ್ಲಿ ವಿತರಣೆ ಗಮನಿಸಿ' : 'Track Harvest to Doorstep'}
            </p>
          </button>
        </div>
      </section>

      {/* Main Catalog & Discovery Section */}
      <section id="marketplace-catalog" className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {/* Search and Filter Controls */}
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526356]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full rounded-lg border border-[#D4DFD2] bg-[#FAFBF9] py-2.5 pl-10 pr-4 text-sm text-[#132217] placeholder:text-[#758679] focus:border-[#1B6B3A] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="relative md:col-span-3">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526356]" />
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="w-full rounded-lg border border-[#D4DFD2] bg-[#FAFBF9] py-2.5 pl-9 pr-3 text-sm text-[#132217] focus:border-[#1B6B3A] focus:bg-white focus:outline-none"
              >
                <option value="all">{t.allDistricts}</option>
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative md:col-span-2">
              <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526356]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="w-full rounded-lg border border-[#D4DFD2] bg-[#FAFBF9] py-2.5 pl-9 pr-3 text-sm text-[#132217] focus:border-[#1B6B3A] focus:bg-white focus:outline-none"
              >
                <option value="newest">{t.sortNewest}</option>
                <option value="price_asc">{t.sortLowHigh}</option>
                <option value="price_desc">{t.sortHighLow}</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={() => setSeasonalOnly((v) => !v)}
                className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  seasonalOnly
                    ? 'border-[#1B6B3A] bg-[#1B6B3A] text-white'
                    : 'border-[#D4DFD2] bg-[#FAFBF9] text-[#132217] hover:bg-[#EFF4EE]'
                }`}
              >
                <Sparkles className="h-4 w-4" />
                <span>{t.seasonalOnly}</span>
              </button>
            </div>
          </div>

          {/* Category Filter Bar */}
          <div className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-[#132217] text-white'
                  : 'bg-[#F2F6F2] text-[#526356] hover:text-[#132217]'
              }`}
            >
              {t.allCategories}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-[#132217] text-white'
                    : 'bg-[#F2F6F2] text-[#526356] hover:text-[#132217]'
                }`}
              >
                {language === 'kn' && cat.nameKn ? cat.nameKn : cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Seasonal Spotlight Banner Strip (Only when viewing unfiltered catalog) */}
        {!searchQuery && selectedCategory === 'all' && selectedDistrict === 'all' && !seasonalOnly && seasonalSpotlight.length > 0 && (
          <div className="mt-8">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-xl font-semibold text-[#132217]">
                {language === 'kn' ? 'ಈ ಋತುವಿನ ವಿಶೇಷ ಬೆಳೆಗಳು' : 'Seasonal Harvest Recommendations'}
              </h2>
              <button
                type="button"
                onClick={() => setSeasonalOnly(true)}
                className="cursor-pointer text-xs font-semibold text-[#1B6B3A] hover:underline whitespace-nowrap"
              >
                View all seasonal
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {seasonalSpotlight.map((item) => (
                <div
                  key={`spot-${item.id}`}
                  onClick={() => setSelectedProductId(item.id)}
                  className="group flex cursor-pointer items-center gap-4 rounded-xl border border-[#E2E8E1] bg-white p-3.5 transition-all hover:border-[#B7C9B5]"
                >
                  <ProduceVisual
                    imageUrl={item.imageUrl}
                    name={item.name}
                    className="h-20 w-24 shrink-0 rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#526356] truncate">
                      {item.district} · {item.farmerName}
                    </p>
                    <h3 className="mt-0.5 text-sm font-semibold text-[#132217] truncate">
                      {language === 'kn' && item.nameKn ? item.nameKn : item.name}
                    </h3>
                    <p className="mt-1 font-mono-num text-sm font-semibold text-[#1B6B3A]">
                      ₹{item.pricePerUnit} / {item.unit}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Product Grid */}
        <div className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 className="text-xl font-semibold text-[#132217]">
              {language === 'kn' ? 'ಲಭ್ಯವಿರುವ ಕೃಷಿ ಉತ್ಪನ್ನಗಳು' : 'Fresh Produce from Local Farmers'}
            </h2>
            <span className="text-xs text-[#526356]">
              <span className="font-mono-num font-semibold text-[#132217]">{products.length}</span> listings shown
              · Sample Karnataka demonstration listings labeled clearly
            </span>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className="h-96 animate-pulse rounded-xl border border-[#E2E8E1] bg-white p-4"
                >
                  <div className="h-48 rounded-lg bg-[#EFF3EE]" />
                  <div className="mt-4 h-4 w-2/3 rounded bg-[#EFF3EE]" />
                  <div className="mt-2 h-4 w-1/2 rounded bg-[#EFF3EE]" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#E2E8E1] bg-white px-6 py-12 text-center">
              <p className="text-base font-semibold text-[#132217]">{t.noProduceMatch}</p>
              <p className="mt-1 text-sm text-[#526356]">{t.noProduceDesc}</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedDistrict('all');
                  setSeasonalOnly(false);
                }}
                className="mt-4 cursor-pointer rounded-lg bg-[#1B6B3A] px-4 py-2 text-sm font-medium text-white hover:bg-[#14532D]"
              >
                {t.resetFilters}
              </button>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => {
                const qty = getQty(product);
                const computedPrice = Math.round(qty * product.pricePerUnit * 100) / 100;
                const displayName =
                  language === 'kn' && product.nameKn ? product.nameKn : product.name;

                return (
                  <article
                    key={product.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#E2E8E1] bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div
                      onClick={() => setSelectedProductId(product.id)}
                      className="relative aspect-[4/3] cursor-pointer overflow-hidden"
                    >
                      <ProduceVisual
                        imageUrl={product.imageUrl}
                        name={displayName}
                        className="h-full w-full"
                      />
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      {/* Unboxed clean metadata with typographic separators */}
                      <div className="flex items-center justify-between gap-2 text-xs text-[#526356]">
                        <span className="truncate">
                          {language === 'kn' && product.categoryNameKn
                            ? product.categoryNameKn
                            : product.categoryName}
                          {' · '}
                          {product.district}
                        </span>
                        {product.avgRating ? (
                          <span className="inline-flex items-center gap-1 font-mono-num text-[#132217] shrink-0">
                            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                            {product.avgRating}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1.5 flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedProductId(product.id)}
                          className="cursor-pointer text-left text-base font-semibold text-[#132217] hover:text-[#1B6B3A]"
                        >
                          {displayName}
                        </button>
                        <div className="text-right shrink-0">
                          <span className="font-mono-num text-base font-semibold text-[#1B6B3A]">
                            ₹{product.pricePerUnit}
                          </span>
                          <span className="text-xs text-[#526356]">/{product.unit}</span>
                        </div>
                      </div>

                      <p className="mt-1 text-xs text-[#526356] truncate">
                        {product.farmerName} · {product.farmLocation}
                      </p>

                      <p className="mt-1.5 text-xs text-[#526356]">
                        {t.harvestedOn} <span className="font-mono-num">{product.harvestDate}</span>
                        {' · '}
                        <span
                          className={
                            product.availableQty <= 10
                              ? 'font-semibold text-amber-700'
                              : 'text-[#132217]'
                          }
                        >
                          <span className="font-mono-num">{product.availableQty}</span> {product.unit}{' '}
                          {t.available}
                        </span>
                        {product.isDemo ? ' · Demo Price' : ''}
                      </p>

                      {/* Quantity Stepper + Live Calculated Total */}
                      <div className="mt-auto pt-4">
                        <div className="flex items-center justify-between rounded-lg border border-[#E2E8E1] bg-[#FAFBF9] px-2.5 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => adjustQty(product, -1)}
                              aria-label="Decrease quantity"
                              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-[#D4DFD2] bg-white text-[#132217] hover:bg-[#EFF4EE]"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="min-w-[54px] text-center font-mono-num text-xs font-semibold text-[#132217]">
                              {qty} {product.unit}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustQty(product, 1)}
                              aria-label="Increase quantity"
                              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-[#D4DFD2] bg-white text-[#132217] hover:bg-[#EFF4EE]"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="text-right">
                            <span className="text-[11px] text-[#526356]">Total </span>
                            <span className="font-mono-num text-sm font-semibold text-[#132217]">
                              ₹{computedPrice}
                            </span>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyProductId === product.id || product.availableQty <= 0}
                            onClick={() => void handleAdd(product)}
                            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#1B6B3A] px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <ShoppingBag className="h-4 w-4" />
                            <span>
                              {busyProductId === product.id
                                ? 'Adding...'
                                : product.availableQty <= 0
                                  ? t.outOfStock
                                  : t.addToCart}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedProductId(product.id)}
                            className="cursor-pointer rounded-lg border border-[#D4DFD2] bg-white px-3 py-2.5 text-xs font-semibold text-[#132217] hover:bg-[#F2F6F2] whitespace-nowrap"
                          >
                            {t.viewDetails}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {selectedProductId !== null && (
        <ProductDetailModal
          productId={selectedProductId}
          onClose={() => setSelectedProductId(null)}
        />
      )}
    </div>
  );
};
