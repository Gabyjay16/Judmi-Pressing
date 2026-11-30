import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySortedPhotos,
  autoCloseExpiredSessions,
  buildLocalDataSummary,
  computeAnalytics,
  computeBusinessInsights,
  filterCustomers,
  filterSessionsByRange,
  findCustomerByPhone,
  formatFCFA,
  formatRelativeDate,
  formatSessionTimestamp,
  formatShortDate,
  formatWhatsAppUrl,
  sortPhotos,
  validateCustomerInput,
  validateWorkerAuthInput,
} from './pressingLogic';
import type { Customer, LaundrySession } from '../types/pressing';

const refNow = new Date('2026-11-29T10:30:00');

const sampleCustomers: Customer[] = [
  { id: 'c1', name: 'Esther Building', phone: '671445419', createdAt: '2026-11-01T09:00:00' },
  { id: 'c2', name: 'Ghost Nac', phone: '658997906', createdAt: '2026-11-05T11:00:00' },
  { id: 'c3', name: 'Bike man', phone: '0008', createdAt: '2026-11-05T10:00:00' },
];

const sampleSessions: LaundrySession[] = [
  {
    id: 's1',
    customerId: 'c1',
    status: 'open',
    starred: true,
    price: 2500,
    notes: 'Press shirts',
    createdAt: '2026-11-29T10:08:00',
    photos: [
      { id: 'p1', url: '/a.jpg', caption: 'Shirt', addedAt: '2026-11-29T10:08:00' },
      { id: 'p2', url: '/b.jpg', caption: 'Suit', addedAt: '2026-11-29T10:12:00' },
    ],
  },
  {
    id: 's2',
    customerId: 'c2',
    status: 'completed',
    starred: false,
    price: 4250,
    notes: 'Done',
    createdAt: '2026-11-15T14:00:00',
    completedAt: '2026-11-16T10:00:00',
    photos: [],
  },
  {
    id: 's3',
    customerId: 'c1',
    status: 'completed',
    starred: false,
    price: 3000,
    notes: 'October order',
    createdAt: '2026-10-20T09:00:00',
    completedAt: '2026-10-21T16:00:00',
    photos: [],
  },
];

test('formatFCFA formats integers cleanly', () => {
  assert.equal(formatFCFA(2500), '2500 FCFA');
  assert.equal(formatFCFA(0), '0 FCFA');
  assert.equal(formatFCFA(-50), '0 FCFA');
});

test('formatRelativeDate returns today and day offsets accurately', () => {
  assert.equal(formatRelativeDate('2026-11-29T08:00:00', refNow), 'today');
  assert.equal(formatRelativeDate('2026-11-28T15:00:00', refNow), '1 day ago');
  assert.equal(formatRelativeDate('2026-11-27T09:00:00', refNow), '2 days ago');
  assert.equal(formatRelativeDate('2026-11-26T09:00:00', refNow), '3 days ago');
});

test('formatShortDate and formatSessionTimestamp produce expected display strings', () => {
  assert.equal(formatShortDate('2026-11-29T10:08:00'), 'Nov 29, 2026');
  assert.equal(
    formatSessionTimestamp('2026-11-29T10:08:00'),
    'Session started Nov 29, 2026, 10:08 AM'
  );
});

test('filterCustomers matches by name/phone and orders by most recent photo upload', () => {
  assert.equal(filterCustomers(sampleCustomers, sampleSessions, 'esther', refNow).length, 1);
  assert.equal(filterCustomers(sampleCustomers, sampleSessions, '65899', refNow)[0].id, 'c2');
  assert.equal(filterCustomers(sampleCustomers, sampleSessions, 'xyz', refNow).length, 0);

  const sessionsWithRecentUpload: LaundrySession[] = sampleSessions.map((s) =>
    s.id === 's2'
      ? {
          ...s,
          photos: [
            { id: 'p-new', url: '/new.jpg', caption: 'Latest upload', addedAt: '2026-11-29T10:25:00' },
          ],
        }
      : s
  );
  const ordered = filterCustomers(sampleCustomers, sessionsWithRecentUpload, '', refNow);
  assert.equal(ordered[0].id, 'c2');
});

test('autoCloseExpiredSessions closes open sessions older than 3 days and preserves newer ones', () => {
  const mixed: LaundrySession[] = [
    { ...sampleSessions[0], id: 'recent-open', status: 'open', createdAt: '2026-11-27T11:00:00' },
    { ...sampleSessions[0], id: 'old-open', status: 'open', createdAt: '2026-11-25T09:00:00' },
    { ...sampleSessions[1], id: 'already-done', status: 'completed', createdAt: '2026-11-15T14:00:00' },
  ];

  const result = autoCloseExpiredSessions(mixed, refNow);
  assert.equal(result.changedCount, 1);
  assert.equal(result.sessions.find((s) => s.id === 'recent-open')?.status, 'open');
  const closed = result.sessions.find((s) => s.id === 'old-open');
  assert.equal(closed?.status, 'completed');
  assert.equal(closed?.autoClosed, true);
});

