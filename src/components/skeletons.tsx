import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Spacing, Theme } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLanguage } from '@/lib/i18n';
import { useTheme } from '@/hooks/use-theme';

import { Card } from './screen';

export function useSkeletonPulse() {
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
          withTiming(0.42, { duration: 750, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.96, { duration: 750, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        false
      )
    );
  }, [reducedMotion, shimmer]);

  return useAnimatedStyle(() => ({
    opacity: shimmer.get(),
  }));
}

/**
 * Matches the compact Ringkasan stats grid in Beranda (2x2 or 3-col).
 */
export function StatsGridSkeleton({ count = 4 }: { count?: 3 | 4 }) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const pulseStyle = useSkeletonPulse();
  const items = count === 3 ? [0, 1, 2] : [0, 1, 2, 3];

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={pick('Memuat ringkasan', 'Loading summary')}
      style={[
        styles.statsGridCard,
        { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      {items.map((idx) => (
        <Animated.View
          key={idx}
          style={[
            count === 4 ? styles.statCellTwo : styles.statCellThree,
            pulseStyle,
          ]}
        >
          <View style={[styles.statCellInner, { backgroundColor: theme.muted }]}>
            <View style={[styles.statMiniIcon, { backgroundColor: theme.border }]} />
            <View style={[styles.bar, { backgroundColor: theme.border, width: 34, height: 18 }]} />
            <View style={[styles.bar, { backgroundColor: theme.border, width: '68%', height: 10 }]} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/**
 * Matches the Podium Arena + Spotlight Detail + My Rank + Ranking Rows in Leaderboard.
 */
export function LeaderboardSkeleton() {
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const { pick } = useLanguage();
  const pulseStyle = useSkeletonPulse();
  const arenaBg = isDark ? '#1A1133' : '#25144D';
  const arenaTint = 'rgba(255, 255, 255, 0.14)';
  const arenaSoft = 'rgba(255, 255, 255, 0.09)';

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={pick('Memuat papan peringkat', 'Loading leaderboard')}
      style={styles.group}
    >
      {/* Podium Arena */}
      <View style={[styles.podiumArena, { backgroundColor: arenaBg }]}>
        <Animated.View style={[styles.podiumArenaInner, pulseStyle]}>
          <View style={styles.rowBetween}>
            <View style={[styles.pill, { backgroundColor: arenaTint, width: 128, height: 26 }]} />
            <View style={[styles.pill, { backgroundColor: arenaSoft, width: 84, height: 26 }]} />
          </View>

          {/* 3-Step Podium Columns (#2 | #1 | #3) */}
          <View style={styles.podiumStage}>
            <View style={styles.podiumCol}>
              <View style={[styles.circle, { width: 44, height: 44, backgroundColor: arenaTint }]} />
              <View style={[styles.bar, { width: 58, height: 10, backgroundColor: arenaTint }]} />
              <View style={[styles.pedestal, { height: 74, backgroundColor: arenaSoft }]} />
            </View>
            <View style={styles.podiumCol}>
              <View style={[styles.circle, { width: 56, height: 56, backgroundColor: arenaTint }]} />
              <View style={[styles.bar, { width: 68, height: 11, backgroundColor: arenaTint }]} />
              <View style={[styles.pedestal, { height: 102, backgroundColor: arenaTint }]} />
            </View>
            <View style={styles.podiumCol}>
              <View style={[styles.circle, { width: 44, height: 44, backgroundColor: arenaTint }]} />
              <View style={[styles.bar, { width: 54, height: 10, backgroundColor: arenaTint }]} />
              <View style={[styles.pedestal, { height: 58, backgroundColor: arenaSoft }]} />
            </View>
          </View>

          {/* Spotlight Detail Card inside Arena */}
          <View style={[styles.spotlightCard, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(251,249,255,0.92)' }]}>
            <View style={styles.rowBetween}>
              <View style={styles.rowGap10}>
                <View style={[styles.circle, { width: 34, height: 34, backgroundColor: isDark ? arenaTint : theme.muted }]} />
                <View style={styles.gap6}>
                  <View style={[styles.bar, { width: 110, height: 13, backgroundColor: isDark ? arenaTint : theme.border }]} />
                  <View style={[styles.bar, { width: 72, height: 10, backgroundColor: isDark ? arenaSoft : theme.muted }]} />
                </View>
              </View>
              <View style={[styles.pill, { width: 74, height: 28, backgroundColor: isDark ? arenaTint : theme.muted }]} />
            </View>
            <View style={styles.spotlightMetrics}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.spotlightMetricBox, { backgroundColor: isDark ? arenaSoft : theme.muted }]} />
              ))}
            </View>
          </View>
        </Animated.View>
      </View>

      {/* My Rank Card */}
      <Card>
        <Animated.View style={[styles.rowBetween, pulseStyle]}>
          <View style={styles.rowGap12}>
            <View style={[styles.circle, { width: 42, height: 42, backgroundColor: theme.muted }]} />
            <View style={styles.gap6}>
              <View style={[styles.bar, { width: 96, height: 11, backgroundColor: theme.muted }]} />
              <View style={[styles.bar, { width: 140, height: 15, backgroundColor: theme.border }]} />
            </View>
          </View>
          <View style={[styles.pill, { width: 64, height: 26, backgroundColor: theme.muted }]} />
        </Animated.View>
      </Card>

      {/* Leaderboard List Rows */}
      {[0, 1, 2].map((i) => (
        <Card key={i}>
          <Animated.View style={[styles.rowBetween, pulseStyle]}>
            <View style={styles.rowGap12}>
              <View style={[styles.circle, { width: 28, height: 28, backgroundColor: theme.muted }]} />
              <View style={[styles.circle, { width: 38, height: 38, backgroundColor: theme.muted }]} />
              <View style={styles.gap6}>
                <View style={[styles.bar, { width: 120, height: 14, backgroundColor: theme.border }]} />
                <View style={[styles.bar, { width: 80, height: 10, backgroundColor: theme.muted }]} />
              </View>
            </View>
            <View style={[styles.pill, { width: 58, height: 22, backgroundColor: theme.muted }]} />
          </Animated.View>
        </Card>
      ))}
    </View>
  );
}

/**
 * Matches Donation Detail screen (Provider & Partner): Hero photo banner + Meta/Stepper card + Info/Map card.
 */
export function DonationDetailSkeleton() {
  const theme = useTheme();
  const { pick } = useLanguage();
  const pulseStyle = useSkeletonPulse();

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={pick('Memuat detail donasi', 'Loading donation details')}
      style={styles.group}
    >
      {/* Hero Photo Banner */}
      <Animated.View
        style={[
          styles.detailHeroPhoto,
          { backgroundColor: theme.muted, borderColor: theme.border },
          pulseStyle,
        ]}
      />

      {/* Status + Title + Stepper Card */}
      <Card>
        <Animated.View style={[styles.gap12, pulseStyle]}>
          <View style={styles.rowBetween}>
            <View style={[styles.pill, { width: 88, height: 24, backgroundColor: theme.muted }]} />
            <View style={[styles.pill, { width: 76, height: 24, backgroundColor: theme.muted }]} />
          </View>
          <View style={[styles.bar, { width: '74%', height: 20, backgroundColor: theme.border }]} />
          <View style={[styles.bar, { width: '52%', height: 12, backgroundColor: theme.muted }]} />
          <View style={[styles.stepperPlaceholder, { backgroundColor: theme.muted }]} />
        </Animated.View>
      </Card>

      {/* Info & Location Card */}
      <Card>
        <Animated.View style={[styles.gap12, pulseStyle]}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.rowGap12}>
              <View style={[styles.circle, { width: 34, height: 34, backgroundColor: theme.muted }]} />
              <View style={[styles.flex1, styles.gap6]}>
                <View style={[styles.bar, { width: '36%', height: 10, backgroundColor: theme.muted }]} />
                <View style={[styles.bar, { width: '82%', height: 13, backgroundColor: theme.border }]} />
              </View>
            </View>
          ))}
          <View style={[styles.mapPlaceholder, { backgroundColor: theme.muted }]} />
        </Animated.View>
      </Card>

      {/* Primary CTA Button */}
      <Animated.View style={[styles.ctaPlaceholder, { backgroundColor: theme.muted }, pulseStyle]} />
    </View>
  );
}

