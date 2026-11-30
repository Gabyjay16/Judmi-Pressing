import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchServerAppState, getSeedAppState, normalizeLoadedState } from './storage';

test('getSeedAppState starts with a safe empty workspace and current seed version', () => {
  const seed = getSeedAppState();
  assert.equal(seed.role, 'Admin');
  assert.deepEqual(seed.customers, []);
  assert.deepEqual(seed.sessions, []);
  assert.deepEqual(seed.notifications, []);
  assert.deepEqual(seed.chatMessages, []);
  assert.equal(seed.seedVersion, 1);
});

test('normalizeLoadedState falls back cleanly and preserves valid state without a seed version', () => {
  const fallback = normalizeLoadedState(null);
  assert.deepEqual(fallback.customers, []);
  assert.equal(fallback.seedVersion, 1);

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
    notifications: [],
    chatMessages: [
      {
        id: 'msg-1',
        customerId: 'c-shared',
        sender: 'customer',
        text: 'Hello',
        createdAt: '2026-11-29T10:05:00',
      },
    ],
  });

  assert.equal(custom.role, 'Admin');
  assert.equal(custom.customers[0].name, 'Shared Link Client');
  assert.equal(custom.sessions[0].photos[0].url, '/api/photos/ph-shared-1/normal');
  assert.equal(custom.sessions[0].photos[0].hdUrl, '/api/photos/ph-shared-1/hd');
  assert.equal(custom.chatMessages[0].text, 'Hello');
  assert.equal(custom.seedVersion, 1);
});

test('fetchServerAppState keeps valid legacy server data without resetting it', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        state: {
          role: 'Admin',
          customers: [
            { id: 'c-existing', name: 'Existing Customer', phone: '671000222', createdAt: '2026-11-29T10:00:00' },
          ],
          sessions: [],
          notifications: [],
        },
        updatedAt: 123,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );

  try {
    const result = await fetchServerAppState();
    assert.equal(result.state.customers[0].id, 'c-existing');
    assert.equal(result.state.seedVersion, 1);
    assert.equal(result.updatedAt, 123);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
