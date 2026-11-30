import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { API_BASE_URL, isSupabaseEnabled, supabase } from './supabase';

export type UserRole = 'customer' | 'driver' | 'admin';

export interface UserProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  company_name: string | null;
  gstin: string | null;
  role: UserRole;
  created_at?: string;
}

export interface ClaimedSummary {
  bookingsClaimed: number;
  driversClaimed: number;
  enquiriesClaimed: number;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  isConfigured: boolean;
  claimedSummary: ClaimedSummary | null;
  signInWithGoogle: () => Promise<{ error?: string }>;
  signInWithEmail: (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithEmail: (params: {
    email: string;
    password: string;
    fullName: string;
    phone: string;
    role: 'customer' | 'driver';
  }) => Promise<{ error?: string; needsConfirmation?: boolean }>;
  sendPhoneOtp: (phone: string) => Promise<{ error?: string }>;
  verifyPhoneOtp: (phone: string, token: string) => Promise<{ error?: string }>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<{ error?: string }>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const normalizeIndianPhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  return phone.startsWith('+') ? phone : `+${digits}`;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(isSupabaseEnabled);
  const [claimedSummary, setClaimedSummary] = useState<ClaimedSummary | null>(null);

  const syncProfileAndClaim = useCallback(async (activeSession: Session | null) => {
    if (!activeSession || !supabase) {
      setProfile(null);
      setClaimedSummary(null);
      return;
    }

    // Prefer backend /api/account/me when API_BASE_URL is configured
    if (API_BASE_URL) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/account/me`, {
          headers: { Authorization: `Bearer ${activeSession.access_token}` },
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.data?.profile) setProfile(json.data.profile);
          if (json?.data?.claimed) setClaimedSummary(json.data.claimed);
          return;
        }
      } catch {
        // Fall through to direct Supabase query
      }
    }

    const { data: prof } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', activeSession.user.id)
      .maybeSingle();

    if (prof) {
      setProfile(prof as UserProfile);
    } else {
      setProfile({
        id: activeSession.user.id,
        full_name:
          (activeSession.user.user_metadata?.full_name as string) ||
          (activeSession.user.user_metadata?.name as string) ||
          null,
        phone: activeSession.user.phone || null,
        email: activeSession.user.email || null,
        company_name: null,
        gstin: null,
        role: 'customer',
      });
    }

    const { data: claimed } = await supabase.rpc('claim_guest_records', {
      p_user_id: activeSession.user.id,
      p_phone: prof?.phone || activeSession.user.phone || null,
      p_email: prof?.email || activeSession.user.email || null,
    });
    if (claimed) setClaimedSummary(claimed as ClaimedSummary);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      syncProfileAndClaim(data.session).finally(() => setLoading(false));
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void syncProfileAndClaim(nextSession);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [syncProfileAndClaim]);

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return { error: 'Supabase is not configured yet.' };
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });
    return error ? { error: error.message } : {};
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: 'Supabase is not configured yet.' };
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    return error ? { error: error.message } : {};
  }, []);

  const signUpWithEmail = useCallback(
    async ({
      email,
      password,
      fullName,
      phone,
      role,
    }: {
      email: string;
      password: string;
      fullName: string;
      phone: string;
      role: 'customer' | 'driver';
    }) => {
      if (!supabase) return { error: 'Supabase is not configured yet.' };
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            phone: normalizeIndianPhone(phone),
            role,
          },
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (error) return { error: error.message };
      return { needsConfirmation: !data.session };
    },
    []
  );

  const sendPhoneOtp = useCallback(async (phone: string) => {
    if (!supabase) return { error: 'Supabase is not configured yet.' };
    const { error } = await supabase.auth.signInWithOtp({
      phone: normalizeIndianPhone(phone),
    });
    return error ? { error: error.message } : {};
  }, []);

  const verifyPhoneOtp = useCallback(async (phone: string, token: string) => {
    if (!supabase) return { error: 'Supabase is not configured yet.' };
    const { error } = await supabase.auth.verifyOtp({
      phone: normalizeIndianPhone(phone),
      token: token.trim(),
      type: 'sms',
    });
    return error ? { error: error.message } : {};
  }, []);

  const updateProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!supabase || !session) return { error: 'Not authenticated.' };

      if (API_BASE_URL) {
        try {
          const res = await fetch(`${API_BASE_URL}/api/account/me`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify(updates),
          });
          const json = await res.json();
          if (!res.ok) return { error: json.message || 'Failed to update profile.' };
          if (json.data?.profile) setProfile(json.data.profile);
          if (json.data?.claimed) setClaimedSummary(json.data.claimed);
          return {};
        } catch {
          // Fall back to direct Supabase update
        }
      }

      const safeUpdates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (updates.full_name !== undefined) safeUpdates.full_name = updates.full_name;
      if (updates.phone !== undefined) safeUpdates.phone = updates.phone;
      if (updates.company_name !== undefined) safeUpdates.company_name = updates.company_name;
      if (updates.gstin !== undefined) safeUpdates.gstin = updates.gstin;
      if (updates.role === 'customer' || updates.role === 'driver') {
        safeUpdates.role = updates.role;
      }

      const { data, error } = await supabase
        .from('profiles')
        .update(safeUpdates)
        .eq('id', session.user.id)
        .select('*')
        .single();

      if (error) return { error: error.message };
      setProfile(data as UserProfile);
      await syncProfileAndClaim(session);
      return {};
    },
    [session, syncProfileAndClaim]
  );

  const refreshProfile = useCallback(async () => {
    await syncProfileAndClaim(session);
  }, [session, syncProfileAndClaim]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setClaimedSummary(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        isConfigured: isSupabaseEnabled,
        claimedSummary,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPhoneOtp,
        verifyPhoneOtp,
        updateProfile,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
