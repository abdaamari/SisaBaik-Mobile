import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { fontFamily, jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hapticSelection } from '@/lib/haptics';
import { useLanguage } from '@/lib/i18n';

export type DailyTrendPoint = {
  key: string;
  label: string;
  portions: number;
  isToday: boolean;
};

const MAX_BAR_HEIGHT = 46;
const MIN_ACTIVE_HEIGHT = 8;
const EMPTY_BAR_HEIGHT = 4;

/**
 * Build a 7-day local-date bucket array ending today from timestamped portion rows.
 */
export function buildSevenDayTrend(
  rows: { timestamp: string | null; portions: number }[],
  locale: string
): DailyTrendPoint[] {
  const dayFmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const now = new Date();
  const buckets: DailyTrendPoint[] = [];
  const indexByKey = new Map<string, number>();

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const rawLabel = dayFmt.format(d).replace(/\.$/, '');
    indexByKey.set(key, buckets.length);
    buckets.push({
      key,
      label: rawLabel.slice(0, 3),
      portions: 0,
      isToday: offset === 0,
    });
  }

  for (const row of rows) {
    if (!row.timestamp || row.portions <= 0) continue;
    const d = new Date(row.timestamp);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const idx = indexByKey.get(key);
    if (idx !== undefined) {
      buckets[idx].portions += row.portions;
    }
  }

  return buckets;
}

const TrendBar = memo(function TrendBar({
  index,
  point,
  ratio,
  isPeak,
  selected,
  growProgress,
  onPress,
}: {
  index: number;
  point: DailyTrendPoint;
  ratio: number;
  isPeak: boolean;
  selected: boolean;
  growProgress: SharedValue<number>;
  onPress: () => void;
}) {
  const theme = useTheme();
  const targetHeight =
    point.portions <= 0
      ? EMPTY_BAR_HEIGHT
      : Math.max(MIN_ACTIVE_HEIGHT, Math.round(ratio * MAX_BAR_HEIGHT));

  const barStyle = useAnimatedStyle(() => {
    const raw = growProgress.get();
    const start = index * 0.075;
    const local = Math.max(0, Math.min(1, (raw - start) / 0.55));
    const eased = 1 - (1 - local) * (1 - local) * (1 - local);
    const h =
      point.portions <= 0
        ? EMPTY_BAR_HEIGHT
        : Math.max(EMPTY_BAR_HEIGHT, targetHeight * eased);
    return {
      height: h,
      opacity: point.portions <= 0 ? 1 : 0.25 + eased * (selected || isPeak ? 0.75 : 0.35),
      transform: [{ scaleX: selected ? 1.14 : 1 }],
    };
  });

  const barColor =
    point.portions <= 0
      ? theme.muted
      : selected
        ? theme.primary
        : isPeak
          ? theme.fresh
          : theme.primary;

  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`${point.label}: ${point.portions}`}
      accessibilityState={{ selected }}
      style={styles.barCol}
    >
      <View style={styles.barTrack}>
        <Animated.View
          style={[
            styles.barFill,
            { backgroundColor: barColor },
            barStyle,
          ]}
        />
      </View>
      <Text
        numberOfLines={1}
        style={[
          styles.dayLabel,
          {
            color: selected
              ? theme.primary
              : point.isToday
                ? theme.text
                : theme.textSecondary,
            fontFamily:
              selected || point.isToday ? jakartaFont('extrabold') : fontFamily,
          },
        ]}
      >
        {point.label}
      </Text>
    </Pressable>
  );
});

/**
 * Lightweight 7-day Eco Impact Trend Bar chart (1 shared value, 0 external deps).
 */
export const EcoTrendChart = memo(function EcoTrendChart({
  points,
  loading = false,
}: {
  points: DailyTrendPoint[];
  loading?: boolean;
}) {
  const theme = useTheme();
  const { locale, pick } = useLanguage();
  const reducedMotion = useReducedMotion();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const growProgress = useSharedValue(reducedMotion ? 1 : 0);

  const totalWeek = points.reduce((sum, p) => sum + p.portions, 0);
  const maxVal = points.reduce((m, p) => Math.max(m, p.portions), 0);

  useEffect(() => {
    if (loading) return;
    if (reducedMotion) {
      growProgress.set(1);
      return;
    }
    growProgress.set(0);
    growProgress.set(
      withTiming(1, { duration: 640, easing: Easing.out(Easing.quad) })
    );
  }, [loading, totalWeek, reducedMotion, growProgress]);

  if (!points.length) return null;

  const selectedPoint = points.find((p) => p.key === selectedKey) ?? null;
  const selectedCo2 = selectedPoint
    ? Number((selectedPoint.portions * 1.1).toFixed(1)).toLocaleString(locale)
    : null;

  return (
    <View style={[styles.wrap, { borderTopColor: theme.border }]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons name="stats-chart" size={12.5} color={theme.primary} />
          <Text style={[styles.headerTitle, { color: theme.textSecondary }]} numberOfLines={1}>
            {selectedPoint
              ? pick(
                  `${selectedPoint.label} · ${selectedPoint.portions.toLocaleString(locale)} porsi · ${selectedCo2} kg CO₂`,
                  `${selectedPoint.label} · ${selectedPoint.portions.toLocaleString(locale)} portions · ${selectedCo2} kg CO₂`
                )
              : pick('Tren 7 hari terakhir', 'Last 7 days trend')}
          </Text>
        </View>
        {!selectedPoint ? (
          <View style={[styles.weekPill, { backgroundColor: totalWeek > 0 ? theme.freshSoft : theme.muted }]}>
            <Text
              style={[
                styles.weekPillText,
                { color: totalWeek > 0 ? theme.freshInk : theme.textSecondary },
              ]}
            >
              {totalWeek > 0
                ? pick(
                    `+${totalWeek.toLocaleString(locale)} porsi`,
                    `+${totalWeek.toLocaleString(locale)} pts`
                  )
                : pick('Belum ada', 'No data')}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.barsRow}>
        {points.map((point, index) => (
          <TrendBar
            key={point.key}
            index={index}
            point={point}
            ratio={maxVal > 0 ? point.portions / maxVal : 0}
            isPeak={maxVal > 0 && point.portions === maxVal}
            selected={selectedKey === point.key}
            growProgress={growProgress}
            onPress={() => {
              hapticSelection();
              setSelectedKey((prev) => (prev === point.key ? null : point.key));
            }}
          />
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontFamily: jakartaFont('bold'),
    fontSize: 11.5,
    flexShrink: 1,
  },
  weekPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  weekPillText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 10.5,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
    paddingTop: 2,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  barTrack: {
    width: '100%',
    height: MAX_BAR_HEIGHT,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: 14,
    borderRadius: 7,
  },
  barSelected: {
    width: 16,
  },
  dayLabel: {
    fontSize: 10.5,
    lineHeight: 13,
  },
});
