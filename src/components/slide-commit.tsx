import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { jakartaFont } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { hapticImpact, hapticSelection } from '@/lib/haptics';

const TRACK_HEIGHT = 52;
const HANDLE_SIZE = 44;
const TRACK_PAD = 4;
const COMMIT_THRESHOLD = 0.68;
const SPRING_HOME = { damping: 18, stiffness: 310, mass: 0.72 };

export type SlideCommitTone = 'primary' | 'fresh';

/**
 * Premium compact Slide-to-Commit pill (React Bits Slide Commit inspired).
 * Borderless solid SisaBaik capsule with floating white handle, luminous trail,
 * compact drag distance, and 60fps Reanimated physics on iOS & Android.
 */
export function SlideCommit({
  label,
  loadingLabel,
  icon = 'arrow-forward',
  tone = 'primary',
  loading = false,
  disabled = false,
  onCommit,
}: {
  label: string;
  loadingLabel?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: SlideCommitTone;
  loading?: boolean;
  disabled?: boolean;
  onCommit: () => void | Promise<void>;
}) {
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);

  const maxSlide = Math.max(0, trackWidth - HANDLE_SIZE - TRACK_PAD * 2);
  const translateX = useSharedValue(0);
  const shimmer = useSharedValue(0.35);

  const startPageX = useRef(0);
  const startPageY = useRef(0);
  const crossedThreshold = useRef(false);
  const committedRef = useRef(false);

  const capsuleBg = disabled
    ? theme.muted
    : tone === 'fresh'
      ? isDark
        ? '#15803D'
        : '#18864B'
      : isDark
        ? '#1D4ED8'
        : '#185DDC';

  const handleBg = disabled ? theme.card : '#FFFFFF';
  const handleIconColor = disabled
    ? theme.textSecondary
    : tone === 'fresh'
      ? '#15803D'
      : '#185DDC';
  const labelColor = disabled ? theme.textSecondary : '#FFFFFF';

  useEffect(() => {
    if (reducedMotion || disabled || loading) {
      shimmer.set(0.6);
      return;
    }
    shimmer.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 850, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.28, { duration: 850, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        false
      )
    );
  }, [reducedMotion, disabled, loading, shimmer]);

  useEffect(() => {
    if (!loading && committedRef.current) {
      committedRef.current = false;
      translateX.set(reducedMotion ? 0 : withSpring(0, SPRING_HOME));
    }
  }, [loading, reducedMotion, translateX]);

  const handleStyle = useAnimatedStyle(() => {
    const x = translateX.get();
    const ratio = maxSlide > 0 ? Math.min(1, x / maxSlide) : 0;
    return {
      transform: [
        { translateX: x },
        { scale: 1 + ratio * 0.04 },
      ],
    };
  });

  const trailStyle = useAnimatedStyle(() => {
    const x = translateX.get();
    return {
      width: HANDLE_SIZE + x,
      opacity: x > 2 ? 1 : 0,
    };
  });

  const labelStyle = useAnimatedStyle(() => {
    const ratio = maxSlide > 0 ? Math.min(1, translateX.get() / maxSlide) : 0;
    return {
      opacity: Math.max(0, 1 - ratio * 1.7),
      transform: [{ translateX: ratio * 10 }],
    };
  });

  const chevronsStyle = useAnimatedStyle(() => {
    const ratio = maxSlide > 0 ? Math.min(1, translateX.get() / maxSlide) : 0;
    return {
      opacity: Math.max(0, (1 - ratio * 2.2) * shimmer.get()),
    };
  });

  const triggerCommit = () => {
    if (disabled || loading || committedRef.current) return;
    committedRef.current = true;
    hapticImpact();
    translateX.set(reducedMotion ? maxSlide : withSpring(maxSlide, SPRING_HOME));
    void Promise.resolve(onCommit()).finally(() => {
      setTimeout(() => {
        if (!loading && committedRef.current) {
          committedRef.current = false;
          translateX.set(reducedMotion ? 0 : withSpring(0, SPRING_HOME));
        }
      }, 300);
    });
  };

  if (reducedMotion) {
    return (
      <View style={styles.outerCenter}>
        <Pressable
          onPress={triggerCommit}
          disabled={disabled || loading}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={[
            styles.track,
            !disabled && styles.trackShadow,
            { backgroundColor: capsuleBg, opacity: disabled ? 0.65 : 1 },
          ]}
        >
          <View style={styles.reducedRow}>
            {loading ? (
              <ActivityIndicator size="small" color={labelColor} />
            ) : (
              <Ionicons name={icon} size={18} color={labelColor} />
            )}
            <Text style={[styles.reducedText, { color: labelColor }]} numberOfLines={1}>
              {loading && loadingLabel ? loadingLabel : label}
            </Text>
          </View>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.outerCenter}>
      <View
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: disabled || loading, busy: loading }}
        onTouchStart={(e) => {
          if (disabled || loading) return;
          startPageX.current = e.nativeEvent.pageX;
          startPageY.current = e.nativeEvent.pageY;
          crossedThreshold.current = false;
        }}
        onMoveShouldSetResponder={(e) => {
          if (disabled || loading || maxSlide <= 0) return false;
          const dx = e.nativeEvent.pageX - startPageX.current;
          const dy = Math.abs(e.nativeEvent.pageY - startPageY.current);
          return dx > 6 && dx > dy;
        }}
        onResponderTerminationRequest={() => false}
        onResponderMove={(e) => {
          if (disabled || loading || maxSlide <= 0) return;
          const dx = Math.max(0, Math.min(maxSlide, e.nativeEvent.pageX - startPageX.current));
          translateX.set(dx);
          const passed = dx >= maxSlide * COMMIT_THRESHOLD;
          if (passed && !crossedThreshold.current) {
            crossedThreshold.current = true;
            hapticSelection();
          } else if (!passed && crossedThreshold.current) {
            crossedThreshold.current = false;
          }
        }}
        onResponderRelease={(e) => {
          if (disabled || loading || maxSlide <= 0) return;
          const dx = Math.max(0, Math.min(maxSlide, e.nativeEvent.pageX - startPageX.current));
          if (dx >= maxSlide * COMMIT_THRESHOLD) {
            triggerCommit();
          } else {
            translateX.set(withSpring(0, SPRING_HOME));
          }
        }}
        onResponderTerminate={() => {
          if (!committedRef.current) {
            translateX.set(withSpring(0, SPRING_HOME));
          }
        }}
        style={[
          styles.track,
          !disabled && styles.trackShadow,
          {
            backgroundColor: capsuleBg,
            opacity: disabled ? 0.65 : 1,
          },
        ]}
      >
        {/* Subtle top gloss highlight inside capsule */}
        {!disabled ? <View pointerEvents="none" style={styles.topGloss} /> : null}

        {/* Luminous trail behind handle */}
        <Animated.View pointerEvents="none" style={[styles.trail, trailStyle]} />

        {/* Centered prompt label */}
        <Animated.View pointerEvents="none" style={[styles.labelWrap, labelStyle]}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={[styles.label, { color: labelColor }]}
          >
            {loading && loadingLabel ? loadingLabel : label}
          </Text>
        </Animated.View>

        {/* Soft animated guide chevrons */}
        {!disabled && !loading ? (
          <Animated.View pointerEvents="none" style={[styles.chevrons, chevronsStyle]}>
            <Ionicons name="chevron-forward" size={14} color="rgba(255, 255, 255, 0.85)" />
            <Ionicons
              name="chevron-forward"
              size={14}
              color="rgba(255, 255, 255, 0.55)"
              style={{ marginLeft: -7 }}
            />
          </Animated.View>
        ) : null}

        {/* Floating pure-white circular handle */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.handle,
            styles.handleShadow,
            { backgroundColor: handleBg },
            handleStyle,
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={handleIconColor} />
          ) : (
            <Ionicons name={icon} size={20} color={handleIconColor} />
          )}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerCenter: {
    width: '100%',
    alignItems: 'center',
  },
  track: {
    width: '100%',
    maxWidth: 268,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    padding: TRACK_PAD,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  trackShadow: {
    ...Platform.select({
      ios: {
        shadowColor: '#0E3282',
        shadowOpacity: 0.24,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
      },
      android: {
        elevation: 5,
      },
      default: {
        boxShadow: '0 6px 16px rgba(14, 50, 130, 0.24)',
      },
    }),
  },
  topGloss: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1.2,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  trail: {
    position: 'absolute',
    left: TRACK_PAD,
    top: TRACK_PAD,
    height: HANDLE_SIZE,
    borderRadius: HANDLE_SIZE / 2,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  labelWrap: {
    position: 'absolute',
    left: HANDLE_SIZE + 12,
    right: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
    letterSpacing: -0.1,
  },
  chevrons: {
    position: 'absolute',
    right: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  handle: {
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
    borderRadius: HANDLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleShadow: {
    ...Platform.select({
      ios: {
        shadowColor: '#061A4A',
        shadowOpacity: 0.22,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      android: {
        elevation: 3,
      },
      default: {
        boxShadow: '0 2px 8px rgba(6, 26, 74, 0.22)',
      },
    }),
  },
  reducedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  reducedText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14,
  },
});
