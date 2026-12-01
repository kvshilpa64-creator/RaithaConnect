import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Header } from './components/Header.tsx';
import { LandingMarketplace } from './components/LandingMarketplace.tsx';
import { CompareAndMandiView } from './components/CompareAndMandiView.tsx';
import { OrderTrackingView } from './components/OrderTrackingView.tsx';
import { FarmerDashboard } from './components/FarmerDashboard.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AuthView } from './components/AuthView.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer.tsx';

const MainShell: React.FC = () => {
  const { activeView, setActiveView, toasts } = useApp();

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFBF9] text-[#132217]">
      <Header />

      <main className="flex-1">
        {activeView === 'marketplace' && <LandingMarketplace />}
        {activeView === 'compare' && <CompareAndMandiView />}
        {activeView === 'orders' && <OrderTrackingView />}
        {activeView === 'farmer' && <FarmerDashboard />}
        {activeView === 'admin' && <AdminDashboard />}
        {activeView === 'auth' && <AuthView />}
        {activeView === 'checkout' && <CheckoutView />}
      </main>

      <CartCheckoutDrawer />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
                toast.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : toast.type === 'success'
                    ? 'border-[#C6DEC5] bg-[#EEF5EE] text-[#132217]'
                    : 'border-[#E2E8E1] bg-white text-[#132217]'
              }`}
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}

      {/* Clean Editorial Footer */}
      <footer className="border-t border-[#E2E8E1] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-[#526356] sm:flex-row sm:items-center sm:px-6">
          <div>
            <span className="font-display text-sm font-semibold text-[#132217]">RaithaConnect</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Direct Farmer-to-Consumer Agricultural Marketplace for Karnataka</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('marketplace')}
              className="cursor-pointer hover:text-[#132217]"
            >
              Marketplace
            </button>
            <button
              type="button"
              onClick={() => setActiveView('compare')}
              className="cursor-pointer hover:text-[#132217]"
            >
              Mandi & Price Comparison
            </button>
            <button
              type="button"
              onClick={() => setActiveView('auth')}
              className="cursor-pointer hover:text-[#132217]"
            >
              Farmer & Consumer Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}