/**
 * Matches Provider Rewards screen: Blue Wallet HeroCard + Segmented Tab Switcher + Reward Catalog Cards.
 */
export function RewardsSkeleton() {
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const { pick } = useLanguage();
  const pulseStyle = useSkeletonPulse();
  const heroBg = isDark ? '#1746AB' : theme.primary;
  const heroTint = 'rgba(255, 255, 255, 0.22)';
  const heroSoft = 'rgba(255, 255, 255, 0.12)';

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={pick('Memuat hadiah', 'Loading rewards')}
      style={styles.group}
    >
      {/* Points Wallet Hero Card */}
      <View style={[styles.walletHero, { backgroundColor: heroBg }]}>
        <Animated.View style={[styles.gap12, pulseStyle]}>
          <View style={[styles.pill, { width: 146, height: 22, backgroundColor: heroSoft }]} />
          <View style={styles.rowGap12}>
            <View style={[styles.circle, { width: 38, height: 38, backgroundColor: heroTint }]} />
            <View style={[styles.bar, { width: 112, height: 30, backgroundColor: heroTint }]} />
          </View>
          <View style={[styles.bar, { width: '72%', height: 11, backgroundColor: heroSoft }]} />
          <View style={styles.walletStatsRow}>
            <View style={[styles.walletGlassBox, { backgroundColor: heroSoft }]} />
            <View style={[styles.walletGlassBox, { backgroundColor: heroSoft }]} />
          </View>
        </Animated.View>
      </View>

      {/* Segmented Tab Bar */}
      <Animated.View
        style={[
          styles.segmentPlaceholder,
          { backgroundColor: theme.muted, borderColor: theme.border },
          pulseStyle,
        ]}
      >
        <View style={[styles.segmentActive, { backgroundColor: theme.card }]} />
        <View style={styles.segmentIdle} />
        <View style={styles.segmentIdle} />
      </Animated.View>

      {/* Reward Catalog Cards */}
      {[0, 1].map((i) => (
        <Card key={i}>
          <Animated.View style={[styles.gap12, pulseStyle]}>
            <View style={styles.rowGap12}>
              <View style={[styles.rewardThumb, { backgroundColor: theme.muted }]} />
              <View style={[styles.flex1, styles.gap8]}>
                <View style={[styles.bar, { width: '70%', height: 15, backgroundColor: theme.border }]} />
                <View style={[styles.bar, { width: '92%', height: 11, backgroundColor: theme.muted }]} />
                <View style={[styles.pill, { width: 78, height: 22, backgroundColor: theme.muted }]} />
              </View>
            </View>
            <View style={[styles.ctaSmallPlaceholder, { backgroundColor: theme.muted }]} />
          </Animated.View>
        </Card>
      ))}
    </View>
  );
}

