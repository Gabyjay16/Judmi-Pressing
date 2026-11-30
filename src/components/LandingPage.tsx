import React from 'react';
import {
  ArrowRight,
  Camera,
  LogIn,
  Shirt,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PWAInstallBanner } from './PWAInstallBanner';

interface LandingPageProps {
  onOpenCustomerLogin: () => void;
  onOpenWorkerAuth: () => void;
}

const FEATURES = [
  {
    title: 'Photo Records',
    description: 'Snap or upload photos of every dress in each laundry session.',
    icon: Camera,
    iconWrapClass: 'bg-orange-50 text-orange-600',
  },
  {
    title: 'AI Dress Analysis',
    description: 'Match a snapped dress to customer records using AI image comparison.',
    icon: Sparkles,
    iconWrapClass: 'bg-purple-50 text-purple-600',
  },
  {
    title: 'Profit Analytics',
    description: 'Track weekly and monthly profit with clear visual breakdowns.',
    icon: TrendingUp,
    iconWrapClass: 'bg-emerald-50 text-[#059669]',
  },
  {
    title: 'Session Tracking',
    description: 'Open and completed sessions with pricing for every customer.',
    icon: Shirt,
    iconWrapClass: 'bg-sky-50 text-sky-600',
  },
];

const STATS = [
  { value: 'Unlimited', label: 'Customer Records' },
  { value: 'Photo', label: 'Per Session' },
  { value: 'Real-time', label: 'Profit Tracking' },
  { value: 'AI', label: 'Dress Matching' },
];

export function LandingPage({ onOpenCustomerLogin, onOpenWorkerAuth }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      <PWAInstallBanner />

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
            onClick={onOpenWorkerAuth}
            className="min-h-[40px] inline-flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            Worker Login
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-8 sm:py-12 space-y-10">
        <section className="text-center space-y-5 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-100 px-3.5 py-1.5 text-xs font-bold text-[#0D9488]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI-Powered Dress Recognition</span>
          </div>

          <h1
            className="font-extrabold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance]"
            style={{ fontSize: 'clamp(2.15rem, 4.5vw, 3.25rem)' }}
          >
            Fresh laundry, smartly managed.
          </h1>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl mx-auto">
            Judmi Pressing tracks every customer, every session, and every dress — with photo
            records, profit analytics, and AI dress matching.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenCustomerLogin}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-6 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 active:scale-[0.99] transition-all whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>Customer Login</span>
            </button>

            <button
              type="button"
              onClick={onOpenWorkerAuth}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3 text-sm font-bold text-slate-800 shadow-2xs hover:bg-slate-50 active:scale-[0.99] transition-all whitespace-nowrap"
            >
              <span>Worker Login</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        <section aria-label="Platform features" className="space-y-3.5">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs flex items-start gap-4"
              >
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${feature.iconWrapClass}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900">{feature.title}</h2>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              </div>
            );
          })}
        </section>

        <section aria-label="Key capabilities" className="grid grid-cols-2 gap-3.5">
          {STATS.map((stat) => (
            <div
              key={stat.label}
              className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs text-center"
            >
              <div className="text-xl sm:text-2xl font-extrabold text-[#0D9488] tracking-tight">
                {stat.value}
              </div>
              <div className="text-xs sm:text-sm font-medium text-slate-500 mt-1">
                {stat.label}
              </div>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-slate-100 bg-white py-6 px-4 text-center">
        <p className="text-xs sm:text-sm font-medium text-slate-500">
          Judmi Pressing — Fresh laundry, smartly managed.
        </p>
      </footer>
    </div>
  );
}
