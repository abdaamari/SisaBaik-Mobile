import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { fontFamily, jakartaFont, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { unitLabel, useLanguage } from '@/lib/i18n';
import type { MapDonationItem } from './donations-map';
import { SpringPressable } from './spring-pressable';

export function DonationsMap({
  donations,
  onSelectDonation,
}: {
  donations: MapDonationItem[];
  userLocation: { latitude: number; longitude: number } | null;
  onSelectDonation: (id: string) => void;
}) {
  const theme = useTheme();
  const { lang, pick } = useLanguage();
  const pinned = donations.filter((d) => d.latitude !== null && d.longitude !== null);

  if (pinned.length === 0) {
    return (
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Ionicons name="map-outline" size={26} color={theme.primary} />
        <Text style={[styles.title, { color: theme.text }]}>
          {pick('Belum ada titik peta', 'No map pins yet')}
        </Text>
        <Text style={[styles.body, { color: theme.textSecondary }]}>
          {pick(
            'Donasi pada halaman ini belum menyertakan koordinat peta.',
            'Donations on this page do not include map coordinates yet.'
          )}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.list}>
      {pinned.map((item) => (
        <View
          key={item.id}
          style={[styles.rowCard, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <SpringPressable style={styles.copy} scaleTo={0.98} onPress={() => onSelectDonation(item.id)} accessibilityRole="button">
            <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
              {item.food_name}
            </Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={1}>
              {item.profiles?.organization_name ?? pick('Penyedia', 'Provider')} · {item.quantity} {unitLabel(item.unit, lang)}
            </Text>
          </SpringPressable>
          <SpringPressable
            scaleTo={0.93}
            onPress={() =>
              Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`)
            }
            accessibilityRole="link"
            style={[styles.mapBtn, { backgroundColor: theme.secondary }]}
          >
            <Ionicons name="navigate-outline" size={16} color={theme.primary} />
            <Text style={[styles.mapBtnText, { color: theme.primary }]}>Maps</Text>
          </SpringPressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
  },
  copy: { flex: 1, gap: 3 },
  name: { fontFamily: jakartaFont('bold'), fontSize: 15.5 },
  meta: { fontFamily, fontSize: 12.5 },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  mapBtnText: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },
  card: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  title: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  body: { fontFamily, fontSize: 13.5, textAlign: 'center' },
});
