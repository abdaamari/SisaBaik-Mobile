import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { Brand } from './brand';
import { SpringPressable } from './spring-pressable';

export function AccountHeader({ fallback = '/landing' }: { fallback?: '/login' | '/landing' }) {
  const theme = useTheme();
  const router = useRouter();
  const { pick } = useLanguage();
  const hideBack = Platform.OS !== 'web' && !router.canGoBack() && fallback === '/landing';

  return (
    <View style={styles.header}>
      {!hideBack && (
        <SpringPressable
          accessibilityRole="button"
          accessibilityLabel={pick('Kembali', 'Back')}
          scaleTo={0.9}
          onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
          style={[styles.back, { borderColor: theme.border, backgroundColor: theme.card }]}
        >
          <Ionicons name="arrow-back" size={22} color={theme.primary} />
        </SpringPressable>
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
