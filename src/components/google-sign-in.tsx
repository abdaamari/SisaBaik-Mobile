import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { fontFamily, jakartaFont, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { signInWithGoogle } from '@/lib/google-auth';

export function GoogleSignIn({ onSuccess }: { onSuccess: (role: 'provider' | 'partner' | 'admin' | null) => void }) {
  const theme = useTheme();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const handlePress = async () => {
    setLoading(true);
    setError(false);
    try {
      const role = await signInWithGoogle();
      if (role !== null) onSuccess(role === 'no-profile' ? null : role);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.wrap}>
      {error ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.destructiveInk }]}>Login Google gagal atau dibatalkan. Silakan coba lagi.</Text> : null}
      <Pressable
        onPress={handlePress}
        disabled={loading}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, { borderColor: theme.border, backgroundColor: theme.card, opacity: loading ? 0.6 : pressed ? 0.8 : 1 }]}
      >
        {loading ? <ActivityIndicator color={theme.text} /> : <Text style={styles.googleMark}>G</Text>}
        <Text style={[styles.label, { color: theme.text }]}>{loading ? 'Menghubungkan…' : 'Lanjutkan dengan Google'}</Text>
      </Pressable>
      <View style={styles.divider}><View style={[styles.line, { backgroundColor: theme.border }]} /><Text style={[styles.or, { color: theme.textSecondary }]}>atau dengan email</Text><View style={[styles.line, { backgroundColor: theme.border }]} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  button: { minHeight: 52, borderRadius: 999, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  googleMark: { fontFamily, fontSize: 19, fontWeight: '800', color: '#4285F4' },
  label: { fontFamily: jakartaFont('bold'), fontSize: 15, flexShrink: 1, textAlign: 'center' },
  error: { fontFamily, fontSize: 13, lineHeight: 19 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  or: { fontFamily, fontSize: 12 },
});
