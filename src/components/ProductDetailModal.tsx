import React, { useEffect, useState } from 'react';
import { CheckCircle2, MapPin, Minus, Plus, ShoppingBag, Star, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { Product, ReviewItem } from '../types/index.ts';
import { ProduceVisual } from './ProduceVisual.tsx';

interface ProductDetailModalProps {
  productId: number;
  onClose: () => void;
}

interface ComparableRow {
  id: number;
  name: string;
  pricePerUnit: number;
  unit: string;
  availableQty: number;
  district: string;
  harvestDate: string;
  farmerName: string;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  productId,
  onClose,
}) => {
  const { addToCart, language, notify } = useApp();
  const [activeId, setActiveId] = useState(productId);
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [comparable, setComparable] = useState<ComparableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function fetchDetail() {
      setLoading(true);
      try {
        const res = await fetch(`/api/products/${activeId}`);
        if (!res.ok) throw new Error('Could not load product details');
        const data = await res.json();
        if (!mounted) return;
        setProduct(data.product);
        setReviews(data.reviews || []);
        setComparable(data.comparable || []);
        setQty(data.product?.unit === 'g' ? 250 : 1);
      } catch (err: unknown) {
        if (mounted) {
          notify(err instanceof Error ? err.message : 'Failed to load details', 'error');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void fetchDetail();
    return () => {
      mounted = false;
    };
  }, [activeId, notify]);

  const step = product?.unit === 'g' ? 250 : 1;

  const handleAdd = async () => {
    if (!product) return;
    setAdding(true);
    try {
      await addToCart(product.id, qty);
      onClose();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to add item', 'error');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
      <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#E2E8E1] bg-white p-6 shadow-xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8E1] bg-white text-[#526356] hover:text-[#132217]"
        >
          <X className="h-4 w-4" />
        </button>

        {loading || !product ? (
          <div className="py-16 text-center text-sm text-[#526356]">Loading harvest details...</div>
        ) : (
          <div>
            <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
              <div className="md:col-span-6">
                <ProduceVisual
                  imageUrl={product.imageUrl}
                  name={product.name}
                  className="aspect-[4/3] w-full rounded-xl border border-[#E2E8E1]"
                />
              </div>

              <div className="flex flex-col md:col-span-6">
                <p className="text-xs font-medium text-[#526356]">
                  {product.categoryName} · {product.district}
                  {product.isDemo ? ' · Sample Demo Listing' : ''}
                </p>
                <h2 className="mt-1.5 text-2xl font-semibold text-[#132217]">
                  {language === 'kn' && product.nameKn ? `${product.nameKn} (${product.name})` : product.name}
                </h2>

                <div className="mt-3 flex items-baseline gap-2">
                  <span className="font-mono-num text-2xl font-semibold text-[#1B6B3A]">
                    ₹{product.pricePerUnit}
                  </span>
                  <span className="text-sm text-[#526356]">per {product.unit}</span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#526356]">
                  {product.description || 'Freshly harvested direct farm produce.'}
                </p>

                <div className="mt-4 rounded-xl border border-[#E2E8E1] bg-[#FAFBF9] p-4 text-xs text-[#526356]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#132217]">{product.farmerName}</span>
                    {product.farmerVerified && (
                      <span className="inline-flex items-center gap-1 font-medium text-[#1B6B3A]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verified Farm
                      </span>
                    )}
                  </div>
                  <p className="mt-1 inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {product.farmLocation}, {product.district}
                  </p>
                  {product.farmerBio && <p className="mt-2 leading-relaxed">{product.farmerBio}</p>}
                  <p className="mt-2 text-[#132217]">
                    Harvest Date: <span className="font-mono-num font-medium">{product.harvestDate}</span>
                    {' · '}
                    Stock: <span className="font-mono-num font-semibold">{product.availableQty} {product.unit}</span>
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-[#E2E8E1] p-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(step, Math.round((q - step) * 100) / 100))}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#D4DFD2] bg-white hover:bg-[#EFF4EE]"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-[64px] text-center font-mono-num text-sm font-semibold">
                      {qty} {product.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQty((q) =>
                          Math.min(product.availableQty, Math.round((q + step) * 100) / 100)
                        )
                      }
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#D4DFD2] bg-white hover:bg-[#EFF4EE]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-[#526356]">Selected Total</p>
                    <p className="font-mono-num text-lg font-semibold text-[#132217]">
                      ₹{Math.round(qty * product.pricePerUnit * 100) / 100}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={adding || product.availableQty <= 0}
                  onClick={() => void handleAdd()}
                  className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1B6B3A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#14532D] disabled:opacity-50"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>{adding ? 'Adding...' : 'Add to Shopping Cart'}</span>
                </button>
              </div>
            </div>

            {/* Price Comparison Across Farmers */}
            {comparable.length > 1 && (
              <div className="mt-8 border-t border-[#E2E8E1] pt-6">
                <h3 className="text-base font-semibold text-[#132217]">
                  Compare Prices from Other Karnataka Farmers
                </h3>
                <div className="mt-3 overflow-x-auto rounded-xl border border-[#E2E8E1]">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E2E8E1] bg-[#FAFBF9] text-xs text-[#526356]">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Product & Farmer</th>
                        <th className="px-4 py-2.5 font-medium">District</th>
                        <th className="px-4 py-2.5 font-medium">Harvested</th>
                        <th className="px-4 py-2.5 text-right font-medium">Stock</th>
                        <th className="px-4 py-2.5 text-right font-medium">Price</th>
                        <th className="px-4 py-2.5 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF3EE]">
                      {comparable.map((c) => (
                        <tr key={c.id} className={c.id === product.id ? 'bg-[#F4F8F3]' : ''}>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-[#132217]">{c.name}</p>
                            <p className="text-xs text-[#526356]">{c.farmerName}</p>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#526356]">{c.district}</td>
                          <td className="px-4 py-2.5 font-mono-num text-xs text-[#526356]">
                            {c.harvestDate}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-xs">
                            {c.availableQty} {c.unit}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-[#1B6B3A]">
                            ₹{c.pricePerUnit}/{c.unit}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {c.id === product.id ? (
                              <span className="text-xs font-semibold text-[#526356]">Viewing</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setActiveId(c.id)}
                                className="cursor-pointer text-xs font-semibold text-[#1B6B3A] hover:underline"
                              >
                                Switch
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

            {/* Consumer Reviews */}
            <div className="mt-8 border-t border-[#E2E8E1] pt-6">
              <h3 className="text-base font-semibold text-[#132217]">
                Verified Buyer Reviews ({reviews.length})
              </h3>
              {reviews.length === 0 ? (
                <p className="mt-2 text-sm text-[#526356]">
                  No reviews yet. Customers can rate this produce after order delivery.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {reviews.map((r) => (
                    <div key={r.id} className="rounded-lg border border-[#E2E8E1] bg-[#FAFBF9] p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#132217]">
                          {r.consumerName || 'Verified Buyer'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-num text-xs font-semibold text-amber-700">
                          <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                          {r.rating}/5
                        </span>
                      </div>
                      {r.comment && <p className="mt-1.5 text-sm text-[#526356]">{r.comment}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
