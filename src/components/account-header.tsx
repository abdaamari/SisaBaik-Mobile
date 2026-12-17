import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { Brand } from './brand';

export function AccountHeader({ fallback = '/landing' }: { fallback?: '/login' | '/landing' }) {
  const theme = useTheme();
  const router = useRouter();
  const { pick } = useLanguage();
  const hideBack = Platform.OS !== 'web' && !router.canGoBack() && fallback === '/landing';

  return (
    <View style={styles.header}>
      {!hideBack && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={pick('Kembali', 'Back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
          style={({ pressed }) => [styles.back, { borderColor: theme.border, backgroundColor: pressed ? theme.secondary : theme.card }]}
        >
          <Ionicons name="arrow-back" size={22} color={theme.primary} />
        </Pressable>
      )}
      <Brand />
    </View>
  );
}

export const accountStyles = StyleSheet.create({
  content: { alignSelf: 'center', width: '100%', maxWidth: 490, padding: 20, paddingBottom: 40, gap: 16 },
  title: { fontFamily: jakartaFont('extrabold'), fontSize: 29, lineHeight: 37, letterSpacing: -1 },
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, marginBottom: 16 },
  back: { position: 'absolute', left: 0, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
