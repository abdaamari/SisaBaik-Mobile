import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { useContext, useEffect, type ComponentProps, type ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, type FlatListProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fontFamily, jakartaFont, MaxContentWidth, Spacing, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLanguage } from '@/lib/i18n';
import { AppBackground } from './app-background';
import { NotificationBell } from './notification-bell';
import { SpringPressable } from './spring-pressable';

export function Screen<T extends { id: string }>({
  title,
  children,
  refreshControl,
  back,
  list,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  refreshControl?: ComponentProps<typeof ScrollView>['refreshControl'];
  back?: boolean;
  list?: Pick<FlatListProps<T>, 'data' | 'renderItem' | 'ListFooterComponent'>;
}) {
  const theme = useTheme();
  const router = useRouter();
  const { pick } = useLanguage();
  const tabBarHeight = useContext(BottomTabBarHeightContext) ?? 0;
  const contentStyle = tabBarHeight > 0
    ? [styles.content, { paddingBottom: 36 + tabBarHeight }]
    : styles.content;

  const header = (
    <View style={styles.group}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          {back ? (
            <SpringPressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              scaleTo={0.9}
              haptic
              accessibilityLabel={pick('Kembali', 'Back')}
              style={[styles.back, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Ionicons name="arrow-back" size={20} color={theme.text} />
            </SpringPressable>
          ) : null}
          <Text accessibilityRole="header" numberOfLines={2} style={[styles.title, { color: theme.text }]}>
            {title}
          </Text>
          {!back ? <NotificationBell /> : null}
        </View>
      </View>
      {children}
    </View>
  );
  const scrollProps = {
    refreshControl,
    directionalLockEnabled: true,
    keyboardShouldPersistTaps: 'handled' as const,
    keyboardDismissMode: 'on-drag' as const,
  };
  return (
    <SafeAreaView
      edges={tabBarHeight > 0 ? ['top', 'left', 'right'] : undefined}
      style={[styles.safe, { backgroundColor: theme.background }]}
    >
      <AppBackground />
      <KeyboardAvoidingView
        style={styles.safe}
        behavior={Platform.OS === 'android' ? 'padding' : undefined}
      >
        {list ? (
          <FlatList
            {...scrollProps}
            {...list}
            contentContainerStyle={contentStyle}
            ListHeaderComponent={header}
            ListHeaderComponentStyle={styles.separator}
            ListFooterComponentStyle={styles.footer}
            ItemSeparatorComponent={Separator}
            initialNumToRender={4}
            maxToRenderPerBatch={4}
            windowSize={5}
          />
        ) : (
          <ScrollView {...scrollProps} contentContainerStyle={contentStyle}>{header}</ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

export function ListSkeleton() {
  const theme = useTheme();
  const { pick } = useLanguage();
  const reducedMotion = useReducedMotion();
  const shimmer = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      shimmer.set(0.75);
      return;
    }
    shimmer.set(
      withRepeat(
        withSequence(
          withTiming(0.45, { duration: 750, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.95, { duration: 750, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        false
      )
    );
  }, [reducedMotion, shimmer]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: shimmer.get(),
  }));

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={pick('Memuat data', 'Loading data')} style={styles.group}>
      {[0, 1, 2].map(index => (
        <Card key={index}>
          <Animated.View style={[styles.skeletonRow, pulseStyle]}>
            <View style={[styles.skeletonThumb, { backgroundColor: theme.muted }]} />
            <View style={styles.skeletonLines}>
              <View style={[styles.placeholder, { backgroundColor: theme.border, width: '68%', height: 15 }]} />
              <View style={[styles.placeholder, { backgroundColor: theme.muted, width: '92%' }]} />
              <View style={styles.skeletonPills}>
                <View style={[styles.skeletonPill, { backgroundColor: theme.muted, width: 64 }]} />
                <View style={[styles.skeletonPill, { backgroundColor: theme.muted, width: 52 }]} />
              </View>
            </View>
          </Animated.View>
        </Card>
      ))}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.card, borderColor: theme.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[styles.value, { color: theme.text }]}>{value}</Text>
    </View>
  );
}

export const cardStyles = StyleSheet.create({
  name: { fontFamily: jakartaFont('bold'), fontSize: 18, lineHeight: 24 },
  meta: { fontFamily, fontSize: 14, lineHeight: 20 },
  badge: { fontFamily: jakartaFont('bold'), borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, fontSize: 12, overflow: 'hidden' },
});

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 36,
  },
  group: { gap: Spacing.three },
  placeholder: { height: 11, borderRadius: 6 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  skeletonThumb: { width: 58, height: 58, borderRadius: 14 },
  skeletonLines: { flex: 1, gap: 8 },
  skeletonPills: { flexDirection: 'row', gap: 6, marginTop: 2 },
  skeletonPill: { height: 18, borderRadius: 999 },
  separator: { marginBottom: Spacing.three },
  footer: { marginTop: Spacing.three },
  header: {
    gap: 5,
    marginBottom: 2,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: jakartaFont('extrabold'),
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.8,
  },
  card: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    boxShadow: '0 4px 14px rgba(18, 52, 114, 0.04)',
  },
  row: {
    gap: Spacing.one,
  },
  label: {
    fontFamily,
    fontSize: 13,
  },
  value: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 16,
  },
});
