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

export default function AdminLayout() {
  const theme = useTheme();

  return (
    <RoleGuard role="admin">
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
        <Tabs.Screen name="users" options={{ title: 'Pengguna', tabBarIcon: icon('people-outline', 'Pengguna') }} />
        <Tabs.Screen name="donations" options={{ title: 'Donasi', tabBarIcon: icon('basket-outline', 'Donasi') }} />
        <Tabs.Screen name="orders" options={{ title: 'Pesanan', tabBarIcon: icon('bag-handle-outline', 'Pesanan') }} />
        <Tabs.Screen name="rewards" options={{ title: 'Hadiah', tabBarIcon: icon('pricetag-outline', 'Hadiah') }} />
        <Tabs.Screen name="redemptions" options={{ title: 'Penukaran', tabBarIcon: icon('gift-outline', 'Penukaran') }} />
        <Tabs.Screen name="messages" options={{ title: 'Pesan', tabBarIcon: icon('chatbubble-outline', 'Pesan') }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('person-outline', 'Profil') }} />
      </Tabs>
    </RoleGuard>
  );
}
