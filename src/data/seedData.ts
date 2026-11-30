import type { AppState } from '../types/pressing';

export const CURRENT_SEED_VERSION = 2;

// Start with an empty workspace rather than inventing customer information or
// accidentally exposing example data.
export const INITIAL_APP_STATE: AppState = {
  seedVersion: CURRENT_SEED_VERSION,
  role: 'Admin',
  customers: [],
  sessions: [],
  notifications: [],
  chatMessages: [],
};
