import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { jakartaFont } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { freshness } from '@/lib/feature-rules';
import { freshnessText, useLanguage } from '@/lib/i18n';

export function Freshness({ expiry }: { expiry: string }) {
  const theme = useTheme();
  const { lang, pick } = useLanguage();
  const now = useNow();
  const value = freshness(expiry, now);
  const timeText = freshnessText(expiry, lang, now);

  const isSoon = !value.urgent && value.ratio > 0 && value.ratio <= 0.45;
  const ink = value.urgent ? theme.urgentInk : isSoon ? theme.soonInk : theme.freshInk;
  const barColor = value.urgent ? theme.urgent : isSoon ? theme.soon : theme.fresh;
  const trackColor = value.urgent ? theme.urgentSoft : isSoon ? theme.soonSoft : theme.freshSoft;
  const label = value.remaining
    ? pick(
        `${timeText} tersisa${value.urgent ? ' · Mendesak' : ''}`,
        `${timeText} left${value.urgent ? ' · Urgent' : ''}`
      )
    : timeText;

  return (
    <View accessibilityLabel={pick(`Batas kelayakan: ${label}`, `Best before: ${label}`)} style={styles.root}>
      <View style={styles.row}>
        <Ionicons
          name={value.urgent ? 'alert-circle' : 'time-outline'}
          size={15}
          color={ink}
        />
        <Text style={[styles.label, { color: ink }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: trackColor }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${Math.max(value.remaining ? 8 : 0, Math.min(100, value.ratio * 100))}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  label: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12.5,
    lineHeight: 17,
    flexShrink: 1,
  },
  track: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: 999,
  },
});
