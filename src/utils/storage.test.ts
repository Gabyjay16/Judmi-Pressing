import test from 'node:test';
import assert from 'node:assert/strict';
import { getSeedAppState, normalizeLoadedState } from './storage';

test('getSeedAppState loads the exact customer directory with zero initial sessions', () => {
  const seed = getSeedAppState();
  assert.equal(seed.customers.length, 49);
  assert.equal(seed.customers[0].name, 'Esther Building');
  assert.equal(seed.customers[0].phone, '671445419');
  assert.equal(seed.customers[1].name, 'Ghost Nac');
  assert.equal(seed.customers[1].phone, '658997906');
  assert.equal(seed.customers[48].name, 'Yeri Benz');
  assert.equal(seed.customers[48].phone, '000');
  assert.equal(seed.sessions.length, 0);
  assert.equal(seed.notifications.length, 0);
  assert.equal(seed.chatMessages.length, 0);
});

test('normalizeLoadedState falls back cleanly on invalid payloads and preserves valid server state', () => {
  const fallback = normalizeLoadedState(null);
  assert.equal(fallback.customers.length, 49);
  assert.equal(fallback.sessions.length, 0);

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
});
