import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';

export default function Index() {
  const theme = useTheme();
  const { status, profile } = useAuth();

  if (status === 'loading') {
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

  return <Redirect href="/landing" />;
}
