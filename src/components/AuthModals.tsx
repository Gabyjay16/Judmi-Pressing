import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Phone,
  Store,
  UserPlus,
  X,
} from 'lucide-react';
import type { Customer } from '../types/pressing';
import {
  findCustomerByPhone,
  normalizePhoneDigits,
  validateCustomerInput,
  validateWorkerAuthInput,
} from '../utils/pressingLogic';
import { BrandLogo } from './BrandLogo';

interface CustomerLoginModalProps {
  isOpen: boolean;
  customers: Customer[];
  onClose: () => void;
  onLoginSuccess: (customer: Customer) => void;
  onSwitchToSignUp: () => void;
}

export function CustomerLoginModal({
  isOpen,
  customers,
  onClose,
  onLoginSuccess,
  onSwitchToSignUp,
}: CustomerLoginModalProps) {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPhone('');
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = normalizePhoneDigits(phone);
    if (!digits) {
      setError('Please enter your phone number.');
      return;
    }

    const match = findCustomerByPhone(customers, phone);
    if (!match) {
      setError('No customer account found with that phone number. Tap "Create account" below to sign up.');
      return;
    }

    onLoginSuccess(match);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-login-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-100 shadow-xl p-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-teal-50 text-[#0D9488] flex items-center justify-center">
            <Phone className="w-5 h-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer login"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <h2 id="customer-login-title" className="text-xl font-extrabold text-slate-900">
          Customer Login
        </h2>
        <p className="text-sm text-slate-500 mt-1 leading-relaxed">
          Enter the phone number registered with us to view your sessions.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="customer-login-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
              Phone Number
            </label>
            <input
              id="customer-login-phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. 658997906"
              autoFocus
              className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
            />
            {error && <p className="mt-1.5 text-xs font-medium text-[#E11D48]">{error}</p>}
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity"
          >
            Log In
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-100 text-center text-sm text-slate-600">
          New customer?{' '}
          <button
            type="button"
            onClick={onSwitchToSignUp}
            className="font-bold text-[#0D9488] hover:underline"
          >
            Create account
          </button>
        </div>
      </div>
    </div>
  );
}

interface CustomerSignUpModalProps {
  isOpen: boolean;
  customers: Customer[];
  onClose: () => void;
  onBackToLogin: () => void;
  onCreateAccount: (name: string, phone: string) => Customer;
}

export function CustomerSignUpModal({
  isOpen,
  customers,
  onClose,
  onBackToLogin,
  onCreateAccount,
}: CustomerSignUpModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmPhone, setConfirmPhone] = useState('');
  const [errors, setErrors] = useState<{ name?: string; phone?: string; confirmPhone?: string }>({});

  useEffect(() => {
    if (isOpen) {
      setName('');
      setPhone('');
      setConfirmPhone('');
      setErrors({});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCustomerInput(name, phone);
    const nextErrors: { name?: string; phone?: string; confirmPhone?: string } = {
      ...check.errors,
    };

    const digits = normalizePhoneDigits(phone);
    const confirmDigits = normalizePhoneDigits(confirmPhone);
    if (!confirmDigits) {
      nextErrors.confirmPhone = 'Please confirm your phone number.';
    } else if (digits !== confirmDigits) {
      nextErrors.confirmPhone = 'Phone numbers do not match.';
    }

    if (!nextErrors.phone && findCustomerByPhone(customers, phone)) {
      nextErrors.phone = 'An account with this phone number already exists. Please log in instead.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onCreateAccount(name.trim(), digits);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-signup-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl border border-slate-100 shadow-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={onBackToLogin}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D9488] hover:underline py-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to login</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer sign-up"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="w-11 h-11 rounded-2xl bg-teal-50 text-[#0D9488] flex items-center justify-center mb-3">
          <UserPlus className="w-5 h-5" />
        </div>

        <h2 id="customer-signup-title" className="text-xl font-extrabold text-slate-900">
          Create Your Account
        </h2>
        <p className="text-sm text-slate-500 mt-1 leading-relaxed">
          Choose your laundry service and sign up to start tracking your dresses.
        </p>

        <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/60 p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0D9488] text-white flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#0D9488]">
              Selected Service
            </p>
            <p className="text-sm font-bold text-slate-900">
              Judmi Pressing <span className="font-medium text-slate-500 tabular-nums">(681597837)</span>
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="signup-full-name" className="block text-sm font-medium text-slate-700 mb-1">
              Full Name
            </label>
            <input
              id="signup-full-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g. John Doe"
              autoFocus
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
            />
            {errors.name && <p className="mt-1 text-xs font-medium text-[#E11D48]">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="signup-phone" className="block text-sm font-medium text-slate-700 mb-1">
              Phone Number
            </label>
            <input
              id="signup-phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
              }}
              placeholder="e.g. 671445419"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
            />
            {errors.phone && <p className="mt-1 text-xs font-medium text-[#E11D48]">{errors.phone}</p>}
          </div>

          <div>
            <label htmlFor="signup-confirm-phone" className="block text-sm font-medium text-slate-700 mb-1">
              Confirm Phone Number
            </label>
            <input
              id="signup-confirm-phone"
              type="tel"
              value={confirmPhone}
              onChange={(e) => {
                setConfirmPhone(e.target.value);
                if (errors.confirmPhone) setErrors((prev) => ({ ...prev, confirmPhone: undefined }));
              }}
              placeholder="Re-enter your phone number"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
            />
            {errors.confirmPhone && (
              <p className="mt-1 text-xs font-medium text-[#E11D48]">{errors.confirmPhone}</p>
            )}
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity"
          >
            Create Account
          </button>
        </form>
      </div>
    </div>
  );
}

