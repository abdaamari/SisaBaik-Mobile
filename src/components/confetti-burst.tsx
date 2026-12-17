import { memo, useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

type ParticleSpec = {
  id: number;
  dx: number;
  peakY: number;
  endY: number;
  rot: number;
  delayFrac: number;
  size: number;
  isCircle: boolean;
  color: string;
};

const PALETTE = ['#FFE169', '#38BDF8', '#4ADE80', '#F5B61F', '#F472B6', '#FB923C'];

// 16 lightweight deterministic particles driven by a SINGLE shared progress value
// (1 UI-thread animation instead of 140), keeping bursts silky 60fps on any device.
const PARTICLES: ParticleSpec[] = Array.from({ length: 16 }, (_, i) => {
  const angle = -Math.PI * 0.9 + (i / 15) * (Math.PI * 0.8);
  const spread = 85 + ((i * 37) % 125);
  const dx = Math.cos(angle) * spread;
  const peakY = -105 - ((i * 29) % 105);
  const endY = 195 + ((i * 43) % 145);
  const rot = (i % 2 === 0 ? 1 : -1) * (220 + ((i * 53) % 280));
  const delayFrac = (i % 4) * 0.04;
  const size = i % 3 === 0 ? 9 : 11;
  return {
    id: i,
    dx,
    peakY,
    endY,
    rot,
    delayFrac,
    size,
    isCircle: i % 3 === 0,
    color: PALETTE[i % PALETTE.length],
  };
});

const ConfettiPiece = memo(function ConfettiPiece({
  spec,
  originX,
  originY,
  progress,
}: {
  spec: ParticleSpec;
  originX: number;
  originY: number;
  progress: SharedValue<number>;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const raw = (progress.get() - spec.delayFrac) / (1 - spec.delayFrac);
    const t = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;

    // Ease-out horizontal spread & rotation
    const easeOut = 1 - (1 - t) * (1 - t);
    const x = spec.dx * easeOut;
    const rot = spec.rot * easeOut;

    // Parabolic launch up to peakY then gravity drop to endY
    const y =
      t < 0.32
        ? spec.peakY * (1 - Math.pow(1 - t / 0.32, 2))
        : spec.peakY + (spec.endY - spec.peakY) * Math.pow((t - 0.32) / 0.68, 1.85);

    const opacity =
      t <= 0 ? 0 : t < 0.08 ? t / 0.08 : t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;

    const scale = t < 0.16 ? 0.5 + (t / 0.16) * 0.55 : 1.05 - (t - 0.16) * 0.22;

    return {
      opacity,
      transform: [
        { translateX: x },
        { translateY: y },
        { rotate: `${rot}deg` },
        { scale },
      ],
    };
  });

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
});

/**
 * Ultra-lightweight 60fps celebratory confetti overlay.
 * Increment `burstKey` (> 0) to trigger a burst; auto-clears after 1.3s.
 */
export const ConfettiBurst = memo(function ConfettiBurst({ burstKey }: { burstKey: number }) {
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [dismissedKey, setDismissedKey] = useState(0);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (burstKey <= 0 || reducedMotion) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: 1200, easing: Easing.linear }));
    const timer = setTimeout(() => {
      setDismissedKey(burstKey);
    }, 1260);
    return () => clearTimeout(timer);
  }, [burstKey, progress, reducedMotion]);

  if (burstKey <= 0 || burstKey === dismissedKey || reducedMotion) return null;

  const originX = width / 2;
  const originY = Math.min(height * 0.34, 290);

  return (
    <View pointerEvents="none" style={styles.overlay}>
      {PARTICLES.map((spec) => (
        <ConfettiPiece
          key={spec.id}
          spec={spec}
          originX={originX}
          originY={originY}
          progress={progress}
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
