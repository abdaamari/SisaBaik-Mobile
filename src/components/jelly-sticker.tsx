import { Image, type ImageStyle } from 'expo-image';
import { memo } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { hapticImpact } from '@/lib/haptics';

/**
 * Interactive "Selamatkan Makanan" sticker.
 * Stays still at rest; tapping triggers a playful jelly squash-and-stretch
 * bounce with a subtle tilt wiggle and tactile haptic feedback.
 */
export const JellySticker = memo(function JellySticker({
  style,
  containerStyle,
  accessibilityLabel = 'Selamatkan makanan',
}: {
  style: StyleProp<ImageStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const reducedMotion = useReducedMotion();
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const rotate = useSharedValue(0);

  const handlePress = () => {
    hapticImpact();
    if (reducedMotion) return;
    scaleX.set(
      withSequence(
        withTiming(1.18, { duration: 90 }),
        withTiming(0.9, { duration: 110 }),
        withSpring(1, { damping: 10, stiffness: 280 })
      )
    );
    scaleY.set(
      withSequence(
        withTiming(0.84, { duration: 90 }),
        withTiming(1.14, { duration: 110 }),
        withSpring(1, { damping: 10, stiffness: 280 })
      )
    );
    rotate.set(
      withSequence(
        withTiming(-11, { duration: 85 }),
        withTiming(10, { duration: 110 }),
        withTiming(-5, { duration: 100 }),
        withSpring(0, { damping: 12, stiffness: 260 })
      )
    );
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scaleX: scaleX.get() },
      { scaleY: scaleY.get() },
      { rotate: `${rotate.get()}deg` },
    ],
  }));

  return (
    <Pressable
      onPress={handlePress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={containerStyle}
    >
      <Animated.View style={animatedStyle}>
        <Image
          source={require('../../assets/images/stiker.png')}
          contentFit="contain"
          style={style}
        />
      </Animated.View>
    </Pressable>
  );
});
