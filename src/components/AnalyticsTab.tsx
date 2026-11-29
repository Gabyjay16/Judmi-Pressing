import React, { useState } from 'react';
import { Box, Calendar, DollarSign, TrendingUp } from 'lucide-react';
import type { AnalyticsRange, CustomDateRange, Customer, LaundrySession } from '../types/pressing';
import {
  computeAnalytics,
  filterSessionsByRange,
  formatFCFA,
} from '../utils/pressingLogic';

interface AnalyticsTabProps {
  customers: Customer[];
  sessions: LaundrySession[];
  onSelectCustomer: (customerId: string) => void;
}

const FILTER_OPTIONS: Array<{ id: AnalyticsRange; label: string }> = [
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'custom', label: 'Custom' },
  { id: 'all', label: 'All Time' },
];

export function AnalyticsTab({
  customers,
  sessions,
  onSelectCustomer,
}: AnalyticsTabProps) {
  const [range, setRange] = useState<AnalyticsRange>('week');
  const [customRange, setCustomRange] = useState<CustomDateRange>({
    startDate: '2026-11-01',
    endDate: '2026-11-29',
  });

  const metrics = computeAnalytics(sessions, range, customRange);
  const rangedSessions = filterSessionsByRange(sessions, range, customRange);

  const revenueByCustomer = customers
    .map((c) => {
      const custSessions = rangedSessions.filter((s) => s.customerId === c.id);
      return {
        customer: c,
        revenue: custSessions.reduce((sum, s) => sum + s.price, 0),
        count: custSessions.length,
      };
    })
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.revenue - a.revenue);

  const maxCustomerRevenue = Math.max(1, ...revenueByCustomer.map((r) => r.revenue));

  return (
    <section aria-labelledby="analytics-heading" className="space-y-5">
      <div>
        <h1 id="analytics-heading" className="text-2xl font-extrabold tracking-tight text-slate-900">
          Analytics
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Track your profit, revenue, and session activity.
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1.5 sm:gap-2" role="group" aria-label="Time range filter">
        {FILTER_OPTIONS.map((opt) => {
          const isActive = range === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              aria-pressed={isActive}
              className={`min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-gradient-to-r from-[#0D9488] to-[#0891B2] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {range === 'custom' && (
        <div className="bg-white rounded-2xl border border-slate-100 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="analytics-start-date" className="block text-xs font-semibold text-slate-600 mb-1">
              Start Date
            </label>
            <input
              id="analytics-start-date"
              type="date"
              value={customRange.startDate}
              onChange={(e) => setCustomRange((prev) => ({ ...prev, startDate: e.target.value }))}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-[#0D9488] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="analytics-end-date" className="block text-xs font-semibold text-slate-600 mb-1">
              End Date
            </label>
            <input
              id="analytics-end-date"
              type="date"
              value={customRange.endDate}
              onChange={(e) => setCustomRange((prev) => ({ ...prev, endDate: e.target.value }))}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-[#0D9488] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatFCFA(metrics.revenue)}
            </div>
            <div className="text-sm font-medium text-slate-500">Revenue</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#D1FAE5] text-[#059669] flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatFCFA(metrics.profit)}
            </div>
            <div className="text-sm font-medium text-slate-500">Profit</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <Box className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {metrics.totalSessions}
            </div>
            <div className="text-sm font-medium text-slate-500">Sessions</div>
            <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {metrics.completedSessions} done, {metrics.openSessions} open
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 whitespace-nowrap">Customer Breakdown</h2>
          <span className="text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap">
            Avg {formatFCFA(metrics.averageTicket)} / session
          </span>
        </div>

        {revenueByCustomer.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">
            No sessions recorded in the selected date range.
          </p>
        ) : (
          <div className="space-y-3">
            {revenueByCustomer.map(({ customer, revenue, count }) => {
              const pct = Math.round((revenue / maxCustomerRevenue) * 100);
              return (
                <button
                  key={customer.id}
                  type="button"
                  onClick={() => onSelectCustomer(customer.id)}
                  className="w-full text-left group"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-slate-800 group-hover:text-[#0D9488] transition-colors">
                      {customer.name}{' '}
                      <span className="font-normal text-slate-400 tabular-nums">
                        ({count} {count === 1 ? 'session' : 'sessions'})
                      </span>
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatFCFA(revenue)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0D9488] to-[#0891B2] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
