import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { DonationGallery, MealArt, Steps } from '@/components/beranda';
import { Brand } from '@/components/brand';
import { jakartaFont } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { useLanguage } from '@/lib/i18n';

const LINK_KEYS = ['home', 'donations', 'how', 'impact'] as const;

export default function Landing() {
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { status, profile } = useAuth();
  const { pick } = useLanguage();
  const { width } = useWindowDimensions();
  const scroll = useRef<Animated.ScrollView>(null);
  const offsets = useSharedValue([0, Infinity, Infinity, Infinity]);
  const reducedMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  const onScroll = useAnimatedScrollHandler((event, context) => {
    const y = event.contentOffset.y;
    const sections = offsets.get();
    const end = y + event.layoutMeasurement.height >= event.contentSize.height - 2;
    const next = end || y + 80 >= sections[3] ? 3 : y + 80 >= sections[2] ? 2 : y + 80 >= sections[1] ? 1 : 0;
    if (context.active !== next) {
      context.active = next;
      scheduleOnRN(setActive, next);
    }
  });
  const measure = (index: number, y: number) => {
    offsets.set(values => values.map((value, i) => i === index ? y : value));
  };
  const [menu, setMenu] = useState(false);
  const wide = width >= 860;
  const pageWidth = Math.min(width - (wide ? 112 : 40), wide ? 1180 : 680);
  const titleSize = Math.min(wide ? pageWidth * 0.058 : pageWidth * 0.118, wide ? 70 : 54);
  const container = [styles.container, { width: pageWidth }];
  const heading = [styles.heading, { color: theme.text, fontSize: pageWidth < 565 ? 25 : 32 }];

  if (status === 'signedIn' && profile) return <Redirect href={ROLE_HOME[profile.role]} />;
  if (status === 'no-profile') return <Redirect href="/complete-profile" />;

  const jumpTo = (index: number) => {
    setMenu(false);
    const y = offsets.get()[index];
    if (Number.isFinite(y)) scroll.current?.scrollTo({ y, animated: !reducedMotion });
  };
  const links = [
    pick('Beranda', 'Home'),
    pick('Donasi', 'Donations'),
    pick('Cara Kerja', 'How It Works'),
    pick('Dampak', 'Impact'),
  ];
  const navigation = links.map((link, i) => (
    <Pressable
      key={LINK_KEYS[i]}
      accessibilityRole="link"
      accessibilityState={{ selected: active === i }}
      onPress={() => jumpTo(i)}
      style={styles.navLink}
    >
      {({ hovered }) => (
        <Text style={[styles.navText, { color: active === i || hovered ? theme.primary : theme.text },
          active === i && { fontFamily: jakartaFont('extrabold') }]}>
          {link}
        </Text>
      )}
    </Pressable>
  ));
  const register = (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/register')}
      style={({ pressed, hovered }) => [
        styles.cta, !wide && styles.compact, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : hovered ? 0.92 : 1 },
      ]}
    >
      <Text style={[styles.ctaLabel, { color: theme.primaryForeground }]}>
        {pick('Daftar Gratis', 'Sign Up Free')}
      </Text>
      {width >= 360 ? <Ionicons name="arrow-forward" size={20} color={theme.primaryForeground} /> : null}
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <View style={[container, styles.between, { minHeight: wide ? 84 : 70 }]}>
          <Pressable accessibilityRole="link" accessibilityLabel={pick('SisaBaik, beranda', 'SisaBaik, home')} onPress={() => jumpTo(0)}>
            <Brand />
          </Pressable>
          {wide ? <View style={styles.links}>{navigation}</View> : null}
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() => { setMenu(false); router.push('/login'); }}
              style={({ pressed, hovered }) => [
                styles.login, !wide && { paddingHorizontal: 15 }, { backgroundColor: theme.primary, opacity: pressed || hovered ? 0.84 : 1 },
              ]}
            >
              <Text style={[styles.loginLabel, { color: theme.primaryForeground }]}>
                {pick('Masuk', 'Sign In')}
              </Text>
              {wide ? <Ionicons name="arrow-forward" size={18} color={theme.primaryForeground} /> : null}
            </Pressable>
            {!wide ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={pick('Menu navigasi', 'Navigation menu')}
                accessibilityState={{ expanded: menu }}
                onPress={() => setMenu(!menu)}
                style={styles.menu}
              >
                <Ionicons name={menu ? 'close' : 'menu'} size={26} color={theme.text} />
              </Pressable>
            ) : null}
          </View>
        </View>
        {!wide && menu ? <View style={container}>{navigation}</View> : null}
      </View>
      <Animated.ScrollView
        ref={scroll}
        directionalLockEnabled
        scrollEventThrottle={16}
        onScroll={onScroll}
      >
        <View style={[container, styles.hero, wide && styles.heroWide]}>
          <View style={[styles.copy, wide && styles.copyWide]}>
            <View style={[styles.eyebrow, { backgroundColor: theme.secondary }]}>
              <Ionicons name="leaf" size={16} color={theme.primary} />
              <Text style={[styles.eyebrowLabel, { color: theme.secondaryForeground }]}>
                {pick('Platform Berbagi Makanan', 'Food Sharing Platform')}
              </Text>
            </View>
            <View>
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: theme.foreground, fontSize: titleSize, lineHeight: titleSize * 1.16, letterSpacing: -titleSize * 0.043 }]}
              >
                {pick('Jangan buang', "Don't waste")}{'\n'}
                {pick('yang ', "what's ")}
                <Text style={{ color: theme.primary }}>{pick('masih baik.', 'still good.')}</Text>
              </Text>
              <Svg width="65%" height={titleSize * 0.25} viewBox="0 0 280 16" preserveAspectRatio="none" style={styles.swoosh}>
                <Path fill="#FFBD40" d="M1 14C35 0 207 -6 277 10Q283 14 272 13C192 7 83 8 3 16Q-2 16 1 14Z" />
              </Svg>
            </View>
            <Text style={[styles.description, { color: theme.textSecondary }, wide && styles.descriptionWide]}>
              {pick(
                'SisaBaik menghubungkan penyedia makanan berlebih dengan mitra penyalur terverifikasi agar makanan layak konsumsi sampai ke tangan yang tepat.',
                'SisaBaik connects surplus food providers with verified distribution partners so edible food reaches the right hands.'
              )}
            </Text>
            <View style={[styles.actions, !wide && { width: '100%', maxWidth: 390, gap: 10 }]}>
              {register}
              <Pressable
                accessibilityRole="button"
                onPress={() => jumpTo(1)}
                style={({ pressed, hovered }) => [
                  styles.cta, styles.outline, !wide && styles.compact, { borderColor: theme.primary, backgroundColor: pressed || hovered ? theme.secondary : 'transparent' },
                ]}
              >
                {width >= 360 ? <Ionicons name="basket-outline" size={20} color={theme.primary} /> : null}
                <Text style={[styles.ctaLabel, { color: theme.primary }]}>
                  {pick('Lihat Donasi', 'Browse Donations')}
                </Text>
              </Pressable>
            </View>
          </View>
          <MealArt wide={wide} />
        </View>

        <View style={[styles.section, { backgroundColor: theme.card, paddingTop: wide ? 48 : 28 }]} onLayout={e => measure(1, e.nativeEvent.layout.y)}>
          <View style={container}>
            <DonationGallery width={pageWidth} />
          </View>
        </View>
        <View style={[container, styles.section]} onLayout={e => measure(2, e.nativeEvent.layout.y)}>
          <Text accessibilityRole="header" style={heading}>
            {pick('Cara kerja SisaBaik', 'How SisaBaik works')}
          </Text>
          <Steps wide={wide} />
        </View>
        <View style={{ backgroundColor: theme.card }} onLayout={e => measure(3, e.nativeEvent.layout.y)}>
          <View style={[container, styles.section]}>
            <Text accessibilityRole="header" style={heading}>
              {pick('Dua tujuan, satu piring.', 'Two goals, one plate.')}
            </Text>
            <View style={[styles.goals, wide && styles.horizontal]}>
              <View style={[styles.goal, wide && styles.equal, { backgroundColor: theme.secondary, borderColor: theme.border }]}>
                <View style={[styles.goalIconBox, { backgroundColor: theme.card }]}>
                  <Ionicons name="earth-outline" color={theme.primary} size={26} />
                </View>
                <Text style={[styles.goalTitle, { color: theme.secondaryForeground }]}>
                  {pick(
                    'SDG 12 · Konsumsi dan produksi yang bertanggung jawab',
                    'SDG 12 · Responsible consumption and production'
                  )}
                </Text>
                <Text style={[styles.description, { color: theme.secondaryForeground }]}>
                  {pick(
                    'Makanan layak konsumsi tidak berakhir di tempat sampah.',
                    'Edible food stays out of the landfill.'
                  )}
                </Text>
              </View>
              <View style={[styles.goal, wide && styles.equal, { backgroundColor: theme.accent, borderColor: theme.border }]}>
                <View style={[styles.goalIconBox, { backgroundColor: theme.card }]}>
                  <Ionicons name="restaurant-outline" color={theme.accentForeground} size={26} />
                </View>
                <Text style={[styles.goalTitle, { color: theme.accentForeground }]}>
                  {pick('SDG 2 · Tanpa kelaparan', 'SDG 2 · Zero hunger')}
                </Text>
                <Text style={[styles.description, { color: theme.accentForeground }]}>
                  {pick(
                    'Makanan sampai ke orang yang membutuhkannya.',
                    'Food reaches the people who need it.'
                  )}
                </Text>
              </View>
            </View>
          </View>
        </View>
        <View style={[container, styles.section]}>
          <View style={[styles.closingCard, { backgroundColor: isDark ? '#17325C' : theme.primary }]}>
            <Svg
              pointerEvents="none"
              width="100%"
              height="100%"
              viewBox="0 0 360 220"
              preserveAspectRatio="xMaxYMid slice"
              style={StyleSheet.absoluteFill}
            >
              <Circle cx={320} cy={30} r={96} fill="#FFFFFF" fillOpacity={0.09} />
              <Circle cx={38} cy={190} r={78} fill="#FFEBB7" fillOpacity={0.12} />
              <Path
                d="M-20 175 C 85 130, 195 210, 380 140 L 380 230 L -20 230 Z"
                fill="#0A2766"
                fillOpacity={0.22}
              />
            </Svg>
            <View style={styles.closingBadge}>
              <Ionicons name="sparkles" size={14} color="#FFEBB7" />
              <Text style={styles.closingBadgeText}>
                {pick('Gratis untuk penyedia & mitra', 'Free for providers & partners')}
              </Text>
            </View>
            <Text style={[heading, styles.closingTitle]}>
              {pick('Siap berbagi makanan?', 'Ready to share food?')}
            </Text>
            <Text style={styles.closingSubtitle}>
              {pick(
                'Bergabung sekarang dan bantu selamatkan makanan layak konsumsi di sekitar Anda.',
                'Join now and help rescue good food around you.'
              )}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/register')}
              style={({ pressed, hovered }) => [
                styles.closingCta,
                isDark && { backgroundColor: theme.primary },
                { opacity: pressed ? 0.85 : hovered ? 0.92 : 1 },
              ]}
            >
              <Text style={[styles.closingCtaLabel, isDark && { color: theme.primaryForeground }]}>
                {pick('Daftar Gratis', 'Sign Up Free')}
              </Text>
              <Ionicons
                name="arrow-forward"
                size={19}
                color={isDark ? theme.primaryForeground : '#1449B8'}
              />
            </Pressable>
            <Pressable
              accessibilityRole="link"
              style={({ pressed }) => [styles.closingLink, { opacity: pressed ? 0.75 : 1 }]}
              onPress={() => router.push('/login')}
            >
              <Text style={styles.closingLinkText}>
                {pick('Saya sudah punya akun', 'I already have an account')}
              </Text>
            </Pressable>
          </View>
        </View>
        <View style={[container, styles.footer, { borderTopColor: theme.border }]}>
          <Brand />
          <Text style={{ fontFamily: jakartaFont(), color: theme.textSecondary }}>© 2026 SisaBaik Indonesia</Text>
        </View>
      </Animated.ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { alignSelf: 'center' },
  header: { borderBottomWidth: StyleSheet.hairlineWidth },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  links: { flexDirection: 'row', gap: 36 },
  navLink: { minHeight: 44, justifyContent: 'center' },
  navText: { fontFamily: jakartaFont('semibold'), fontSize: 15 },
  login: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 32, paddingHorizontal: 23, minHeight: 44 },
  loginLabel: { fontFamily: jakartaFont('bold'), fontSize: 15 },
  menu: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', marginRight: -10 },
  hero: { alignItems: 'center', paddingTop: 34, paddingBottom: 8, gap: 10 },
  heroWide: { flexDirection: 'row', paddingVertical: 26, gap: 0 },
  copy: { width: '100%', alignItems: 'flex-start', gap: 20 },
  copyWide: { width: '51%', maxWidth: 610, gap: 25, paddingVertical: 30 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 24, paddingVertical: 8, paddingHorizontal: 14 },
  eyebrowLabel: { fontFamily: jakartaFont('bold'), fontSize: 13 },
  title: { fontFamily: jakartaFont('extrabold') },
  swoosh: { alignSelf: 'flex-end', marginTop: -1, marginRight: 4 },
  description: { fontFamily: jakartaFont(), fontSize: 16, lineHeight: 25, maxWidth: 505 },
  descriptionWide: { fontSize: 18, lineHeight: 29 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 54, paddingHorizontal: 24, borderRadius: 40 },
  outline: { borderWidth: 1.3, gap: 9 },
  compact: { flexGrow: 1, flexBasis: 130, minHeight: 50, gap: 7, paddingHorizontal: 8 },
  ctaLabel: { fontFamily: jakartaFont('bold'), fontSize: 16, flexShrink: 1, textAlign: 'center' },
  section: { paddingVertical: 48, gap: 28 },
  heading: { fontFamily: jakartaFont('extrabold'), letterSpacing: -1.1 },
  goals: { gap: 18 },
  horizontal: { flexDirection: 'row' },
  goal: { borderRadius: 24, borderWidth: 1, padding: 24, gap: 12 },
  goalIconBox: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  equal: { flex: 1 },
  goalTitle: { fontFamily: jakartaFont('bold'), fontSize: 19, lineHeight: 27, letterSpacing: -0.4 },
  closingCard: {
    borderRadius: 28,
    padding: 28,
    alignItems: 'center',
    gap: 14,
    overflow: 'hidden',
    boxShadow: '0 14px 32px rgba(24, 93, 220, 0.22)',
  },
  closingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  closingBadgeText: { color: '#FFFFFF', fontFamily: jakartaFont('bold'), fontSize: 12 },
  closingTitle: { color: '#FFFFFF', textAlign: 'center' },
  closingSubtitle: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontFamily: jakartaFont(),
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 420,
  },
  closingCta: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    minHeight: 52,
    paddingHorizontal: 28,
    borderRadius: 999,
  },
  closingCtaLabel: { color: '#1449B8', fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  closingLink: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 },
  closingLinkText: { color: 'rgba(255, 255, 255, 0.92)', fontFamily: jakartaFont('bold'), fontSize: 14.5 },
  footer: { borderTopWidth: 1, paddingVertical: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 },
});
