import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';
import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { SpringPressable } from './spring-pressable';

export function Pagination({ page, total, size = 20, onChange }: {
  page: number; total: number; size?: number; onChange: (page: number) => void;
}) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages === 1 && page === 1) return null;
  return (
    <View style={styles.row}>
      <SpringPressable
        accessibilityRole="button"
        accessibilityLabel={pick('Halaman sebelumnya', 'Previous page')}
        disabled={page <= 1}
        scaleTo={0.9}
        onPress={() => onChange(page - 1)}
        style={[styles.button, { backgroundColor: theme.secondary, opacity: page <= 1 ? 0.45 : 1 }]}
      >
        <Ionicons name="chevron-back" size={20} color={theme.primary} />
      </SpringPressable>
      <Text style={[styles.text, { color: theme.textSecondary }]}>
        {page} / {pages} · {total} {pick('data', total === 1 ? 'item' : 'items')}
      </Text>
      <SpringPressable
        accessibilityRole="button"
        accessibilityLabel={pick('Halaman berikutnya', 'Next page')}
        disabled={page >= pages}
        scaleTo={0.9}
        onPress={() => onChange(page + 1)}
        style={[styles.button, { backgroundColor: theme.secondary, opacity: page >= pages ? 0.45 : 1 }]}
      >
        <Ionicons name="chevron-forward" size={20} color={theme.primary} />
      </SpringPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  button: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  text: { flexShrink: 1, textAlign: 'center', fontFamily: jakartaFont('semibold'), fontSize: 14 },
});
