import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';

export type UserRole = 'customer' | 'driver' | 'admin';

export interface UserProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  company_name: string | null;
  gstin: string | null;
  role: UserRole;
  phone_verified?: boolean;
  pan_number?: string | null;
  billing_address?: string | null;
  billing_city?: string | null;
  billing_state?: string | null;
  billing_pincode?: string | null;
  default_gst_mode?: 'rcm_5' | 'fcm_12' | 'unregistered';
  whatsapp_opt_in?: boolean;
  email_opt_in?: boolean;
  created_at?: string;
}

export interface ClaimedSummary {
  bookingsClaimed: number;
  driversClaimed: number;
  enquiriesClaimed: number;
}

export interface AuthContextValue {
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
  sendPasswordReset: (email: string) => Promise<{ error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ error?: string }>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<{ error?: string }>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

