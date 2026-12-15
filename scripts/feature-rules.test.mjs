import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canClaimDonation, firstUnreadMessage, freshness, notificationData, searchFilter, validUsername } from '../src/lib/feature-rules.ts';

test('claim requires verification, availability, and strictly future expiry', () => {
  const now = Date.parse('2026-12-14T10:00:00Z');
  assert.equal(canClaimDonation('available', '2026-12-14T11:00:00Z', true, now), true);
  for (const [status, expiry, verified] of [
    ['claimed', '2026-12-14T11:00:00Z', true],
    ['available', '2026-12-14T11:00:00Z', false],
    ['available', '2026-12-14T10:00:00Z', true],
    ['available', 'invalid', true],
  ]) assert.equal(canClaimDonation(status, expiry, verified, now), false);
});

test('search keeps quotes, commas, and wildcard input inside a literal pattern', () => {
  assert.equal(searchFilter(['food_name'], '  50%_\\",status.eq.claimed  '),
    'food_name.ilike."%50\\%\\_\\\\\\",status.eq.claimed%"');
});

test('notification payloads support old JSON strings and reject malformed data', () => {
  assert.deepEqual(notificationData('{"chat_thread_id":"thread"}'), { chat_thread_id: 'thread' });
  for (const value of ['{', 'null', '[]', null, 42, []]) assert.deepEqual(notificationData(value), {});
});

test('username validation rejects separators, Unicode, and invalid lengths', () => {
  assert.equal(validUsername('mitra_01'), true);
  for (const value of ['ab', 'a'.repeat(25), 'Mitra', 'mitra.name', 'mitra nama', 'mitrá']) {
    assert.equal(validUsername(value), false);
  }
});

test('freshness clamps expired and distant dates and rounds partial minutes up', () => {
  const now = Date.parse('2026-12-14T10:00:00Z');
  assert.deepEqual(freshness('2026-12-14T09:00:00Z', now),
    { remaining: 0, label: 'Waktu habis', urgent: true, ratio: 0 });
  assert.equal(freshness('2026-12-14T10:00:01Z', now).label, '0 jam 1 menit');
  assert.equal(freshness('2026-12-16T10:00:00Z', now).ratio, 1);
});

test('unread divider skips own messages and includes the exact notification boundary', () => {
  const since = '2026-12-14T10:00:00Z';
  const messages = [
    { id: 'old', sender_id: 'other', created_at: '2026-12-14T09:59:59Z' },
    { id: 'own', sender_id: 'me', created_at: since },
    { id: 'new', sender_id: 'other', created_at: since },
  ];
  assert.equal(firstUnreadMessage(messages, 'me', since), 'new');
  assert.equal(firstUnreadMessage(messages, 'me', null), null);
});
