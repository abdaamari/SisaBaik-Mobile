import { memo, useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

type ParticleSpec = {
  id: number;
  dx: number;
  peakY: number;
  endY: number;
  rot: number;
  delay: number;
  size: number;
  isCircle: boolean;
  color: string;
};

const PALETTE = ['#FFE169', '#185DDC', '#218D50', '#F5B61F', '#FF7A62', '#84B8FF'];

// Deterministic burst specs so React Compiler purity stays 100% happy (no Math.random in render)
const PARTICLES: ParticleSpec[] = Array.from({ length: 28 }, (_, i) => {
  const angle = -Math.PI * 0.92 + (i / 27) * (Math.PI * 0.84);
  const spread = 95 + ((i * 37) % 135);
  const dx = Math.cos(angle) * spread;
  const peakY = -120 - ((i * 29) % 130);
  const endY = 220 + ((i * 43) % 180);
  const rot = (i % 2 === 0 ? 1 : -1) * (260 + ((i * 53) % 340));
  const delay = (i % 7) * 28;
  const size = i % 3 === 0 ? 9 : 11;
  return {
    id: i,
    dx,
    peakY,
    endY,
    rot,
    delay,
    size,
    isCircle: i % 3 === 0,
    color: PALETTE[i % PALETTE.length],
  };
});

function ConfettiPiece({ spec, originX, originY }: { spec: ParticleSpec; originX: number; originY: number }) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const rot = useSharedValue(0);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.35);

  useEffect(() => {
    x.set(
      withDelay(
        spec.delay,
        withTiming(spec.dx, { duration: 1250, easing: Easing.out(Easing.quad) })
      )
    );
    y.set(
      withDelay(
        spec.delay,
        withSequence(
          withTiming(spec.peakY, { duration: 380, easing: Easing.out(Easing.cubic) }),
          withTiming(spec.endY, { duration: 920, easing: Easing.in(Easing.quad) })
        )
      )
    );
    rot.set(
      withDelay(
        spec.delay,
        withTiming(spec.rot, { duration: 1300, easing: Easing.out(Easing.quad) })
      )
    );
    scale.set(
      withDelay(
        spec.delay,
        withSequence(
          withTiming(1.05, { duration: 180, easing: Easing.out(Easing.quad) }),
          withTiming(0.85, { duration: 1120 })
        )
      )
    );
    opacity.set(
      withDelay(
        spec.delay,
        withSequence(
          withTiming(1, { duration: 80 }),
          withDelay(760, withTiming(0, { duration: 420 }))
        )
      )
    );
  }, [spec, x, y, rot, scale, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { rotate: `${rot.get()}deg` },
      { scale: scale.get() },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.piece,
        {
          left: originX - spec.size / 2,
          top: originY - spec.size / 2,
          width: spec.size,
          height: spec.isCircle ? spec.size : spec.size * 0.56,
          borderRadius: spec.isCircle ? spec.size / 2 : 3,
          backgroundColor: spec.color,
        },
        animatedStyle,
      ]}
    />
  );
}

/**
 * Lightweight 60fps celebratory confetti overlay.
 * Increment `burstKey` (> 0) to trigger a burst; auto-clears after 1.6s.
 */
export const ConfettiBurst = memo(function ConfettiBurst({ burstKey }: { burstKey: number }) {
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [dismissedKey, setDismissedKey] = useState(0);

  useEffect(() => {
    if (burstKey <= 0 || reducedMotion) return;
    const timer = setTimeout(() => {
      setDismissedKey(burstKey);
    }, 1650);
    return () => clearTimeout(timer);
  }, [burstKey, reducedMotion]);

  if (burstKey <= 0 || burstKey === dismissedKey || reducedMotion) return null;

  const originX = width / 2;
  const originY = Math.min(height * 0.34, 290);

  return (
    <View pointerEvents="none" style={styles.overlay}>
      {PARTICLES.map((spec) => (
        <ConfettiPiece
          key={`${burstKey}-${spec.id}`}
          spec={spec}
          originX={originX}
          originY={originY}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    overflow: 'hidden',
  },
  piece: {
    position: 'absolute',
  },
});
