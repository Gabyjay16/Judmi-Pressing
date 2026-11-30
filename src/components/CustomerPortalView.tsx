import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  LogOut,
  MapPin,
  Maximize2,
  MessageCircle,
  Plus,
  Shirt,
  X,
} from 'lucide-react';
import type {
  Customer,
  LaundrySession,
  NotificationItem,
  SessionLocation,
  SessionPhoto,
} from '../types/pressing';
import { formatFCFA, formatRelativeDate, formatShortDate } from '../utils/pressingLogic';
import { BrandLogo } from './BrandLogo';
import { CustomerNewSessionModal } from './CustomerNewSessionModal';
import { LightboxModal } from './Modals';
import { PWAInstallBanner } from './PWAInstallBanner';
import { SmoothPhoto } from './SmoothPhoto';

interface CustomerPortalViewProps {
  customer: Customer;
  sessions: LaundrySession[];
  notifications: NotificationItem[];
  onLogout: () => void;
  onOpenChat: () => void;
  onCreateSession: (payload: {
    photos: SessionPhoto[];
    notes: string;
    location?: SessionLocation;
  }) => void;
  onPokeSession: (sessionId: string) => void;
  onMarkNotificationsRead: () => void;
}

type FilterMode = 'all' | 'open' | 'completed';

