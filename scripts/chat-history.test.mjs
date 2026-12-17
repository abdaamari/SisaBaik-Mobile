import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { getChatHistory, mergeMessages } from '../src/lib/chat-history.ts';

test('history keeps tied timestamps intact across older pages, live inserts and reconnects', async () => {
  const time = '2026-12-15T09:00:00.123456+00:00';
  const row = n => ({ id: String(n).padStart(3, '0'), created_at: time, thread_id: 'chat' });
  const rows = Array.from({ length: 53 }, (_, i) => row(53 - i));
  const requests = [];
  const client = createClient('https://example.supabase.co', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async input => {
      const params = new URL(input).searchParams;
      requests.push(params);
      const before = params.get('or')?.match(/id\.lt\.(\d+)/)?.[1];
      return Response.json(rows.filter(m => !before || m.id < before).slice(0, Number(params.get('limit'))));
    } },
  });
  const signal = new AbortController().signal;
  const first = await getChatHistory(client, 'chat', signal, null, null);
  assert.equal(first.messages.length, 50);
  assert.equal(first.olderBefore.id, '004');
  rows.unshift(row(54));
  const older = await getChatHistory(client, 'chat', signal, first.olderBefore, null);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].get('or'), `(created_at.lt.${time},and(created_at.eq.${time},id.lt.004))`);
  assert.equal(older.olderBefore, null);
  const current = mergeMessages([...first.messages, row(54)], older.messages);
  rows.unshift(row(55));
  const catchup = await getChatHistory(client, 'chat', signal, null, time);
  assert.equal(requests[2].get('created_at'), `gte.${time}`);
  assert.ok(requests.every(p => p.get('thread_id') === 'eq.chat' && p.get('order') === 'created_at.desc,id.desc'));
  assert.deepEqual(mergeMessages(current, catchup.messages), rows.toReversed());
});

test('history preserves image_url and falls back when image_url column is missing', async () => {
  const photoRow = {
    id: 'm1',
    thread_id: 'chat',
    sender_id: 'u1',
    body: '📷',
    image_url: 'https://example.supabase.co/storage/v1/object/public/donation-images/u1/chat/1.jpg',
    created_at: '2026-12-17T05:00:00.000000+00:00',
  };
  const photoClient = createClient('https://example.supabase.co', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async () => Response.json([photoRow]) },
  });
  const withPhoto = await getChatHistory(photoClient, 'chat', new AbortController().signal, null, null);
  assert.equal(withPhoto.messages[0].image_url, photoRow.image_url);

  const selects = [];
  const legacyClient = createClient('https://example.supabase.co', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async input => {
        const select = new URL(input).searchParams.get('select');
        selects.push(select);
        if (select?.includes('image_url')) {
          return Response.json(
            { code: '42703', message: 'column chat_messages.image_url does not exist' },
            { status: 400 }
          );
        }
        return Response.json([{ id: 'm2', thread_id: 'chat', sender_id: 'u1', body: 'Halo', created_at: photoRow.created_at }]);
      },
    },
  });
  const legacy = await getChatHistory(legacyClient, 'chat', new AbortController().signal, null, null);
  assert.equal(selects.length, 2);
  assert.equal(legacy.messages[0].body, 'Halo');
});
