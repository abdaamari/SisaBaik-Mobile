import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';

export type TabIconName =
  | 'home'
  | 'donations'
  | 'orders'
  | 'rewards'
  | 'users'
  | 'messages'
  | 'profile';

type SvgGlyphProps = {
  name: TabIconName;
  color: string;
  accentFill: string;
  focused: boolean;
  size: number;
};

function TabSvgGlyph({ name, color, accentFill, focused, size }: SvgGlyphProps) {
  const strokeWidth = focused ? 2.1 : 1.8;
  const fill = focused ? accentFill : 'none';

  switch (name) {
    case 'home':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3.75 10.65L10.92 4.6a1.7 1.7 0 0 1 2.16 0l7.17 6.05c.48.4.75 1 .75 1.62V19a2.25 2.25 0 0 1-2.25 2.25h-3.5a1 1 0 0 1-1-1v-4.25a2.25 2.25 0 0 0-4.5 0v4.25a1 1 0 0 1-1 1h-3.5A2.25 2.25 0 0 1 3 19v-6.73c0-.62.27-1.22.75-1.62Z"
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {focused ? (
            <Path
              d="M9.75 21.25v-5.25a2.25 2.25 0 0 1 4.5 0v5.25"
              fill={color}
              fillOpacity={0.22}
            />
          ) : null}
        </Svg>
      );

    case 'donations':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4.5 10.5h15l-1.35 7.45a2.5 2.5 0 0 1-2.46 2.05H8.31a2.5 2.5 0 0 1-2.46-2.05L4.5 10.5Z"
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M3.25 10.5h17.5"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Path
            d="M8.5 10.5L10.75 4.75M15.5 10.5L13.25 4.75"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Path
            d="M12 17.1c-.45-.36-2.35-1.56-2.35-2.85a1.45 1.45 0 0 1 2.35-1.12 1.45 1.45 0 0 1 2.35 1.12c0 1.29-1.9 2.49-2.35 2.85Z"
            fill={focused ? color : 'none'}
            stroke={color}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'orders':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M5.25 8.5h13.5l1 9.65a2.4 2.4 0 0 1-2.39 2.6H6.64a2.4 2.4 0 0 1-2.39-2.6l1-9.65Z"
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M8.75 8.5V7a3.25 3.25 0 0 1 6.5 0v1.5"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Path
            d="M9.5 14.25l1.65 1.65 3.4-3.4"
            stroke={color}
            strokeWidth={focused ? 2.1 : 1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'rewards':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect
            x={3.75}
            y={8.25}
            width={16.5}
            height={4}
            rx={1.5}
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M5.5 12.25h13v6.5a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-6.5Z"
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M12 8.25v12.5"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Path
            d="M12 8.25H8.85a2.1 2.1 0 1 1 0-4.2c1.9 0 3.15 2.35 3.15 4.2Zm0 0h3.15a2.1 2.1 0 1 0 0-4.2c-1.9 0-3.15 2.35-3.15 4.2Z"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'users':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle
            cx={9.25}
            cy={8.25}
            r={3.25}
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M3.5 19.25c.35-3.05 2.65-4.75 5.75-4.75s5.4 1.7 5.75 4.75"
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <Circle
            cx={16.5}
            cy={9.25}
            r={2.4}
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M16.25 14.75c2.1.25 3.7 1.65 4.25 4.25"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'messages':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4.5 11.4c0-4.08 3.36-7.4 7.5-7.4s7.5 3.32 7.5 7.4-3.36 7.4-7.5 7.4a7.5 7.5 0 0 1-3.35-.79l-3.6 1.04a.65.65 0 0 1-.8-.82l1.08-3.37A7.28 7.28 0 0 1 4.5 11.4Z"
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx={9} cy={11.5} r={1.05} fill={color} />
          <Circle cx={12} cy={11.5} r={1.05} fill={color} />
          <Circle cx={15} cy={11.5} r={1.05} fill={color} />
        </Svg>
      );

    case 'profile':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle
            cx={12}
            cy={8.25}
            r={3.75}
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <Path
            d="M4.75 19.5c.65-3.45 3.55-5.5 7.25-5.5s6.6 2.05 7.25 5.5"
            fill={fill}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </Svg>
      );
  }
}

type AnimatedTabIconProps = {
  name: TabIconName;
  label: string;
  focused: boolean;
  color: string;
  size: number;
  showPill?: boolean;
};

export function AnimatedTabIcon({
  name,
  label,
  focused,
  color,
  size,
  showPill = false,
}: AnimatedTabIconProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();

  const pillProgress = useSharedValue(focused ? 1 : 0);
  const iconScale = useSharedValue(1);
  const iconLift = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      pillProgress.set(focused ? 1 : 0);
      iconScale.set(1);
      iconLift.set(0);
      return;
    }

    if (showPill) {
      pillProgress.set(
        focused
          ? withSpring(1, { damping: 16, stiffness: 260, mass: 0.75 })
          : withTiming(0, { duration: 150, easing: Easing.out(Easing.cubic) })
      );
    }

    if (focused) {
      iconScale.set(
        withSequence(
          withTiming(1.15, { duration: 110, easing: Easing.out(Easing.cubic) }),
          withSpring(1, { damping: 12, stiffness: 260 })
        )
      );
      iconLift.set(
        withSequence(
          withTiming(-2.5, { duration: 110, easing: Easing.out(Easing.cubic) }),
          withSpring(0, { damping: 14, stiffness: 240 })
        )
      );
    } else {
      iconScale.set(withTiming(1, { duration: 140 }));
      iconLift.set(withTiming(0, { duration: 140 }));
    }
  }, [focused, reducedMotion, showPill, pillProgress, iconScale, iconLift]);

  const pillAnimatedStyle = useAnimatedStyle(() => {
    const progress = pillProgress.get();
    return {
      opacity: progress,
      transform: [
        { scaleX: 0.55 + progress * 0.45 },
        { scaleY: 0.75 + progress * 0.25 },
      ],
    };
  });

  const glyphAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: iconLift.get() },
      { scale: iconScale.get() },
    ],
  }));

  return (
    <View style={showPill ? styles.container : styles.compactContainer} accessibilityLabel={label}>
      {showPill ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.activePill,
            { backgroundColor: theme.secondary },
            pillAnimatedStyle,
          ]}
        />
      ) : null}
      <Animated.View style={glyphAnimatedStyle}>
        <TabSvgGlyph
          name={name}
          color={color}
          accentFill={theme.secondary}
          focused={focused}
          size={Math.min(size, 23)}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 54,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactContainer: {
    width: 28,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activePill: {
    position: 'absolute',
    width: 52,
    height: 30,
    borderRadius: 15,
  },
});
