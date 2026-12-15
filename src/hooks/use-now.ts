import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

export function useNow(interval = 30_000) {
  const [now, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const sync = (state: string) => {
      clearInterval(timer);
      if (state !== 'active') return;
      setNow(Date.now());
      timer = setInterval(() => setNow(Date.now()), interval);
    };
    sync(AppState.currentState ?? 'active');
    const listener = AppState.addEventListener('change', sync);
    return () => { clearInterval(timer); listener.remove(); };
  }, [interval]));
  return now;
}
