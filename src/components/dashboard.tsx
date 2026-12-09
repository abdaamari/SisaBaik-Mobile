import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { Card, InfoRow, Screen } from './screen';
import { ROLE_LABEL, useAuth } from '@/lib/auth';
const NOTE = {
  provider: 'Buat donasi, pantau klaim mitra, dan tukar poin langsung dari aplikasi.',
  partner: 'Cari donasi tersedia dan kelola pesanan penyaluran dari aplikasi.',
  admin: 'Kelola pengguna, donasi, pesanan, dan verifikasi mitra dari aplikasi.',
} as const;

export function Dashboard() {
  const theme = useTheme();
  const { profile, session } = useAuth();

  if (!profile) {
    return (
      <View style={[styles.loading, { backgroundColor: theme.background }]}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <Screen
      title={`Halo, ${profile.full_name ?? profile.organization_name}`}
      description={ROLE_LABEL[profile.role]}
    >
      <Card>
        <InfoRow label="Organisasi" value={profile.organization_name} />
        {profile.role === 'provider' ? (
          <InfoRow label="Poin" value={`${profile.points} poin`} />
        ) : null}
        {profile.role === 'partner' ? (
          <InfoRow label="Status mitra" value={profile.is_verified ? 'Terverifikasi' : 'Menunggu verifikasi'} />
        ) : null}
        <InfoRow label="Email" value={session?.user.email ?? '-'} />
      </Card>

      <Text style={[styles.note, { color: theme.textSecondary }]}>{NOTE[profile.role]}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    fontSize: 15,
    lineHeight: 22,
  },
});
