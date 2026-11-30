import type {
  AnalyticsMetrics,
  AnalyticsRange,
  BusinessInsights,
  CustomDateRange,
  Customer,
  CustomerActivitySummary,
  LaundrySession,
  SessionPhoto,
} from '../types/pressing';

export const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export function formatFCFA(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `${safe} FCFA`;
}

export function formatShortDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatSessionTimestamp(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'Session started recently';
  const datePart = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `Session started ${datePart}, ${timePart}`;
}

export function formatRelativeDate(isoDate: string, now: Date = new Date()): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'recently';

  const startOfNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfNow - startOfDate) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 30) return `${diffDays} days ago`;
  const months = Math.floor(diffDays / 30);
  return months === 1 ? '1 month ago' : `${months} months ago`;
}

export function autoCloseExpiredSessions(
  sessions: LaundrySession[],
  now: Date = new Date()
): { sessions: LaundrySession[]; changedCount: number } {
  const nowMs = now.getTime();
  let changedCount = 0;

  const updated = sessions.map((session) => {
    if (session.status !== 'open') return session;
    const createdMs = new Date(session.createdAt).getTime();
    if (Number.isNaN(createdMs)) return session;

    if (nowMs - createdMs >= THREE_DAYS_MS) {
      changedCount += 1;
      return {
        ...session,
        status: 'completed' as const,
        completedAt: new Date(createdMs + THREE_DAYS_MS).toISOString(),
        autoClosed: true,
      };
    }
    return session;
  });

  return { sessions: updated, changedCount };
}

export function getMostRecentSessionTimestamp(session: LaundrySession): number {
  let latestMs = new Date(session.createdAt).getTime();
  if (Number.isNaN(latestMs)) latestMs = 0;

  for (const photo of session.photos) {
    const pMs = new Date(photo.addedAt).getTime();
    if (!Number.isNaN(pMs) && pMs > latestMs) {
      latestMs = pMs;
    }
  }
  return latestMs;
}

export function getCustomerActivitySummary(
  customer: Customer,
  sessions: LaundrySession[],
  now: Date = new Date()
): CustomerActivitySummary {
  const customerSessions = sessions
    .filter((s) => s.customerId === customer.id)
    .sort((a, b) => getMostRecentSessionTimestamp(b) - getMostRecentSessionTimestamp(a));

  const latest = customerSessions[0];
  let lastActivityMs = new Date(customer.createdAt).getTime();
  if (Number.isNaN(lastActivityMs)) lastActivityMs = 0;

  if (latest) {
    const sessMs = getMostRecentSessionTimestamp(latest);
    if (sessMs > lastActivityMs) {
      lastActivityMs = sessMs;
    }
  }

  const lastActivityDate = new Date(lastActivityMs).toISOString();
  const totalRevenue = customerSessions.reduce((sum, s) => sum + s.price, 0);
  const openCount = customerSessions.filter((s) => s.status === 'open').length;

  return {
    lastActivityDate,
    relativeDate: formatRelativeDate(lastActivityDate, now),
    latestAmount: latest ? latest.price : 0,
    totalRevenue,
    sessionCount: customerSessions.length,
    openCount,
  };
}

