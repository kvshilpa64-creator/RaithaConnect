import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export const CartCheckoutDrawer: React.FC = () => {
  const {
    cart,
    isCartOpen,
    setIsCartOpen,
    updateCartItem,
    removeCartItem,
    setActiveView,
    t,
    notify,
  } = useApp();

  if (!isCartOpen) return null;

  const handleQtyChange = async (itemId: number, nextQty: number, maxQty: number) => {
    if (nextQty > maxQty) {
      notify(`Only ${maxQty} available in stock.`, 'info');
      return;
    }
    try {
      await updateCartItem(itemId, nextQty);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to update quantity.', 'error');
    }
  };

  const handleRemove = async (itemId: number) => {
    try {
      await removeCartItem(itemId);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to remove item.', 'error');
    }
  };

  const handleProceed = () => {
    setIsCartOpen(false);
    setActiveView('checkout');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E2E8E1] px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#1B6B3A]" />
            <h2 className="text-lg font-semibold text-[#132217]">
              {t.cart} ({cart?.itemCount ?? 0})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Close shopping cart"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8E1] text-[#526356] hover:text-[#132217]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!cart || cart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag className="h-10 w-10 text-[#9FB29E]" />
              <p className="mt-3 text-base font-semibold text-[#132217]">{t.emptyCart}</p>
              <p className="mt-1 max-w-xs text-sm text-[#526356]">{t.emptyCartDesc}</p>
              <button
                type="button"
                onClick={() => {
                  setIsCartOpen(false);
                  setActiveView('marketplace');
                }}
                className="mt-5 cursor-pointer rounded-lg bg-[#1B6B3A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532D]"
              >
                {t.browseProduce}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {cart.farmerGroups.map((group) => (
                <div key={group.farmerId} className="rounded-xl border border-[#E2E8E1] bg-[#FAFBF9] p-4">
                  <div className="flex items-center justify-between border-b border-[#E2E8E1] pb-2.5">
                    <div>
                      <p className="text-xs font-semibold text-[#132217]">{group.farmerName}</p>
                      <p className="text-[11px] text-[#526356]">{group.district}</p>
                    </div>
                    <span className="font-mono-num text-xs text-[#526356]">
                      {group.deliveryFee === 0 ? 'Free delivery' : `Delivery ₹${group.deliveryFee}`}
                    </span>
                  </div>

                  <div className="mt-3 space-y-3">
                    {group.items.map((item) => {
                      const step = item.unit === 'g' ? 250 : 1;
                      return (
                        <div key={item.itemId} className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-[#132217]">{item.name}</p>
                            <p className="font-mono-num text-xs text-[#526356]">
                              ₹{item.pricePerUnit}/{item.unit} × {item.quantity} {item.unit}
                            </p>
                            <div className="mt-2 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleQtyChange(
                                    item.itemId,
                                    Math.round((item.quantity - step) * 100) / 100,
                                    item.availableQty
                                  )
                                }
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[#D4DFD2] bg-white"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="min-w-[44px] text-center font-mono-num text-xs font-semibold">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleQtyChange(
                                    item.itemId,
                                    Math.round((item.quantity + step) * 100) / 100,
                                    item.availableQty
                                  )
                                }
                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-[#D4DFD2] bg-white"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRemove(item.itemId)}
                                aria-label={`Remove ${item.name}`}
                                className="ml-2 cursor-pointer text-[#758679] hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                          <p className="font-mono-num text-sm font-semibold text-[#132217]">
                            ₹{item.lineTotal}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {cart && cart.items.length > 0 && (
          <div className="border-t border-[#E2E8E1] bg-[#FAFBF9] px-5 py-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#526356]">
                <span>Subtotal</span>
                <span className="font-mono-num">₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between text-[#526356]">
                <span>Farm Dispatch Delivery (Free ≥ ₹250/farm)</span>
                <span className="font-mono-num">
                  {cart.deliveryFee === 0 ? 'FREE' : `₹${cart.deliveryFee}`}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E2E8E1] pt-2 text-base font-semibold text-[#132217]">
                <span>Total Payable</span>
                <span className="font-mono-num text-[#1B6B3A]">₹{cart.totalPayable}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleProceed}
              className="mt-4 w-full cursor-pointer rounded-lg bg-[#1B6B3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#14532D]"
            >
              {t.checkout}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