/**
 * Matches Partner Available Donations cards: full-width top photo banner + title/provider/footer.
 */
export function MediaCardSkeleton({ count = 2, isMap = false }: { count?: number; isMap?: boolean }) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const pulseStyle = useSkeletonPulse();

  if (isMap) {
    return (
      <Animated.View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={pick('Memuat peta donasi', 'Loading donations map')}
        style={[
          styles.fullMapPlaceholder,
          { backgroundColor: theme.muted, borderColor: theme.border },
          pulseStyle,
        ]}
      />
    );
  }

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={pick('Memuat daftar donasi', 'Loading donations')}
      style={styles.group}
    >
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} style={styles.mediaCard}>
          <Animated.View style={pulseStyle}>
            <View style={[styles.mediaBanner, { backgroundColor: theme.muted }]} />
            <View style={styles.mediaBody}>
              <View style={styles.rowBetween}>
                <View style={[styles.bar, { width: '64%', height: 16, backgroundColor: theme.border }]} />
                <View style={[styles.circle, { width: 18, height: 18, backgroundColor: theme.muted }]} />
              </View>
              <View style={[styles.bar, { width: '84%', height: 12, backgroundColor: theme.muted }]} />
              <View style={[styles.mediaFooter, { borderTopColor: theme.border }]}>
                <View style={[styles.pill, { width: 96, height: 24, backgroundColor: theme.muted }]} />
                <View style={[styles.pill, { width: 88, height: 34, backgroundColor: theme.border }]} />
              </View>
            </View>
          </Animated.View>
        </Card>
      ))}
    </View>
  );
}

