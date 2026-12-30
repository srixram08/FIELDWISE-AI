import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { DEMO_ASSETS } from '../shared/demoData.ts';
import type { UserRole } from '../shared/types.ts';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

const DEMO_ACCOUNTS: Array<{ role: UserRole; label: string }> = [
  { role: 'worker', label: 'Worker' },
  { role: 'supervisor', label: 'Supervisor' },
  { role: 'reviewer', label: 'Reviewer' },
  { role: 'admin', label: 'Admin' },
];

const CHECKLIST_STAGES = [
  { code: 'R01', label: 'Label' },
  { code: 'R02', label: 'Lights' },
  { code: 'R03', label: 'Shell' },
  { code: 'R04', label: 'Notes' },
  { code: 'R05', label: 'Sign' },
];

function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please try again or use a demo account below.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in Firebase Authentication yet. Please sign in with Google or use a demo account below.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return err instanceof Error
        ? err.message
        : 'Sign-in could not be completed. Please try again or use a demo account below.';
  }
}

export function LoginPage() {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, enterDemoMode } = useApp();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your email address and password.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(fullName, email, password);
      }
      navigate('/dashboard');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      navigate('/dashboard');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleDemoEnter = (role: UserRole) => {
    enterDemoMode(role);
    navigate(role === 'reviewer' ? '/review' : '/dashboard');
  };

  return (
    <div className="min-h-screen w-full bg-[#EEF0F2] flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-[1120px] rounded-[28px] overflow-hidden bg-white border border-[#E2E5E9] shadow-[0_24px_64px_-24px_rgba(20,24,29,0.22)] grid lg:grid-cols-12 min-h-[650px]">
        {/* Left Auth Column */}
        <section className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-9 lg:p-10">
          {/* Top Brand Mark */}
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center px-3.5 py-1.5 rounded-full border border-[#E2E5E9] bg-[#F6F7F8] text-sm font-black tracking-tight text-[#14181D] hover:border-[#CFD4DC] transition-colors whitespace-nowrap shrink-0"
            >
              FIELDWISE&nbsp;<span className="text-[#EA580C]">AI</span>
            </Link>
            <Link
              to="/"
              aria-label="Back to overview"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#F6F7F8] border border-[#E2E5E9] text-[#14181D] hover:bg-[#EEF0F2] transition-colors"
            >
              <X className="w-4 h-4" />
            </Link>
          </div>

          {/* Sign-In Form */}
          <div className="my-8 lg:my-auto max-w-[340px] mx-auto w-full">
            <div className="text-center mb-6">
              <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#14181D] text-balance">
                {mode === 'signin' ? 'Sign in to FIELDWISE AI' : 'Create your account'}
              </h1>
              <p className="mt-1.5 text-xs text-[#636C78]">
                Voice. Vision. Verification. Evidence.
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-800 leading-relaxed">
                {error}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block text-[11px] font-medium text-[#464E59] mb-1 pl-1">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Arjun Subramanian"
                    autoComplete="name"
                    className="w-full h-11 px-4 rounded-full bg-[#F6F7F8] border border-[#E2E5E9] text-sm text-[#14181D] placeholder:text-[#8C95A2] focus:outline-none focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/15 transition-colors"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-[11px] font-medium text-[#464E59] mb-1 pl-1">
                  Email / Username
                </label>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  autoComplete="email"
                  required
                  className="w-full h-11 px-4 rounded-full bg-[#F6F7F8] border border-[#E2E5E9] text-sm text-[#14181D] placeholder:text-[#8C95A2] focus:outline-none focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/15 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-[11px] font-medium text-[#464E59] mb-1 pl-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••"
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    required
                    className="w-full h-11 pl-4 pr-11 rounded-full bg-[#F6F7F8] border border-[#E2E5E9] text-sm text-[#14181D] placeholder:text-[#8C95A2] focus:outline-none focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/15 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#636C78] hover:text-[#14181D]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 mt-1 rounded-full bg-[#EA580C] hover:bg-[#D94E07] text-white text-sm font-semibold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14181D] focus-visible:ring-offset-2"
              >
                {loading
                  ? mode === 'signin'
                    ? 'Signing in…'
                    : 'Creating account…'
                  : mode === 'signin'
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>

            {/* Google Sign-In */}
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={loading}
              className="mt-3 w-full h-10 rounded-full bg-white hover:bg-[#F6F7F8] border border-[#CFD4DC] text-[#14181D] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <GoogleMark />
              <span>Continue with Google</span>
            </button>

            <div className="mt-3 text-center text-[11px] text-[#636C78]">
              {mode === 'signin' ? (
                <>
                  New to FIELDWISE AI?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError('');
                    }}
                    className="font-semibold text-[#14181D] underline underline-offset-2 hover:text-[#EA580C]"
                  >
                    Create account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError('');
                    }}
                    className="font-semibold text-[#14181D] underline underline-offset-2 hover:text-[#EA580C]"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>

            {/* Compact Demo Accounts Down Below Sign In */}
            <div className="mt-6 pt-4 border-t border-[#E2E5E9]">
              <div className="flex items-center justify-between text-[11px] mb-2">
                <span className="font-semibold text-[#2F353D]">Demo accounts</span>
                <span className="font-mono text-[#636C78] text-[10px]">SIMULATED</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {DEMO_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.role}
                    type="button"
                    onClick={() => handleDemoEnter(acct.role)}
                    className="h-8 px-2 rounded-md border border-[#E2E5E9] bg-[#F6F7F8] hover:border-[#EA580C] hover:bg-[#FFF7ED] hover:text-[#9A3412] text-[#2F353D] text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <span>{acct.label}</span>
                    <ArrowRight className="w-2.5 h-2.5 opacity-60 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quiet Footer Row */}
          <div className="flex items-center justify-between gap-4 text-[11px] text-[#636C78]">
            <Link to="/" className="underline underline-offset-2 hover:text-[#14181D] whitespace-nowrap">
              Back to overview
            </Link>
            <span className="truncate">Non-certifying evidence tool</span>
          </div>
        </section>

        {/* Right Visual Showcase Column (FIELDWISE Graphite & Safety Orange) */}
        <section className="lg:col-span-7 p-3 sm:p-4 lg:pl-0 hidden lg:block">
          <div className="relative h-full min-h-[618px] rounded-[22px] overflow-hidden bg-[#14181D]">
            <img
              src={DEMO_ASSETS.heroFieldInspection}
              alt="Frontline engineer inspecting an industrial control panel with a tablet"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-[58%_center]"
            />

            {/* Measured dark graphite scrim */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D1014]/85 via-[#14181D]/20 to-[#0D1014]/35 pointer-events-none" />

            {/* Top-right Close Control */}
            <Link
              to="/"
              aria-label="Return to overview"
              className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/95 hover:bg-white text-[#14181D] flex items-center justify-center shadow-sm transition-colors"
            >
              <X className="w-4 h-4" />
            </Link>

            {/* Stacked Floating Inspection Cards */}
            <div className="absolute top-8 left-7 flex flex-col items-start pointer-events-none select-none">
              <div className="relative z-10 bg-[#EA580C] text-white rounded-2xl px-4 py-3 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.5)] min-w-[238px]">
                <div className="text-xs font-bold">R02 Indicator Verification</div>
                <div className="text-[11px] text-white/85 mt-0.5 font-mono">
                  Voice + photo cross-check
                </div>
              </div>
              <div className="-mt-2.5 ml-8 bg-[#14181D]/90 backdrop-blur-md text-white border border-white/15 rounded-2xl px-4 py-2.5 min-w-[218px]">
                <div className="text-[11px] font-semibold">Conflict Gate Active</div>
                <div className="text-[10px] text-slate-300 font-mono mt-0.5">
                  Escalates unresolved mismatch
                </div>
              </div>
            </div>

            {/* Bottom Checklist Stage Strip & Dossier Summary Card */}
            <div className="absolute bottom-7 left-7 right-7 flex flex-col items-start gap-3 pointer-events-none select-none">
              <div className="rounded-2xl bg-[#14181D]/70 backdrop-blur-md border border-white/15 px-4 py-3 grid grid-cols-5 gap-4 text-center text-white min-w-[300px]">
                {CHECKLIST_STAGES.map((stage, idx) => (
                  <div
                    key={stage.code}
                    className={idx === 1 ? 'text-[#FB923C]' : 'text-slate-200'}
                  >
                    <div className="text-[10px] font-medium opacity-75">{stage.label}</div>
                    <div className="text-sm font-mono font-bold tabular-nums mt-0.5">
                      {stage.code}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white text-[#14181D] rounded-2xl px-4 py-3 shadow-[0_16px_34px_-16px_rgba(0,0,0,0.5)] min-w-[260px]">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold">Evidence Dossier Ready</div>
                    <div className="text-[11px] text-[#636C78] font-mono mt-0.5">
                      SHA-256 sealed · Human review
                    </div>
                  </div>
                  <div className="flex -space-x-2 shrink-0">
                    <span className="w-7 h-7 rounded-full bg-[#14181D] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                      AS
                    </span>
                    <span className="w-7 h-7 rounded-full bg-[#EA580C] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                      MK
                    </span>
                    <span className="w-7 h-7 rounded-full bg-[#464E59] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                      SR
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
