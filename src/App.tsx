import React, { useEffect, useRef, useState } from 'react';
import { AiAnalysisTab } from './components/AiAnalysisTab';
import { AnalyticsTab } from './components/AnalyticsTab';
import {
  CustomerLoginModal,
  CustomerSignUpModal,
  WorkerAuthView,
} from './components/AuthModals';
import { BottomNav } from './components/BottomNav';
import { CustomerChatView } from './components/CustomerChatView';
import { CustomerDetailView } from './components/CustomerDetailView';
import { CustomerPortalView } from './components/CustomerPortalView';
import { CustomersTab } from './components/CustomersTab';
import { LandingPage } from './components/LandingPage';
import { ConfirmModal, CustomerFormModal, ShiftModal } from './components/Modals';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { SessionDetailsView } from './components/SessionDetailsView';
import { StarredTab } from './components/StarredTab';
import { TopHeader } from './components/TopHeader';
import type {
  AppState,
  ChatMessage,
  Customer,
  LaundrySession,
  NotificationItem,
  SessionLocation,
  SessionPhoto,
  TabId,
  UserRole,
} from './types/pressing';
import { applySortedPhotos, autoCloseExpiredSessions } from './utils/pressingLogic';
import {
  deleteServerPhotos,
  fetchServerAppState,
  getSeedAppState,
  resetServerAppState,
  saveServerAppState,
} from './utils/storage';

type AuthView = 'landing' | 'worker-auth' | 'worker' | 'customer' | 'customer-chat';

type NavigationSnapshot = {
  authView: AuthView;
  activeTab: TabId;
  selectedCustomerId: string | null;
  selectedSessionId: string | null;
  workerChatCustomerId: string | null;
  loggedInCustomerId: string | null;
};

type AppHistoryEntry = {
  judmiPressing: true;
  index: number;
  navigation: NavigationSnapshot;
};

