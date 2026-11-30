export type SessionStatus = 'open' | 'completed';

export type UserRole = 'Worker' | 'Admin';

export type TabId = 'customers' | 'starred' | 'analytics' | 'ai-analysis';

export type AnalyticsRange = 'week' | 'month' | 'custom' | 'all';

export interface SessionPhoto {
  id: string;
  url: string;      // Normal/standard resolution (75%) for fast grid loading
  hdUrl?: string;   // Optional direct Full HD URL (100%)
  caption: string;
  addedAt: string;
  isTwin?: boolean;
  sorted?: boolean;
  storedInIdb?: boolean;
  hasHd?: boolean;
}

export interface SessionLocation {
  label: string;
  lat?: number;
  lng?: number;
}

export interface LaundrySession {
  id: string;
  customerId: string;
  status: SessionStatus;
  starred: boolean;
  price: number;
  notes: string;
  createdAt: string;
  completedAt?: string;
  autoClosed?: boolean;
  location?: SessionLocation;
  lastPokedAt?: string;
  photos: SessionPhoto[];
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  customerId: string;
  sender: 'customer' | 'worker';
  text: string;
  createdAt: string;
  sessionId?: string;
  isVoiceNote?: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  customerId?: string;
  sessionId?: string;
  type: 'dropoff' | 'ready' | 'priority' | 'payment' | 'poke' | 'chat';
}

export interface CustomDateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface CustomerActivitySummary {
  lastActivityDate: string;
  relativeDate: string;
  latestAmount: number;
  totalRevenue: number;
  sessionCount: number;
  openCount: number;
}

export interface AnalyticsMetrics {
  revenue: number;
  profit: number;
  totalSessions: number;
  completedSessions: number;
  openSessions: number;
  completionRate: number;
  averageTicket: number;
}

export interface TopCustomerMetric {
  customerId: string;
  name: string;
  phone: string;
  totalSpent: number;
  sessionCount: number;
  openCount: number;
}

export interface BusinessInsights {
  openBacklogCount: number;
  openBacklogValue: number;
  completedCount: number;
  totalRevenue: number;
  weeklyRevenue: number;
  starredCount: number;
  averageOrderValue: number;
  topCustomers: TopCustomerMetric[];
  urgentOpenSessions: Array<{
    sessionId: string;
    customerId: string;
    customerName: string;
    phone: string;
    price: number;
    createdAt: string;
    photoCount: number;
    starred: boolean;
  }>;
}

export interface AppState {
  customers: Customer[];
  sessions: LaundrySession[];
  notifications: NotificationItem[];
  chatMessages: ChatMessage[];
  role: UserRole;
  seedVersion?: number;
}
