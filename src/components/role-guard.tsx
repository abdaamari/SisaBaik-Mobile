import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import type { ReactNode } from 'react';

import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth, type Role } from '@/lib/auth';

export function RoleGuard({ role, children }: { role: Role; children: ReactNode }) {
  const theme = useTheme();
  const { status, profile } = useAuth();

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.background }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (status === 'no-profile') return <Redirect href="/complete-profile" />;
  if (status !== 'signedIn' || !profile) {
    return <Redirect href="/login" />;
  }

  if (profile.role !== role) {
    return <Redirect href={ROLE_HOME[profile.role]} />;
  }

  return <>{children}</>;
}
