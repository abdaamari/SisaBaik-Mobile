import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { hapticSelection } from '@/lib/haptics';
import { useLanguage } from '@/lib/i18n';
import { useNotifications } from '@/lib/notifications';

export function NotificationBell() {
  const theme = useTheme();
  const router = useRouter();
  const { profile } = useAuth();
  const { unreadCount } = useNotifications();
  const { pick } = useLanguage();
  const reducedMotion = useReducedMotion();

  const pressScale = useSharedValue(1);
  const wiggle = useSharedValue(0);
  const prevCount = useRef(unreadCount);

  useEffect(() => {
    if (unreadCount > prevCount.current && !reducedMotion) {
      wiggle.set(
        withSequence(
          withTiming(-16, { duration: 75, easing: Easing.out(Easing.quad) }),
          withTiming(15, { duration: 90, easing: Easing.inOut(Easing.quad) }),
          withTiming(-10, { duration: 85, easing: Easing.inOut(Easing.quad) }),
          withTiming(6, { duration: 75, easing: Easing.inOut(Easing.quad) }),
          withSpring(0, { damping: 12, stiffness: 280 })
        )
      );
    }
    prevCount.current = unreadCount;
  }, [unreadCount, reducedMotion, wiggle]);

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.get() }],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${wiggle.get()}deg` }],
  }));

  if (!profile) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={pick(`Notifikasi, ${unreadCount} belum dibaca`, `Notifications, ${unreadCount} unread`)}
      onPress={() => {
        hapticSelection();
        router.push('/notifications');
      }}
      onPressIn={() => pressScale.set(reducedMotion ? 0.96 : withTiming(0.9, { duration: 80 }))}
      onPressOut={() => pressScale.set(reducedMotion ? 1 : withSpring(1, { damping: 14, stiffness: 300 }))}
    >
      <Animated.View
        style={[
          styles.bell,
          { borderColor: theme.border, backgroundColor: theme.card },
          containerStyle,
        ]}
      >
        <Animated.View style={iconStyle}>
          <Ionicons
            name={unreadCount > 0 ? 'notifications' : 'notifications-outline'}
            size={21}
            color={theme.primary}
          />
        </Animated.View>
        {unreadCount > 0 ? (
          <Text
            style={[
              styles.count,
              { backgroundColor: theme.destructive, color: theme.primaryForeground },
            ]}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  count: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    paddingHorizontal: 4,
    textAlign: 'center',
    fontSize: 11,
    lineHeight: 18,
    borderRadius: 9,
    overflow: 'hidden',
    fontFamily: jakartaFont('bold'),
  },
});
