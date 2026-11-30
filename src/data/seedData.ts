import type { AppState } from '../types/pressing';

// The repository omitted its referenced seed module. Start with an empty workspace
// rather than inventing customer information or accidentally exposing example data.
export const INITIAL_APP_STATE: AppState = {
  role: 'Admin',
  customers: [],
  sessions: [],
  notifications: [],
};