/**
 * Matches Partner Orders cards: food thumb + status header + connected 3-step stepper + action row.
 */
export function OrderListSkeleton({ count = 2 }: { count?: number }) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const pulseStyle = useSkeletonPulse();

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={pick('Memuat pesanan', 'Loading orders')}
      style={styles.group}
    >
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i}>
          <Animated.View style={[styles.gap12, pulseStyle]}>
            <View style={styles.rowGap12}>
              <View style={[styles.orderThumb, { backgroundColor: theme.muted }]} />
              <View style={[styles.flex1, styles.gap8]}>
                <View style={styles.rowBetween}>
                  <View style={[styles.bar, { width: '58%', height: 15, backgroundColor: theme.border }]} />
                  <View style={[styles.pill, { width: 70, height: 22, backgroundColor: theme.muted }]} />
                </View>
                <View style={[styles.bar, { width: '48%', height: 12, backgroundColor: theme.muted }]} />
                <View style={[styles.bar, { width: '78%', height: 11, backgroundColor: theme.muted }]} />
              </View>
            </View>
            <View style={[styles.stepperPlaceholder, { backgroundColor: theme.muted }]} />
            <View style={styles.rowGap10}>
              <View style={[styles.ctaSmallPlaceholder, styles.flex1, { backgroundColor: theme.border }]} />
              <View style={[styles.ctaSmallPlaceholder, { width: 84, backgroundColor: theme.muted }]} />
            </View>
          </Animated.View>
        </Card>
      ))}
    </View>
  );
}

/**
 * Matches Notifications list: compact 40x40 icon box + title + 2-line body + timestamp.
 */
export function NotificationListSkeleton({ count = 4 }: { count?: number }) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const pulseStyle = useSkeletonPulse();

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={pick('Memuat notifikasi', 'Loading notifications')}
      style={styles.group}
    >
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} style={styles.notifCard}>
          <Animated.View style={[styles.rowTopGap12, pulseStyle]}>
            <View style={[styles.notifIcon, { backgroundColor: theme.muted }]} />
            <View style={[styles.flex1, styles.gap6]}>
              <View style={styles.rowBetween}>
                <View style={[styles.bar, { width: '62%', height: 14, backgroundColor: theme.border }]} />
                <View style={[styles.bar, { width: 42, height: 10, backgroundColor: theme.muted }]} />
              </View>
              <View style={[styles.bar, { width: '94%', height: 11, backgroundColor: theme.muted }]} />
              <View style={[styles.bar, { width: '56%', height: 11, backgroundColor: theme.muted }]} />
            </View>
          </Animated.View>
        </Card>
      ))}
    </View>
  );
}

/**
 * Matches Chat Inbox thread rows: circular avatar + name/time + last message preview.
 */
