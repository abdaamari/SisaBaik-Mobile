import { useSyncExternalStore } from 'react';

import { useThemePreference } from '@/lib/theme-preference';

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export function useColorScheme() {
  const hasHydrated = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const { resolvedScheme } = useThemePreference();

  if (hasHydrated) {
    return resolvedScheme;
  }

  return 'light' as const;
}
