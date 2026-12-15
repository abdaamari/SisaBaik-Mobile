import { Tabs } from 'expo-router/js-tabs';

import { RoleGuard } from '@/components/role-guard';
import { renderFloatingTabBar, tabIcon, useTabOptions } from '@/components/role-tabs';
import { useNotifications } from '@/lib/notifications';

export default function PartnerLayout() {
  const options = useTabOptions();
  const { unreadChatCount } = useNotifications();

  return (
    <RoleGuard role="partner">
      <Tabs screenOptions={options} tabBar={renderFloatingTabBar}>
        <Tabs.Screen name="index" options={{ title: 'Beranda', tabBarIcon: tabIcon('home', 'Beranda') }} />
        <Tabs.Screen name="donations" options={{ title: 'Donasi', tabBarIcon: tabIcon('donations', 'Donasi tersedia') }} />
        <Tabs.Screen name="orders" options={{ title: 'Pesanan', tabBarIcon: tabIcon('orders', 'Pesanan saya') }} />
        <Tabs.Screen name="messages" options={{ title: 'Pesan', tabBarBadge: unreadChatCount || undefined, tabBarIcon: tabIcon('messages', 'Pesan') }} />
        <Tabs.Screen name="donation/[id]" options={{ href: null }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: tabIcon('profile', 'Profil') }} />
      </Tabs>
    </RoleGuard>
  );
}
