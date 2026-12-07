import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Truck,
  Package,
  Phone,
  Mail,
  Lock,
  User,
  ArrowRight,
  Loader2,
  ShieldCheck,
  AlertCircle,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../lib/useAuth';
import { useToast } from '../lib/useToast';
import { useSEO } from '../lib/useSEO';
import { isIndianMobile } from '../lib/validation';

type AuthTab = 'email' | 'forgot';

export const LoginPage: React.FC = () => {
  const {
    user,
    isConfigured,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    updatePassword,
  } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isRecoveryMode = searchParams.get('mode') === 'reset';

  useSEO({
    title: 'Account Login & Sign Up | Shree Krishna Transport Network',
    description:
      'Sign in with Google or Email & Password to manage your truck bookings, fleet documents, and GST invoices.',
    canonicalPath: '/login',
    noIndex: true,
  });

  const [tab, setTab] = useState<AuthTab>('email');
  const [isSignUp, setIsSignUp] = useState(false);
  const [role, setRole] = useState<'customer' | 'driver'>('customer');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const oauthErr =
      searchParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error_description') ||
      hashParams.get('error');
    if (oauthErr) {
      toast.error(oauthErr, 'Sign-In Error');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [searchParams, toast]);

  useEffect(() => {
    if (user && !isRecoveryMode) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, isRecoveryMode, navigate]);

  const handleGoogle = async () => {
    setSubmitting(true);
    const { error } = await signInWithGoogle();
    if (error) {
      toast.error(error, 'Google Sign-In Failed');
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (isSignUp) {
        if (!fullName.trim() || !isIndianMobile(phone)) {
          toast.warning('Please enter your full name and a 10-digit Indian mobile number.');
          return;
        }
        const { error, needsConfirmation } = await signUpWithEmail({
          email,
          password,
          fullName,
          phone,
          role,
        });
        if (error) {
          toast.error(error, 'Sign Up Error');
          return;
        }
        if (needsConfirmation) {
          toast.success(
            'Check your email inbox to confirm your account, then sign in.',
            'Verification Email Sent'
          );
          setIsSignUp(false);
        } else {
          toast.success('Account created! Welcome to Shree Krishna Transport.', 'Signed Up');
          navigate('/dashboard');
        }
      } else {
        const { error } = await signInWithEmail(email, password);
        if (error) {
          toast.error(error, 'Login Failed');
          return;
        }
        toast.success('Signed in successfully!', 'Welcome Back');
        navigate('/dashboard');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { error } = await sendPasswordReset(email);
      if (error) {
        toast.error(error, 'Reset Error');
        return;
      }
      toast.success('Password reset link sent to your email inbox.', 'Reset Email Sent');
      setTab('email');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.warning('Password must be at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await updatePassword(newPassword);
      if (error) {
        toast.error(error, 'Update Failed');
        return;
      }
      toast.success('Password updated! Redirecting to your dashboard...', 'Password Updated');
      navigate('/dashboard', { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  if (isRecoveryMode) {
    return (
      <div className="min-h-[80vh] bg-[#ECE6DD] py-8 sm:py-12 px-3.5 sm:px-4 flex items-center justify-center">
        <div className="w-full max-w-md bg-white border border-[#c5beb4] rounded-2xl shadow-xl p-5 sm:p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#EBF2F9] text-[#0B3A66] flex items-center justify-center mx-auto">
              <KeyRound size={24} />
            </div>
            <h1 className="font-['Archivo_Narrow'] text-2xl font-extrabold uppercase text-[#1a1f1b]">
              Set New Password
            </h1>
            <p className="font-['Manrope'] text-xs text-[#4A554C]">
              Choose a strong password for your Shree Krishna Transport account.
            </p>
          </div>
          <form onSubmit={handlePasswordUpdate} className="space-y-4">
            <div>
              <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                New Password *
              </label>
              <div className="flex items-center gap-3 w-full bg-[#F7F5F0] border-[1.5px] border-[#C5BEB4] rounded-lg px-3.5 focus-within:border-[#0B3A66] focus-within:bg-white focus-within:ring-[3px] focus-within:ring-[#0B3A66]/15 transition-all">
                <Lock size={15} className="shrink-0 text-[#6b786d]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full py-3 bg-transparent border-0 outline-none font-['Manrope'] text-base sm:text-sm text-[#1a1f1b] placeholder:text-[#6b786d]/75"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="text-[#6b786d] hover:text-[#1a1f1b] p-1 shrink-0 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Updating...' : 'Save New Password'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] bg-[#ECE6DD] py-6 sm:py-10 md:py-16 px-3.5 sm:px-4 flex items-center justify-center">
      <div className="w-full max-w-md bg-white border border-[#c5beb4] rounded-2xl shadow-xl p-5 sm:p-8 space-y-5 sm:space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EBF2F9] border border-[#0B3A66]/20 text-[#0B3A66] font-['Space_Mono'] text-[11px] font-bold uppercase tracking-wider">
            <ShieldCheck size={14} />
            <span>SKT Account Portal</span>
          </div>
          <h1 className="font-['Archivo_Narrow'] text-2xl sm:text-3xl font-extrabold uppercase text-[#1a1f1b] leading-tight">
            {tab === 'forgot'
              ? 'Reset Password'
              : isSignUp
                ? 'Create Your Account'
                : 'Sign In to Your Account'}
          </h1>
          <p className="font-['Manrope'] text-xs text-[#4A554C]">
            Access your past bookings, truck registrations, KYC uploads, and GST records.
          </p>
        </div>

        {!isConfigured && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex items-start gap-2.5 text-xs font-['Manrope'] text-amber-900">
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-700" />
            <div>
              <strong>Supabase not configured yet:</strong> Add{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">VITE_SUPABASE_ANON_KEY</code> in{' '}
              <code className="font-mono">frontend/.env</code>.
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={submitting || !isConfigured}
          className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl border-2 border-[#d8d0c3] hover:border-[#0B3A66] bg-white hover:bg-[#fbf9f6] font-['Manrope'] font-bold text-sm text-[#1a1f1b] transition-all disabled:opacity-50 cursor-pointer"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
          </svg>
          <span>Continue with Google</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-[#d8d0c3]" />
          <span className="text-[10px] sm:text-[11px] font-['Space_Mono'] uppercase text-[#6b786d] whitespace-nowrap">
            or use email &amp; password
          </span>
          <div className="flex-1 h-px bg-[#d8d0c3]" />
        </div>

        {tab === 'forgot' ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                Registered Email Address *
              </label>
              <div className="flex items-center gap-3 w-full bg-[#F7F5F0] border-[1.5px] border-[#C5BEB4] rounded-lg px-3.5 focus-within:border-[#0B3A66] focus-within:bg-white focus-within:ring-[3px] focus-within:ring-[#0B3A66]/15 transition-all">
                <Mail size={15} className="shrink-0 text-[#6b786d]" />
                <input
                  type="email"
                  required
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full py-3 bg-transparent border-0 outline-none font-['Manrope'] text-base sm:text-sm text-[#1a1f1b] placeholder:text-[#6b786d]/75"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="w-full flex items-center justify-center gap-2 bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase tracking-wider py-3.5 rounded-xl shadow-md transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <span>Send Reset Link</span>}
            </button>

            <button
              type="button"
              onClick={() => setTab('email')}
              className="w-full text-center text-xs font-['Manrope'] text-[#0B3A66] font-bold underline cursor-pointer"
            >
              ← Back to Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {isSignUp && (
              <>
                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1.5">
                    Account Type
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRole('customer')}
                      className={`p-2.5 rounded-xl border text-[11px] sm:text-xs font-['Manrope'] font-bold flex items-center justify-center gap-1.5 leading-tight cursor-pointer ${
                        role === 'customer'
                          ? 'border-[#0B3A66] bg-[#EBF2F9] text-[#0B3A66]'
                          : 'border-[#d8d0c3] text-[#4A554C]'
                      }`}
                    >
                      <Package size={14} className="shrink-0" />
                      <span>Shipper / Customer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('driver')}
                      className={`p-2.5 rounded-xl border text-[11px] sm:text-xs font-['Manrope'] font-bold flex items-center justify-center gap-1.5 leading-tight cursor-pointer ${
                        role === 'driver'
                          ? 'border-[#0B3A66] bg-[#EBF2F9] text-[#0B3A66]'
                          : 'border-[#d8d0c3] text-[#4A554C]'
                      }`}
                    >
                      <Truck size={14} className="shrink-0" />
                      <span>Driver / Fleet</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    Full Name *
                  </label>
                  <div className="flex items-center gap-3 w-full bg-[#F7F5F0] border-[1.5px] border-[#C5BEB4] rounded-lg px-3.5 focus-within:border-[#0B3A66] focus-within:bg-white focus-within:ring-[3px] focus-within:ring-[#0B3A66]/15 transition-all">
                    <User size={15} className="shrink-0 text-[#6b786d]" />
                    <input
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ramesh Kumar"
                      className="w-full py-3 bg-transparent border-0 outline-none font-['Manrope'] text-base sm:text-sm text-[#1a1f1b] placeholder:text-[#6b786d]/75"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    10-Digit Mobile (links past bookings) *
                  </label>
                  <div className="flex items-center gap-3 w-full bg-[#F7F5F0] border-[1.5px] border-[#C5BEB4] rounded-lg px-3.5 focus-within:border-[#0B3A66] focus-within:bg-white focus-within:ring-[3px] focus-within:ring-[#0B3A66]/15 transition-all">
                    <Phone size={15} className="shrink-0 text-[#6b786d]" />
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="9876543210"
                      className="w-full py-3 bg-transparent border-0 outline-none font-['Space_Mono'] text-base sm:text-sm text-[#1a1f1b] placeholder:text-[#6b786d]/75"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                Email Address *
              </label>
              <div className="flex items-center gap-3 w-full bg-[#F7F5F0] border-[1.5px] border-[#C5BEB4] rounded-lg px-3.5 focus-within:border-[#0B3A66] focus-within:bg-white focus-within:ring-[3px] focus-within:ring-[#0B3A66]/15 transition-all">
                <Mail size={15} className="shrink-0 text-[#6b786d]" />
                <input
                  type="email"
                  required
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full py-3 bg-transparent border-0 outline-none font-['Manrope'] text-base sm:text-sm text-[#1a1f1b] placeholder:text-[#6b786d]/75"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest">
                  Password *
                </label>
                {!isSignUp && (
                  <button
                    type="button"
                    onClick={() => setTab('forgot')}
                    className="text-[11px] font-['Manrope'] font-bold text-[#0B3A66] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3 w-full bg-[#F7F5F0] border-[1.5px] border-[#C5BEB4] rounded-lg px-3.5 focus-within:border-[#0B3A66] focus-within:bg-white focus-within:ring-[3px] focus-within:ring-[#0B3A66]/15 transition-all">
                <Lock size={15} className="shrink-0 text-[#6b786d]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full py-3 bg-transparent border-0 outline-none font-['Manrope'] text-base sm:text-sm text-[#1a1f1b] placeholder:text-[#6b786d]/75"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="text-[#6b786d] hover:text-[#1a1f1b] p-1 shrink-0 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="w-full flex items-center justify-center gap-2 bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase tracking-wider py-3.5 rounded-xl shadow-md transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <>
                  <span>{isSignUp ? 'Create Account' : 'Sign In'}</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>

            <p className="text-center text-xs font-['Manrope'] text-[#4A554C]">
              {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
              <button
                type="button"
                onClick={() => setIsSignUp(!isSignUp)}
                className="text-[#0B3A66] font-bold underline cursor-pointer"
              >
                {isSignUp ? 'Sign In' : 'Sign Up'}
              </button>
            </p>
          </form>
        )}

        <div className="pt-3 border-t border-[#e8e1d5] text-center">
          <Link
            to="/track"
            className="text-[11px] font-['Manrope'] font-bold text-[#4A554C] hover:text-[#0B3A66] transition-colors"
          >
            Just checking shipment status? <span className="underline text-[#0B3A66]">Track without signing in →</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
