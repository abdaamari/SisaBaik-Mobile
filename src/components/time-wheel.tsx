import { memo, useEffect, useMemo, useRef, type ComponentRef } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hapticSelection } from '@/lib/haptics';

const ROW_HEIGHT = 40;
const VISIBLE_ROWS = 3;
const WHEEL_HEIGHT = ROW_HEIGHT * VISIBLE_ROWS;
const PAD_Y = ROW_HEIGHT;

const HOURS = Array.from({ length: 24 }, (_, i) => i);

const WheelColumn = memo(function WheelColumn({
  items,
  selectedValue,
  onSelect,
  accessibilityLabel,
}: {
  items: number[];
  selectedValue: number;
  onSelect: (next: number) => void;
  accessibilityLabel: string;
}) {
  const theme = useTheme();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const lastIndexRef = useRef(Math.max(0, items.indexOf(selectedValue)));
  const isUserScrolling = useRef(false);

  const selectedIdx = useMemo(() => {
    const exact = items.indexOf(selectedValue);
    if (exact >= 0) return exact;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < items.length; i++) {
      const dist = Math.abs(items[i] - selectedValue);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return best;
  }, [items, selectedValue]);

  useEffect(() => {
    if (isUserScrolling.current) return;
    lastIndexRef.current = selectedIdx;
    scrollRef.current?.scrollTo({ y: selectedIdx * ROW_HEIGHT, animated: false });
  }, [selectedIdx]);

  const commitOffset = (offsetY: number) => {
    const idx = Math.max(0, Math.min(items.length - 1, Math.round(offsetY / ROW_HEIGHT)));
    if (idx !== lastIndexRef.current) {
      lastIndexRef.current = idx;
      hapticSelection();
    }
    const nextVal = items[idx];
    if (nextVal !== undefined && nextVal !== selectedValue) {
      onSelect(nextVal);
    }
  };

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    isUserScrolling.current = false;
    commitOffset(e.nativeEvent.contentOffset.y);
  };

  return (
    <ScrollView
      ref={scrollRef}
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
      snapToInterval={ROW_HEIGHT}
      decelerationRate="fast"
      bounces={Platform.OS === 'ios'}
      overScrollMode="never"
      accessibilityLabel={accessibilityLabel}
      contentContainerStyle={{ paddingVertical: PAD_Y }}
      onScrollBeginDrag={() => {
        isUserScrolling.current = true;
      }}
      onMomentumScrollEnd={handleScrollEnd}
      onScrollEndDrag={(e) => {
        const velocityY = e.nativeEvent.velocity?.y ?? 0;
        if (Math.abs(velocityY) < 0.05) {
          handleScrollEnd(e);
        }
      }}
      style={styles.wheelCol}
    >
      {items.map((item, idx) => {
        const active = idx === selectedIdx;
        return (
          <Pressable
            key={item}
            onPress={() => {
              hapticSelection();
              scrollRef.current?.scrollTo({ y: idx * ROW_HEIGHT, animated: true });
              onSelect(item);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={styles.rowItem}
          >
            <Text
              style={[
                styles.rowText,
                {
                  color: active ? theme.primary : theme.textSecondary,
                  fontFamily: active ? jakartaFont('extrabold') : jakartaFont('semibold'),
                  fontSize: active ? 21 : 16,
                  opacity: active ? 1 : 0.5,
                },
              ]}
            >
              {String(item).padStart(2, '0')}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

/**
 * Inertial slot-machine style 24h Time Wheel (React Bits Time Wheel inspired).
 * Cross-platform (iOS & Android), lightweight, SisaBaik primary accented.
 */
export function TimeWheel({
  hours,
  minutes,
  minuteStep = 5,
  label,
  onChange,
}: {
  hours: number;
  minutes: number;
  minuteStep?: number;
  label?: string;
  onChange: (nextHours: number, nextMinutes: number) => void;
}) {
  const theme = useTheme();
  const minuteItems = useMemo(() => {
    const step = Math.max(1, Math.min(30, minuteStep));
    const list: number[] = [];
    for (let m = 0; m < 60; m += step) list.push(m);
    return list;
  }, [minuteStep]);

  const snappedMinute = useMemo(() => {
    let best = minuteItems[0];
    let bestDist = Infinity;
    for (const m of minuteItems) {
      const dist = Math.abs(m - minutes);
      if (dist < bestDist) {
        bestDist = dist;
        best = m;
      }
    }
    return best;
  }, [minuteItems, minutes]);

  return (
    <View style={[styles.container, { backgroundColor: theme.card, borderColor: theme.border }]}>
      {label ? (
        <View style={styles.headerRow}>
          <Text style={[styles.headerLabel, { color: theme.textSecondary }]}>{label}</Text>
          <View style={[styles.livePill, { backgroundColor: theme.secondary }]}>
            <Text style={[styles.livePillText, { color: theme.primary }]}>
              {String(hours).padStart(2, '0')}:{String(snappedMinute).padStart(2, '0')}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.wheelStage}>
        {/* SisaBaik Primary Center Selection Band */}
        <View
          pointerEvents="none"
          style={[
            styles.selectionBand,
            { backgroundColor: theme.secondary, borderColor: theme.primary },
          ]}
        >
          <View style={[styles.accentPip, { backgroundColor: theme.primary }]} />
          <View style={[styles.accentPip, { backgroundColor: theme.primary }]} />
        </View>

        <WheelColumn
          items={HOURS}
          selectedValue={hours}
          onSelect={(h) => onChange(h, snappedMinute)}
          accessibilityLabel="Jam"
        />

        <Text style={[styles.colon, { color: theme.primary }]}>:</Text>

        <WheelColumn
          items={minuteItems}
          selectedValue={snappedMinute}
          onSelect={(m) => onChange(hours, m)}
          accessibilityLabel="Menit"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
  },
  livePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  livePillText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
  wheelStage: {
    height: WHEEL_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  selectionBand: {
    position: 'absolute',
    left: 6,
    right: 6,
    top: ROW_HEIGHT,
    height: ROW_HEIGHT,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  accentPip: {
    width: 3.5,
    height: 16,
    borderRadius: 2,
  },
  wheelCol: {
    flex: 1,
    height: WHEEL_HEIGHT,
  },
  rowItem: {
    height: ROW_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    fontVariant: ['tabular-nums'],
  },
  colon: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 22,
    paddingHorizontal: 4,
    marginBottom: 2,
  },
});
