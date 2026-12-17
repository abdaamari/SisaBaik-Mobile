import type { ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { hapticSelection } from '@/lib/haptics';

const SPRING_IN = { damping: 16, stiffness: 360, mass: 0.7 };
const SPRING_OUT = { damping: 14, stiffness: 290, mass: 0.75 };

export function SpringPressable({
  onPress,
  disabled,
  scaleTo = 0.975,
  haptic = false,
  accessibilityRole = 'button',
  accessibilityLabel,
  style,
  containerStyle,
  children,
}: {
  onPress?: () => void;
  disabled?: boolean;
  scaleTo?: number;
  haptic?: boolean;
  accessibilityRole?: 'button' | 'link';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: opacity.get(),
  }));

  return (
    <Pressable
      onPress={() => {
        if (disabled || !onPress) return;
        if (haptic) hapticSelection();
        onPress();
      }}
      disabled={disabled}
      onPressIn={() => {
        if (disabled) return;
        if (reducedMotion) {
          opacity.set(0.86);
          return;
        }
        scale.set(withSpring(scaleTo, SPRING_IN));
        opacity.set(withTiming(0.95, { duration: 85 }));
      }}
      onPressOut={() => {
        if (reducedMotion) {
          opacity.set(1);
          return;
        }
        scale.set(withSpring(1, SPRING_OUT));
        opacity.set(withTiming(1, { duration: 140 }));
      }}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      style={containerStyle}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}
