import React, { useEffect, useMemo, useState } from 'react';
import { Info, Search, ShoppingBag } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { MarketBenchmark, Product } from '../types/index.ts';

export const CompareAndMandiView: React.FC = () => {
  const { addToCart, language, notify } = useApp();
  const [products, setProducts] = useState<Product[]>([]);
  const [benchmarks, setBenchmarks] = useState<MarketBenchmark[]>([]);
  const [cropQuery, setCropQuery] = useState('Tomato');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [pRes, bRes] = await Promise.all([
          fetch('/api/products?sort=price_asc'),
          fetch('/api/benchmarks'),
        ]);
        const pJson = await pRes.json();
        const bJson = await bRes.json();
        if (!active) return;
        setProducts(pJson.products || []);
        setBenchmarks(bJson.benchmarks || []);
      } catch {
        notify('Failed to load comparison data.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [notify]);

  const quickCrops = ['Tomato', 'Onion', 'Potato', 'Carrot', 'Beans', 'Ragi', 'Rice', 'Maize'];

  const matchedProducts = useMemo(() => {
    const q = cropQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.nameKn.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q)
    );
  }, [products, cropQuery]);

  const handleQuickAdd = async (p: Product) => {
    setBusyId(p.id);
    try {
      await addToCart(p.id, p.unit === 'g' ? 250 : 1);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to add to cart', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#132217] sm:text-3xl">
          {language === 'kn' ? 'ರೈತರ ಬೆಲೆ ಹೋಲಿಕೆ ಮತ್ತು ಮಂಡಿ ಮಾಹಿತಿ' : 'Farmer Price Comparison & Mandi Benchmarks'}
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-[#526356]">
          Compare live prices set directly by registered Karnataka farmers side by side, and view separate sample APMC reference benchmarks.
        </p>
      </div>

      {/* Section 1: Live Farmer-Entered Price Comparison */}
      <section className="mt-8 rounded-2xl border border-[#E2E8E1] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#132217]">
              1. Farmer-Entered Direct Prices (Sorted Lowest First)
            </h2>
            <p className="text-xs text-[#526356]">
              Prices set directly by farmers on RaithaConnect · Includes live database listings and labeled demo farmers
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526356]" />
            <input
              type="text"
              value={cropQuery}
              onChange={(e) => setCropQuery(e.target.value)}
              placeholder="Filter crop (e.g. Tomato)..."
              className="w-full rounded-lg border border-[#D4DFD2] bg-[#FAFBF9] py-2 pl-9 pr-3 text-sm focus:border-[#1B6B3A] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCropQuery('')}
            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              cropQuery === '' ? 'bg-[#132217] text-white' : 'bg-[#F2F6F2] text-[#526356] hover:text-[#132217]'
            }`}
          >
            All Crops
          </button>
          {quickCrops.map((crop) => (
            <button
              key={crop}
              type="button"
              onClick={() => setCropQuery(crop)}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                cropQuery.toLowerCase() === crop.toLowerCase()
                  ? 'bg-[#132217] text-white'
                  : 'bg-[#F2F6F2] text-[#526356] hover:text-[#132217]'
              }`}
            >
              {crop}
            </button>
          ))}
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-[#E2E8E1]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8E1] bg-[#FAFBF9] text-xs text-[#526356]">
              <tr>
                <th className="px-4 py-3 font-medium">Crop</th>
                <th className="px-4 py-3 font-medium">Farmer</th>
                <th className="px-4 py-3 font-medium">District / Location</th>
                <th className="px-4 py-3 font-medium">Harvest Date</th>
                <th className="px-4 py-3 text-right font-medium">Available</th>
                <th className="px-4 py-3 text-right font-medium">Farmer Price</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3EE]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#526356]">
                    Loading farmer listings...
                  </td>
                </tr>
              ) : matchedProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#526356]">
                    No farmer listings matched "{cropQuery}".
                  </td>
                </tr>
              ) : (
                matchedProducts.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-[#FAFBF9]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#132217]">
                        {language === 'kn' && p.nameKn ? p.nameKn : p.name}
                      </p>
                      <p className="text-xs text-[#526356]">
                        {p.isDemo ? 'Sample Demo Listing' : 'Registered Farmer'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-sm text-[#132217]">{p.farmerName}</td>
                    <td className="px-4 py-3 text-xs text-[#526356]">
                      {p.district} · {p.farmLocation}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs text-[#526356]">{p.harvestDate}</td>
                    <td className="px-4 py-3 text-right font-mono-num text-xs text-[#132217]">
                      {p.availableQty} {p.unit}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-mono-num font-semibold text-[#1B6B3A]">
                        ₹{p.pricePerUnit}/{p.unit}
                      </span>
                      {idx === 0 && matchedProducts.length > 1 && (
                        <span className="block text-[11px] font-medium text-[#1B6B3A]">Lowest listed</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={busyId === p.id || p.availableQty <= 0}
                        onClick={() => void handleQuickAdd(p)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#1B6B3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#14532D] disabled:opacity-50"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Demonstration APMC Reference Benchmarks */}
      <section className="mt-8 rounded-2xl border border-[#E2E8E1] bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">
              Sample Demonstration APMC Reference Benchmarks (Distinct from Farmer Prices)
            </p>
            <p className="mt-0.5 leading-relaxed">
              The table below contains static demonstration reference prices modeled on typical Karnataka mandi ranges for educational comparison. It is not a live external APMC/eNAM API feed.
            </p>
          </div>
        </div>

        <h2 className="mt-5 text-lg font-semibold text-[#132217]">
          2. Reference Mandi Price Bands (Demonstration Dataset)
        </h2>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#E2E8E1]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8E1] bg-[#FAFBF9] text-xs text-[#526356]">
              <tr>
                <th className="px-4 py-3 font-medium">Crop</th>
                <th className="px-4 py-3 font-medium">Reference Mandi</th>
                <th className="px-4 py-3 text-right font-medium">Min (₹)</th>
                <th className="px-4 py-3 text-right font-medium">Modal (₹)</th>
                <th className="px-4 py-3 text-right font-medium">Max (₹)</th>
                <th className="px-4 py-3 font-medium">Data Classification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3EE]">
              {benchmarks.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-medium text-[#132217]">
                    {language === 'kn' && b.cropNameKn ? `${b.cropNameKn} (${b.cropName})` : b.cropName}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#526356]">{b.mandiName}</td>
                  <td className="px-4 py-3 text-right font-mono-num text-xs">
                    ₹{b.minPrice}/{b.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-semibold text-[#132217]">
                    ₹{b.modalPrice}/{b.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num text-xs">
                    ₹{b.maxPrice}/{b.unit}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#526356]">{b.sourceNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