export function filterCustomers(
  customers: Customer[],
  sessions: LaundrySession[],
  query: string,
  now: Date = new Date()
): Customer[] {
  const q = query.trim().toLowerCase();
  const sorted = [...customers].sort((a, b) => {
    const aTime = new Date(getCustomerActivitySummary(a, sessions, now).lastActivityDate).getTime();
    const bTime = new Date(getCustomerActivitySummary(b, sessions, now).lastActivityDate).getTime();
    return bTime - aTime;
  });

  if (!q) return sorted;

  return sorted.filter(
    (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
  );
}

export function validateCustomerInput(
  name: string,
  phone: string
): { valid: boolean; errors: { name?: string; phone?: string } } {
  const errors: { name?: string; phone?: string } = {};
  const trimmedName = name.trim();
  const digitsOnly = phone.replace(/[\s\-+]/g, '');

  if (trimmedName.length < 2) {
    errors.name = 'Please enter a customer name (at least 2 characters).';
  }
  if (!/^\d{3,15}$/.test(digitsOnly)) {
    errors.phone = 'Please enter a valid phone number (3–15 digits).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function formatWhatsAppUrl(phone: string): string {
  const cleanPhone = normalizePhoneDigits(phone);
  const waPhone =
    cleanPhone.length === 9 && (cleanPhone.startsWith('6') || cleanPhone.startsWith('2'))
      ? `237${cleanPhone}`
      : cleanPhone;
  return `https://wa.me/${waPhone}`;
}

export function findCustomerByPhone(customers: Customer[], phoneInput: string): Customer | null {
  const digits = normalizePhoneDigits(phoneInput);
  if (!digits) return null;

  const exact = customers.find((c) => normalizePhoneDigits(c.phone) === digits);
  if (exact) return exact;

  if (digits.startsWith('237') && digits.length > 6) {
    const localDigits = digits.slice(3);
    return customers.find((c) => normalizePhoneDigits(c.phone) === localDigits) ?? null;
  }

  return null;
}

export function validateWorkerAuthInput(
  phone: string,
  password: string
): { valid: boolean; errors: { phone?: string; password?: string } } {
  const errors: { phone?: string; password?: string } = {};
  const digits = normalizePhoneDigits(phone);
  if (!/^\d{3,15}$/.test(digits)) {
    errors.phone = 'Please enter a valid phone number (3–15 digits).';
  }
  if (password.length < 4) {
    errors.password = 'Password must be at least 4 characters.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function filterSessionsByRange(
  sessions: LaundrySession[],
  range: AnalyticsRange,
  customRange?: CustomDateRange,
  now: Date = new Date()
): LaundrySession[] {
  if (range === 'all') return [...sessions];

  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (range === 'week') {
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
    return sessions.filter((s) => {
      const t = new Date(s.createdAt).getTime();
      return t >= startOfWeek.getTime() && t <= endOfToday.getTime();
    });
  }

  if (range === 'month') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return sessions.filter((s) => {
      const t = new Date(s.createdAt).getTime();
      return t >= startOfMonth.getTime() && t <= endOfToday.getTime();
    });
  }

  if (!customRange?.startDate && !customRange?.endDate) return [...sessions];

  const startMs = customRange.startDate
    ? new Date(`${customRange.startDate}T00:00:00`).getTime()
    : Number.NEGATIVE_INFINITY;
  const endMs = customRange.endDate
    ? new Date(`${customRange.endDate}T23:59:59.999`).getTime()
    : Number.POSITIVE_INFINITY;

  return sessions.filter((s) => {
    const t = new Date(s.createdAt).getTime();
    return t >= startMs && t <= endMs;
  });
}

export function computeAnalytics(
  sessions: LaundrySession[],
  range: AnalyticsRange,
  customRange?: CustomDateRange,
  now: Date = new Date()
): AnalyticsMetrics {
  const filtered = filterSessionsByRange(sessions, range, customRange, now);
  const revenue = filtered.reduce((sum, s) => sum + s.price, 0);
  const profit = revenue;
  const totalSessions = filtered.length;
  const completedSessions = filtered.filter((s) => s.status === 'completed').length;
  const openSessions = filtered.filter((s) => s.status === 'open').length;
  const completionRate = totalSessions > 0 ? Math.round((completedSessions / totalSessions) * 100) : 0;
  const averageTicket = totalSessions > 0 ? Math.round(revenue / totalSessions) : 0;

  return {
    revenue,
    profit,
    totalSessions,
    completedSessions,
    openSessions,
    completionRate,
    averageTicket,
  };
}

export function sortPhotos(
  photos: SessionPhoto[],
  order: 'newest' | 'oldest'
): SessionPhoto[] {
  return [...photos].sort((a, b) => {
    const diff = new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime();
    return order === 'newest' ? -diff : diff;
  });
}

export function applySortedPhotos(
  photos: SessionPhoto[],
  sortedPhotoIds: string[]
): SessionPhoto[] {
  const idSet = new Set(sortedPhotoIds);
  return photos.map((photo) => ({
    ...photo,
    sorted: idSet.has(photo.id),
  }));
}

export function computeBusinessInsights(
  customers: Customer[],
  sessions: LaundrySession[],
  now: Date = new Date()
): BusinessInsights {
  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const openSessions = sessions.filter((s) => s.status === 'open');
  const completedSessions = sessions.filter((s) => s.status === 'completed');
  const weeklyMetrics = computeAnalytics(sessions, 'week', undefined, now);

  const totalRevenue = sessions.reduce((sum, s) => sum + s.price, 0);
  const openBacklogValue = openSessions.reduce((sum, s) => sum + s.price, 0);
  const starredCount = sessions.filter((s) => s.starred).length;
  const averageOrderValue = sessions.length > 0 ? Math.round(totalRevenue / sessions.length) : 0;

  const topCustomers = customers
    .map((c) => {
      const cSessions = sessions.filter((s) => s.customerId === c.id);
      return {
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        totalSpent: cSessions.reduce((sum, s) => sum + s.price, 0),
        sessionCount: cSessions.length,
        openCount: cSessions.filter((s) => s.status === 'open').length,
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);

  const urgentOpenSessions = [...openSessions]
    .sort((a, b) => {
      if (a.starred !== b.starred) return a.starred ? -1 : 1;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    })
    .slice(0, 6)
    .map((s) => {
      const cust = customerMap.get(s.customerId);
      return {
        sessionId: s.id,
        customerId: s.customerId,
        customerName: cust?.name ?? 'Unknown Customer',
        phone: cust?.phone ?? '',
        price: s.price,
        createdAt: s.createdAt,
        photoCount: s.photos.length,
        starred: s.starred,
      };
    });

  return {
    openBacklogCount: openSessions.length,
    openBacklogValue,
    completedCount: completedSessions.length,
    totalRevenue,
    weeklyRevenue: weeklyMetrics.revenue,
    starredCount,
    averageOrderValue,
    topCustomers,
    urgentOpenSessions,
  };
}

export function buildLocalDataSummary(
  prompt: string,
  customers: Customer[],
  sessions: LaundrySession[],
  now: Date = new Date()
): string {
  const insights = computeBusinessInsights(customers, sessions, now);
  const lower = prompt.toLowerCase();

  if (lower.includes('pending') || lower.includes('backlog') || lower.includes('open')) {
    const topPending = insights.urgentOpenSessions
      .slice(0, 4)
      .map(
        (item) =>
          `• ${item.customerName} (${formatShortDate(item.createdAt)}) — ${formatFCFA(item.price)}${item.starred ? ' ★ Starred' : ''} · ${item.photoCount} photo(s)`
      )
      .join('\n');
    return `Pending Clothes Summary (Live Ledger):\nYou currently have ${insights.openBacklogCount} open laundry sessions worth ${formatFCFA(insights.openBacklogValue)} awaiting completion or pickup.\n\nPriority Open Queue:\n${topPending || '• No pending sessions right now.'}`;
  }

  if (lower.includes('top') || lower.includes('paying') || lower.includes('customer')) {
    const topList = insights.topCustomers
      .slice(0, 4)
      .map(
        (c, idx) =>
          `${idx + 1}. ${c.name} — ${formatFCFA(c.totalSpent)} across ${c.sessionCount} session(s) (${c.openCount} open)`
      )
      .join('\n');
    return `Top Paying Customers (Live Ledger):\n${topList || 'No customer records available.'}\n\nAverage ticket across all sessions is ${formatFCFA(insights.averageOrderValue)}.`;
  }

  if (lower.includes('week') || lower.includes('revenue') || lower.includes('trend')) {
    const week = computeAnalytics(sessions, 'week', undefined, now);
    const month = computeAnalytics(sessions, 'month', undefined, now);
    return `Weekly Revenue Breakdown (Live Ledger):\n• This Week: ${formatFCFA(week.revenue)} across ${week.totalSessions} sessions (${week.completedSessions} completed, ${week.openSessions} open)\n• This Month: ${formatFCFA(month.revenue)} across ${month.totalSessions} sessions (${month.completionRate}% completion rate)\n• Open Backlog Value: ${formatFCFA(insights.openBacklogValue)}`;
  }

  return `Judmi Pressing Snapshot:\n• Active Customers: ${customers.length}\n• Total Sessions: ${sessions.length} (${insights.completedCount} done, ${insights.openBacklogCount} open)\n• Weekly Revenue: ${formatFCFA(insights.weeklyRevenue)} · All-Time Revenue: ${formatFCFA(insights.totalRevenue)}\n• Starred Priority Sessions: ${insights.starredCount}`;
}
