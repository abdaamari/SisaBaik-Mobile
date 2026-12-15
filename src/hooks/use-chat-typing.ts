import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState } from 'react-native';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export function useChatTyping(threadId: string | null) {
  const [typingThread, setTypingThread] = useState<string | null>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const ready = useRef(false);
  const lastSent = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const publish = useCallback((active: boolean) => {
    if (ready.current) void channel.current?.send({ type: 'broadcast', event: 'typing', payload: { active } });
  }, []);
  const stop = useCallback(() => {
    if (idle.current) clearTimeout(idle.current);
    lastSent.current = 0;
    publish(false);
  }, [publish]);
  useFocusEffect(useCallback(() => {
    if (!threadId) return;
    let expiry: ReturnType<typeof setTimeout>;
    const next = supabase.channel(`chat-typing:${threadId}`, { config: { private: true, broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (channel.current !== next) return;
        if (typeof payload?.active !== 'boolean') return;
        clearTimeout(expiry);
        setTypingThread(payload.active ? threadId : null);
        if (payload.active) expiry = setTimeout(() => setTypingThread(null), 3500);
      });
    channel.current = next;
    next.subscribe(status => { if (channel.current === next) ready.current = status === 'SUBSCRIBED'; });
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') stop(); });
    return () => {
      stop(); ready.current = false; clearTimeout(expiry); listener.remove();
      setTypingThread(null);
      void supabase.removeChannel(next); channel.current = null;
    };
  }, [threadId, stop]));
  const update = useCallback((text: string) => {
    if (!text.trim()) { stop(); return; }
    if (Date.now() - lastSent.current > 1200) { publish(true); lastSent.current = Date.now(); }
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(stop, 2500);
  }, [publish, stop]);
  return { typing: !!threadId && typingThread === threadId, update, stop };
}
