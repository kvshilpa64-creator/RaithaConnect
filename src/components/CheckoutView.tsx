import React, { useEffect, useState } from 'react';
import { CheckCircle2, Info, Truck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { KARNATAKA_DISTRICTS } from '../i18n/translations.ts';
import { Order } from '../types/index.ts';

export const CheckoutView: React.FC = () => {
  const { user, cart, apiFetch, refreshCart, setActiveView, notify, t } = useApp();

  const [customerName, setCustomerName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [villageOrTown, setVillageOrTown] = useState('');
  const [district, setDistrict] = useState('Bengaluru Urban');
  const [pinCode, setPinCode] = useState('');
  const [preferredDeliveryDate, setPreferredDeliveryDate] = useState(
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [deliveryTimeSlot, setDeliveryTimeSlot] = useState('Morning (7:00 AM - 10:00 AM)');
  const [instructions, setInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'UPI' | 'Online'>('COD');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedResult, setConfirmedResult] = useState<{
    checkoutGroupId: string;
    orders: Order[];
  } | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.fullName || '');
      setMobileNumber((prev) => prev || user.mobileNumber || '');
      if (user.consumerProfile) {
        setDeliveryAddress((prev) => prev || user.consumerProfile!.deliveryAddress);
        setVillageOrTown((prev) => prev || user.consumerProfile!.villageOrTown);
        setDistrict(user.consumerProfile.district || 'Bengaluru Urban');
        setPinCode((prev) => prev || user.consumerProfile!.pinCode);
      }
    }
  }, [user]);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (paymentMethod !== 'COD') {
      setError(
        'Live UPI / Online Payment Gateway keys are not configured in this environment. Please choose Cash on Delivery to complete your order.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch<{ checkoutGroupId: string; orders: Order[] }>(
        '/api/orders/checkout',
        {
          method: 'POST',
          body: JSON.stringify({
            customerName,
            mobileNumber,
            deliveryAddress,
            villageOrTown,
            district,
            pinCode,
            preferredDeliveryDate,
            deliveryTimeSlot,
            instructions,
            paymentMethod,
          }),
        }
      );
      setConfirmedResult(data);
      await refreshCart();
      notify('Order placed successfully!', 'success');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedResult) {
    const grandTotal = confirmedResult.orders.reduce((s, o) => s + o.totalAmount, 0);
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-[#C6DEC5] bg-white p-6 sm:p-8">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-1 h-7 w-7 shrink-0 text-[#1B6B3A]" />
            <div>
              <p className="text-xs font-semibold text-[#1B6B3A]">
                Checkout Group {confirmedResult.checkoutGroupId}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-[#132217]">
                Order Confirmed — Sent to Local Farmer{confirmedResult.orders.length > 1 ? 's' : ''}
              </h1>
              <p className="mt-1 text-sm text-[#526356]">
                {confirmedResult.orders.length > 1
                  ? `Because you ordered from ${confirmedResult.orders.length} different farmers, separate farmer orders have been generated for transparent tracking.`
                  : 'Your farmer has received your order notification and will confirm shortly.'}
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {confirmedResult.orders.map((ord) => (
              <div key={ord.id} className="rounded-xl border border-[#E2E8E1] bg-[#FAFBF9] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8E1] pb-2.5">
                  <div>
                    <span className="font-mono-num text-sm font-semibold text-[#132217]">
                      {ord.orderCode}
                    </span>
                    <span className="ml-2 text-xs text-[#526356]">· {ord.status}</span>
                  </div>
                  <span className="font-mono-num text-sm font-semibold text-[#1B6B3A]">
                    ₹{ord.totalAmount} ({ord.paymentMethod})
                  </span>
                </div>
                <div className="mt-3 space-y-1.5 text-sm">
                  {ord.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between text-[#132217]">
                      <span>
                        {it.productName} ({it.quantity} {it.unit} × ₹{it.unitPrice})
                      </span>
                      <span className="font-mono-num">₹{it.lineTotal}</span>
                    </div>
                  ))}
                  {ord.deliveryFee > 0 && (
                    <div className="flex justify-between text-xs text-[#526356]">
                      <span>Delivery Fee</span>
                      <span className="font-mono-num">₹{ord.deliveryFee}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2E8E1] bg-[#F6F9F5] p-4 text-sm">
            <div>
              <p className="font-semibold text-[#132217]">Delivery Details</p>
              <p className="text-xs text-[#526356]">
                {confirmedResult.orders[0]?.customerName} · {confirmedResult.orders[0]?.mobileNumber}
              </p>
              <p className="text-xs text-[#526356]">
                {confirmedResult.orders[0]?.deliveryAddress}, {confirmedResult.orders[0]?.villageOrTown},{' '}
                {confirmedResult.orders[0]?.district} - {confirmedResult.orders[0]?.pinCode}
              </p>
              <p className="mt-1 text-xs text-[#132217]">
                Slot: {confirmedResult.orders[0]?.preferredDeliveryDate} ·{' '}
                {confirmedResult.orders[0]?.deliveryTimeSlot}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#526356]">Total Cash on Delivery</p>
              <p className="font-mono-num text-xl font-semibold text-[#1B6B3A]">
                ₹{Math.round(grandTotal * 100) / 100}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setActiveView('orders')}
              className="cursor-pointer rounded-lg bg-[#1B6B3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14532D]"
            >
              Track Live Order Status
            </button>
            <button
              type="button"
              onClick={() => setActiveView('marketplace')}
              className="cursor-pointer rounded-lg border border-[#D4DFD2] bg-white px-5 py-2.5 text-sm font-semibold text-[#132217] hover:bg-[#F2F6F2]"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold text-[#132217]">{t.emptyCart}</h1>
        <p className="mt-2 text-sm text-[#526356]">{t.emptyCartDesc}</p>
        <button
          type="button"
          onClick={() => setActiveView('marketplace')}
          className="mt-5 cursor-pointer rounded-lg bg-[#1B6B3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14532D]"
        >
          {t.browseProduce}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold text-[#132217] sm:text-3xl">Checkout & Delivery Details</h1>
      <p className="mt-1 text-sm text-[#526356]">
        Review your farmer-grouped items and confirm delivery preferences.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form onSubmit={handlePlaceOrder} className="space-y-5 rounded-2xl border border-[#E2E8E1] bg-white p-6 lg:col-span-7">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#526356]">Customer Name *</label>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526356]">Mobile Number (10 digits) *</label>
              <input
                required
                pattern="\d{10}"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526356]">Delivery Address *</label>
            <input
              required
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="House/Flat No, Street, Area"
              className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#526356]">Village / Town *</label>
              <input
                required
                value={villageOrTown}
                onChange={(e) => setVillageOrTown(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526356]">District *</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              >
                {KARNATAKA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526356]">PIN Code *</label>
              <input
                required
                pattern="\d{6}"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                placeholder="560001"
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#526356]">Preferred Delivery Date *</label>
              <input
                type="date"
                required
                value={preferredDeliveryDate}
                onChange={(e) => setPreferredDeliveryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526356]">Delivery Time Slot *</label>
              <select
                value={deliveryTimeSlot}
                onChange={(e) => setDeliveryTimeSlot(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              >
                <option>Morning (7:00 AM - 10:00 AM)</option>
                <option>Midday (11:00 AM - 2:00 PM)</option>
                <option>Evening (4:00 PM - 7:00 PM)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526356]">Additional Instructions</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Gate code, call upon arrival, ripeness preference..."
              className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
            />
          </div>

          {/* Payment Method Selection */}
          <div className="border-t border-[#EFF3EE] pt-4">
            <label className="block text-sm font-semibold text-[#132217]">Payment Method</label>
            <div className="mt-3 space-y-2.5">
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#C6DEC5] bg-[#F6F9F5] p-3.5">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="mt-1 accent-[#1B6B3A]"
                />
                <div>
                  <p className="text-sm font-semibold text-[#132217]">
                    Cash on Delivery (Active Demonstration Option)
                  </p>
                  <p className="text-xs text-[#526356]">
                    Pay cash directly when your fresh produce arrives from the farmer.
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2E8E1] bg-white p-3.5">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'UPI'}
                  onChange={() => setPaymentMethod('UPI')}
                  className="mt-1 accent-[#1B6B3A]"
                />
                <div>
                  <p className="text-sm font-medium text-[#132217]">UPI Payment</p>
                  <p className="text-xs text-[#526356]">
                    Requires live UPI merchant gateway configuration (not connected in this preview).
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E2E8E1] bg-white p-3.5">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'Online'}
                  onChange={() => setPaymentMethod('Online')}
                  className="mt-1 accent-[#1B6B3A]"
                />
                <div>
                  <p className="text-sm font-medium text-[#132217]">Online Payment Gateway (Cards / Netbanking)</p>
                  <p className="text-xs text-[#526356]">
                    Requires configured payment processor credentials (not connected in this preview).
                  </p>
                </div>
              </label>
            </div>

            {paymentMethod !== 'COD' && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Online payments are not simulated without a configured gateway. Select Cash on Delivery above to place your order.
                </span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || paymentMethod !== 'COD'}
            className="w-full cursor-pointer rounded-lg bg-[#1B6B3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#14532D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Placing Order...' : `${t.placeOrder} — ₹${cart.totalPayable}`}
          </button>
        </form>

        {/* Farmer-Grouped Order Summary */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-[#E2E8E1] bg-white p-6">
            <h2 className="text-base font-semibold text-[#132217]">
              Order Summary ({cart.farmerGroups.length} Farmer Dispatch{cart.farmerGroups.length > 1 ? 'es' : ''})
            </h2>
            {cart.farmerGroups.length > 1 && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-[#526356]">
                <Truck className="h-3.5 w-3.5 text-[#1B6B3A]" />
                <span>Products are automatically grouped into separate farmer orders.</span>
              </p>
            )}

            <div className="mt-4 space-y-4">
              {cart.farmerGroups.map((group) => (
                <div key={group.farmerId} className="rounded-xl border border-[#E2E8E1] bg-[#FAFBF9] p-4">
                  <p className="text-xs font-semibold text-[#132217]">
                    {group.farmerName} · {group.district}
                  </p>
                  <div className="mt-2.5 space-y-1.5 text-sm">
                    {group.items.map((it) => (
                      <div key={it.itemId} className="flex justify-between text-[#526356]">
                        <span>
                          {it.name} ({it.quantity} {it.unit})
                        </span>
                        <span className="font-mono-num text-[#132217]">₹{it.lineTotal}</span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-[#E2E8E1] pt-1.5 text-xs text-[#526356]">
                      <span>Dispatch Delivery Fee</span>
                      <span className="font-mono-num">
                        {group.deliveryFee === 0 ? 'FREE' : `₹${group.deliveryFee}`}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 space-y-2 border-t border-[#E2E8E1] pt-4 text-sm">
              <div className="flex justify-between text-[#526356]">
                <span>Produce Subtotal</span>
                <span className="font-mono-num">₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between text-[#526356]">
                <span>Total Delivery Fees</span>
                <span className="font-mono-num">₹{cart.deliveryFee}</span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#132217]">
                <span>Final Payable Amount</span>
                <span className="font-mono-num text-[#1B6B3A]">₹{cart.totalPayable}</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
