import { StyleSheet, Text, View } from 'react-native';

import { fontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Card, InfoRow, Screen } from './screen';
import { ROLE_LABEL, useAuth } from '@/lib/auth';

const DESCRIPTION = {
  provider: 'Ringkasan donasi dan poin Anda.',
  partner: 'Ringkasan donasi dan pesanan Anda.',
  admin: 'Ringkasan aktivitas SisaBaik.',
} as const;

export function Dashboard() {
  const theme = useTheme();
  const { profile, session } = useAuth();

  if (!profile) return null;

  const stat =
    profile.role === 'provider'
      ? { label: 'Poin Anda', value: `${profile.points} poin` }
      : profile.role === 'partner'
        ? { label: 'Status mitra', value: profile.is_verified ? 'Terverifikasi' : 'Menunggu verifikasi' }
        : { label: 'Peran', value: 'Admin' };

  return (
    <Screen title="Beranda" description={DESCRIPTION[profile.role]}>
      <View style={styles.stats}>
        <Card style={styles.stat}>
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{stat.label}</Text>
          <Text
            style={[
              styles.statValue,
              { color: theme.text },
              stat.value.length > 8 && styles.statValueLong,
            ]}
          >
            {stat.value}
          </Text>
        </Card>
        <Card style={styles.stat}>
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Organisasi</Text>
          <Text style={[styles.statValue, { color: theme.text }]}>{profile.organization_name}</Text>
        </Card>
      </View>

      <Card>
        <InfoRow label="Nama" value={profile.full_name ?? '-'} />
        <InfoRow label="Email" value={session?.user.email ?? '-'} />
        <InfoRow label="Role" value={ROLE_LABEL[profile.role]} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: {
    flexDirection: 'row',
    gap: 12,
  },
  stat: {
    flex: 1,
    gap: Spacing.two,
  },
  statLabel: {
    fontFamily,
    fontSize: 13,
  },
  statValue: {
    fontFamily,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statValueLong: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: 0,
  },
});
