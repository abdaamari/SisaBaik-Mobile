import { useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

import { fontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_LABEL, useAuth } from '@/lib/auth';
import { Card, InfoRow, Screen } from './screen';

export function ProfileScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { profile, session, signOut } = useAuth();

  if (!profile) return null;

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      Alert.alert('Gagal keluar', 'Tidak bisa keluar dari akun. Coba lagi.');
    }
  };

  return (
    <Screen title="Profil saya" description={ROLE_LABEL[profile.role]}>
      <Card>
        <InfoRow label="Nama" value={profile.full_name ?? '-'} />
        <InfoRow label="Organisasi" value={profile.organization_name} />
        {profile.organization_type ? <InfoRow label="Jenis" value={profile.organization_type} /> : null}
        <InfoRow label="Email" value={session?.user.email ?? '-'} />
        {profile.phone ? <InfoRow label="Telepon" value={profile.phone} /> : null}
        {profile.address ? <InfoRow label="Alamat" value={profile.address} /> : null}
        {profile.role === 'provider' ? <InfoRow label="Poin" value={`${profile.points} poin`} /> : null}
        {profile.role === 'partner' ? (
          <InfoRow
            label="Status mitra"
            value={profile.is_verified ? 'Terverifikasi' : 'Menunggu verifikasi'}
          />
        ) : null}
      </Card>

      <Pressable
        onPress={() => router.push('/edit-profile')}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.secondary, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Text style={[styles.buttonLabel, { color: theme.text }]}>Edit profil</Text>
      </Pressable>

      <Pressable
        onPress={handleSignOut}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.destructiveSoft, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Text style={[styles.buttonLabel, { color: theme.destructiveInk }]}>Keluar</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 999,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  buttonLabel: {
    fontFamily,
    fontSize: 16,
    fontWeight: '700',
  },
});
