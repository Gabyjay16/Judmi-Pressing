import React from 'react';
import { ArrowRight, MessageCircle, Plus, Search, Users, X } from 'lucide-react';
import type { Customer, LaundrySession } from '../types/pressing';
import {
  filterCustomers,
  formatFCFA,
  formatWhatsAppUrl,
  getCustomerActivitySummary,
} from '../utils/pressingLogic';

interface CustomersTabProps {
  customers: Customer[];
  sessions: LaundrySession[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenAddCustomer: () => void;
  onSelectCustomer: (customerId: string) => void;
}

export function CustomersTab({
  customers,
  sessions,
  searchQuery,
  onSearchChange,
  onOpenAddCustomer,
  onSelectCustomer,
}: CustomersTabProps) {
  const filtered = filterCustomers(customers, sessions, searchQuery);

  return (
    <section aria-labelledby="customers-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 id="customers-heading" className="text-2xl font-extrabold tracking-tight text-slate-900">
            Customers
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage customer records and laundry sessions.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddCustomer}
          className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-5 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 active:scale-[0.99] transition-all whitespace-nowrap"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Add Customer</span>
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          aria-label="Search customers by name or phone number"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search by name or phone number..."
          className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-white pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Users className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {searchQuery ? 'No matching customers' : 'No customers yet'}
          </h2>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            {searchQuery
              ? `No customer matched "${searchQuery}". Try searching another name or phone number.`
              : 'Add your first customer to start tracking laundry sessions and garment photos.'}
          </p>
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="mt-4 min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Search
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAddCustomer}
              className="mt-4 min-h-[44px] rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2 text-sm font-semibold text-white"
            >
              Add First Customer
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((customer) => {
            const summary = getCustomerActivitySummary(customer, sessions);
            const initial = customer.name.trim().charAt(0).toUpperCase() || '?';

            return (
              <article
                key={customer.id}
                className="bg-white rounded-2xl border border-slate-100 p-4 shadow-2xs hover:border-teal-200/80 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectCustomer(customer.id)}
                  className="w-full text-left flex items-center gap-3.5 group"
                >
                  <div className="w-12 h-12 rounded-xl bg-[#0D9488] text-white font-extrabold text-lg flex items-center justify-center shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold text-slate-900 truncate group-hover:text-[#0D9488] transition-colors">
                      {customer.name}
                    </h2>
                    <p className="text-sm text-slate-500 tabular-nums">{customer.phone}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs text-slate-500 tabular-nums">
                      {summary.sessionCount} {summary.sessionCount === 1 ? 'session' : 'sessions'}
                    </div>
                    {summary.openCount > 0 && (
                      <div className="text-xs font-semibold text-[#D97706] tabular-nums">
                        {summary.openCount} open
                      </div>
                    )}
                  </div>
                </button>

                <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                    <span className="truncate">{summary.relativeDate}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatFCFA(summary.latestAmount)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={formatWhatsAppUrl(customer.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Chat with ${customer.name}`}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Chat</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => onSelectCustomer(customer.id)}
                      aria-label={`View ${customer.name}`}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-[#0D9488] hover:bg-teal-50 transition-colors whitespace-nowrap"
                    >
                      <span>View</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
