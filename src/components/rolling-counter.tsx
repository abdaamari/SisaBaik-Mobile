import { memo, useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const SPRING_ODOMETER = { damping: 18, stiffness: 220, mass: 0.72 };

const DigitReel = memo(function DigitReel({
  digit,
  height,
  textStyle,
  reducedMotion,
}: {
  digit: number;
  height: number;
  textStyle?: StyleProp<TextStyle>;
  reducedMotion: boolean;
}) {
  const translateY = useSharedValue(-digit * height);

  useEffect(() => {
    const target = -digit * height;
    translateY.set(reducedMotion ? target : withSpring(target, SPRING_ODOMETER));
  }, [digit, height, reducedMotion, translateY]);

  const reelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));

  return (
    <View style={[styles.digitWindow, { height }]}>
      <Animated.View style={reelStyle}>
        {DIGITS.map((n) => (
          <View key={n} style={[styles.digitCell, { height }]}>
            <Text style={[textStyle, styles.tabular]} allowFontScaling={false}>
              {n}
            </Text>
          </View>
        ))}
      </Animated.View>
    </View>
  );
});

/**
 * Lightweight odometer-style rolling counter (React Bits Counter inspired).
 * Animates each numeric digit vertically with Reanimated spring physics on UI thread.
 */
export const RollingCounter = memo(function RollingCounter({
  value,
  locale = 'id-ID',
  prefix,
  suffix,
  style,
  containerStyle,
}: {
  value: number;
  locale?: string;
  prefix?: string;
  suffix?: string;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const reducedMotion = useReducedMotion();
  const flat = StyleSheet.flatten(style) ?? {};
  const fontSize = typeof flat.fontSize === 'number' ? flat.fontSize : 16;
  const lineHeight =
    typeof flat.lineHeight === 'number' ? flat.lineHeight : Math.round(fontSize * 1.25);

  const safeValue = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  const formatted = safeValue.toLocaleString(locale);

  if (reducedMotion) {
    return (
      <Text style={[style, styles.tabular]} numberOfLines={1}>
        {prefix ?? ''}
        {formatted}
        {suffix ?? ''}
      </Text>
    );
  }

  const chars = formatted.split('');

  return (
    <View
      accessible
      accessibilityLabel={`${prefix ?? ''}${formatted}${suffix ?? ''}`}
      style={[styles.row, containerStyle]}
    >
      {prefix ? (
        <Text style={[style, { lineHeight }]} allowFontScaling={false}>
          {prefix}
        </Text>
      ) : null}
      {chars.map((char, idx) => {
        const num = Number(char);
        if (char >= '0' && char <= '9' && Number.isInteger(num)) {
          return (
            <DigitReel
              key={`d-${chars.length - idx}`}
              digit={num}
              height={lineHeight}
              textStyle={[style, { lineHeight }]}
              reducedMotion={reducedMotion}
            />
          );
        }
        return (
          <Text key={`s-${idx}-${char}`} style={[style, { lineHeight }]} allowFontScaling={false}>
            {char}
          </Text>
        );
      })}
      {suffix ? (
        <Text style={[style, { lineHeight }]} allowFontScaling={false}>
          {suffix}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  digitWindow: {
    overflow: 'hidden',
  },
  digitCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
