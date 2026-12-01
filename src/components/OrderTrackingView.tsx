import React, { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, RotateCcw, Star, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { ORDER_STAGES } from '../i18n/translations.ts';
import { Order } from '../types/index.ts';

export const OrderTrackingView: React.FC = () => {
  const { user, authToken, apiFetch, refreshCart, setIsCartOpen, setActiveView, t, notify } =
    useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);

  // Review state per orderItem key `${orderId}-${productId}`
  const [reviewOpenKey, setReviewOpenKey] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const loadOrders = useCallback(async () => {
    if (!authToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch<{ orders: Order[] }>('/api/orders/my');
      setOrders(data.orders || []);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to load orders.', 'error');
    } finally {
      setLoading(false);
    }
  }, [authToken, apiFetch, notify]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleCancel = async (orderId: number) => {
    setBusyOrderId(orderId);
    try {
      await apiFetch(`/api/orders/${orderId}/cancel`, { method: 'POST' });
      notify('Order cancelled and stock restored.', 'info');
      await loadOrders();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not cancel order.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleReorder = async (orderId: number) => {
    setBusyOrderId(orderId);
    try {
      const res = await apiFetch<{ addedCount: number }>(`/api/orders/${orderId}/reorder`, {
        method: 'POST',
      });
      await refreshCart();
      if (res.addedCount > 0) {
        notify(`Added ${res.addedCount} item(s) to your cart.`, 'success');
        setIsCartOpen(true);
      } else {
        notify('Items from this order are currently out of stock.', 'info');
      }
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Reorder failed.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent, orderId: number, productId: number) => {
    e.preventDefault();
    try {
      await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          productId,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      notify('Thank you! Your review has been published.', 'success');
      setReviewOpenKey(null);
      setReviewComment('');
      setReviewRating(5);
      await loadOrders();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not submit review.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold text-[#132217]">{t.consumerOrdersTitle}</h1>
        <p className="mt-2 text-sm text-[#526356]">
          Sign in with your Consumer account to view live order progress, cancel eligible orders, or reorder previous harvests.
        </p>
        <button
          type="button"
          onClick={() => setActiveView('auth')}
          className="mt-5 cursor-pointer rounded-lg bg-[#1B6B3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14532D]"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#132217] sm:text-3xl">
            {t.consumerOrdersTitle}
          </h1>
          <p className="mt-1 text-sm text-[#526356]">
            Real-time 6-stage harvest fulfillment status per farmer dispatch.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOrders()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D4DFD2] bg-white px-3.5 py-2 text-xs font-semibold text-[#132217] hover:bg-[#F2F6F2]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Status</span>
        </button>
      </div>

      {loading ? (
        <div className="mt-8 space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl border border-[#E2E8E1] bg-white" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-[#E2E8E1] bg-white p-12 text-center">
          <p className="text-base font-semibold text-[#132217]">No orders placed yet</p>
          <p className="mt-1 text-sm text-[#526356]">
            Browse fresh produce from Karnataka farmers and place your first order.
          </p>
          <button
            type="button"
            onClick={() => setActiveView('marketplace')}
            className="mt-5 cursor-pointer rounded-lg bg-[#1B6B3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14532D]"
          >
            {t.browseProduce}
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {orders.map((order) => {
            const currentIdx = ORDER_STAGES.indexOf(
              order.status as (typeof ORDER_STAGES)[number]
            );
            const isTerminated = order.status === 'Cancelled' || order.status === 'Rejected';

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-[#E2E8E1] bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFF3EE] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#526356]">
                      <span className="font-mono-num text-sm font-semibold text-[#132217]">
                        {order.orderCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(order.createdAt).toLocaleString()}</span>
                      <span aria-hidden="true">·</span>
                      <span>Group {order.checkoutGroupId}</span>
                    </div>
                    <p className="mt-1 text-sm text-[#526356]">
                      Farmer: <span className="font-semibold text-[#132217]">{order.farmerName}</span>
                      {order.farmerDistrict ? ` (${order.farmerVillage || ''}, ${order.farmerDistrict})` : ''}
                      {order.farmerMobile ? ` · ${order.farmerMobile}` : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-mono-num text-lg font-semibold text-[#1B6B3A]">
                      ₹{order.totalAmount}
                    </p>
                    <p className="text-xs text-[#526356]">
                      {order.paymentMethod} · {order.paymentStatus}
                    </p>
                  </div>
                </div>

                {/* Live 6-stage Progress Tracker */}
                {isTerminated ? (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <div>
                      <p className="font-semibold">
                        {t.orderStages[order.status] || order.status}
                      </p>
                      {order.rejectionReason && (
                        <p className="mt-0.5 text-xs">Reason: {order.rejectionReason}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mt-5">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                      {ORDER_STAGES.map((stage, idx) => {
                        const completed = idx <= currentIdx;
                        const active = idx === currentIdx;
                        return (
                          <div
                            key={stage}
                            className={`rounded-lg border p-2.5 text-xs transition-colors ${
                              active
                                ? 'border-[#1B6B3A] bg-[#EEF5EE] text-[#132217]'
                                : completed
                                  ? 'border-[#D4DFD2] bg-[#FAFBF9] text-[#132217]'
                                  : 'border-[#EFF3EE] bg-white text-[#758679]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono-num text-[11px] font-semibold">
                                0{idx + 1}
                              </span>
                              {completed && <Check className="h-3.5 w-3.5 text-[#1B6B3A]" />}
                            </div>
                            <p className="mt-1 font-medium leading-snug">
                              {t.orderStages[stage] || stage}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Items & Delivery Details */}
                <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
                  <div className="md:col-span-7">
                    <h3 className="text-xs font-semibold text-[#526356]">Ordered Produce</h3>
                    <div className="mt-2 divide-y divide-[#EFF3EE] rounded-xl border border-[#E2E8E1] bg-[#FAFBF9]">
                      {order.items.map((item, idx) => {
                        const pid = item.productId;
                        const alreadyReviewed = pid
                          ? (order.reviews || []).some((r) => r.productId === pid)
                          : false;
                        const reviewKey = `${order.id}-${pid}`;

                        return (
                          <div key={idx} className="p-3 text-sm">
                            <div className="flex items-center justify-between">
                              <span className="font-medium text-[#132217]">
                                {item.productName} ({item.quantity} {item.unit} × ₹{item.unitPrice})
                              </span>
                              <span className="font-mono-num font-semibold text-[#132217]">
                                ₹{item.lineTotal}
                              </span>
                            </div>

                            {order.status === 'Delivered' && pid && (
                              <div className="mt-2">
                                {alreadyReviewed ? (
                                  <span className="text-xs font-medium text-[#1B6B3A]">
                                    Review submitted
                                  </span>
                                ) : reviewOpenKey === reviewKey ? (
                                  <form
                                    onSubmit={(e) => void handleReviewSubmit(e, order.id, pid)}
                                    className="mt-2 space-y-2 rounded-lg border border-[#D4DFD2] bg-white p-3"
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-medium text-[#526356]">
                                        Rating:
                                      </span>
                                      {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                          key={star}
                                          type="button"
                                          onClick={() => setReviewRating(star)}
                                          className="cursor-pointer"
                                        >
                                          <Star
                                            className={`h-4 w-4 ${
                                              star <= reviewRating
                                                ? 'fill-amber-500 text-amber-500'
                                                : 'text-[#C5D3C4]'
                                            }`}
                                          />
                                        </button>
                                      ))}
                                    </div>
                                    <input
                                      value={reviewComment}
                                      onChange={(e) => setReviewComment(e.target.value)}
                                      placeholder="Share freshness & quality feedback..."
                                      className="w-full rounded border border-[#D4DFD2] px-2.5 py-1.5 text-xs focus:border-[#1B6B3A] focus:outline-none"
                                    />
                                    <div className="flex gap-2">
                                      <button
                                        type="submit"
                                        className="cursor-pointer rounded bg-[#1B6B3A] px-3 py-1 text-xs font-semibold text-white"
                                      >
                                        Submit Review
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setReviewOpenKey(null)}
                                        className="cursor-pointer rounded border border-[#D4DFD2] px-3 py-1 text-xs text-[#526356]"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setReviewOpenKey(reviewKey)}
                                    className="cursor-pointer text-xs font-semibold text-[#1B6B3A] hover:underline"
                                  >
                                    Rate & Review Produce
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-[#E2E8E1] bg-[#FAFBF9] p-4 text-xs text-[#526356] md:col-span-5">
                    <div>
                      <p className="font-semibold text-[#132217]">Delivery Address & Slot</p>
                      <p className="mt-1">
                        {order.customerName} · {order.mobileNumber}
                      </p>
                      <p className="mt-0.5">
                        {order.deliveryAddress}, {order.villageOrTown}, {order.district} -{' '}
                        {order.pinCode}
                      </p>
                      <p className="mt-1.5 text-[#132217]">
                        Scheduled: {order.preferredDeliveryDate} · {order.deliveryTimeSlot}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {order.status === 'Order Placed' && (
                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() => void handleCancel(order.id)}
                          className="cursor-pointer rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Cancel Order
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => void handleReorder(order.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#D4DFD2] bg-white px-3 py-1.5 text-xs font-semibold text-[#132217] hover:bg-[#EFF4EE] disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reorder</span>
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
  );
};
