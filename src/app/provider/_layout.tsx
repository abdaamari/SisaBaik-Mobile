import { Ionicons } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';

import { RoleGuard } from '@/components/role-guard';
import { fontFamily } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';


const icon =
  (name: keyof typeof Ionicons.glyphMap, label: string) =>
  ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} size={size} color={typeof color === 'string' ? color : undefined} accessibilityLabel={label} />
  );

export default function ProviderLayout() {
  const theme = useTheme();

  return (
    <RoleGuard role="provider">
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.primary,
          tabBarInactiveTintColor: theme.textSecondary,
          tabBarStyle: { backgroundColor: theme.card, borderTopColor: theme.border },
          tabBarLabelStyle: { fontFamily, fontSize: 11, fontWeight: '600' },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Beranda', tabBarIcon: icon('home-outline', 'Beranda') }} />
        <Tabs.Screen name="donations" options={{ title: 'Donasi saya', tabBarIcon: icon('basket-outline', 'Donasi saya') }} />
        <Tabs.Screen name="rewards" options={{ title: 'Hadiah', tabBarIcon: icon('gift-outline', 'Hadiah') }} />
        <Tabs.Screen name="messages" options={{ title: 'Pesan', tabBarIcon: icon('chatbubble-outline', 'Pesan') }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('person-outline', 'Profil') }} />
      </Tabs>
    </RoleGuard>
  );
}
