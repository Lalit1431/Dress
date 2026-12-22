"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePackage } from "@/components/shared/providers/PlatformProvider";
import { getConfiguredTenantSlug } from "@/lib/clientApi";
import {
  fetchCustomerSession,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
  requestCustomerPasswordReset,
  resetCustomerPassword,
  setCustomerCsrfToken,
  updateCustomerProfile,
  type CustomerAuthApiResult,
  type PublicCustomerProfile,
} from "@/lib/storefront/customer-auth";

interface CustomerAuthContextValue {
  customer: PublicCustomerProfile | null;
  authenticated: boolean;
  loading: boolean;
  isLiveAuthAvailable: boolean;
  refreshSession: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<CustomerAuthApiResult>;
  signUp: (payload: {
    fullName: string;
    email: string;
    mobile?: string;
    password: string;
    confirmPassword: string;
  }) => Promise<CustomerAuthApiResult>;
  signOut: () => Promise<CustomerAuthApiResult>;
  forgotPassword: (email: string) => Promise<CustomerAuthApiResult>;
  resetPassword: (payload: {
    token: string;
    password: string;
    confirmPassword: string;
  }) => Promise<CustomerAuthApiResult>;
  saveProfile: (payload: { fullName: string; mobile: string }) => Promise<CustomerAuthApiResult>;
}

const CustomerAuthContext = createContext<CustomerAuthContextValue | null>(null);

export function CustomerAuthProvider({ children }: { children: React.ReactNode }) {
  const { isDemoMode } = usePackage();
  const isLiveAuthAvailable = !isDemoMode && Boolean(getConfiguredTenantSlug());

  const [customer, setCustomer] = useState<PublicCustomerProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isLiveAuthAvailable);

  const refreshSession = useCallback(async () => {
    if (!isLiveAuthAvailable) {
      setCustomer(null);
      setCustomerCsrfToken(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await fetchCustomerSession();
    if (res.ok && res.data.authenticated && res.data.customer) {
      setCustomer(res.data.customer);
    } else {
      setCustomer(null);
      setCustomerCsrfToken(null);
    }
    setLoading(false);
  }, [isLiveAuthAvailable]);

  useEffect(() => {
    if (!isLiveAuthAvailable) return;
    let cancelled = false;
    void fetchCustomerSession().then((res) => {
      if (cancelled) return;
      if (res.ok && res.data.authenticated && res.data.customer) {
        setCustomer(res.data.customer);
      } else {
        setCustomer(null);
        setCustomerCsrfToken(null);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isLiveAuthAvailable]);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await loginCustomer({ email, password });
    if (res.ok && res.data.customer) {
      setCustomer(res.data.customer);
    }
    return res;
  }, []);

  const signUp = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      mobile?: string;
      password: string;
      confirmPassword: string;
    }) => registerCustomer(payload),
    []
  );

  const signOut = useCallback(async () => {
    const res = await logoutCustomer();
    if (res.ok) {
      setCustomer(null);
    }
    return res;
  }, []);

  const forgotPassword = useCallback(
    async (email: string) => requestCustomerPasswordReset({ email }),
    []
  );

  const resetPassword = useCallback(
    async (payload: { token: string; password: string; confirmPassword: string }) => {
      const res = await resetCustomerPassword(payload);
      if (res.ok) {
        setCustomer(null);
        setCustomerCsrfToken(null);
      }
      return res;
    },
    []
  );

  const saveProfile = useCallback(async (payload: { fullName: string; mobile: string }) => {
    const res = await updateCustomerProfile(payload);
    if (res.ok && res.data.customer) {
      setCustomer(res.data.customer);
    } else if (res.status === 401) {
      setCustomer(null);
      setCustomerCsrfToken(null);
    }
    return res;
  }, []);

  const value = useMemo<CustomerAuthContextValue>(
    () => ({
      customer,
      authenticated: Boolean(customer),
      loading,
      isLiveAuthAvailable,
      refreshSession,
      signIn,
      signUp,
      signOut,
      forgotPassword,
      resetPassword,
      saveProfile,
    }),
    [
      customer,
      loading,
      isLiveAuthAvailable,
      refreshSession,
      signIn,
      signUp,
      signOut,
      forgotPassword,
      resetPassword,
      saveProfile,
    ]
  );

  return <CustomerAuthContext.Provider value={value}>{children}</CustomerAuthContext.Provider>;
}

export function useCustomerAuth() {
  const ctx = useContext(CustomerAuthContext);
  if (!ctx) {
    throw new Error("useCustomerAuth must be used inside CustomerAuthProvider.");
  }
  return ctx;
}