test('validateCustomerInput enforces required name and valid 3-15 digit phone codes', () => {
  assert.equal(validateCustomerInput('A', '671445419').valid, false);
  assert.equal(validateCustomerInput('Civitas', '12').valid, false);
  assert.equal(validateCustomerInput('Civitas', '1480').valid, true);
  assert.equal(validateCustomerInput('Yeri Benz', '000').valid, true);
  assert.equal(validateCustomerInput('Civitas', '671445419').valid, true);
});

test('formatWhatsAppUrl builds clean WhatsApp links without prefilled text', () => {
  const url9 = formatWhatsAppUrl('671445419');
  assert.equal(url9, 'https://wa.me/237671445419');
  assert.equal(url9.includes('?text='), false);

  const urlShort = formatWhatsAppUrl('1480');
  assert.equal(urlShort, 'https://wa.me/1480');
  assert.equal(urlShort.includes('?text='), false);
});

test('findCustomerByPhone matches exact, leading-zero, and +237 numbers', () => {
  assert.equal(findCustomerByPhone(sampleCustomers, '658997906')?.id, 'c2');
  assert.equal(findCustomerByPhone(sampleCustomers, '+237 658 997 906')?.id, 'c2');
  assert.equal(findCustomerByPhone(sampleCustomers, '0008')?.id, 'c3');
  assert.equal(findCustomerByPhone(sampleCustomers, '999999'), null);
});

test('validateWorkerAuthInput validates phone and password length', () => {
  assert.equal(validateWorkerAuthInput('12', 'secret').valid, false);
  assert.equal(validateWorkerAuthInput('681597837', '12').valid, false);
  assert.equal(validateWorkerAuthInput('681597837', '1234567').valid, false);
  assert.equal(validateWorkerAuthInput('681597837', '12345678').valid, true);
});

test('computeAnalytics filters correctly across week, month, custom, and all ranges', () => {
  const week = computeAnalytics(sampleSessions, 'week', undefined, refNow);
  assert.equal(week.totalSessions, 1);
  assert.equal(week.revenue, 2500);
  assert.equal(week.openSessions, 1);
  assert.equal(week.completedSessions, 0);

  const month = computeAnalytics(sampleSessions, 'month', undefined, refNow);
  assert.equal(month.totalSessions, 2);
  assert.equal(month.revenue, 6750);

  const custom = computeAnalytics(
    sampleSessions,
    'custom',
    { startDate: '2026-10-01', endDate: '2026-10-31' },
    refNow
  );
  assert.equal(custom.totalSessions, 1);
  assert.equal(custom.revenue, 3000);

  const all = computeAnalytics(sampleSessions, 'all', undefined, refNow);
  assert.equal(all.totalSessions, 3);
  assert.equal(all.revenue, 9750);
  assert.equal(filterSessionsByRange(sampleSessions, 'all', undefined, refNow).length, 3);
});

test('sortPhotos orders newest or oldest accurately', () => {
  const photos = sampleSessions[0].photos;
  assert.equal(sortPhotos(photos, 'newest')[0].id, 'p2');
  assert.equal(sortPhotos(photos, 'oldest')[0].id, 'p1');
});

test('applySortedPhotos saves selected sorted dresses and clears unselected ones', () => {
  const photos = sampleSessions[0].photos;
  const firstSave = applySortedPhotos(photos, ['p2']);
  assert.equal(firstSave.find((p) => p.id === 'p1')?.sorted, false);
  assert.equal(firstSave.find((p) => p.id === 'p2')?.sorted, true);

  const secondSave = applySortedPhotos(firstSave, ['p1']);
  assert.equal(secondSave.find((p) => p.id === 'p1')?.sorted, true);
  assert.equal(secondSave.find((p) => p.id === 'p2')?.sorted, false);
});

test('computeBusinessInsights and buildLocalDataSummary aggregate backlog and top customers', () => {
  const insights = computeBusinessInsights(sampleCustomers, sampleSessions, refNow);
  assert.equal(insights.openBacklogCount, 1);
  assert.equal(insights.openBacklogValue, 2500);
  assert.equal(insights.topCustomers[0].name, 'Esther Building');
  assert.equal(insights.topCustomers[0].totalSpent, 5500);

  const summary = buildLocalDataSummary('Summarize pending clothes', sampleCustomers, sampleSessions, refNow);
  assert.match(summary, /1 open laundry sessions/);
  assert.match(summary, /Esther Building/);
});
