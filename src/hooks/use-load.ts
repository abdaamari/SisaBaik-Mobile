import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

/** Reload on return to a tab; ignore responses from a previous filter or screen. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, initial: T) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [loadedQuery, setLoadedQuery] = useState<typeof load | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const value = await load(controller.signal);
      if (!controller.signal.aborted) { setData(value); setLoadedQuery(() => load); setError(null); }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Data gagal dimuat. Coba lagi.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [load]);
  useFocusEffect(useCallback(() => {
    void refresh();
    return () => request.current?.abort();
  }, [refresh]));
  return { data, loading, refreshing: loading && loadedQuery === load, error, refresh };
}
