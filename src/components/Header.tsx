import React, { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { AppView, useApp } from '../context/AppContext.tsx';

export const Header: React.FC = () => {
  const {
    user,
    cart,
    activeView,
    setActiveView,
    setIsCartOpen,
    language,
    setLanguage,
    t,
    logout,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cartCount = cart?.itemCount ?? 0;

  const navItems: Array<{ view: AppView; label: string }> = [
    { view: 'marketplace', label: t.navMarketplace },
    { view: 'compare', label: t.navCompare },
    { view: 'orders', label: t.navOrders },
    { view: 'farmer', label: t.navFarmer },
    { view: 'admin', label: t.navAdmin },
  ];

  const handleNav = (view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  return (
    <div className="sticky top-0 z-40 border-b border-[#E2E8E1] bg-white/95 backdrop-blur-sm">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Single-element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('marketplace')}
          className="font-display text-xl font-semibold tracking-tight text-[#132217] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1B6B3A]"
        >
          {t.brand}
        </button>

        {/* Zone 2: Single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#526356]">
          {navItems.map((item) => {
            const isActive = activeView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                className={`whitespace-nowrap shrink-0 cursor-pointer py-1 transition-colors border-b-2 ${
                  isActive
                    ? 'border-[#1B6B3A] text-[#132217] font-semibold'
                    : 'border-transparent hover:text-[#132217] hover:border-[#C5D3C4]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {user && user.role === 'farmer' ? (
            <button
              type="button"
              onClick={() => handleNav('farmer')}
              className="whitespace-nowrap shrink-0 cursor-pointer rounded-lg bg-[#1B6B3A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#14532D]"
            >
              {t.navFarmer}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer rounded-lg bg-[#1B6B3A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#14532D]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>
                {t.cart} (<span className="font-mono-num">{cartCount}</span>)
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8E1] text-[#132217]"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Secondary Workspace Utility Bar (Language, Account & Role Controls) */}
      <div className="border-t border-[#EFF3EE] bg-[#F6F9F5]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs text-[#526356] sm:px-6">
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline">Karnataka Direct Harvest Network</span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <div className="inline-flex items-center rounded-md border border-[#DCE4DB] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  language === 'en' ? 'bg-[#1B6B3A] text-white' : 'text-[#526356] hover:text-[#132217]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('kn')}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  language === 'kn' ? 'bg-[#1B6B3A] text-white' : 'text-[#526356] hover:text-[#132217]'
                }`}
              >
                ಕನ್ನಡ
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <>
                <span className="truncate max-w-[220px] sm:max-w-none text-[#132217] font-medium">
                  {user.fullName || user.email}
                </span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{user.role}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => handleNav('auth')}
                  className="cursor-pointer font-medium text-[#1B6B3A] hover:underline whitespace-nowrap"
                >
                  Profile
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="cursor-pointer font-medium text-[#526356] hover:text-[#132217] whitespace-nowrap"
                >
                  {t.signOut}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('auth')}
                className="cursor-pointer font-semibold text-[#1B6B3A] hover:underline whitespace-nowrap"
              >
                {t.signIn} / Register (Farmer & Consumer)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[#E2E8E1] bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                className={`w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                  activeView === item.view
                    ? 'bg-[#EEF5EE] text-[#1B6B3A] font-semibold'
                    : 'text-[#132217] hover:bg-[#F6F9F5]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
};
