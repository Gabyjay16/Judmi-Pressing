import { CURRENT_SEED_VERSION, INITIAL_APP_STATE } from '../data/seedData';
import type { AppState } from '../types/pressing';
import { autoCloseExpiredSessions } from './pressingLogic';

export function getSeedAppState(): AppState {
  const { sessions } = autoCloseExpiredSessions(INITIAL_APP_STATE.sessions);
  return {
    ...INITIAL_APP_STATE,
    sessions,
    chatMessages: INITIAL_APP_STATE.chatMessages ?? [],
    seedVersion: CURRENT_SEED_VERSION,
  };
}

export function normalizeLoadedState(rawState: Partial<AppState> | null | undefined): AppState {
  if (
    !rawState ||
    !Array.isArray(rawState.customers) ||
    !Array.isArray(rawState.sessions) ||
    !Array.isArray(rawState.notifications)
  ) {
    return getSeedAppState();
  }

  const { sessions } = autoCloseExpiredSessions(rawState.sessions);
  return {
    role: rawState.role === 'Admin' ? 'Admin' : 'Worker',
    customers: rawState.customers,
    sessions,
    notifications: rawState.notifications,
    chatMessages: Array.isArray(rawState.chatMessages) ? rawState.chatMessages : [],
    seedVersion: typeof rawState.seedVersion === 'number' ? rawState.seedVersion : CURRENT_SEED_VERSION,
  };
}

let pendingSaveChain: Promise<number> = Promise.resolve(0);

export async function fetchServerAppState(): Promise<{ state: AppState; updatedAt: number }> {
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (!res.ok) {
      return { state: getSeedAppState(), updatedAt: 0 };
    }
    const data = (await res.json()) as { state: Partial<AppState> | null; updatedAt?: number };
    if (
      !data.state ||
      typeof data.state.seedVersion !== 'number' ||
      data.state.seedVersion < CURRENT_SEED_VERSION
    ) {
      return await resetServerAppState();
    }

    const normalized = normalizeLoadedState(data.state);
    return {
      state: normalized,
      updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
    };
  } catch {
    return { state: getSeedAppState(), updatedAt: 0 };
  }
}

export function saveServerAppState(state: AppState): Promise<number> {
  const next = pendingSaveChain.then(async () => {
    try {
      const res = await fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state }),
      });
      if (!res.ok) return 0;
      const data = (await res.json()) as { updatedAt?: number };
      return typeof data.updatedAt === 'number' ? data.updatedAt : Date.now();
    } catch {
      return 0;
    }
  });
  pendingSaveChain = next.catch(() => 0);
  return next;
}

export async function resetServerAppState(): Promise<{ state: AppState; updatedAt: number }> {
  const fresh = getSeedAppState();
  try {
    const res = await fetch('/api/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: fresh }),
    });
    if (!res.ok) return { state: fresh, updatedAt: Date.now() };
    const data = (await res.json()) as { updatedAt?: number };
    return {
      state: fresh,
      updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
    };
  } catch {
    return { state: fresh, updatedAt: Date.now() };
  }
}

export async function deleteServerPhotos(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await fetch('/api/photos', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
  } catch {
    // Ignore transient delete errors cleanly
  }
}
