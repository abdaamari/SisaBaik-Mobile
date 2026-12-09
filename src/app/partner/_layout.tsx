import { Ionicons } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';

import { RoleGuard } from '@/components/role-guard';

const ACTIVE = '#208AEF';

const icon =
  (name: keyof typeof Ionicons.glyphMap, label: string) =>
  ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} size={size} color={typeof color === 'string' ? color : undefined} accessibilityLabel={label} />
  );

export default function PartnerLayout() {
  return (
    <RoleGuard role="partner">
      <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: ACTIVE }}>
        <Tabs.Screen name="index" options={{ title: 'Beranda', tabBarIcon: icon('home-outline', 'Beranda') }} />
        <Tabs.Screen name="donations" options={{ title: 'Donasi', tabBarIcon: icon('basket-outline', 'Donasi tersedia') }} />
        <Tabs.Screen name="orders" options={{ title: 'Pesanan', tabBarIcon: icon('bag-handle-outline', 'Pesanan saya') }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('person-outline', 'Profil') }} />
      </Tabs>
    </RoleGuard>
  );
}
