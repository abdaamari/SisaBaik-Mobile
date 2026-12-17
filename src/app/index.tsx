import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { hasSeenOnboarding } from '@/lib/onboarding';

export default function Index() {
  const theme = useTheme();
  const { status, profile } = useAuth();
  const [onboardingSeen, setOnboardingSeen] = useState<boolean | null>(
    Platform.OS === 'web' ? true : null
  );

  useEffect(() => {
    if (Platform.OS === 'web' || status !== 'signedOut') return;
    let active = true;
    hasSeenOnboarding().then((seen) => {
      if (active) setOnboardingSeen(seen);
    });
    return () => {
      active = false;
    };
  }, [status]);

  if (status === 'loading' || (status === 'signedOut' && Platform.OS !== 'web' && onboardingSeen === null)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.background }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (status === 'signedIn' && profile) {
    return <Redirect href={ROLE_HOME[profile.role]} />;
  }
  if (status === 'no-profile') return <Redirect href="/complete-profile" />;

  if (Platform.OS === 'web') {
    return <Redirect href="/landing" />;
  }

  return <Redirect href={onboardingSeen ? '/login' : '/onboarding'} />;
}
