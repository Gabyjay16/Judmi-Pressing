import React, { useState } from 'react';
import { Bell, Building2, CheckCheck, LogOut, Shirt, User, X } from 'lucide-react';
import type { NotificationItem, UserRole } from '../types/pressing';
import { formatRelativeDate } from '../utils/pressingLogic';

interface TopHeaderProps {
  role: UserRole;
  notifications: NotificationItem[];
  onToggleRole: () => void;
  onMarkAllRead: () => void;
  onOpenNotification: (item: NotificationItem) => void;
  onOpenShiftModal: () => void;
}

export function TopHeader({
  role,
  notifications,
  onToggleRole,
  onMarkAllRead,
  onOpenNotification,
  onOpenShiftModal,
}: TopHeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const badgeLabel = unreadCount > 9 ? '9+' : String(unreadCount);

  return (
    <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-100">
      <div className="max-w-5xl mx-auto h-full px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0D9488] to-[#0891B2] flex items-center justify-center text-white shadow-xs">
              <Shirt className="w-4 h-4" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              Judmi Pressing
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleRole}
            title="Click to switch active role"
            aria-label={`Active role ${role}, click to switch`}
            className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-100 px-2.5 py-1 text-xs font-semibold text-[#0D9488] hover:bg-teal-100/70 transition-colors whitespace-nowrap shrink-0"
          >
            {role === 'Admin' ? (
              <Building2 className="w-3.5 h-3.5" />
            ) : (
              <User className="w-3.5 h-3.5" />
            )}
            <span>{role}</span>
          </button>
        </div>

        <div className="relative flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={`Notifications (${unreadCount} unread)`}
            aria-expanded={notifOpen}
            className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E11D48] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                {badgeLabel}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenShiftModal}
            aria-label="Shift options and logout"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <LogOut className="w-5 h-5" />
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
                aria-label="Notifications panel"
                className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-13 z-50 w-[calc(100vw-24px)] sm:w-96 max-h-[70vh] flex flex-col bg-white rounded-2xl border border-slate-100 shadow-xl overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Notifications</h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {unreadCount} unread update{unreadCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0D9488] hover:bg-teal-50 transition-colors"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Close notifications"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500">
                      No notifications right now.
                    </div>
                  ) : (
                    notifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onOpenNotification(item);
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                          item.read ? 'opacity-70' : 'bg-teal-50/30'
                        }`}
                      >
                        <span
                          className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                            item.read ? 'bg-slate-300' : 'bg-[#0D9488]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {item.title}
                            </span>
                            <span className="text-[11px] text-slate-400 whitespace-nowrap">
                              {formatRelativeDate(item.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                            {item.message}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
