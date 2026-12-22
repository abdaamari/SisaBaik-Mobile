import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hapticImpact, hapticSelection } from '@/lib/haptics';

const STARS = [1, 2, 3, 4, 5] as const;
const SPRING_WAVE = { damping: 14, stiffness: 320, mass: 0.65 };

const PeekStar = memo(function PeekStar({
  index,
  filled,
  peeking,
  isTarget,
  size,
  activeColor,
  inactiveColor,
  reducedMotion,
  onPress,
  accessibilityLabel,
}: {
  index: number;
  filled: boolean;
  peeking: boolean;
  isTarget: boolean;
  size: number;
  activeColor: string;
  inactiveColor: string;
  reducedMotion: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const liftY = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      liftY.set(0);
      scale.set(1);
      return;
    }
    if (peeking) {
      liftY.set(withSpring(isTarget ? -7 : -3.5, SPRING_WAVE));
      scale.set(withSpring(isTarget ? 1.24 : 1.08, SPRING_WAVE));
    } else if (isTarget && filled) {
      liftY.set(withSpring(0, SPRING_WAVE));
      scale.set(
        withSequence(
          withTiming(1.26, { duration: 100 }),
          withSpring(1, { damping: 12, stiffness: 280 })
        )
      );
    } else {
      liftY.set(withSpring(0, SPRING_WAVE));
      scale.set(withSpring(1, SPRING_WAVE));
    }
  }, [filled, peeking, isTarget, reducedMotion, liftY, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: liftY.get() }, { scale: scale.get() }],
  }));

  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: filled }}
      style={styles.starSlot}
    >
      <Animated.View style={animStyle}>
        <Ionicons
          name={filled ? 'star' : 'star-outline'}
          size={size}
          color={filled ? activeColor : inactiveColor}
        />
      </Animated.View>
    </Pressable>
  );
});

/**
 * Interactive Peek Rating (React Bits Peek Rating inspired).
 * Supports both tap and horizontal finger sweep across stars with wave lift,
 * SisaBaik primary-tinted floating label pill, and haptic feedback.
 */
export function PeekRating({
  value,
  onChange,
  labels,
  size = 32,
}: {
  value: number;
  onChange: (next: number) => void;
  labels: readonly string[];
  size?: number;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const rowWidth = useRef(0);
  const lastHover = useRef<number | null>(null);
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);

  const displayRating = hoverRating ?? value;
  const activeLabel = displayRating > 0 ? labels[displayRating] ?? '' : '';

  const badgeProgress = useSharedValue(displayRating > 0 ? 1 : 0);

  useEffect(() => {
    const target = displayRating > 0 ? 1 : 0;
    badgeProgress.set(
      reducedMotion ? target : withSpring(target, { damping: 16, stiffness: 300, mass: 0.7 })
    );
  }, [displayRating, reducedMotion, badgeProgress]);

  const badgeStyle = useAnimatedStyle(() => {
    const p = badgeProgress.get();
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * 6 }, { scale: 0.88 + p * 0.12 }],
    };
  });

  const ratingFromX = (x: number) => {
    const w = rowWidth.current;
    if (w <= 0) return 1;
    const raw = Math.ceil((x / w) * 5);
    return Math.max(1, Math.min(5, raw));
  };

  return (
    <View style={styles.wrap}>
      {/* Floating Peek Pill */}
      <View style={styles.badgeHost}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.peekPill,
            { backgroundColor: theme.primary },
            badgeStyle,
          ]}
        >
          <Ionicons name="sparkles" size={12} color={theme.primaryForeground} />
          <Text style={[styles.peekPillText, { color: theme.primaryForeground }]}>
            {activeLabel || ' '}
          </Text>
        </Animated.View>
      </View>

      {/* Interactive Star Row (Tap + Horizontal Sweep) */}
      <View
        onLayout={(e) => {
          rowWidth.current = e.nativeEvent.layout.width;
        }}
        onTouchStart={(e) => {
          touchStartX.current = e.nativeEvent.pageX;
          touchStartY.current = e.nativeEvent.pageY;
        }}
        onMoveShouldSetResponder={(e) => {
          const dx = Math.abs(e.nativeEvent.pageX - touchStartX.current);
          const dy = Math.abs(e.nativeEvent.pageY - touchStartY.current);
          return dx > 6 && dx > dy;
        }}
        onResponderGrant={(e) => {
          const next = ratingFromX(e.nativeEvent.locationX);
          lastHover.current = next;
          setHoverRating(next);
          hapticSelection();
        }}
        onResponderMove={(e) => {
          const next = ratingFromX(e.nativeEvent.locationX);
          if (next !== lastHover.current) {
            lastHover.current = next;
            setHoverRating(next);
            hapticSelection();
          }
        }}
        onResponderRelease={() => {
          if (lastHover.current !== null) {
            onChange(lastHover.current);
            hapticImpact();
          }
          lastHover.current = null;
          setHoverRating(null);
        }}
        onResponderTerminate={() => {
          lastHover.current = null;
          setHoverRating(null);
        }}
        style={[
          styles.starRow,
          { backgroundColor: theme.muted, borderColor: theme.border },
        ]}
      >
        {STARS.map((n) => (
          <PeekStar
            key={n}
            index={n}
            filled={n <= displayRating}
            peeking={hoverRating !== null && n <= hoverRating}
            isTarget={n === displayRating}
            size={size}
            activeColor={theme.primary}
            inactiveColor={theme.input}
            reducedMotion={reducedMotion}
            accessibilityLabel={`${n} ${labels[n] ?? ''}`}
            onPress={() => {
              hapticImpact();
              onChange(n);
            }}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 8,
  },
  badgeHost: {
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  peekPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  peekPillText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
  },
  starRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  starSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
});
