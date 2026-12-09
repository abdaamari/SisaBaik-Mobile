import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Card, Screen } from '@/components/screen';
import { fontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { hoursUntilExpiry } from '@/lib/donations';
import { supabase } from '@/lib/supabase';

type AvailableDonation = {
  id: string;
  food_name: string;
  category: string;
  quantity: number;
  unit: string;
  expiry_time: string;
  pickup_address: string;
  profiles: { organization_name: string } | null;
};

export default function PartnerDonations() {
  const theme = useTheme();
  const { profile } = useAuth();

  const [donations, setDonations] = useState<AvailableDonation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('donations')
      .select(
        'id, food_name, category, quantity, unit, expiry_time, pickup_address, profiles!donations_provider_id_fkey(organization_name)',
      )
      .eq('status', 'available')
      .gt('expiry_time', new Date().toISOString())
      .order('expiry_time', { ascending: true })
      .limit(50);

    if (error) {
      console.warn('Gagal memuat donasi tersedia:', error.message);
      return;
    }
    setDonations((data ?? []) as unknown as AvailableDonation[]);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load().finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const claim = async (donation: AvailableDonation) => {
    setClaimingId(donation.id);
    try {
      const { data, error } = await supabase.rpc('claim_donation', {
        p_donation_id: donation.id,
      });
      const result = data as { success: boolean; error?: string } | null;
      if (error) throw error;
      if (!result?.success) throw new Error(result?.error ?? 'Gagal mengklaim donasi');

      Alert.alert('Donasi diklaim', 'Cek menu Pesanan saya untuk melihat statusnya.');
      await load();
    } catch (error) {
      Alert.alert('Gagal mengklaim', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setClaimingId(null);
    }
  };

  const confirmClaim = (donation: AvailableDonation) => {
    Alert.alert(
      'Klaim donasi ini?',
      `${donation.food_name} · ${donation.quantity} ${donation.unit}\n${donation.pickup_address}`,
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Klaim', onPress: () => claim(donation) },
      ],
    );
  };

  const openChat = async (donationId: string) => {
    setChatId(donationId);
    try {
      const { data: threadId, error } = await supabase.rpc('get_or_create_donation_chat', {
        p_donation_id: donationId,
      } as never);
      if (error) throw error;
      router.push(`/partner/messages?thread=${encodeURIComponent(String(threadId))}`);
    } catch (error) {
      Alert.alert('Chat belum bisa dibuka', error instanceof Error ? error.message : 'Coba lagi.');
    } finally {
      setChatId(null);
    }
  };

  return (
    <Screen
      title="Donasi tersedia"
      description="Makanan layak dari penyedia, diurutkan dari yang waktunya paling sempit."
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.primary} />
      }
    >
      {profile && !profile.is_verified ? (
        <Card>
          <Text style={[styles.noticeTitle, { color: theme.text }]}>Akun belum diverifikasi</Text>
          <Text style={[styles.notice, { color: theme.textSecondary }]}>
            Anda bisa melihat donasi, tetapi bisa mengklaim setelah admin menyetujui akun.
          </Text>
        </Card>
      ) : null}

      {loading ? (
        <ActivityIndicator color={theme.primary} />
      ) : donations.length === 0 ? (
        <Card>
          <Text style={[styles.empty, { color: theme.textSecondary }]}>
            Belum ada donasi tersedia. Tarik untuk memuat ulang.
          </Text>
        </Card>
      ) : (
        donations.map((donation) => {
          const hours = Math.round(hoursUntilExpiry(donation.expiry_time));
          const busy = claimingId === donation.id;
          return (
            <Card key={donation.id}>
              <Text style={[styles.name, { color: theme.text }]}>{donation.food_name}</Text>
              <Text style={[styles.meta, { color: theme.textSecondary }]}>
                {donation.profiles?.organization_name ?? 'Penyedia'} · {donation.category} · {donation.quantity}{' '}
                {donation.unit}
              </Text>
              <Text style={[styles.meta, { color: theme.textSecondary }]}>{donation.pickup_address}</Text>
              <View style={styles.footer}>
                <Text
                  style={[
                    styles.hours,
                    hours <= 24
                      ? { backgroundColor: theme.urgentSoft, color: theme.urgentInk }
                      : { backgroundColor: theme.secondary, color: theme.text },
                  ]}
                >
                  {hours} jam tersisa
                </Text>
                <View style={styles.actions}>
                  <Pressable
                    onPress={() => openChat(donation.id)}
                    disabled={!profile?.is_verified || chatId === donation.id}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.chat,
                      { borderColor: theme.border, opacity: !profile?.is_verified || chatId === donation.id ? 0.5 : pressed ? 0.8 : 1 },
                    ]}
                  >
                    {chatId === donation.id ? <ActivityIndicator color={theme.text} /> : <Text style={[styles.chatLabel, { color: theme.text }]}>Hubungi</Text>}
                  </Pressable>
                  <PressableClaim
                    busy={busy}
                    disabled={!profile?.is_verified || busy}
                    onPress={() => confirmClaim(donation)}
                  />
                </View>
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

function PressableClaim({
  busy,
  disabled,
  onPress,
}: {
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.claim,
        { backgroundColor: disabled ? theme.muted : theme.primary, opacity: busy ? 0.6 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={theme.primaryForeground} />
      ) : (
        <>
          <Ionicons name="checkmark-outline" size={16} color={theme.primaryForeground} />
          <Text style={[styles.claimLabel, { color: theme.primaryForeground }]}>Klaim</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  noticeTitle: {
    fontFamily,
    fontSize: 16,
    fontWeight: '700',
  },
  notice: {
    fontFamily,
    fontSize: 14,
    lineHeight: 20,
  },
  empty: {
    fontFamily,
    fontSize: 16,
    lineHeight: 24,
  },
  name: {
    fontFamily,
    fontSize: 18,
    fontWeight: '700',
  },
  meta: {
    fontFamily,
    fontSize: 14,
    lineHeight: 20,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  chat: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minWidth: 84,
    alignItems: 'center',
  },
  chatLabel: {
    fontFamily,
    fontSize: 14,
    fontWeight: '700',
  },
  hours: {
    fontFamily,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  claim: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  claimLabel: {
    fontFamily,
    fontSize: 14,
    fontWeight: '700',
  },
});
