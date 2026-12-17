import { memo, useId, useRef } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { hapticImpact } from '@/lib/haptics';

/**
 * Crisp 3D gold coin vector emblem for SisaBaik points balance & reward prices.
 * Stays still at rest; when `interactive` is enabled, tapping triggers a smooth
 * 3D 360° Y-axis coin spin with subtle lift & tactile haptic feedback.
 */
export const Coin3D = memo(function Coin3D({
  size = 28,
  interactive = false,
}: {
  size?: number;
  interactive?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reducedMotion = useReducedMotion();
  const spinDeg = useSharedValue(0);
  const scale = useSharedValue(1);
  const liftY = useSharedValue(0);
  const targetDeg = useRef(0);

  const handlePress = () => {
    hapticImpact();
    if (reducedMotion) {
      scale.set(withSequence(withTiming(1.1, { duration: 100 }), withTiming(1, { duration: 140 })));
      return;
    }
    targetDeg.current += 360;
    spinDeg.set(
      withTiming(targetDeg.current, {
        duration: 680,
        easing: Easing.out(Easing.cubic),
      })
    );
    scale.set(
      withSequence(
        withTiming(1.15, { duration: 180, easing: Easing.out(Easing.quad) }),
        withSpring(1, { damping: 14, stiffness: 260 })
      )
    );
    liftY.set(
      withSequence(
        withTiming(-5, { duration: 200, easing: Easing.out(Easing.quad) }),
        withSpring(0, { damping: 14, stiffness: 240 })
      )
    );
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 520 },
      { translateY: liftY.get() },
      { rotateY: `${spinDeg.get()}deg` },
      { scale: scale.get() },
    ],
  }));

  const rimGrad = `coin-rim-${uid}`;
  const faceGrad = `coin-face-${uid}`;
  const wellGrad = `coin-well-${uid}`;
  const emblemGrad = `coin-emb-${uid}`;
  const glowGrad = `coin-glow-${uid}`;
  const faceClip = `coin-clip-${uid}`;

  const svg = (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        {/* 3D extruded coin edge/thickness */}
        <LinearGradient id={rimGrad} x1="12%" y1="15%" x2="88%" y2="95%">
          <Stop offset="0%" stopColor="#E69E14" />
          <Stop offset="42%" stopColor="#B86E06" />
          <Stop offset="78%" stopColor="#8A4B02" />
          <Stop offset="100%" stopColor="#C87E0C" />
        </LinearGradient>

        {/* Outer metallic bevel face */}
        <LinearGradient id={faceGrad} x1="16%" y1="8%" x2="86%" y2="92%">
          <Stop offset="0%" stopColor="#FFF7C2" />
          <Stop offset="26%" stopColor="#FFE169" />
          <Stop offset="68%" stopColor="#F5B61F" />
          <Stop offset="100%" stopColor="#D6860A" />
        </LinearGradient>

        {/* Recessed inner coin well */}
        <LinearGradient id={wellGrad} x1="15%" y1="12%" x2="88%" y2="88%">
          <Stop offset="0%" stopColor="#C57B0A" />
          <Stop offset="34%" stopColor="#EEAB1A" />
          <Stop offset="76%" stopColor="#FFD857" />
          <Stop offset="100%" stopColor="#FFF0A6" />
        </LinearGradient>

        {/* Raised embossed center heart emblem */}
        <LinearGradient id={emblemGrad} x1="20%" y1="10%" x2="82%" y2="92%">
          <Stop offset="0%" stopColor="#FFFBE0" />
          <Stop offset="50%" stopColor="#FFE478" />
          <Stop offset="100%" stopColor="#E79C14" />
        </LinearGradient>

        {/* Soft specular top-left bloom */}
        <RadialGradient id={glowGrad} cx="32%" cy="26%" r="50%">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.55} />
          <Stop offset="60%" stopColor="#FFF7C2" stopOpacity={0.14} />
          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>

        <ClipPath id={faceClip}>
          <Circle cx={31} cy={29.5} r={24.5} />
        </ClipPath>
      </Defs>

      {/* Soft contact shadow beneath the coin */}
      <Ellipse cx={33} cy={58.5} rx={18} ry={3.5} fill="#081630" fillOpacity={0.26} />

      {/* 3D coin thickness extrusion */}
      <Circle cx={33.2} cy={33.4} r={25.2} fill={`url(#${rimGrad})`} />

      {/* Subtle coin edge ridges */}
      <Path
        d="M46 51.5 L48.2 53.6 M39 54.5 L40.8 56.8 M31 55.2 L32.4 57.6 M52.2 46.2 L54.6 48.2"
        stroke="#FFE07D"
        strokeOpacity={0.45}
        strokeWidth={1.3}
        strokeLinecap="round"
      />

      {/* Main coin front metallic face */}
      <Circle cx={31} cy={29.5} r={25.2} fill={`url(#${faceGrad})`} />

      {/* Crisp specular top-left rim highlight */}
      <Path
        d="M12.5 20.5 A 22.8 22.8 0 0 1 42.5 9.8"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity={0.72}
        strokeWidth={1.8}
        strokeLinecap="round"
      />

      {/* Recessed inner well */}
      <Circle cx={31} cy={29.5} r={19.4} fill={`url(#${wellGrad})`} />
      <Circle
        cx={31}
        cy={29.5}
        r={19.4}
        fill="none"
        stroke="#9A5B04"
        strokeOpacity={0.38}
        strokeWidth={1.1}
      />
      <Circle
        cx={31.4}
        cy={29.9}
        r={18.3}
        fill="none"
        stroke="#FFF4BD"
        strokeOpacity={0.48}
        strokeWidth={0.9}
      />

      {/* Embossed SisaBaik heart mark */}
      <G transform="translate(31 30.2)">
        <Path
          d="M0 10.6 C -4.2 7.2, -11.4 3.4, -10.8 -3.4 C -10.3 -8.4, -4.4 -9.8, 0 -4.8 C 4.4 -9.8, 10.3 -8.4, 10.8 -3.4 C 11.4 3.4, 4.2 7.2, 0 10.6 Z"
          transform="translate(1 1.7)"
          fill="#8E5203"
          fillOpacity={0.48}
        />
        <Path
          d="M0 10.6 C -4.2 7.2, -11.4 3.4, -10.8 -3.4 C -10.3 -8.4, -4.4 -9.8, 0 -4.8 C 4.4 -9.8, 10.3 -8.4, 10.8 -3.4 C 11.4 3.4, 4.2 7.2, 0 10.6 Z"
          fill={`url(#${emblemGrad})`}
          stroke="#FFFBE0"
          strokeOpacity={0.65}
          strokeWidth={0.8}
        />
      </G>

      {/* Diagonal glossy shine band */}
      <G clipPath={`url(#${faceClip})`}>
        <Circle cx={31} cy={29.5} r={25.2} fill={`url(#${glowGrad})`} />
        <Rect
          x={-4}
          y={12}
          width={68}
          height={8}
          transform="rotate(-34 31 29.5)"
          fill="#FFFFFF"
          fillOpacity={0.22}
        />
        <Rect
          x={-4}
          y={23}
          width={68}
          height={3}
          transform="rotate(-34 31 29.5)"
          fill="#FFFFFF"
          fillOpacity={0.14}
        />
      </G>
    </Svg>
  );

  if (!interactive) {
    return <View style={{ width: size, height: size }}>{svg}</View>;
  }

  return (
    <Pressable
      onPress={handlePress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Koin poin SisaBaik"
    >
      <Animated.View style={[{ width: size, height: size }, animatedStyle]}>
        {svg}
      </Animated.View>
    </Pressable>
  );
});