export default function App() {
  const [state, setState] = useState<AppState>(() => getSeedAppState());
  const [stateLoaded, setStateLoaded] = useState(false);
  const hasHydratedRef = useRef(false);
  const lastUpdatedAtRef = useRef(0);
  const inFlightSavesRef = useRef(0);

  const [authView, setAuthView] = useState<AuthView>('landing');
  const [navigationReady, setNavigationReady] = useState(false);
  const [workerToken, setWorkerToken] = useState<string | null>(null);
  const [loggedInCustomerId, setLoggedInCustomerId] = useState<string | null>(null);
  const loggedInCustomerIdRef = useRef<string | null>(null);
  loggedInCustomerIdRef.current = loggedInCustomerId;
  const [customerLoginOpen, setCustomerLoginOpen] = useState(false);
  const [customerSignUpOpen, setCustomerSignUpOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<TabId>('customers');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [workerChatCustomerId, setWorkerChatCustomerId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [customerModal, setCustomerModal] = useState<{
    isOpen: boolean;
    mode: 'add' | 'edit';
    target?: Customer | null;
  }>({ isOpen: false, mode: 'add', target: null });

  const [confirmDeleteCustomer, setConfirmDeleteCustomer] = useState<Customer | null>(null);
  const [confirmDeleteSession, setConfirmDeleteSession] = useState<LaundrySession | null>(null);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);

  const pendingSaveTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef<AppState>(state);
  latestStateRef.current = state;
  const navigation: NavigationSnapshot = {
    authView,
    activeTab,
    selectedCustomerId,
    selectedSessionId,
    workerChatCustomerId,
    loggedInCustomerId,
  };
  const navigationKey = JSON.stringify(navigation);
  const historyInitializedRef = useRef(false);
  const historyIndexRef = useRef(0);
  const lastNavigationKeyRef = useRef('');
  const resetHistoryRef = useRef(false);

  const goBack = (fallback: () => void) => {
    if (historyInitializedRef.current && historyIndexRef.current > 0) {
      window.history.back();
      return;
    }
    fallback();
  };

  useEffect(() => {
    let active = true;
    void fetch('/api/auth/worker/verify', { cache: 'no-store' })
      .then(async (response) => response.ok ? response.json() as Promise<{ authenticated?: boolean }> : null)
      .then((data) => {
        if (active && data?.authenticated) {
          setWorkerToken('active-session');
          setAuthView('worker');
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setNavigationReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!navigationReady) return;
    if (!historyInitializedRef.current) {
      const initialEntry: AppHistoryEntry = { judmiPressing: true, index: 0, navigation };
      window.history.replaceState(initialEntry, '', window.location.href);
      historyIndexRef.current = 0;
      historyInitializedRef.current = true;
      lastNavigationKeyRef.current = navigationKey;
      return;
    }
    if (navigationKey === lastNavigationKeyRef.current) return;

    if (resetHistoryRef.current) {
      resetHistoryRef.current = false;
      historyIndexRef.current = 0;
      window.history.replaceState(
        { judmiPressing: true, index: 0, navigation } satisfies AppHistoryEntry,
        '',
        window.location.href
      );
    } else {
      const index = historyIndexRef.current + 1;
      historyIndexRef.current = index;
      window.history.pushState(
        { judmiPressing: true, index, navigation } satisfies AppHistoryEntry,
        '',
        window.location.href
      );
    }
    lastNavigationKeyRef.current = navigationKey;
  }, [navigationReady, navigationKey]);

  useEffect(() => {
    const restoreNavigation = (event: PopStateEvent) => {
      const entry = event.state as AppHistoryEntry | null;
      if (
        !entry ||
        entry.judmiPressing !== true ||
        !Number.isInteger(entry.index) ||
        !entry.navigation
      ) return;
      let restoredNavigation = entry.navigation;
      if (
        (restoredNavigation.authView === 'customer' || restoredNavigation.authView === 'customer-chat') &&
        !loggedInCustomerIdRef.current
      ) {
        restoredNavigation = {
          ...restoredNavigation,
          authView: 'landing',
          loggedInCustomerId: null,
          selectedCustomerId: null,
          selectedSessionId: null,
          workerChatCustomerId: null,
        };
        historyIndexRef.current = 0;
        window.history.replaceState(
          { judmiPressing: true, index: 0, navigation: restoredNavigation } satisfies AppHistoryEntry,
          '',
          window.location.href
        );
      } else {
        historyIndexRef.current = entry.index;
      }
      lastNavigationKeyRef.current = JSON.stringify(restoredNavigation);
      setAuthView(restoredNavigation.authView);
      setActiveTab(restoredNavigation.activeTab);
      setSelectedCustomerId(restoredNavigation.selectedCustomerId);
      setSelectedSessionId(restoredNavigation.selectedSessionId);
      setWorkerChatCustomerId(restoredNavigation.workerChatCustomerId);
      setLoggedInCustomerId(restoredNavigation.loggedInCustomerId);
    };

    window.addEventListener('popstate', restoreNavigation);
    return () => window.removeEventListener('popstate', restoreNavigation);
  }, []);

  useEffect(() => {
    if (!workerToken) {
      hasHydratedRef.current = false;
      setStateLoaded(false);
      return;
    }
    let active = true;
    setStateLoaded(false);
    void fetchServerAppState().then(({ state: loaded, updatedAt }) => {
      if (!active) return;
      lastUpdatedAtRef.current = updatedAt;
      hasHydratedRef.current = true;
      setState(loaded);
      setStateLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [workerToken]);

  const flushPendingSave = () => {
    if (!hasHydratedRef.current) return;
    if (pendingSaveTimerRef.current !== null) {
      window.clearTimeout(pendingSaveTimerRef.current);
      pendingSaveTimerRef.current = null;
    }
    inFlightSavesRef.current += 1;
    void saveServerAppState(latestStateRef.current).then((updatedAt) => {
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (updatedAt > lastUpdatedAtRef.current) {
        lastUpdatedAtRef.current = updatedAt;
      }
    });
  };

  useEffect(() => {
    if (!hasHydratedRef.current) return;
    if (pendingSaveTimerRef.current !== null) {
      window.clearTimeout(pendingSaveTimerRef.current);
    }
    pendingSaveTimerRef.current = window.setTimeout(() => {
      pendingSaveTimerRef.current = null;
      flushPendingSave();
    }, 220);
    return () => {
      if (pendingSaveTimerRef.current !== null) {
        window.clearTimeout(pendingSaveTimerRef.current);
      }
    };
  }, [state]);

  useEffect(() => {
    const syncIfUpdated = () => {
      if (
        !hasHydratedRef.current ||
        inFlightSavesRef.current > 0 ||
        pendingSaveTimerRef.current !== null
      ) {
        return;
      }
      void fetchServerAppState().then(({ state: latest, updatedAt }) => {
        if (
          updatedAt > lastUpdatedAtRef.current &&
          inFlightSavesRef.current === 0 &&
          pendingSaveTimerRef.current === null
        ) {
          lastUpdatedAtRef.current = updatedAt;
          setState(latest);
        }
      });
    };

    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        if (pendingSaveTimerRef.current !== null) flushPendingSave();
      } else if (document.visibilityState === 'visible') {
        syncIfUpdated();
      }
    };
    const onPageHide = () => {
      if (pendingSaveTimerRef.current !== null) flushPendingSave();
    };

    window.addEventListener('focus', syncIfUpdated);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('focus', syncIfUpdated);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setState((prev) => {
        const { sessions, changedCount } = autoCloseExpiredSessions(prev.sessions);
        if (changedCount === 0) return prev;
        return {
          ...prev,
          sessions,
        };
      });
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const loggedInCustomer =
    state.customers.find((c) => c.id === loggedInCustomerId) ?? null;
  const selectedCustomer =
    state.customers.find((c) => c.id === selectedCustomerId) ?? null;
  const workerChatCustomer =
    state.customers.find((c) => c.id === workerChatCustomerId) ?? null;
  const selectedSession =
    state.sessions.find((s) => s.id === selectedSessionId) ?? null;
  const sessionOwner = selectedSession
    ? state.customers.find((c) => c.id === selectedSession.customerId) ?? null
    : null;

  const starredCount = state.sessions.filter((s) => s.starred).length;

  const handleSelectTab = (tab: TabId) => {
    setActiveTab(tab);
    setSelectedCustomerId(null);
    setSelectedSessionId(null);
    setWorkerChatCustomerId(null);
  };

  const handleToggleRole = () => {
    setState((prev) => ({
      ...prev,
      role: prev.role === 'Worker' ? 'Admin' : 'Worker',
    }));
  };

  const handleSetRole = (role: UserRole) => {
    setState((prev) => ({ ...prev, role }));
  };

  const handleMarkAllRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const handleOpenNotification = (item: NotificationItem) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === item.id ? { ...n, read: true } : n
      ),
    }));

    if (item.type === 'chat' && item.customerId) {
      const custExists = state.customers.some((c) => c.id === item.customerId);
      if (custExists) {
        setActiveTab('customers');
        setSelectedCustomerId(item.customerId);
        setSelectedSessionId(null);
        setWorkerChatCustomerId(item.customerId);
        return;
      }
    }

    if (item.sessionId && item.customerId) {
      const exists = state.sessions.some((s) => s.id === item.sessionId);
      if (exists) {
        setActiveTab('customers');
        setSelectedCustomerId(item.customerId);
        setSelectedSessionId(item.sessionId);
        setWorkerChatCustomerId(null);
        return;
      }
    }

    if (item.customerId) {
      const custExists = state.customers.some((c) => c.id === item.customerId);
      if (custExists) {
        setActiveTab('customers');
        setSelectedCustomerId(item.customerId);
        setSelectedSessionId(null);
        setWorkerChatCustomerId(null);
      }
    }
  };

  const handleSaveCustomer = (name: string, phone: string) => {
    if (customerModal.mode === 'add') {
      const newCustomer: Customer = {
        id: `cust-${Date.now()}`,
        name,
        phone,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        customers: [newCustomer, ...prev.customers],
        notifications: [
          {
            id: `notif-${Date.now()}`,
            title: 'Customer added',
            message: `${name} (${phone}) added to customer directory.`,
            createdAt: new Date().toISOString(),
            read: false,
            customerId: newCustomer.id,
            type: 'dropoff',
          },
          ...prev.notifications,
        ],
      }));
    } else if (customerModal.target) {
      const targetId = customerModal.target.id;
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === targetId ? { ...c, name, phone } : c
        ),
      }));
    }
  };

  const handleCustomerCreateAccount = (name: string, phone: string): Customer => {
    const newCustomer: Customer = {
      id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      phone,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      customers: [newCustomer, ...prev.customers],
      notifications: [
        {
          id: `notif-${Date.now()}`,
          title: 'New customer sign-up',
          message: `${name} (${phone}) created a customer account.`,
          createdAt: new Date().toISOString(),
          read: false,
          customerId: newCustomer.id,
          type: 'dropoff',
        },
        ...prev.notifications,
      ],
    }));
    loggedInCustomerIdRef.current = newCustomer.id;
    setLoggedInCustomerId(newCustomer.id);
    setCustomerSignUpOpen(false);
    setAuthView('customer');
    return newCustomer;
  };

  const handleDeleteCustomerConfirmed = () => {
    if (!confirmDeleteCustomer) return;
    const targetId = confirmDeleteCustomer.id;
    const photoIdsToRemove = state.sessions
      .filter((s) => s.customerId === targetId)
      .flatMap((s) => s.photos.map((p) => p.id));
    void deleteServerPhotos(photoIdsToRemove);
    setState((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== targetId),
      sessions: prev.sessions.filter((s) => s.customerId !== targetId),
      chatMessages: prev.chatMessages.filter((m) => m.customerId !== targetId),
    }));
    if (selectedCustomerId === targetId) {
      setSelectedCustomerId(null);
      setSelectedSessionId(null);
      setWorkerChatCustomerId(null);
    }
  };

  const handleCreateSession = (customerId: string) => {
    const customer = state.customers.find((c) => c.id === customerId);
    const nowIso = new Date().toISOString();
    const newSession: LaundrySession = {
      id: `sess-${Date.now()}`,
      customerId,
      status: 'open',
      starred: false,
      price: 0,
      notes: '',
      createdAt: nowIso,
      photos: [],
    };
    setState((prev) => ({
      ...prev,
      sessions: [newSession, ...prev.sessions],
      notifications: [
        {
          id: `notif-${Date.now()}`,
          title: 'New session started',
          message: `Opened a new laundry session for ${customer?.name ?? 'customer'}.`,
          createdAt: nowIso,
          read: false,
          customerId,
          sessionId: newSession.id,
          type: 'dropoff',
        },
        ...prev.notifications,
      ],
    }));
    setSelectedCustomerId(customerId);
    setSelectedSessionId(newSession.id);
  };

  const handleCustomerCreateSession = (payload: {
    photos: SessionPhoto[];
    notes: string;
    location?: SessionLocation;
  }) => {
    if (!loggedInCustomer) return;
    const nowIso = new Date().toISOString();
    const newSession: LaundrySession = {
      id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      customerId: loggedInCustomer.id,
      status: 'open',
      starred: false,
      price: 0,
      notes: payload.notes,
      location: payload.location,
      createdAt: nowIso,
      photos: payload.photos,
    };

    setState((prev) => ({
      ...prev,
      sessions: [newSession, ...prev.sessions],
      notifications: [
        {
          id: `notif-${Date.now()}`,
          title: 'Customer session submitted',
          message: `${loggedInCustomer.name} started a new session${
            payload.photos.length > 0 ? ` with ${payload.photos.length} photo(s)` : ''
          }.`,
          createdAt: nowIso,
          read: false,
          customerId: loggedInCustomer.id,
          sessionId: newSession.id,
          type: 'dropoff',
        },
        ...prev.notifications,
      ],
    }));
  };

  const handleCustomerPokeSession = (sessionId: string) => {
    if (!loggedInCustomer) return;
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId ? { ...s, lastPokedAt: nowIso } : s
      ),
      notifications: [
        {
          id: `notif-${Date.now()}`,
          title: 'Dress photo reminder',
          message: `${loggedInCustomer.name} tapped Poke dresses on an active session.`,
          createdAt: nowIso,
          read: false,
          customerId: loggedInCustomer.id,
          sessionId,
          type: 'poke',
        },
        ...prev.notifications,
      ],
    }));
  };

  const handleMarkCustomerNotificationsRead = () => {
    if (!loggedInCustomer) return;
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.customerId === loggedInCustomer.id ? { ...n, read: true } : n
      ),
    }));
  };

  const handleSendChatMessage = (
    customerId: string,
    text: string,
    sender: 'customer' | 'worker',
    isVoiceNote?: boolean
  ) => {
    const customer = state.customers.find((c) => c.id === customerId);
    const nowIso = new Date().toISOString();
    const message: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      customerId,
      sender,
      text,
      createdAt: nowIso,
      isVoiceNote,
    };
    setState((prev) => ({
      ...prev,
      chatMessages: [...prev.chatMessages, message],
      notifications: [
        {
          id: `notif-${Date.now()}`,
          title: sender === 'customer' ? `Message from ${customer?.name ?? 'customer'}` : 'Reply sent to customer',
          message: text,
          createdAt: nowIso,
          read: false,
          customerId,
          type: 'chat',
        },
        ...prev.notifications,
      ],
    }));
  };

  const handleToggleStar = (sessionId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId ? { ...s, starred: !s.starred } : s
      ),
    }));
  };

  const handleToggleSessionStatus = (sessionId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const nextStatus = s.status === 'open' ? 'completed' : 'open';
        return {
          ...s,
          status: nextStatus,
          completedAt: nextStatus === 'completed' ? new Date().toISOString() : undefined,
        };
      }),
    }));
  };

  const handleUpdatePrice = (sessionId: string, price: number) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => (s.id === sessionId ? { ...s, price } : s)),
    }));
  };

  const handleUpdateNotes = (sessionId: string, notes: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => (s.id === sessionId ? { ...s, notes } : s)),
    }));
  };

  const handleAddPhotos = (sessionId: string, newPhotos: SessionPhoto[]) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId ? { ...s, photos: [...s.photos, ...newPhotos] } : s
      ),
    }));
  };

  const handleDeletePhotos = (sessionId: string, photoIds: string[]) => {
    const idSet = new Set(photoIds);
    void deleteServerPhotos(photoIds);
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId
          ? { ...s, photos: s.photos.filter((p) => !idSet.has(p.id)) }
          : s
      ),
    }));
  };

  const handleSaveSortedPhotos = (sessionId: string, sortedPhotoIds: string[]) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId
          ? { ...s, photos: applySortedPhotos(s.photos, sortedPhotoIds) }
          : s
      ),
    }));
  };

  const handleDeleteSessionConfirmed = () => {
    if (!confirmDeleteSession) return;
    const targetId = confirmDeleteSession.id;
    const photoIdsToRemove = confirmDeleteSession.photos.map((p) => p.id);
    void deleteServerPhotos(photoIdsToRemove);
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== targetId),
    }));
    if (selectedSessionId === targetId) {
      setSelectedSessionId(null);
    }
  };

  const handleResetDemo = () => {
    void resetServerAppState().then(({ state: fresh, updatedAt }) => {
      lastUpdatedAtRef.current = updatedAt;
      setState(fresh);
      setSelectedCustomerId(null);
      setSelectedSessionId(null);
      setWorkerChatCustomerId(null);
      setActiveTab('customers');
      setSearchQuery('');
    });
  };

  const handleWorkerLogout = () => {
    void fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setWorkerToken(null);
    hasHydratedRef.current = false;
    lastUpdatedAtRef.current = 0;
    setState(getSeedAppState());
    setStateLoaded(false);
    setSelectedCustomerId(null);
    setSelectedSessionId(null);
    setWorkerChatCustomerId(null);
    setShiftModalOpen(false);
    resetHistoryRef.current = true;
    setAuthView('landing');
  };

  const handleCustomerLogout = () => {
    loggedInCustomerIdRef.current = null;
    setLoggedInCustomerId(null);
    resetHistoryRef.current = true;
    setAuthView('landing');
  };

  if (authView === 'worker-auth') {
    return (
      <WorkerAuthView
        onBack={() => goBack(() => setAuthView('landing'))}
        onAuthenticated={(token) => {
          setWorkerToken(token);
          resetHistoryRef.current = true;
          setAuthView('worker');
        }}
      />
    );
  }

  if (authView === 'customer-chat' && loggedInCustomer) {
    return (
      <CustomerChatView
        customer={loggedInCustomer}
        messages={state.chatMessages}
        viewerRole="customer"
        onBack={() => goBack(() => setAuthView('customer'))}
        onSendMessage={handleSendChatMessage}
      />
    );
  }

  if (authView === 'customer' && loggedInCustomer) {
    if (!stateLoaded) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center text-slate-500 gap-2">
          <div className="w-7 h-7 rounded-full border-2 border-[#0D9488] border-t-transparent animate-spin" />
          <span className="text-xs font-semibold">Loading your laundry sessions...</span>
        </div>
      );
    }

    return (
      <CustomerPortalView
        customer={loggedInCustomer}
        sessions={state.sessions}
        notifications={state.notifications}
        onLogout={handleCustomerLogout}
        onOpenChat={() => setAuthView('customer-chat')}
        onCreateSession={handleCustomerCreateSession}
        onPokeSession={handleCustomerPokeSession}
        onMarkNotificationsRead={handleMarkCustomerNotificationsRead}
      />
    );
  }

  if (authView === 'worker' && workerToken) {
    if (workerChatCustomer) {
      return (
        <CustomerChatView
          customer={workerChatCustomer}
          messages={state.chatMessages}
          viewerRole="worker"
          onBack={() => goBack(() => setWorkerChatCustomerId(null))}
          onSendMessage={handleSendChatMessage}
        />
      );
    }

    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
        <PWAInstallBanner />
        <TopHeader
          role={state.role}
          notifications={state.notifications}
          onToggleRole={handleToggleRole}
          onMarkAllRead={handleMarkAllRead}
          onOpenNotification={handleOpenNotification}
          onOpenShiftModal={() => setShiftModalOpen(true)}
        />

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 pt-5 pb-24">
          {!stateLoaded ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-500 gap-2">
              <div className="w-7 h-7 rounded-full border-2 border-[#0D9488] border-t-transparent animate-spin" />
              <span className="text-xs font-semibold">Loading shared pressing records...</span>
            </div>
          ) : selectedSession && sessionOwner ? (
            <SessionDetailsView
              customer={sessionOwner}
              session={selectedSession}
              onBackToCustomer={() => {
                goBack(() => {
                  setSelectedCustomerId(sessionOwner.id);
                  setSelectedSessionId(null);
                });
              }}
              onToggleStar={handleToggleStar}
              onToggleStatus={handleToggleSessionStatus}
              onUpdatePrice={handleUpdatePrice}
              onUpdateNotes={handleUpdateNotes}
              onAddPhotos={handleAddPhotos}
              onDeletePhotos={handleDeletePhotos}
              onSaveSortedPhotos={handleSaveSortedPhotos}
              onDeleteSession={(sess) => setConfirmDeleteSession(sess)}
            />
          ) : selectedCustomer ? (
            <CustomerDetailView
              customer={selectedCustomer}
              sessions={state.sessions}
              onBack={() => goBack(() => setSelectedCustomerId(null))}
              onEditCustomer={(cust) =>
                setCustomerModal({ isOpen: true, mode: 'edit', target: cust })
              }
              onDeleteCustomer={(cust) => setConfirmDeleteCustomer(cust)}
              onCreateSession={handleCreateSession}
              onOpenSession={(sessionId) => setSelectedSessionId(sessionId)}
              onToggleStar={handleToggleStar}
              onDeleteSession={(sess) => setConfirmDeleteSession(sess)}
              onOpenInAppChat={(cust) => setWorkerChatCustomerId(cust.id)}
            />
          ) : activeTab === 'customers' ? (
            <CustomersTab
              customers={state.customers}
              sessions={state.sessions}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onOpenAddCustomer={() =>
                setCustomerModal({ isOpen: true, mode: 'add', target: null })
              }
              onSelectCustomer={(id) => setSelectedCustomerId(id)}
            />
          ) : activeTab === 'starred' ? (
            <StarredTab
              customers={state.customers}
              sessions={state.sessions}
              onUnstar={handleToggleStar}
              onOpenSession={(customerId, sessionId) => {
                setSelectedCustomerId(customerId);
                setSelectedSessionId(sessionId);
              }}
            />
          ) : activeTab === 'analytics' ? (
            <AnalyticsTab
              customers={state.customers}
              sessions={state.sessions}
              onSelectCustomer={(customerId) => {
                setActiveTab('customers');
                setSelectedCustomerId(customerId);
                setSelectedSessionId(null);
              }}
            />
          ) : (
            <AiAnalysisTab
              customers={state.customers}
              sessions={state.sessions}
              onOpenCustomer={(customerId) => {
                setActiveTab('customers');
                setSelectedCustomerId(customerId);
                setSelectedSessionId(null);
              }}
            />
          )}
        </main>

        <BottomNav
          activeTab={activeTab}
          starredCount={starredCount}
          onSelectTab={handleSelectTab}
        />

        <CustomerFormModal
          isOpen={customerModal.isOpen}
          mode={customerModal.mode}
          initialCustomer={customerModal.target}
          onClose={() => setCustomerModal((prev) => ({ ...prev, isOpen: false }))}
          onSubmit={handleSaveCustomer}
        />

        <ConfirmModal
          isOpen={Boolean(confirmDeleteCustomer)}
          title="Delete Customer?"
          description={
            confirmDeleteCustomer
              ? `This will permanently remove ${confirmDeleteCustomer.name} and all their laundry sessions.`
              : ''
          }
          confirmLabel="Delete Customer"
          onClose={() => setConfirmDeleteCustomer(null)}
          onConfirm={handleDeleteCustomerConfirmed}
        />

        <ConfirmModal
          isOpen={Boolean(confirmDeleteSession)}
          title="Delete Session?"
          description="This laundry session and its attached garment photos will be permanently deleted."
          confirmLabel="Delete Session"
          onClose={() => setConfirmDeleteSession(null)}
          onConfirm={handleDeleteSessionConfirmed}
        />

        <ShiftModal
          isOpen={shiftModalOpen}
          role={state.role}
          onClose={() => setShiftModalOpen(false)}
          onSwitchRole={handleSetRole}
          onResetDemo={handleResetDemo}
          onLogout={handleWorkerLogout}
        />
      </div>
    );
  }

  return (
    <>
      <LandingPage
        onOpenCustomerLogin={() => setCustomerLoginOpen(true)}
        onOpenWorkerAuth={() => setAuthView('worker-auth')}
      />

      <CustomerLoginModal
        isOpen={customerLoginOpen}
        customers={state.customers}
        onClose={() => setCustomerLoginOpen(false)}
        onLoginSuccess={(customer) => {
          loggedInCustomerIdRef.current = customer.id;
          setLoggedInCustomerId(customer.id);
          setCustomerLoginOpen(false);
          setAuthView('customer');
        }}
        onSwitchToSignUp={() => {
          setCustomerLoginOpen(false);
          setCustomerSignUpOpen(true);
        }}
      />

      <CustomerSignUpModal
        isOpen={customerSignUpOpen}
        customers={state.customers}
        onClose={() => setCustomerSignUpOpen(false)}
        onBackToLogin={() => {
          setCustomerSignUpOpen(false);
          setCustomerLoginOpen(true);
        }}
        onCreateAccount={handleCustomerCreateAccount}
      />
    </>
  );
}
