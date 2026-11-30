import React from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  MessageCircle,
  Pencil,
  Plus,
  Shirt,
  Star,
  Trash2,
} from 'lucide-react';
import type { Customer, LaundrySession } from '../types/pressing';
import { formatFCFA, formatShortDate } from '../utils/pressingLogic';
import { SmoothPhoto } from './SmoothPhoto';

interface CustomerDetailViewProps {
  customer: Customer;
  sessions: LaundrySession[];
  onBack: () => void;
  onEditCustomer: (customer: Customer) => void;
  onDeleteCustomer: (customer: Customer) => void;
  onCreateSession: (customerId: string) => void;
  onOpenSession: (sessionId: string) => void;
  onToggleStar: (sessionId: string) => void;
  onDeleteSession: (session: LaundrySession) => void;
  onOpenInAppChat?: (customer: Customer) => void;
}

export function CustomerDetailView({
  customer,
  sessions,
  onBack,
  onEditCustomer,
  onDeleteCustomer,
  onCreateSession,
  onOpenSession,
  onToggleStar,
  onDeleteSession,
  onOpenInAppChat,
}: CustomerDetailViewProps) {
  const customerSessions = [...sessions]
    .filter((s) => s.customerId === customer.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const totalSpent = customerSessions.reduce((sum, s) => sum + s.price, 0);
  const initial = customer.name.trim().charAt(0).toUpperCase() || '?';

  return (
    <section aria-labelledby="customer-detail-heading" className="space-y-5">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-1.5 -ml-2 px-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-[#0D9488] text-white font-extrabold text-xl flex items-center justify-center shrink-0">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <h1 id="customer-detail-heading" className="text-xl font-extrabold text-slate-900 truncate">
              {customer.name}
            </h1>
            <p className="text-sm text-slate-500 tabular-nums">{customer.phone}</p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {customerSessions.length} {customerSessions.length === 1 ? 'session' : 'sessions'} · Total{' '}
              <span className="font-bold text-slate-900">{formatFCFA(totalSpent)}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onEditCustomer(customer)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Pencil className="w-4 h-4" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => onDeleteCustomer(customer)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-[#FFF1F2] px-4 py-2 text-sm font-semibold text-[#E11D48] hover:bg-rose-100/70 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete</span>
          </button>
          {onOpenInAppChat && (
            <button
              type="button"
              onClick={() => onOpenInAppChat(customer)}
              className="col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>In-App Chat</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onCreateSession(customer.id)}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 active:scale-[0.99] transition-all"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>New Session</span>
        </button>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Sessions Feed</h2>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {customerSessions.length} {customerSessions.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {customerSessions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#0D9488] flex items-center justify-center mx-auto mb-3">
              <Shirt className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">No laundry sessions yet</h3>
            <p className="text-sm text-slate-500 mt-1">
              Tap New Session above to log garments, photos, and pricing for {customer.name}.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {customerSessions.map((session) => {
              const isOpen = session.status === 'open';
              const previewPhotos = session.photos.slice(0, 4);
              const extraCount = Math.max(0, session.photos.length - 4);

              return (
                <article
                  key={session.id}
                  className="bg-white rounded-2xl border border-slate-100 p-4 shadow-2xs flex flex-col justify-between gap-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    {isOpen ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#D97706]">
                        <Clock className="w-3.5 h-3.5" />
                        <span>open</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D1FAE5] px-2.5 py-1 text-xs font-semibold text-[#059669]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>completed</span>
                      </span>
                    )}

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleStar(session.id)}
                        aria-label={
                          session.starred
                            ? `Unstar session from ${formatShortDate(session.createdAt)}`
                            : `Star session from ${formatShortDate(session.createdAt)}`
                        }
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-50 transition-colors"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            session.starred
                              ? 'fill-[#CA8A04] text-[#CA8A04]'
                              : 'text-slate-400 hover:text-[#CA8A04]'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(session)}
                        aria-label={`Delete session from ${formatShortDate(session.createdAt)}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-[#E11D48] hover:bg-[#FFF1F2] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {previewPhotos.length > 0 ? (
                    <div className="grid grid-cols-4 gap-2">
                      {previewPhotos.map((photo, idx) => (
                        <div
                          key={photo.id}
                          className="relative aspect-square rounded-xl overflow-hidden bg-slate-900/5 border border-slate-100"
                        >
                          <SmoothPhoto
                            src={photo.url}
                            alt={photo.caption}
                            className="h-full w-full object-contain"
                            fallbackClassName="bg-slate-900/5"
                          />
                          {idx === 3 && extraCount > 0 && (
                            <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center text-xs font-bold text-white tabular-nums">
                              +{extraCount}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 py-4 px-3 text-center text-xs text-slate-400">
                      No dress photos added yet
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 flex-wrap">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span className="tabular-nums">{formatShortDate(session.createdAt)}</span>
                      {session.photos.some((p) => p.sorted) && (
                        <span className="text-[11px] text-[#059669] font-semibold tabular-nums">
                          · {session.photos.filter((p) => p.sorted).length}/{session.photos.length} sorted
                        </span>
                      )}
                      {session.autoClosed && session.status === 'completed' && (
                        <span className="text-[11px] text-[#059669] font-medium">· Auto-closed (3d)</span>
                      )}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {formatFCFA(session.price)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenSession(session.id)}
                    className="w-full min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200/80 px-4 py-2 text-xs font-bold text-slate-800 transition-colors"
                  >
                    Open Session Details
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
