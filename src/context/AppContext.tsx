import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { Language, translations } from '../i18n/translations.ts';
import { AppUser, CartData } from '../types/index.ts';

export type AppView =
  | 'marketplace'
  | 'compare'
  | 'orders'
  | 'farmer'
  | 'admin'
  | 'auth'
  | 'checkout';

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  user: AppUser | null;
  authToken: string | null;
  authLoading: boolean;
  cart: CartData | null;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof translations)['en'];
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  setSession: (token: string, user: AppUser) => void;
  loginWithGoogle: () => Promise<AppUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<AppUser | null>;
  refreshCart: () => Promise<void>;
  addToCart: (productId: number, quantity: number) => Promise<void>;
  updateCartItem: (itemId: number, quantity: number) => Promise<void>;
  removeCartItem: (itemId: number) => Promise<void>;
  toasts: ToastMessage[];
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<CartData | null>(null);
  const [activeView, setActiveView] = useState<AppView>('marketplace');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [language, setLanguage] = useState<Language>('en');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, options: RequestInit = {}, overrideToken?: string): Promise<T> => {
      const tokenToUse = overrideToken ?? authToken;
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
      }
      if (tokenToUse) {
        headers.set('Authorization', `Bearer ${tokenToUse}`);
      }
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [authToken]
  );

  const refreshCartWithToken = useCallback(
    async (token: string | null) => {
      if (!token) {
        setCart(null);
        return;
      }
      try {
        const res = await fetch('/api/cart', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as CartData;
          setCart(data);
        }
      } catch {
        // Ignore silent cart refresh error
      }
    },
    []
  );

  const refreshCart = useCallback(async () => {
    await refreshCartWithToken(authToken);
  }, [authToken, refreshCartWithToken]);

  const refreshMe = useCallback(async (): Promise<AppUser | null> => {
    if (!authToken) return null;
    const data = await apiFetch<{ user: AppUser }>('/api/auth/me');
    setUser(data.user);
    return data.user;
  }, [authToken, apiFetch]);

  const setSession = useCallback(
    (token: string, nextUser: AppUser) => {
      setAuthToken(token);
      setUser(nextUser);
      void refreshCartWithToken(token);
    },
    [refreshCartWithToken]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          setAuthToken(idToken);
          const res = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (res.ok) {
            const data = (await res.json()) as { user: AppUser };
            setUser(data.user);
            await refreshCartWithToken(idToken);
          }
        } catch (err) {
          console.error('Firebase session sync error:', err);
        }
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, [refreshCartWithToken]);

  const loginWithGoogle = useCallback(async (): Promise<AppUser> => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await cred.user.getIdToken();
    setAuthToken(idToken);
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    const data = (await res.json()) as { user: AppUser; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Google Sign-In failed');
    }
    setUser(data.user);
    await refreshCartWithToken(idToken);
    return data.user;
  }, [refreshCartWithToken]);

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed in with Firebase
    }
    setAuthToken(null);
    setUser(null);
    setCart(null);
    setActiveView('marketplace');
    notify('Signed out of RaithaConnect.', 'info');
  }, [notify]);

  const addToCart = useCallback(
    async (productId: number, quantity: number) => {
      if (!authToken) {
        setActiveView('auth');
        notify('Please sign in or register as a consumer to add produce to your cart.', 'info');
        return;
      }
      const data = await apiFetch<CartData>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ productId, quantity }),
      });
      setCart(data);
      notify('Added to your basket.', 'success');
    },
    [authToken, apiFetch, notify]
  );

  const updateCartItem = useCallback(
    async (itemId: number, quantity: number) => {
      const data = await apiFetch<CartData>(`/api/cart/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      });
      setCart(data);
    },
    [apiFetch]
  );

  const removeCartItem = useCallback(
    async (itemId: number) => {
      const data = await apiFetch<CartData>(`/api/cart/items/${itemId}`, {
        method: 'DELETE',
      });
      setCart(data);
    },
    [apiFetch]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        authToken,
        authLoading,
        cart,
        activeView,
        setActiveView,
        isCartOpen,
        setIsCartOpen,
        language,
        setLanguage,
        t: translations[language],
        apiFetch,
        setSession,
        loginWithGoogle,
        logout,
        refreshMe,
        refreshCart,
        addToCart,
        updateCartItem,
        removeCartItem,
        toasts,
        notify,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