export function ChatInboxSkeleton({ count = 5 }: { count?: number }) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const pulseStyle = useSkeletonPulse();

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={pick('Memuat percakapan', 'Loading conversations')}
      style={styles.chatInboxWrap}
    >
      {Array.from({ length: count }).map((_, i) => (
        <Animated.View
          key={i}
          style={[
            styles.chatThreadRow,
            { backgroundColor: theme.card, borderColor: theme.border },
            pulseStyle,
          ]}
        >
          <View style={[styles.circle, { width: 46, height: 46, backgroundColor: theme.muted }]} />
          <View style={[styles.flex1, styles.gap8]}>
            <View style={styles.rowBetween}>
              <View style={[styles.bar, { width: '54%', height: 14, backgroundColor: theme.border }]} />
              <View style={[styles.bar, { width: 38, height: 10, backgroundColor: theme.muted }]} />
            </View>
            <View style={[styles.bar, { width: '80%', height: 11, backgroundColor: theme.muted }]} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/**
 * Matches Chat Room message bubbles (alternating incoming & outgoing).
 */
export function ChatMessagesSkeleton() {
  const theme = useTheme();
  const { pick } = useLanguage();
  const pulseStyle = useSkeletonPulse();

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={pick('Memuat pesan', 'Loading messages')}
      style={[styles.chatMsgWrap, pulseStyle]}
    >
      <View style={[styles.bubbleLeft, { width: '68%', height: 48, backgroundColor: theme.muted }]} />
      <View style={[styles.bubbleRight, { width: '54%', height: 42, backgroundColor: theme.secondary }]} />
      <View style={[styles.bubbleLeft, { width: '76%', height: 64, backgroundColor: theme.muted }]} />
      <View style={[styles.bubbleRight, { width: '62%', height: 46, backgroundColor: theme.secondary }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.three },
  flex1: { flex: 1 },
  gap6: { gap: 6 },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowGap10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowGap12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTopGap12: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  bar: { borderRadius: 6 },
  pill: { borderRadius: 999 },
  circle: { borderRadius: 999 },

  // Stats grid (Beranda)
  statsGridCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 10,
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    gap: 8,
  },
  statCellTwo: { width: '48.5%' },
  statCellThree: { width: '31.5%' },
  statCellInner: {
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 7,
  },
  statMiniIcon: { width: 30, height: 30, borderRadius: 10 },

  // Leaderboard
  podiumArena: {
    borderRadius: 24,
    padding: 16,
    overflow: 'hidden',
  },
  podiumArenaInner: { gap: 16 },
  podiumStage: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 12,
  },
  podiumCol: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  pedestal: {
    width: '100%',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  spotlightCard: {
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  spotlightMetrics: {
    flexDirection: 'row',
    gap: 8,
  },
  spotlightMetricBox: {
    flex: 1,
    height: 44,
    borderRadius: 12,
  },

  // Donation detail
  detailHeroPhoto: {
    height: 210,
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
  },
  stepperPlaceholder: {
    height: 54,
    borderRadius: 14,
  },
  mapPlaceholder: {
    height: 150,
    borderRadius: 14,
  },
  ctaPlaceholder: {
    height: 50,
    borderRadius: 16,
  },
  ctaSmallPlaceholder: {
    height: 40,
    borderRadius: 12,
  },

  // Rewards
  walletHero: {
    borderRadius: 22,
    padding: 16,
  },
  walletStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  walletGlassBox: {
    flex: 1,
    height: 52,
    borderRadius: 16,
  },
  segmentPlaceholder: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
    height: 44,
  },
  segmentActive: { flex: 1, borderRadius: 10 },
  segmentIdle: { flex: 1, borderRadius: 10 },
  rewardThumb: { width: 64, height: 64, borderRadius: 16 },

  // Media donation card (Partner)
  mediaCard: { padding: 0, overflow: 'hidden' },
  mediaBanner: { width: '100%', height: 152 },
  mediaBody: { padding: 14, gap: 10 },
  mediaFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  fullMapPlaceholder: {
    height: 340,
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
  },

  // Order card (Partner)
  orderThumb: { width: 60, height: 60, borderRadius: 14 },

  // Notifications
  notifCard: { padding: 14 },
  notifIcon: { width: 40, height: 40, borderRadius: 12 },

  // Chat inbox & messages
  chatInboxWrap: { padding: 16, gap: 10 },
  chatThreadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 18,
    borderWidth: 1,
  },
  chatMsgWrap: {
    padding: 16,
    gap: 12,
  },
  bubbleLeft: {
    alignSelf: 'flex-start',
    borderRadius: 18,
    borderBottomLeftRadius: 6,
  },
  bubbleRight: {
    alignSelf: 'flex-end',
    borderRadius: 18,
    borderBottomRightRadius: 6,
  },
});
