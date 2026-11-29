import test from 'node:test';
import assert from 'node:assert/strict';
import { getSeedAppState, normalizeLoadedState } from './storage';

test('normalizeLoadedState falls back cleanly on invalid payloads and preserves valid server state', () => {
  const fallback = normalizeLoadedState(null);
  assert.ok(fallback.customers.length > 0);
  assert.ok(fallback.sessions.length > 0);

  const seed = getSeedAppState();
  const custom = normalizeLoadedState({
    role: 'Admin',
    customers: [
      { id: 'c-shared', name: 'Shared Link Client', phone: '671000111', createdAt: '2026-11-29T10:00:00' },
    ],
    sessions: [
      {
        id: 's-shared',
        customerId: 'c-shared',
        status: 'open',
        starred: true,
        price: 3500,
        notes: 'Saved on site',
        createdAt: '2026-11-29T10:00:00',
        photos: [
          {
            id: 'ph-shared-1',
            url: '/api/photos/ph-shared-1/normal',
            hdUrl: '/api/photos/ph-shared-1/hd',
            caption: 'Silk dress',
            addedAt: '2026-11-29T10:01:00',
            hasHd: true,
          },
        ],
      },
    ],
    notifications: seed.notifications,
  });

  assert.equal(custom.role, 'Admin');
  assert.equal(custom.customers[0].name, 'Shared Link Client');
  assert.equal(custom.sessions[0].photos[0].url, '/api/photos/ph-shared-1/normal');
  assert.equal(custom.sessions[0].photos[0].hdUrl, '/api/photos/ph-shared-1/hd');
});
