import { Tabs } from 'expo-router/js-tabs';

import { RoleGuard } from '@/components/role-guard';
import { renderFloatingTabBar, tabIcon, useTabOptions } from '@/components/role-tabs';
import { useNotifications } from '@/lib/notifications';

export default function AdminLayout() {
  const options = useTabOptions();
  const { unreadChatCount } = useNotifications();

  return (
    <RoleGuard role="admin">
      <Tabs screenOptions={options} tabBar={renderFloatingTabBar}>
        <Tabs.Screen name="index" options={{ title: 'Beranda', tabBarIcon: tabIcon('home', 'Beranda') }} />
        <Tabs.Screen name="users" options={{ title: 'Pengguna', tabBarIcon: tabIcon('users', 'Pengguna') }} />
        <Tabs.Screen name="verification" options={{ href: null }} />
        <Tabs.Screen name="donations" options={{ href: null }} />
        <Tabs.Screen name="orders" options={{ href: null }} />
        <Tabs.Screen name="rewards" options={{ title: 'Hadiah', tabBarIcon: tabIcon('rewards', 'Hadiah') }} />
        <Tabs.Screen name="redemptions" options={{ href: null }} />
        <Tabs.Screen name="messages" options={{ title: 'Pesan', tabBarBadge: unreadChatCount || undefined, tabBarIcon: tabIcon('messages', 'Pesan') }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: tabIcon('profile', 'Profil') }} />
      </Tabs>
    </RoleGuard>
  );
}