interface WorkerAuthViewProps {
  onBack: () => void;
  onAuthenticated: (token: string, phone: string) => void;
}

export function WorkerAuthView({ onBack, onAuthenticated }: WorkerAuthViewProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [hasWorkers, setHasWorkers] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/auth/worker/status')
      .then((r) => {
        if (!r.ok) throw new Error('Worker account status could not be loaded.');
        return r.json();
      })
      .then((data: { hasWorkers?: boolean }) => {
        if (!active) return;
        const exists = Boolean(data?.hasWorkers);
        setHasWorkers(exists);
        if (!exists) {
          setMode('signup');
        }
      })
      .catch(() => {
        if (active) {
          setHasWorkers(true);
          setError('Could not check worker accounts. Please reload and try again.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const check = validateWorkerAuthInput(phone, password);
    if (!check.valid) {
      setError(check.errors.phone || check.errors.password || 'Please check your credentials.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/worker/login' : '/api/auth/worker/signup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: normalizePhoneDigits(phone),
          password,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        authenticated?: boolean;
        worker?: { phone?: string };
        error?: string;
      };
      if (!res.ok || (!data.token && !data.authenticated)) {
        setError(data.error || 'Authentication failed. Please try again.');
        setSubmitting(false);
        return;
      }
      onAuthenticated(data.token || 'cookie-session', data.worker?.phone || normalizePhoneDigits(phone));
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-5xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <BrandLogo size="md" />
            <span className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              Judmi Pressing
            </span>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-100 shadow-sm p-6 sm:p-8">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#0D9488] flex items-center justify-center mx-auto mb-4">
            <Store className="w-6 h-6" />
          </div>

          <div className="text-center">
            <h1 className="text-2xl font-extrabold text-slate-900">Worker Login</h1>
            <p className="text-sm text-slate-500 mt-1">
              Sign in to manage customers and sessions.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Worker authentication mode"
            className={`grid ${hasWorkers === true ? 'grid-cols-1' : 'grid-cols-2'} gap-1.5 p-1 rounded-xl bg-slate-100 mt-6`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`min-h-[40px] rounded-lg text-sm font-bold transition-colors ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Login
            </button>
            {hasWorkers !== true && (
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                disabled={hasWorkers === null}
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
                className={`min-h-[40px] rounded-lg text-sm font-bold transition-colors disabled:opacity-50 ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign Up
              </button>
            )}
          </div>

          {hasWorkers === false && mode === 'signup' && (
            <div className="mt-4 rounded-xl border border-teal-100 bg-teal-50/70 px-3.5 py-2.5 text-xs font-medium text-[#0D9488]">
              Create your first worker account below to manage Judmi Pressing customers and sessions.
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            <div>
              <label htmlFor="worker-phone-input" className="block text-sm font-medium text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                id="worker-phone-input"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g. 681597837"
                autoFocus
                className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
              />
            </div>

            <div>
              <label htmlFor="worker-password-input" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="worker-password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={8}
                  maxLength={128}
                  required
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Enter your password"
                  className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-slate-50/70 pl-3.5 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-medium text-[#E11D48]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 transition-opacity"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{mode === 'login' ? 'Logging in...' : 'Creating account...'}</span>
                </>
              ) : (
                <span>{mode === 'login' ? 'Log In' : 'Create Account'}</span>
              )}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 text-center text-sm text-slate-600">
            {mode === 'login' ? (
              hasWorkers === false ? (
                <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError('');
                  }}
                  className="font-bold text-[#0D9488] hover:underline"
                >
                  Sign up here
                </button>
                </>
              ) : hasWorkers === true ? (
                'Worker account found? Log in with your phone number and password.'
              ) : (
                'Checking worker accounts…'
              )
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className="font-bold text-[#0D9488] hover:underline"
                >
                  Log in here
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
