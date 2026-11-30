import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
} from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import { useToast } from '../lib/useToast';
import { useMetaSEO } from '../lib/useMetaSEO';

type AuthTab = 'email' | 'phone';

export const LoginPage: React.FC = () => {
  const {
    user,
    isConfigured,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPhoneOtp,
    verifyPhoneOtp,
  } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  useMetaSEO({
    title: 'Account Login & Sign Up | Shree Krishna Transport Network',
    description:
      'Sign in with Google, Email, or Mobile OTP to manage your truck bookings, fleet documents, and GST invoices.',
    canonicalPath: '/login',
  });

  const [tab, setTab] = useState<AuthTab>('email');
  const [isSignUp, setIsSignUp] = useState(false);
  const [role, setRole] = useState<'customer' | 'driver'>('customer');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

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
        if (!fullName.trim() || !/^[6-9]\d{9}$/.test(phone.trim())) {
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

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      toast.warning('Enter a valid 10-digit Indian mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      if (!otpSent) {
        const { error } = await sendPhoneOtp(phone);
        if (error) {
          toast.error(error, 'OTP Error');
          return;
        }
        setOtpSent(true);
        toast.success('6-digit OTP sent to your mobile number.', 'OTP Sent');
      } else {
        const { error } = await verifyPhoneOtp(phone, otpCode);
        if (error) {
          toast.error(error, 'Invalid OTP');
          return;
        }
        toast.success('Mobile verified! Loading your dashboard...', 'Signed In');
        navigate('/dashboard');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] bg-[#ECE6DD] py-10 md:py-16 px-4 flex items-center justify-center">
      <div className="w-full max-w-md bg-white border border-[#c5beb4] rounded-2xl shadow-xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EBF2F9] border border-[#0B3A66]/20 text-[#0B3A66] font-['Space_Mono'] text-[11px] font-bold uppercase tracking-wider">
            <ShieldCheck size={14} />
            <span>SKT Account Portal</span>
          </div>
          <h1 className="font-['Archivo_Narrow'] text-3xl font-extrabold uppercase text-[#1a1f1b]">
            {isSignUp ? 'Create Your Account' : 'Sign In to Your Account'}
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
              <code className="font-mono">frontend/.env</code> and run{' '}
              <code className="font-mono">supabase/schema.sql</code>.
            </div>
          </div>
        )}

        {/* Google OAuth Button */}
        <button
          type="button"
          onClick={handleGoogle}
          disabled={submitting || !isConfigured}
          className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl border-2 border-[#d8d0c3] hover:border-[#0B3A66] bg-white hover:bg-[#fbf9f6] font-['Manrope'] font-bold text-sm text-[#1a1f1b] transition-all disabled:opacity-50 cursor-pointer"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        <div className="relative flex items-center justify-center">
          <div className="border-t border-[#d8d0c3] w-full" />
          <span className="bg-white px-3 text-[11px] font-['Space_Mono'] uppercase text-[#6b786d] shrink-0">
            or use
          </span>
          <div className="border-t border-[#d8d0c3] w-full" />
        </div>

        {/* Auth Method Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#ECE6DD]">
          <button
            type="button"
            onClick={() => setTab('email')}
            className={`py-2 rounded-lg font-['Manrope'] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              tab === 'email'
                ? 'bg-[#0B3A66] text-white shadow-sm'
                : 'text-[#4A554C] hover:text-[#1a1f1b]'
            }`}
          >
            <Mail size={14} />
            <span>Email &amp; Password</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('phone')}
            className={`py-2 rounded-lg font-['Manrope'] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              tab === 'phone'
                ? 'bg-[#0B3A66] text-white shadow-sm'
                : 'text-[#4A554C] hover:text-[#1a1f1b]'
            }`}
          >
            <Phone size={14} />
            <span>Mobile OTP</span>
          </button>
        </div>

        {tab === 'email' ? (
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
                      className={`p-2.5 rounded-xl border text-xs font-['Manrope'] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        role === 'customer'
                          ? 'border-[#0B3A66] bg-[#EBF2F9] text-[#0B3A66]'
                          : 'border-[#d8d0c3] text-[#4A554C]'
                      }`}
                    >
                      <Package size={14} />
                      <span>Shipper / Customer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('driver')}
                      className={`p-2.5 rounded-xl border text-xs font-['Manrope'] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        role === 'driver'
                          ? 'border-[#0B3A66] bg-[#EBF2F9] text-[#0B3A66]'
                          : 'border-[#d8d0c3] text-[#4A554C]'
                      }`}
                    >
                      <Truck size={14} />
                      <span>Driver / Fleet</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b786d]" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ramesh Kumar"
                      className="sk-input pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                    10-Digit Mobile (links past bookings) *
                  </label>
                  <div className="relative">
                    <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b786d]" />
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="9876543210"
                      className="sk-input pl-10"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                Email Address *
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b786d]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="sk-input pl-10"
                />
              </div>
            </div>

            <div>
              <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                Password *
              </label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b786d]" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="sk-input pl-10"
                />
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
        ) : (
          <form onSubmit={handlePhoneSubmit} className="space-y-4">
            <div>
              <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                10-Digit Indian Mobile Number *
              </label>
              <div className="relative">
                <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6b786d]" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  disabled={otpSent}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="9876543210"
                  className="sk-input pl-10"
                />
              </div>
            </div>

            {otpSent && (
              <div>
                <label className="block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1">
                  6-Digit OTP *
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="sk-input text-center font-['Space_Mono'] tracking-[0.4em] text-base font-bold"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="w-full flex items-center justify-center gap-2 bg-[#F5B51B] hover:bg-[#E0A212] text-[#071F35] font-['Manrope'] font-extrabold text-xs uppercase tracking-wider py-3.5 rounded-xl shadow-md transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <>
                  <span>{otpSent ? 'Verify & Sign In' : 'Send OTP'}</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>

            {otpSent && (
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtpCode('');
                }}
                className="w-full text-center text-xs font-['Manrope'] text-[#0B3A66] font-bold underline cursor-pointer"
              >
                Change Mobile Number
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
