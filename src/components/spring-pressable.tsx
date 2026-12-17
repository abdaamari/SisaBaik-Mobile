import type { ReactNode } from 'react';
import {
  Pressable,
  type Insets,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { hapticImpact, hapticSelection } from '@/lib/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const SPRING_IN = { damping: 16, stiffness: 380, mass: 0.65 };
const SPRING_OUT = { damping: 13, stiffness: 300, mass: 0.72 };

export type SpringHaptic = boolean | 'selection' | 'impact';

export function SpringPressable({
  onPress,
  onLongPress,
  disabled,
  scaleTo = 0.965,
  haptic = true,
  hitSlop,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  testID,
  style,
  children,
}: {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  scaleTo?: number;
  haptic?: SpringHaptic;
  hitSlop?: Insets | number;
  accessibilityRole?: PressableProps['accessibilityRole'];
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: PressableProps['accessibilityState'];
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() =>
    reducedMotion
      ? { opacity: opacity.get() }
      : { transform: [{ scale: scale.get() }] }
  );

  return (
    <AnimatedPressable
      onPress={() => {
        if (disabled || !onPress) return;
        if (haptic === 'impact') {
          hapticImpact();
        } else if (haptic) {
          hapticSelection();
        }
        onPress();
      }}
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => {
        if (disabled) return;
        if (reducedMotion) {
          opacity.set(withTiming(0.8, { duration: 75 }));
          return;
        }
        scale.set(withSpring(scaleTo, SPRING_IN));
      }}
      onPressOut={() => {
        if (reducedMotion) {
          opacity.set(withTiming(1, { duration: 120 }));
          return;
        }
        scale.set(withSpring(1, SPRING_OUT));
      }}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState}
      testID={testID}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
