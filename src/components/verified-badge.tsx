import { useId } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { hapticImpact, hapticSelection } from '@/lib/haptics';

export function VerifiedBadge({
  verified,
  size = 34,
  interactive = false,
}: {
  verified: boolean;
  size?: number;
  interactive?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reducedMotion = useReducedMotion();
  const spinY = useSharedValue(0);
  const scale = useSharedValue(1);

  const rimId = `vbRim_${uid}`;
  const faceId = `vbFace_${uid}`;
  const shineId = `vbShine_${uid}`;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 420 },
      { scale: scale.get() },
      { rotateY: `${spinY.get()}deg` },
    ],
  }));

  const handlePress = () => {
    if (!interactive) return;
    if (verified) hapticImpact();
    else hapticSelection();

    if (reducedMotion) {
      scale.set(
        withSequence(
          withTiming(0.92, { duration: 75 }),
          withTiming(1, { duration: 130 })
        )
      );
      return;
    }

    const nextAngle = spinY.get() + 360;
    spinY.set(
      withTiming(nextAngle, {
        duration: 640,
        easing: Easing.out(Easing.cubic),
      })
    );
    scale.set(
      withSequence(
        withTiming(1.13, { duration: 150, easing: Easing.out(Easing.quad) }),
        withSpring(1, { damping: 12, stiffness: 260, mass: 0.7 })
      )
    );
  };

  const badgeSvg = (
    <Animated.View style={[{ width: size, height: size }, animatedStyle]}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id={rimId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={verified ? '#D1FAE5' : '#FEF3C7'} />
            <Stop offset="48%" stopColor={verified ? '#34D399' : '#FBBF24'} />
            <Stop offset="100%" stopColor={verified ? '#047857' : '#B45309'} />
          </LinearGradient>
          <LinearGradient id={faceId} x1="0.15" y1="0.05" x2="0.85" y2="0.95">
            <Stop offset="0%" stopColor={verified ? '#4ADE80' : '#FCD34D'} />
            <Stop offset="52%" stopColor={verified ? '#10B981' : '#F59E0B'} />
            <Stop offset="100%" stopColor={verified ? '#065F46' : '#92400E'} />
          </LinearGradient>
          <LinearGradient id={shineId} x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.55} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>

        {/* Subtle 3D bottom edge shadow */}
        <Path
          d="M32 7 L53 15.5 V31.5 C53 45.2 43.8 55.6 32 60.5 C20.2 55.6 11 45.2 11 31.5 V15.5 Z"
          fill={verified ? '#033D2E' : '#6B2F06'}
          fillOpacity={0.55}
        />

        {/* Metallic outer shield rim */}
        <Path
          d="M32 4.5 L53 13 V29.5 C53 43.2 43.8 53.6 32 58.5 C20.2 53.6 11 43.2 11 29.5 V13 Z"
          fill={`url(#${rimId})`}
        />

        {/* Glossy inner shield face */}
        <Path
          d="M32 8.2 L49.4 15.3 V29.3 C49.4 40.9 41.7 49.8 32 54.1 C22.3 49.8 14.6 40.9 14.6 29.3 V15.3 Z"
          fill={`url(#${faceId})`}
        />

        {/* Top-left glass specular sheen */}
        <Path
          d="M32 8.8 L48.8 15.6 V23 C40 24 27 28 15.2 31.5 V15.6 Z"
          fill={`url(#${shineId})`}
        />

        {verified ? (
          <>
            {/* Crisp white checkmark */}
            <Path
              d="M22.5 31.8 L29.2 38.4 L42.5 24.6"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={4.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Tiny sparkle glint */}
            <Circle cx={44.5} cy={17.5} r={1.8} fill="#FFFFFF" fillOpacity={0.85} />
          </>
        ) : (
          <>
            {/* Clock dial + hands for pending verification */}
            <Circle
              cx={32}
              cy={31}
              r={10.5}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={3.4}
            />
            <Path
              d="M32 25.2 V31.2 L36.4 33.8"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={3.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </Svg>
    </Animated.View>
  );

  if (!interactive) {
    return <View style={styles.wrap}>{badgeSvg}</View>;
  }

  return (
    <Pressable
      onPress={handlePress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={verified ? 'Lencana terverifikasi' : 'Menunggu verifikasi'}
      style={styles.wrap}
    >
      {badgeSvg}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
