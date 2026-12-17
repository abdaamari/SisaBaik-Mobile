import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import {
  BottomTabBarHeightCallbackContext,
  type BottomTabBarProps,
} from 'expo-router/js-tabs';
import { useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ColorValue,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AnimatedTabIcon, type TabIconName } from '@/components/tab-icons';
import { jakartaFont } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { hapticSelection } from '@/lib/haptics';

const CAPSULE_HEIGHT = 64;
const PILL_INSET_X = 3;
const PILL_INSET_Y = 5;

let tabBarHidden = false;
const tabBarHiddenListeners = new Set<() => void>();

export function setTabBarHidden(hidden: boolean) {
  if (tabBarHidden === hidden) return;
  tabBarHidden = hidden;
  tabBarHiddenListeners.forEach((listener) => listener());
}

function useTabBarHidden() {
  return useSyncExternalStore(
    (listener) => {
      tabBarHiddenListeners.add(listener);
      return () => {
        tabBarHiddenListeners.delete(listener);
      };
    },
    () => tabBarHidden,
    () => false
  );
}

export function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return visible;
}

type FloatingTabItemProps = {
  label: string;
  focused: boolean;
  activeColor: string;
  inactiveColor: string;
  badge?: number | string;
  badgeBg: string;
  badgeColor: string;
  accessibilityLabel?: string;
  testID?: string;
  renderIcon?: (props: { focused: boolean; color: string; size: number }) => React.ReactNode;
  onPress: () => void;
  onLongPress: () => void;
};

