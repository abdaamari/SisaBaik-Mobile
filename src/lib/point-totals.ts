import type { SupabaseClient } from '@supabase/supabase-js';

export async function getPointTotals(client: SupabaseClient, userId: string, signal: AbortSignal) {
  const result = await client.rpc('get_my_point_totals').abortSignal(signal);
  if (!result.error) return (result.data?.[0] ?? { earned: 0, redeemed: 0 }) as { earned: number; redeemed: number };
  if (result.error.code !== 'PGRST202') throw new Error(result.error.message);

  // shortcut: read the ledger until the totals RPC is deployed; remove this fallback after rollout.
  const totals = { earned: 0, redeemed: 0 };
  const latest = await client.from('point_transactions').select('created_at')
    .eq('user_id', userId).order('created_at', { ascending: false }).limit(1).abortSignal(signal).maybeSingle();
  if (latest.error) throw new Error(latest.error.message);
  if (!latest.data) return totals;
  const cutoff = latest.data.created_at;
  let offset = 0;
  while (true) {
    signal.throwIfAborted();
    const { data, error, count } = await client.from('point_transactions')
      .select('type, amount', { count: 'exact' })
      .eq('user_id', userId).lte('created_at', cutoff)
      .order('created_at').order('id').range(offset, offset + 499).abortSignal(signal);
    if (error) throw new Error(error.message);
    if (!data?.length) {
      if (count && offset < count) throw new Error('Riwayat poin belum lengkap. Coba muat ulang.');
      return totals;
    }
    for (const transaction of data) {
      if (transaction.type === 'earned') totals.earned += transaction.amount;
      if (transaction.type === 'redeemed') totals.redeemed += transaction.amount;
    }
    offset += data.length;
    if (count !== null && offset >= count) return totals;
  }
}