export function CustomerPortalView({
  customer,
  sessions,
  notifications,
  onLogout,
  onOpenChat,
  onCreateSession,
  onPokeSession,
  onMarkNotificationsRead,
}: CustomerPortalViewProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newSessionOpen, setNewSessionOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pokedSessionId, setPokedSessionId] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    photos: SessionPhoto[];
    index: number | null;
    mode: 'normal' | 'hd';
  }>({ photos: [], index: null, mode: 'normal' });

  const customerSessions = sessions
    .filter((s) => s.customerId === customer.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const openSessions = customerSessions.filter((s) => s.status === 'open');
  const completedSessions = customerSessions.filter((s) => s.status === 'completed');
  const totalSpent = customerSessions.reduce((sum, s) => sum + s.price, 0);

  const visibleSessions =
    filter === 'open'
      ? openSessions
      : filter === 'completed'
        ? completedSessions
        : customerSessions;

  const customerNotifs = notifications.filter((n) => n.customerId === customer.id);
  const unreadCount = customerNotifs.filter((n) => !n.read).length;
  const initial = customer.name.trim().charAt(0).toUpperCase() || '?';

  const handlePoke = (sessionId: string) => {
    onPokeSession(sessionId);
    setPokedSessionId(sessionId);
    window.setTimeout(() => {
      setPokedSessionId((prev) => (prev === sessionId ? null : prev));
    }, 2500);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      <PWAInstallBanner />

      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-4xl mx-auto h-full px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <BrandLogo size="sm" />
            <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              Judmi Pressing
            </span>
          </div>

          <div className="relative flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label={`Customer notifications (${unreadCount} unread)`}
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D48] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>

            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setNotifOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="dialog"
                  aria-label="Customer notifications"
                  className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-13 z-50 w-[calc(100vw-24px)] sm:w-88 max-h-[65vh] flex flex-col bg-white rounded-2xl border border-slate-100 shadow-xl overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">Updates</span>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={onMarkNotificationsRead}
                          className="text-xs font-semibold text-[#0D9488] hover:underline"
                        >
                          Mark read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        aria-label="Close notifications"
                        className="p-1 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="overflow-y-auto divide-y divide-slate-100">
                    {customerNotifs.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No updates yet. Start a laundry session below!
                      </div>
                    ) : (
                      customerNotifs.map((n) => (
                        <div key={n.id} className="px-4 py-3 text-left">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">{n.title}</span>
                            <span className="text-[11px] text-slate-400">
                              {formatRelativeDate(n.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-5 space-y-5">
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#0D9488] text-white text-xl font-extrabold flex items-center justify-center shrink-0">
                {initial}
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                  Welcome, {customer.name}
                </h1>
                <p className="text-sm text-slate-500 tabular-nums">{customer.phone}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenChat}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors shrink-0 whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setNewSessionOpen(true)}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>New Session</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-amber-100 bg-[#FEF3C7]/60 p-3.5 sm:p-4">
            <div className="text-xl sm:text-2xl font-extrabold text-[#D97706] tabular-nums">
              {openSessions.length}
            </div>
            <div className="text-xs font-semibold text-amber-800 mt-0.5">Open</div>
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-[#D1FAE5]/60 p-3.5 sm:p-4">
            <div className="text-xl sm:text-2xl font-extrabold text-[#059669] tabular-nums">
              {completedSessions.length}
            </div>
            <div className="text-xs font-semibold text-emerald-800 mt-0.5">Completed</div>
          </div>

          <div className="rounded-2xl border border-teal-100 bg-teal-50/80 p-3.5 sm:p-4">
            <div className="text-base sm:text-2xl font-extrabold text-[#0D9488] tabular-nums truncate">
              {formatFCFA(totalSpent)}
            </div>
            <div className="text-xs font-semibold text-teal-800 mt-0.5">Total Spent</div>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              filter === 'all'
                ? 'bg-[#0D9488] text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter('open')}
            className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-bold tabular-nums transition-colors whitespace-nowrap ${
              filter === 'open'
                ? 'bg-[#0D9488] text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Open ({openSessions.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('completed')}
            className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-bold tabular-nums transition-colors whitespace-nowrap ${
              filter === 'completed'
                ? 'bg-[#0D9488] text-white shadow-2xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Completed ({completedSessions.length})
          </button>
        </div>

        {visibleSessions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#0D9488] flex items-center justify-center mx-auto mb-3">
              <Shirt className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              {customerSessions.length === 0
                ? 'No laundry sessions yet'
                : `No ${filter} sessions`}
            </h2>
            <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
              {customerSessions.length === 0
                ? 'Tap "+ New Session" above to submit your clothes and track every dress.'
                : 'Switch filter tabs above or start a new session.'}
            </p>
            {customerSessions.length === 0 && (
              <button
                type="button"
                onClick={() => setNewSessionOpen(true)}
                className="mt-4 min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0D9488] to-[#0891B2] px-4 py-2 text-sm font-bold text-white"
              >
                <Plus className="w-4 h-4" />
                <span>New Session</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleSessions.map((session) => {
              const isOpen = session.status === 'open';
              const isExpanded = expandedId === session.id;
              const pricePending = isOpen && session.price <= 0;

              return (
                <article
                  key={session.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId((prev) => (prev === session.id ? null : session.id))
                    }
                    aria-expanded={isExpanded}
                    className="w-full text-left p-4 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isOpen
                            ? 'bg-[#FEF3C7] text-[#D97706]'
                            : 'bg-[#D1FAE5] text-[#059669]'
                        }`}
                      >
                        {isOpen ? (
                          <Clock className="w-5 h-5" />
                        ) : (
                          <CheckCircle2 className="w-5 h-5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900">Session</span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              isOpen
                                ? 'bg-[#FEF3C7] text-[#D97706]'
                                : 'bg-[#D1FAE5] text-[#059669]'
                            }`}
                          >
                            {session.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 tabular-nums">
                          <span>{formatShortDate(session.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {session.photos.length}{' '}
                            {session.photos.length === 1 ? 'photo' : 'photos'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        {pricePending ? (
                          <>
                            <div className="text-xs font-bold text-slate-700">Price pending</div>
                            <span className="inline-block mt-0.5 rounded-full bg-[#FEF3C7] text-[#D97706] px-2 py-0.5 text-[10px] font-bold">
                              Awaiting price
                            </span>
                          </>
                        ) : (
                          <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                            {formatFCFA(session.price)}
                          </div>
                        )}
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-3 border-t border-slate-100 space-y-4">
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Price
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-slate-900 mt-1 tabular-nums">
                            {pricePending ? 'Pending' : formatFCFA(session.price)}
                          </div>
                        </div>

                        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Started
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-slate-900 mt-1">
                            {formatShortDate(session.createdAt)}
                          </div>
                        </div>

                        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            Completed
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-slate-900 mt-1">
                            {session.completedAt ? formatShortDate(session.completedAt) : 'In progress'}
                          </div>
                        </div>
                      </div>

                      {(session.notes || session.location) && (
                        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-1.5 text-xs text-slate-700">
                          {session.notes && <p>{session.notes}</p>}
                          {session.location && (
                            <p className="inline-flex items-center gap-1 font-medium text-[#0D9488]">
                              <MapPin className="w-3.5 h-3.5" />
                              <span>{session.location.label}</span>
                            </p>
                          )}
                        </div>
                      )}

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            DRESS PHOTOS
                          </span>
                          <button
                            type="button"
                            onClick={() => handlePoke(session.id)}
                            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-[#FFF1F2] px-3 py-1.5 text-xs font-bold text-[#E11D48] hover:bg-rose-100/70 transition-colors"
                          >
                            <span>
                              {pokedSessionId === session.id
                                ? 'Reminder sent!'
                                : 'Poke dresses'}
                            </span>
                          </button>
                        </div>

                        {session.photos.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
                            No dress photos attached yet. Your laundry service can add them when
                            collecting your clothes.
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {session.photos.map((photo, idx) => (
                              <div
                                key={photo.id}
                                className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 border border-slate-100"
                              >
                                <SmoothPhoto
                                  src={photo.url}
                                  alt={photo.caption}
                                  className="h-full w-full object-contain"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxState({
                                      photos: session.photos,
                                      index: idx,
                                      mode: 'normal',
                                    })
                                  }
                                  aria-label={`Expand ${photo.caption}`}
                                  className="absolute top-2 right-2 w-8 h-8 rounded-full bg-slate-900/70 hover:bg-slate-900 text-white flex items-center justify-center transition-colors"
                                >
                                  <Maximize2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>

      <CustomerNewSessionModal
        isOpen={newSessionOpen}
        onClose={() => setNewSessionOpen(false)}
        onSubmitSession={onCreateSession}
      />

      <LightboxModal
        photos={lightboxState.photos}
        activeIndex={lightboxState.index}
        resolutionMode={lightboxState.mode}
        onChangeResolution={(mode) => setLightboxState((prev) => ({ ...prev, mode }))}
        onClose={() => setLightboxState({ photos: [], index: null, mode: 'normal' })}
        onSelectIndex={(index) => setLightboxState((prev) => ({ ...prev, index }))}
      />
    </div>
  );
}
