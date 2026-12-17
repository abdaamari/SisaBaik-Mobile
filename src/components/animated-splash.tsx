import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';

import { fontFamily, jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { useLanguage } from '@/lib/i18n';

const MIN_DISPLAY_MS = 2250;
const LOGO_SIZE = 104;
const CLIP_PAD = 14;
const RIM_CLIP_HEIGHT = CLIP_PAD + (20.5 / 44) * LOGO_SIZE;

// Exact sub-paths of the SisaBaik BrandMark (viewBox="0 0 44 44")
const BASKET_PATH =
  'M2 21Q2 19 4 19H40Q42 19 42 21C41 30 35 37 26 38H18C9 37 3 30 2 21Z';
const LEFT_LEAF_PATH = 'M20 16C11 17 6 12 5 4Q19 3 20 16Z';
const RIGHT_LEAF_PATH = 'M23 16Q24 1 40 1Q40 16 23 16Z';
const HEART_PATH =
  'M22 34C20 32 14 29 15 25C16 22 20 22 22 25C24 22 28 22 29 25C30 29 24 32 22 34Z';

// Pixel-exact heart box inside LOGO_SIZE so the heart blooms from its own center
const HEART_W = (16 / 44) * LOGO_SIZE;
const HEART_H = (14 / 44) * LOGO_SIZE;
const HEART_LEFT = (14 / 44) * LOGO_SIZE;
const HEART_TOP = (21 / 44) * LOGO_SIZE;

export function AnimatedSplash() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { status } = useAuth();
  const { pick } = useLanguage();

  const [minElapsed, setMinElapsed] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Beat 1: Empty basket settles in
  const basketOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const basketScale = useSharedValue(reducedMotion ? 1 : 0.84);
  const basketY = useSharedValue(reducedMotion ? 0 : 14);

  // Beat 2: Left & right leaves sprout from inside the basket
  const leftLeafY = useSharedValue(reducedMotion ? 0 : 34);
  const leftLeafX = useSharedValue(reducedMotion ? 0 : 10);
  const leftLeafRot = useSharedValue(reducedMotion ? 0 : 22);
  const leftLeafScale = useSharedValue(reducedMotion ? 1 : 0.5);
  const leftLeafOpacity = useSharedValue(reducedMotion ? 1 : 0);

  const rightLeafY = useSharedValue(reducedMotion ? 0 : 36);
  const rightLeafX = useSharedValue(reducedMotion ? 0 : -10);
  const rightLeafRot = useSharedValue(reducedMotion ? 0 : -22);
  const rightLeafScale = useSharedValue(reducedMotion ? 1 : 0.5);
  const rightLeafOpacity = useSharedValue(reducedMotion ? 1 : 0);

  // Beat 3: Heart blooms in the center of the basket
  const heartScale = useSharedValue(reducedMotion ? 1 : 0);
  const heartOpacity = useSharedValue(reducedMotion ? 1 : 0);

  // Beat 4: Wordmark "SisaBaik" appears below logo
  const wordmarkOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const wordmarkY = useSharedValue(reducedMotion ? 0 : 14);

  // Beat 5: Jargon / tagline appears below wordmark
  const taglineOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const taglineY = useSharedValue(reducedMotion ? 0 : 10);

  // Exit overlay
  const overlayOpacity = useSharedValue(1);

  useEffect(() => {
    const timer = setTimeout(
      () => setMinElapsed(true),
      reducedMotion ? 550 : MIN_DISPLAY_MS
    );
    return () => clearTimeout(timer);
  }, [reducedMotion]);

  useEffect(() => {
    if (reducedMotion) return;

    // 1) Empty basket enters cleanly (0ms)
    basketOpacity.set(withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }));
    basketY.set(withSpring(0, { damping: 15, stiffness: 210, mass: 0.85 }));
    basketScale.set(
      withSequence(
        withSpring(1, { damping: 14, stiffness: 220, mass: 0.85 }),
        // Subtle live reaction when leaves sprout out of the basket
        withDelay(
          80,
          withSequence(
            withTiming(1.04, { duration: 140, easing: Easing.out(Easing.quad) }),
            withSpring(1, { damping: 14, stiffness: 240 })
          )
        )
      )
    );

    // 2a) Left leaf sprouts out from inside the basket (340ms)
    leftLeafOpacity.set(
      withDelay(340, withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }))
    );
    leftLeafY.set(
      withDelay(340, withSpring(0, { damping: 12, stiffness: 195, mass: 0.78 }))
    );
    leftLeafX.set(
      withDelay(340, withSpring(0, { damping: 13, stiffness: 195, mass: 0.78 }))
    );
    leftLeafRot.set(
      withDelay(340, withSpring(0, { damping: 12, stiffness: 185, mass: 0.8 }))
    );
    leftLeafScale.set(
      withDelay(340, withSpring(1, { damping: 12, stiffness: 205, mass: 0.78 }))
    );

    // 2b) Right leaf sprouts right after (430ms)
    rightLeafOpacity.set(
      withDelay(430, withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }))
    );
    rightLeafY.set(
      withDelay(430, withSpring(0, { damping: 12, stiffness: 190, mass: 0.8 }))
    );
    rightLeafX.set(
      withDelay(430, withSpring(0, { damping: 13, stiffness: 190, mass: 0.8 }))
    );
    rightLeafRot.set(
      withDelay(430, withSpring(0, { damping: 12, stiffness: 180, mass: 0.82 }))
    );
    rightLeafScale.set(
      withDelay(430, withSpring(1, { damping: 12, stiffness: 200, mass: 0.8 }))
    );

    // 3) Heart blooms onto the basket with a warm pulse (760ms)
    heartOpacity.set(
      withDelay(760, withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }))
    );
    heartScale.set(
      withDelay(
        760,
        withSequence(
          withTiming(1.18, { duration: 200, easing: Easing.out(Easing.back(1.6)) }),
          withSpring(1, { damping: 12, stiffness: 260, mass: 0.7 })
        )
      )
    );

    // 4) Wordmark "SisaBaik" rises cleanly below the logo (1100ms)
    wordmarkOpacity.set(
      withDelay(1100, withTiming(1, { duration: 340, easing: Easing.out(Easing.cubic) }))
    );
    wordmarkY.set(
      withDelay(1100, withSpring(0, { damping: 16, stiffness: 220, mass: 0.82 }))
    );

    // 5) Jargon / tagline glides in last (1420ms)
    taglineOpacity.set(
      withDelay(1420, withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) }))
    );
    taglineY.set(
      withDelay(1420, withSpring(0, { damping: 17, stiffness: 210, mass: 0.85 }))
    );
  }, [
    reducedMotion,
    basketOpacity,
    basketScale,
    basketY,
    leftLeafOpacity,
    leftLeafY,
    leftLeafX,
    leftLeafRot,
    leftLeafScale,
    rightLeafOpacity,
    rightLeafY,
    rightLeafX,
    rightLeafRot,
    rightLeafScale,
    heartOpacity,
    heartScale,
    wordmarkOpacity,
    wordmarkY,
    taglineOpacity,
    taglineY,
  ]);

  useEffect(() => {
    if (!minElapsed || status === 'loading' || dismissed) return;

    const finish = () => setDismissed(true);
    overlayOpacity.set(
      withTiming(
        0,
        { duration: reducedMotion ? 200 : 320, easing: Easing.out(Easing.cubic) },
        (done) => {
          if (done) scheduleOnRN(finish);
        }
      )
    );
  }, [minElapsed, status, dismissed, reducedMotion, overlayOpacity]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.get(),
  }));

  const basketStyle = useAnimatedStyle(() => ({
    opacity: basketOpacity.get(),
    transform: [{ translateY: basketY.get() }, { scale: basketScale.get() }],
  }));

  const leftLeafStyle = useAnimatedStyle(() => ({
    opacity: leftLeafOpacity.get(),
    transform: [
      { translateX: leftLeafX.get() },
      { translateY: leftLeafY.get() },
      { rotate: `${leftLeafRot.get()}deg` },
      { scale: leftLeafScale.get() },
    ],
  }));

  const rightLeafStyle = useAnimatedStyle(() => ({
    opacity: rightLeafOpacity.get(),
    transform: [
      { translateX: rightLeafX.get() },
      { translateY: rightLeafY.get() },
      { rotate: `${rightLeafRot.get()}deg` },
      { scale: rightLeafScale.get() },
    ],
  }));

  const heartStyle = useAnimatedStyle(() => ({
    opacity: heartOpacity.get(),
    transform: [{ scale: heartScale.get() }],
  }));

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.get(),
    transform: [{ translateY: wordmarkY.get() }],
  }));

  const taglineStyle = useAnimatedStyle(() => ({
    opacity: taglineOpacity.get(),
    transform: [{ translateY: taglineY.get() }],
  }));

  if (dismissed) return null;

  return (
    <Animated.View
      pointerEvents="auto"
      style={[
        styles.root,
        { backgroundColor: theme.background },
        overlayStyle,
      ]}
    >
      <View style={styles.center}>
        {/* Animated BrandMark Stage */}
        <View style={styles.logoStage}>
          {/* Clipped above basket rim so leaves literally sprout from inside the basket */}
          <View pointerEvents="none" style={styles.leafClipBox}>
            <Animated.View style={[styles.leafLayer, leftLeafStyle]}>
              <Svg width={LOGO_SIZE} height={LOGO_SIZE} viewBox="0 0 44 44">
                <Path fill={theme.primary} d={LEFT_LEAF_PATH} />
              </Svg>
            </Animated.View>
            <Animated.View style={[styles.leafLayer, rightLeafStyle]}>
              <Svg width={LOGO_SIZE} height={LOGO_SIZE} viewBox="0 0 44 44">
                <Path fill={theme.primary} d={RIGHT_LEAF_PATH} />
              </Svg>
            </Animated.View>
          </View>

          {/* Empty basket body */}
          <Animated.View style={[styles.fullLayer, basketStyle]}>
            <Svg width={LOGO_SIZE} height={LOGO_SIZE} viewBox="0 0 44 44">
              <Path fill={theme.primary} d={BASKET_PATH} />
            </Svg>
          </Animated.View>

          {/* Heart cutout blooming on the basket */}
          <Animated.View style={[styles.heartLayer, heartStyle]}>
            <Svg width={HEART_W} height={HEART_H} viewBox="14 21 16 14">
              <Path fill={theme.background} d={HEART_PATH} />
            </Svg>
          </Animated.View>
        </View>

        {/* Wordmark + Jargon */}
        <View style={styles.copy}>
          <Animated.View style={wordmarkStyle}>
            <Text style={[styles.wordmark, { color: theme.foreground }]}>
              Sisa<Text style={{ color: theme.primary }}>Baik</Text>
            </Text>
          </Animated.View>

          <Animated.View style={taglineStyle}>
            <Text style={[styles.tagline, { color: theme.textSecondary }]}>
              {pick('Jangan buang yang masih baik.', "Don't waste what's still good.")}
            </Text>
          </Animated.View>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    gap: 18,
    paddingHorizontal: 32,
  },
  logoStage: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    position: 'relative',
  },
  leafClipBox: {
    position: 'absolute',
    top: -CLIP_PAD,
    left: -CLIP_PAD,
    right: -CLIP_PAD,
    height: RIM_CLIP_HEIGHT,
    overflow: 'hidden',
  },
  leafLayer: {
    position: 'absolute',
    top: CLIP_PAD,
    left: CLIP_PAD,
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  fullLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  heartLayer: {
    position: 'absolute',
    left: HEART_LEFT,
    top: HEART_TOP,
    width: HEART_W,
    height: HEART_H,
  },
  copy: {
    alignItems: 'center',
    gap: 6,
  },
  wordmark: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 34,
    letterSpacing: -1.3,
  },
  tagline: {
    fontFamily,
    fontSize: 14.5,
    letterSpacing: -0.1,
    textAlign: 'center',
  },
});
