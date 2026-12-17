import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { fontFamily, jakartaFont, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { signInWithGoogle } from '@/lib/google-auth';
import { hapticImpact } from '@/lib/haptics';
import { useLanguage } from '@/lib/i18n';

function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <Path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <Path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <Path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </Svg>
  );
}

export function GoogleSignIn({ onSuccess }: { onSuccess: (role: 'provider' | 'partner' | 'admin' | null) => void }) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const isDark = useColorScheme() === 'dark';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const handlePress = async () => {
    hapticImpact();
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
      {error ? (
        <View
          accessibilityRole="alert"
          style={[styles.errorBanner, { backgroundColor: theme.destructiveSoft, borderColor: theme.destructive }]}
        >
          <Ionicons name="alert-circle" size={17} color={theme.destructiveInk} />
          <Text style={[styles.error, { color: theme.destructiveInk }]}>
            {pick(
              'Login Google gagal atau dibatalkan. Silakan coba lagi.',
              'Google sign-in failed or was cancelled. Please try again.'
            )}
          </Text>
        </View>
      ) : null}

      <Pressable
        onPress={handlePress}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={pick('Lanjutkan dengan Google', 'Continue with Google')}
        style={({ pressed }) => [
          styles.button,
          isDark ? styles.buttonDark : styles.buttonLight,
          {
            borderColor: theme.border,
            backgroundColor: isDark ? theme.card : '#FFFFFF',
            opacity: loading ? 0.65 : pressed ? 0.92 : 1,
            transform: [{ scale: pressed && !loading ? 0.985 : 1 }],
          },
        ]}
      >
        <View style={[styles.logoWrap, { backgroundColor: isDark ? '#FFFFFF' : 'transparent' }]}>
          {loading ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <GoogleLogo size={20} />
          )}
        </View>
        <Text style={[styles.label, { color: theme.text }]}>
          {loading
            ? pick('Menghubungkan…', 'Connecting…')
            : pick('Lanjutkan dengan Google', 'Continue with Google')}
        </Text>
      </Pressable>

      <View style={styles.divider}>
        <View style={[styles.line, { backgroundColor: theme.border }]} />
        <Text style={[styles.or, { color: theme.textSecondary }]}>
          {pick('atau dengan email', 'or with email')}
        </Text>
        <View style={[styles.line, { backgroundColor: theme.border }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.three },
  button: {
    minHeight: 54,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  buttonLight: {
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.06)',
  },
  buttonDark: {
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.24)',
  },
  logoWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: jakartaFont('bold'),
    fontSize: 15,
    letterSpacing: -0.1,
    flexShrink: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  error: { flex: 1, fontFamily, fontSize: 13, lineHeight: 19 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  or: { fontFamily: jakartaFont('semibold'), fontSize: 12 },
});
