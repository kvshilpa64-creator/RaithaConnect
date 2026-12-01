import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { Category } from '../types/index.ts';

interface AdminOverview {
  stats: {
    totalFarmers: number;
    totalConsumers: number;
    totalUsers: number;
    totalProducts: number;
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    grossSales: number;
  };
  farmers: Array<{
    userId: number;
    fullName: string;
    email: string;
    mobileNumber: string;
    isActive: boolean;
    village: string;
    district: string;
    farmLocation: string;
    verified: boolean;
    isDemo: boolean;
  }>;
  consumers: Array<{
    userId: number;
    fullName: string;
    email: string;
    mobileNumber: string;
    isActive: boolean;
    villageOrTown: string;
    district: string;
    pinCode: string;
    isDemo: boolean;
  }>;
  products: Array<{
    id: number;
    name: string;
    unit: string;
    pricePerUnit: number;
    availableQty: number;
    district: string;
    isAvailable: boolean;
    isDemo: boolean;
    farmerName: string;
    categoryName: string;
  }>;
  orders: Array<{
    id: number;
    orderCode: string;
    status: string;
    customerName: string;
    district: string;
    totalAmount: number;
    paymentMethod: string;
    createdAt: string;
  }>;
  categories: Category[];
}

export const AdminDashboard: React.FC = () => {
  const { user, apiFetch, setActiveView, t, notify } = useApp();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'farmers' | 'consumers' | 'products' | 'orders' | 'categories'>(
    'farmers'
  );

  // Add category form
  const [catName, setCatName] = useState('');
  const [catNameKn, setCatNameKn] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const loadOverview = useCallback(async () => {
    if (!user || user.role !== 'admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<AdminOverview>('/api/admin/overview');
      setData(res);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to load admin overview.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch, notify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const toggleFarmerVerify = async (userId: number, current: boolean) => {
    try {
      await apiFetch(`/api/admin/farmers/${userId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verified: !current }),
      });
      notify(!current ? 'Farmer verified.' : 'Verification removed.', 'info');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const toggleUserActive = async (userId: number, current: boolean) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !current }),
      });
      notify(!current ? 'Account activated.' : 'Account suspended.', 'info');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const removeProduct = async (id: number) => {
    try {
      await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      notify('Product listing removed.', 'info');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to remove listing.', 'error');
    }
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: catName, nameKn: catNameKn, description: catDesc }),
      });
      setCatName('');
      setCatNameKn('');
      setCatDesc('');
      notify('Category added.', 'success');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Could not add category.', 'error');
    }
  };

  const deleteCategory = async (id: number) => {
    try {
      await apiFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
      notify('Category deleted.', 'info');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Cannot delete category.', 'error');
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-[#526356]" />
        <h1 className="mt-3 text-2xl font-semibold text-[#132217]">{t.adminDashboardTitle}</h1>
        <p className="mt-2 text-sm text-[#526356]">
          Administrator authentication is required to monitor platform accounts, listings, orders, and categories.
        </p>
        <button
          type="button"
          onClick={() => setActiveView('auth')}
          className="mt-5 cursor-pointer rounded-lg bg-[#132217] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E3524]"
        >
          Administrator Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#132217] sm:text-3xl">
          {t.adminDashboardTitle}
        </h1>
        <p className="mt-1 text-sm text-[#526356]">
          Real-time platform metrics, farmer verification, listing moderation, and category governance.
        </p>
      </div>

      {/* Platform KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#526356]">Farmers</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold">{data?.stats.totalFarmers ?? 0}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#526356]">Consumers</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold">{data?.stats.totalConsumers ?? 0}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#526356]">Products</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold">{data?.stats.totalProducts ?? 0}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#526356]">Total Orders</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold">{data?.stats.totalOrders ?? 0}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#526356]">Pending</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-amber-700">
            {data?.stats.pendingOrders ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#526356]">Completed</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#1B6B3A]">
            {data?.stats.completedOrders ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#526356]">Gross Sales</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[#1B6B3A]">
            ₹{data?.stats.grossSales ?? 0}
          </p>
        </div>
      </div>

      {/* Admin Tabs */}
      <div className="mt-6 flex items-center gap-1.5 overflow-x-auto border-b border-[#E2E8E1]">
        {(
          [
            ['farmers', 'Farmers'],
            ['consumers', 'Consumers'],
            ['products', 'Product Listings'],
            ['orders', 'Order Monitor'],
            ['categories', 'Categories'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`cursor-pointer border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${
              tab === key
                ? 'border-[#1B6B3A] text-[#132217]'
                : 'border-transparent text-[#526356] hover:text-[#132217]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading || !data ? (
        <div className="mt-6 h-64 animate-pulse rounded-xl border border-[#E2E8E1] bg-white" />
      ) : tab === 'farmers' ? (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[#E2E8E1] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8E1] bg-[#FAFBF9] text-xs text-[#526356]">
              <tr>
                <th className="px-4 py-3 font-medium">Farmer</th>
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Mobile</th>
                <th className="px-4 py-3 font-medium">Verification</th>
                <th className="px-4 py-3 font-medium">Account</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3EE]">
              {data.farmers.map((f) => (
                <tr key={f.userId}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#132217]">{f.fullName}</p>
                    <p className="text-xs text-[#526356]">{f.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#526356]">
                    {f.village}, {f.district}
                  </td>
                  <td className="px-4 py-3 font-mono-num text-xs">{f.mobileNumber}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void toggleFarmerVerify(f.userId, f.verified)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold ${
                        f.verified
                          ? 'bg-[#EEF5EE] text-[#1B6B3A]'
                          : 'bg-[#F3F4F6] text-[#526356]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{f.verified ? 'Verified' : 'Verify Farm'}</span>
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void toggleUserActive(f.userId, f.isActive)}
                      className={`cursor-pointer rounded px-2.5 py-1 text-xs font-semibold ${
                        f.isActive
                          ? 'bg-[#EEF5EE] text-[#1B6B3A]'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {f.isActive ? 'Active' : 'Suspended'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'consumers' ? (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[#E2E8E1] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8E1] bg-[#FAFBF9] text-xs text-[#526356]">
              <tr>
                <th className="px-4 py-3 font-medium">Consumer</th>
                <th className="px-4 py-3 font-medium">Town / District</th>
                <th className="px-4 py-3 font-medium">Mobile</th>
                <th className="px-4 py-3 font-medium">Account Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3EE]">
              {data.consumers.map((c) => (
                <tr key={c.userId}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#132217]">{c.fullName}</p>
                    <p className="text-xs text-[#526356]">{c.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#526356]">
                    {c.villageOrTown}, {c.district} - {c.pinCode}
                  </td>
                  <td className="px-4 py-3 font-mono-num text-xs">{c.mobileNumber}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void toggleUserActive(c.userId, c.isActive)}
                      className={`cursor-pointer rounded px-2.5 py-1 text-xs font-semibold ${
                        c.isActive ? 'bg-[#EEF5EE] text-[#1B6B3A]' : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Suspended'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'products' ? (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[#E2E8E1] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8E1] bg-[#FAFBF9] text-xs text-[#526356]">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Farmer</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 text-right font-medium">Price</th>
                <th className="px-4 py-3 text-right font-medium">Stock</th>
                <th className="px-4 py-3 text-right font-medium">Moderate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3EE]">
              {data.products.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-semibold text-[#132217]">{p.name}</td>
                  <td className="px-4 py-3 text-xs text-[#526356]">
                    {p.farmerName} ({p.district})
                  </td>
                  <td className="px-4 py-3 text-xs text-[#526356]">{p.categoryName}</td>
                  <td className="px-4 py-3 text-right font-mono-num">
                    ₹{p.pricePerUnit}/{p.unit}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num">
                    {p.availableQty} {p.unit}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void removeProduct(p.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'orders' ? (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[#E2E8E1] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8E1] bg-[#FAFBF9] text-xs text-[#526356]">
              <tr>
                <th className="px-4 py-3 font-medium">Order Code</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">District</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3EE]">
              {data.orders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[#526356]">
                    No orders recorded yet.
                  </td>
                </tr>
              ) : (
                data.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono-num font-semibold text-[#132217]">
                      {o.orderCode}
                    </td>
                    <td className="px-4 py-3 text-sm">{o.customerName}</td>
                    <td className="px-4 py-3 text-xs text-[#526356]">{o.district}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#1B6B3A]">{o.status}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold">
                      ₹{o.totalAmount}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={addCategory}
            className="space-y-4 rounded-xl border border-[#E2E8E1] bg-white p-5 lg:col-span-5"
          >
            <h2 className="text-base font-semibold text-[#132217]">Add Product Category</h2>
            <div>
              <label className="block text-xs font-medium text-[#526356]">Category Name *</label>
              <input
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. Organic Pulses"
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526356]">Kannada Name</label>
              <input
                value={catNameKn}
                onChange={(e) => setCatNameKn(e.target.value)}
                placeholder="e.g. ಸಾವಯವ ಬೇಳೆಕಾಳುಗಳು"
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#526356]">Description</label>
              <input
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D4DFD2] px-3 py-2 text-sm focus:border-[#1B6B3A] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1B6B3A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532D]"
            >
              <Plus className="h-4 w-4" />
              <span>Add Category</span>
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-[#E2E8E1] bg-white lg:col-span-7">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8E1] bg-[#FAFBF9] text-xs text-[#526356]">
                <tr>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Kannada</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3EE]">
                {data.categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="px-4 py-3 font-semibold text-[#132217]">{cat.name}</td>
                    <td className="px-4 py-3 text-xs text-[#526356]">{cat.nameKn || '-'}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteCategory(cat.id)}
                        className="cursor-pointer text-xs font-semibold text-red-700 hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
