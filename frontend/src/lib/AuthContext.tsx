import React, { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseEnabled, supabase } from './supabase';
import { apiGet, apiPatch } from './apiClient';
import { normalizeIndianPhoneE164 } from './validation';
import { AuthContext, type ClaimedSummary, type UserProfile } from './useAuth';

export type { UserRole, UserProfile, ClaimedSummary } from './useAuth';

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

    const res = await apiGet<{ profile: UserProfile | null; claimed: ClaimedSummary }>(
      '/api/account/me'
    );
    if (res.ok && res.data) {
      if (res.data.profile) setProfile(res.data.profile);
      if (res.data.claimed) setClaimedSummary(res.data.claimed);
      return;
    }

    // Fallback to direct Supabase profile read if backend is unreachable locally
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
    try {
      const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
      const url = env?.VITE_SUPABASE_URL?.trim();
      const key = env?.VITE_SUPABASE_ANON_KEY?.trim();
      if (url && key) {
        const res = await fetch(`${url}/auth/v1/settings`, {
          headers: { apikey: key },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          const settings = (await res.json()) as { external?: { google?: boolean } };
          if (settings.external?.google === false) {
            return {
              error:
                'Google Sign-In is currently disabled in Supabase Dashboard (Authentication → Providers → Google). Use Email & Password or enable Google OAuth in Supabase.',
            };
          }
        }
      }
    } catch {
      // Proceed to OAuth redirect if pre-check times out
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/login`,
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
            phone: normalizeIndianPhoneE164(phone),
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

  const sendPasswordReset = useCallback(async (email: string) => {
    if (!supabase) return { error: 'Supabase is not configured yet.' };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login?mode=reset`,
    });
    return error ? { error: error.message } : {};
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    if (!supabase) return { error: 'Supabase is not configured yet.' };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return error ? { error: error.message } : {};
  }, []);

  const updateProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!supabase || !session) return { error: 'Not authenticated.' };

      const res = await apiPatch<{ profile: UserProfile; claimed?: ClaimedSummary }>(
        '/api/account/me',
        updates
      );

      if (res.ok && res.data) {
        if (res.data.profile) setProfile(res.data.profile);
        if (res.data.claimed) setClaimedSummary(res.data.claimed);
        return {};
      }

      if (res.status !== 0) {
        return { error: res.message || 'Failed to update profile.' };
      }

      // Network fallback only when backend isn't running
      const safeUpdates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (updates.full_name !== undefined) safeUpdates.full_name = updates.full_name;
      if (updates.phone !== undefined) safeUpdates.phone = updates.phone;
      if (updates.company_name !== undefined) safeUpdates.company_name = updates.company_name;
      if (updates.gstin !== undefined) safeUpdates.gstin = updates.gstin;
      if (profile?.role !== 'admin' && (updates.role === 'customer' || updates.role === 'driver')) {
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
      return {};
    },
    [session, profile?.role]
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
        sendPasswordReset,
        updatePassword,
        updateProfile,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