function FloatingTabItem({
  label,
  focused,
  activeColor,
  inactiveColor,
  badge,
  badgeBg,
  badgeColor,
  accessibilityLabel,
  testID,
  renderIcon,
  onPress,
  onLongPress,
}: FloatingTabItemProps) {
  const reducedMotion = useReducedMotion();
  const pressScale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.get() }],
  }));

  const handlePressIn = () => {
    if (reducedMotion) {
      pressScale.set(0.96);
    } else {
      pressScale.set(withTiming(0.89, { duration: 85 }));
    }
  };

  const handlePressOut = () => {
    if (reducedMotion) {
      pressScale.set(1);
    } else {
      pressScale.set(withSpring(1, { damping: 14, stiffness: 320, mass: 0.65 }));
    }
  };

  const color = focused ? activeColor : inactiveColor;
  const badgeText =
    typeof badge === 'number' ? (badge > 99 ? '99+' : String(badge)) : badge;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: focused }}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={styles.tabItem}
    >
      <Animated.View style={[styles.tabItemInner, animatedStyle]}>
        <View style={styles.iconSlot}>
          {renderIcon?.({ focused, color, size: 22 })}
          {badgeText ? (
            <View style={[styles.badge, { backgroundColor: badgeBg }]}>
              <Text style={[styles.badgeText, { color: badgeColor }]} numberOfLines={1}>
                {badgeText}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.82}
          style={[
            styles.label,
            {
              color,
              fontFamily: focused ? jakartaFont('bold') : jakartaFont('semibold'),
              opacity: focused ? 1 : 0.85,
            },
          ]}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export function FloatingGlassTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const reducedMotion = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const externallyHidden = useTabBarHidden();
  const onHeightChange = useContext(BottomTabBarHeightCallbackContext);

  const focusedRoute = state.routes[state.index];
  const focusedOptions = focusedRoute ? descriptors[focusedRoute.key]?.options : undefined;
  const hideBar = externallyHidden || Boolean(focusedOptions?.tabBarHideOnKeyboard && keyboardVisible);

  const visibleRoutes = useMemo(
    () =>
      state.routes.filter((route) => {
        const itemStyle = StyleSheet.flatten(descriptors[route.key]?.options?.tabBarItemStyle);
        return itemStyle?.display !== 'none';
      }),
    [state.routes, descriptors]
  );

  const activeVisibleIndex = useMemo(
    () => visibleRoutes.findIndex((route) => route.key === focusedRoute?.key),
    [visibleRoutes, focusedRoute?.key]
  );

  const [rowWidth, setRowWidth] = useState(0);
  const tabCount = Math.max(visibleRoutes.length, 1);
  const tabWidth = rowWidth / tabCount;

  const indicatorX = useSharedValue(0);
  const indicatorOpacity = useSharedValue(activeVisibleIndex >= 0 ? 1 : 0);
  const barVisibility = useSharedValue(hideBar ? 0 : 1);

  useEffect(() => {
    if (tabWidth <= 0) return;
    if (activeVisibleIndex < 0) {
      indicatorOpacity.set(reducedMotion ? 0 : withTiming(0, { duration: 150 }));
      return;
    }

    const targetX = activeVisibleIndex * tabWidth + PILL_INSET_X;
    if (reducedMotion || indicatorOpacity.get() === 0) {
      indicatorX.set(targetX);
      indicatorOpacity.set(1);
    } else {
      indicatorX.set(
        withSpring(targetX, {
          damping: 20,
          stiffness: 260,
          mass: 0.72,
        })
      );
      indicatorOpacity.set(withTiming(1, { duration: 150 }));
    }
  }, [activeVisibleIndex, tabWidth, reducedMotion, indicatorX, indicatorOpacity]);

  useEffect(() => {
    if (reducedMotion) {
      barVisibility.set(hideBar ? 0 : 1);
      return;
    }
    barVisibility.set(
      withTiming(hideBar ? 0 : 1, {
        duration: hideBar ? 170 : 220,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [hideBar, reducedMotion, barVisibility]);

  const indicatorAnimatedStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.get(),
    transform: [{ translateX: indicatorX.get() }],
  }));

  const wrapperAnimatedStyle = useAnimatedStyle(() => {
    const progress = barVisibility.get();
    return {
      opacity: progress,
      transform: [{ translateY: (1 - progress) * 96 }],
    };
  });

  const liquidGlass = useMemo(() => {
    if (Platform.OS !== 'ios') return false;
    try {
      return isLiquidGlassAvailable();
    } catch {
      return false;
    }
  }, []);

  const bottomOffset = Math.max(insets.bottom, 12);
  const pillWidth = Math.max(0, tabWidth - PILL_INSET_X * 2);

  const handleOuterLayout = (event: LayoutChangeEvent) => {
    onHeightChange?.(event.nativeEvent.layout.height);
  };

  const handleRowLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0 && Math.abs(width - rowWidth) > 0.5) {
      setRowWidth(width);
    }
  };

  const capsuleFallbackStyle = isDark
    ? {
        backgroundColor: Platform.OS === 'web' ? 'rgba(17, 31, 53, 0.78)' : 'rgba(20, 36, 61, 0.94)',
        borderColor: 'rgba(164, 200, 255, 0.22)',
      }
    : {
        backgroundColor: Platform.OS === 'web' ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.94)',
        borderColor: 'rgba(24, 93, 220, 0.14)',
      };

  const activePillStyle = isDark
    ? {
        backgroundColor: liquidGlass ? 'rgba(132, 184, 255, 0.22)' : 'rgba(132, 184, 255, 0.16)',
        borderColor: 'rgba(164, 200, 255, 0.24)',
      }
    : {
        backgroundColor: liquidGlass ? 'rgba(24, 93, 220, 0.13)' : theme.secondary,
        borderColor: 'rgba(24, 93, 220, 0.14)',
      };

  const specularRimColor = isDark
    ? 'rgba(220, 236, 255, 0.18)'
    : 'rgba(255, 255, 255, 0.85)';

  return (
    <Animated.View
      pointerEvents={hideBar ? 'none' : 'box-none'}
      onLayout={handleOuterLayout}
      style={[
        styles.outerWrapper,
        { paddingBottom: bottomOffset },
        wrapperAnimatedStyle,
      ]}
    >
      <View
        style={[
          styles.capsuleShadow,
          isDark ? styles.capsuleShadowDark : styles.capsuleShadowLight,
        ]}
      >
        <View
          style={[
            styles.capsule,
            !liquidGlass && capsuleFallbackStyle,
            Platform.OS === 'web' && !liquidGlass ? styles.webBlur : null,
            liquidGlass && {
              borderColor: isDark
                ? 'rgba(220, 236, 255, 0.22)'
                : 'rgba(255, 255, 255, 0.65)',
            },
          ]}
        >
          {liquidGlass ? (
            <GlassView
              glassEffectStyle="regular"
              isInteractive
              colorScheme={isDark ? 'dark' : 'light'}
              tintColor={isDark ? 'rgba(18, 34, 58, 0.32)' : 'rgba(255, 255, 255, 0.38)'}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          ) : null}

          <View
            pointerEvents="none"
            style={[styles.specularRim, { backgroundColor: specularRimColor }]}
          />

          <View
            role="tablist"
            onLayout={handleRowLayout}
            style={styles.tabRow}
          >
            {pillWidth > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.slidingPill,
                  activePillStyle,
                  { width: pillWidth },
                  indicatorAnimatedStyle,
                ]}
              />
            ) : null}

            {visibleRoutes.map((route) => {
              const descriptor = descriptors[route.key];
              const options = descriptor?.options ?? {};
              const focused = route.key === focusedRoute?.key;
              const label =
                typeof options.tabBarLabel === 'string'
                  ? options.tabBarLabel
                  : options.title ?? route.name;

              const onPress = () => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  hapticSelection();
                  navigateToTab(route.key);
                }
              };

              const onLongPress = () => {
                emitter.emit({
                  type: 'tabLongPress',
                  target: route.key,
                });
              };

              return (
                <FloatingTabItem
                  key={route.key}
                  label={label}
                  focused={focused}
                  activeColor={theme.primary}
                  inactiveColor={theme.textSecondary}
                  badge={options.tabBarBadge}
                  badgeBg={theme.destructive}
                  badgeColor={theme.primaryForeground}
                  accessibilityLabel={options.tabBarAccessibilityLabel}
                  testID={options.tabBarButtonTestID}
                  renderIcon={options.tabBarIcon}
                  onPress={onPress}
                  onLongPress={onLongPress}
                />
              );
            })}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

