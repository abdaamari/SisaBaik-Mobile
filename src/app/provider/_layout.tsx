import { Tabs } from 'expo-router/js-tabs';

import { RoleGuard } from '@/components/role-guard';
import { renderFloatingTabBar, tabIcon, useTabOptions } from '@/components/role-tabs';
import { useLanguage } from '@/lib/i18n';
import { useNotifications } from '@/lib/notifications';

export default function ProviderLayout() {
  const options = useTabOptions();
  const { unreadChatCount } = useNotifications();
  const { pick } = useLanguage();

  return (
    <RoleGuard role="provider">
      <Tabs screenOptions={options} tabBar={renderFloatingTabBar}>
        <Tabs.Screen name="index" options={{ title: pick('Beranda', 'Home'), tabBarIcon: tabIcon('home', pick('Beranda', 'Home')) }} />
        <Tabs.Screen name="donations" options={{ title: pick('Donasi', 'Donations'), tabBarIcon: tabIcon('donations', pick('Donasi saya', 'My donations')) }} />
        <Tabs.Screen name="rewards" options={{ title: pick('Hadiah', 'Rewards'), tabBarIcon: tabIcon('rewards', pick('Hadiah', 'Rewards')) }} />
        <Tabs.Screen name="messages" options={{ title: pick('Pesan', 'Messages'), tabBarBadge: unreadChatCount || undefined, tabBarIcon: tabIcon('messages', pick('Pesan', 'Messages')) }} />
        <Tabs.Screen name="donation/[id]" options={{ href: null }} />
        <Tabs.Screen name="profile" options={{ title: pick('Profil', 'Profile'), tabBarIcon: tabIcon('profile', pick('Profil', 'Profile')) }} />
      </Tabs>
    </RoleGuard>
  );
}
