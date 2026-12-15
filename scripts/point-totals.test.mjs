import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { getPointTotals } from '../src/lib/point-totals.ts';

test('missing totals RPC reads the complete user ledger even with a lower server row cap', async () => {
  const offsets = [];
  const cutoff = '2026-12-14T10:00:00Z';
  const client = createClient('https://example.supabase.co', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async input => {
      const url = new URL(input);
      if (url.pathname.endsWith('/rpc/get_my_point_totals')) {
        return Response.json({ code: 'PGRST202', message: 'Function missing' }, { status: 404 });
      }
      assert.equal(url.searchParams.get('user_id'), 'eq.provider');
      if (url.searchParams.get('select') === 'created_at') return Response.json([{ created_at: cutoff }]);
      assert.equal(url.searchParams.get('created_at'), `lte.${cutoff}`);
      const offset = Number(url.searchParams.get('offset'));
      offsets.push(offset);
      return Response.json(offset === 0
        ? [{ type: 'earned', amount: 10 }, { type: 'redeemed', amount: 5 }]
        : [{ type: 'earned', amount: 20 }],
      { headers: { 'content-range': offset === 0 ? '0-1/3' : '2-2/3' } });
    } },
  });
  assert.deepEqual(await getPointTotals(client, 'provider', new AbortController().signal), { earned: 30, redeemed: 5 });
  assert.deepEqual(offsets, [0, 2]);
});
