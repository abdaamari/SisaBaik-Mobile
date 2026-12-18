import type { SupabaseClient } from '@supabase/supabase-js';

export type Message = {
  id: string;
  thread_id: string;
  sender_id: string;
  body: string;
  image_url?: string | null;
  deleted_at?: string | null;
  created_at: string;
};

const PAGE_SIZE = 50;
const COLUMNS_WITH_IMAGE = 'id, thread_id, sender_id, body, image_url, deleted_at, created_at';
const COLUMNS_LEGACY = 'id, thread_id, sender_id, body, created_at';

export async function getChatHistory(
  client: SupabaseClient, threadId: string, signal: AbortSignal,
  before: Message | null, since: string | null,
) {
  const rows: Message[] = [];
  let cursor = before;
  let columns = COLUMNS_WITH_IMAGE;
  for (;;) {
    signal.throwIfAborted();
    let query = client.from('chat_messages')
      .select(columns)
      .eq('thread_id', threadId)
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .limit(PAGE_SIZE + 1);
    if (cursor) query = query.or(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
    if (since) query = query.gte('created_at', since);
    const { data, error } = await query.abortSignal(signal);
    if (error) {
      if (columns === COLUMNS_WITH_IMAGE && error.code === '42703') {
        columns = COLUMNS_LEGACY;
        continue;
      }
      throw new Error(error.message);
    }
    const page = (data ?? []) as unknown as Message[];
    rows.push(...page.slice(0, PAGE_SIZE));
    cursor = page.length > PAGE_SIZE ? rows[rows.length - 1] : null;
    // Only catch-up after reconnect can span multiple pages.
    if (!since || !cursor) return { messages: rows.reverse(), olderBefore: cursor };
  }
}

export function mergeMessages(current: Message[], incoming: Message[]) {
  if (!incoming.length) return current;
  if (!current.length) return incoming;
  const byId = new Map(current.map(message => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => {
    // Postgres UTC timestamps retain microseconds; localeCompare can reorder punctuation.
    if (a.created_at === b.created_at) return a.id.localeCompare(b.id);
    return a.created_at < b.created_at ? -1 : 1;
  });
}