export function renderFloatingTabBar(props: BottomTabBarProps) {
  return <FloatingGlassTabBar {...props} />;
}

export function useTabOptions() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();

  return {
    animation: reducedMotion ? ('none' as const) : ('fade' as const),
    headerShown: false,
    tabBarHideOnKeyboard: true,
    tabBarActiveTintColor: theme.primary,
    tabBarInactiveTintColor: theme.textSecondary,
  };
}

export const tabIcon = (name: TabIconName, label: string) =>
  function TabIcon({ focused, color, size }: { focused: boolean; color: ColorValue; size: number }) {
    return (
      <AnimatedTabIcon
        name={name}
        label={label}
        focused={focused}
        color={typeof color === 'string' ? color : '#185DDC'}
        size={size}
        showPill={false}
      />
    );
  };

const styles = StyleSheet.create({
  outerWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  capsuleShadow: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 32,
  },
  capsuleShadowLight: {
    ...Platform.select({
      ios: {
        shadowColor: '#0E2447',
        shadowOpacity: 0.14,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
      },
      android: {
        elevation: 14,
      },
      default: {
        boxShadow: '0 10px 30px rgba(14, 36, 71, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.7)',
      },
    }),
  },
  capsuleShadowDark: {
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.42,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 10 },
      },
      android: {
        elevation: 16,
      },
      default: {
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(200, 224, 255, 0.16)',
      },
    }),
  },
  capsule: {
    height: CAPSULE_HEIGHT,
    borderRadius: 32,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  webBlur: {
    backdropFilter: 'blur(20px) saturate(180%)',
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: StyleSheet.hairlineWidth,
  },
  tabRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  slidingPill: {
    position: 'absolute',
    left: 0,
    top: PILL_INSET_Y,
    bottom: PILL_INSET_Y,
    borderRadius: 27,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tabItem: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: PILL_INSET_X + 3,
    overflow: 'hidden',
  },
  tabItemInner: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconSlot: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: -0.15,
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 10,
    lineHeight: 13,
  },
});
