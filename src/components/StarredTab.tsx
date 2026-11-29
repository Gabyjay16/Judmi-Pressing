import React from 'react';
import { Calendar, CheckCircle2, ChevronRight, Clock, Star } from 'lucide-react';
import type { Customer, LaundrySession } from '../types/pressing';
import { formatFCFA, formatShortDate } from '../utils/pressingLogic';

interface StarredTabProps {
  customers: Customer[];
  sessions: LaundrySession[];
  onUnstar: (sessionId: string) => void;
  onOpenSession: (customerId: string, sessionId: string) => void;
}

export function StarredTab({
  customers,
  sessions,
  onUnstar,
  onOpenSession,
}: StarredTabProps) {
  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const starredSessions = [...sessions]
    .filter((s) => s.starred)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <section aria-labelledby="starred-heading" className="space-y-4">
      <div>
        <h1 id="starred-heading" className="text-2xl font-extrabold tracking-tight text-slate-900">
          Starred Sessions
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Quick access to sessions you&apos;ve marked as important.
        </p>
      </div>

      {starredSessions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF9C3] text-[#CA8A04] flex items-center justify-center mx-auto mb-3">
            <Star className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">No starred sessions</h2>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            Tap the star icon on any laundry session to pin VIP garments, express orders, or special care instructions here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {starredSessions.map((session) => {
            const customer = customerMap.get(session.customerId);
            if (!customer) return null;
            const isOpen = session.status === 'open';
            const initial = customer.name.trim().charAt(0).toUpperCase() || '?';

            return (
              <article
                key={session.id}
                className="bg-white rounded-2xl border border-slate-100 p-4 shadow-2xs flex flex-col justify-between gap-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isOpen ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#D97706]">
                        <Clock className="w-3.5 h-3.5" />
                        <span>open</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#D1FAE5] px-2.5 py-1 text-xs font-semibold text-[#059669]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>completed</span>
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF9C3] px-2.5 py-1 text-xs font-semibold text-[#CA8A04]">
                      <Star className="w-3 h-3 fill-[#CA8A04]" />
                      <span>Starred</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onUnstar(session.id)}
                    aria-label={`Unstar ${customer.name} session from ${formatShortDate(session.createdAt)}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-amber-50 transition-colors"
                  >
                    <Star className="w-5 h-5 fill-[#CA8A04] text-[#CA8A04]" />
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#0D9488] text-white font-extrabold text-base flex items-center justify-center shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold text-slate-900 truncate">{customer.name}</h2>
                    <p className="text-xs text-slate-500 tabular-nums">{customer.phone}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span className="tabular-nums">{formatShortDate(session.createdAt)}</span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                    {formatFCFA(session.price)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenSession(customer.id, session.id)}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200/80 px-4 py-2 text-xs font-bold text-slate-800 transition-colors"
                >
                  <span>Open Session Details</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
