import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { useTheme } from '@/hooks/use-theme';

const DEFAULT_TRACK_WIDTH = 64;

export function HorizontalScrollIndicator({
  scrollX,
  contentWidth,
  containerWidth,
  trackWidth = DEFAULT_TRACK_WIDTH,
  style,
}: {
  scrollX: SharedValue<number>;
  contentWidth: number;
  containerWidth: number;
  trackWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const maxScroll = Math.max(0, contentWidth - containerWidth);
  const canScroll = containerWidth > 0 && maxScroll > 4;

  const ratio = canScroll ? Math.min(0.68, Math.max(0.28, containerWidth / contentWidth)) : 0.4;
  const thumbWidth = Math.round(trackWidth * ratio);
  const maxTravel = Math.max(0, trackWidth - thumbWidth);

  const thumbStyle = useAnimatedStyle(() => {
    const x = maxScroll > 0
      ? interpolate(scrollX.get(), [0, maxScroll], [0, maxTravel], Extrapolation.CLAMP)
      : 0;
    return {
      transform: [{ translateX: x }],
    };
  });

  if (!canScroll) return null;

  return (
    <View pointerEvents="none" style={[styles.indicatorWrap, style]}>
      <View
        style={[
          styles.track,
          { width: trackWidth, backgroundColor: theme.border },
        ]}
      >
        <Animated.View
          style={[
            styles.thumb,
            { width: thumbWidth, backgroundColor: theme.primary },
            thumbStyle,
          ]}
        />
      </View>
    </View>
  );
}

export function HorizontalScrollRow({
  children,
  style,
  contentContainerStyle,
  indicatorStyle,
  trackWidth = DEFAULT_TRACK_WIDTH,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  indicatorStyle?: StyleProp<ViewStyle>;
  trackWidth?: number;
}) {
  const scrollX = useSharedValue(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);

  const onScroll = useAnimatedScrollHandler((event) => {
    scrollX.set(event.contentOffset.x);
  });

  return (
    <View style={styles.rowWrap}>
      <Animated.ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (Math.abs(w - containerWidth) > 1) setContainerWidth(w);
        }}
        onContentSizeChange={(w) => {
          if (Math.abs(w - contentWidth) > 1) setContentWidth(w);
        }}
        style={style}
        contentContainerStyle={contentContainerStyle}
      >
        {children}
      </Animated.ScrollView>
      <HorizontalScrollIndicator
        scrollX={scrollX}
        contentWidth={contentWidth}
        containerWidth={containerWidth}
        trackWidth={trackWidth}
        style={indicatorStyle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rowWrap: {
    gap: 6,
  },
  indicatorWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    height: 3.5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  thumb: {
    height: '100%',
    borderRadius: 999,
  },
});
