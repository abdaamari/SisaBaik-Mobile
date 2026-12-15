import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { DonationGallery, MealArt, Steps } from '@/components/beranda';
import { Brand } from '@/components/brand';
import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';

const links = ['Beranda', 'Donasi', 'Cara Kerja', 'Dampak'];

export default function Landing() {
  const theme = useTheme();
  const router = useRouter();
  const { status, profile } = useAuth();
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
  const navigation = links.map((link, i) => (
    <Pressable
      key={link}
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
      <Text style={[styles.ctaLabel, { color: theme.primaryForeground }]}>Daftar Gratis</Text>
      {width >= 360 ? <Ionicons name="arrow-forward" size={20} color={theme.primaryForeground} /> : null}
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <View style={[container, styles.between, { minHeight: wide ? 84 : 70 }]}>
          <Pressable accessibilityRole="link" accessibilityLabel="SisaBaik, beranda" onPress={() => jumpTo(0)}>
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
              <Text style={[styles.loginLabel, { color: theme.primaryForeground }]}>Masuk</Text>
              {wide ? <Ionicons name="arrow-forward" size={18} color={theme.primaryForeground} /> : null}
            </Pressable>
            {!wide ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Menu navigasi"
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
              <Text style={[styles.eyebrowLabel, { color: theme.secondaryForeground }]}>Platform Berbagi Makanan</Text>
            </View>
            <View>
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: theme.foreground, fontSize: titleSize, lineHeight: titleSize * 1.16, letterSpacing: -titleSize * 0.043 }]}
              >
                Jangan buang{'\n'}yang <Text style={{ color: theme.primary }}>masih baik.</Text>
              </Text>
              <Svg width="65%" height={titleSize * 0.25} viewBox="0 0 280 16" preserveAspectRatio="none" style={styles.swoosh}>
                <Path fill="#FFBD40" d="M1 14C35 0 207 -6 277 10Q283 14 272 13C192 7 83 8 3 16Q-2 16 1 14Z" />
              </Svg>
            </View>
            <Text style={[styles.description, { color: theme.textSecondary }, wide && styles.descriptionWide]}>
              SisaBaik menghubungkan penyedia makanan berlebih dengan mitra penyalur terverifikasi agar makanan layak konsumsi sampai ke tangan yang tepat.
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
                <Text style={[styles.ctaLabel, { color: theme.primary }]}>Lihat Donasi</Text>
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
          <Text accessibilityRole="header" style={heading}>Cara kerja SisaBaik</Text>
          <Steps wide={wide} />
        </View>
        <View style={{ backgroundColor: theme.card }} onLayout={e => measure(3, e.nativeEvent.layout.y)}>
          <View style={[container, styles.section]}>
            <Text accessibilityRole="header" style={heading}>Dua tujuan, satu piring.</Text>
            <View style={[styles.goals, wide && styles.horizontal]}>
              <View style={[styles.goal, wide && styles.equal, { backgroundColor: theme.secondary }]}>
                <Ionicons name="earth-outline" color={theme.secondaryForeground} size={36} />
                <Text style={[styles.goalTitle, { color: theme.secondaryForeground }]}>SDG 12 · Konsumsi dan produksi yang bertanggung jawab</Text>
                <Text style={[styles.description, { color: theme.secondaryForeground }]}>Makanan layak konsumsi tidak berakhir di tempat sampah.</Text>
              </View>
              <View style={[styles.goal, wide && styles.equal, { backgroundColor: theme.accent }]}>
                <Ionicons name="restaurant-outline" color={theme.accentForeground} size={36} />
                <Text style={[styles.goalTitle, { color: theme.accentForeground }]}>SDG 2 · Tanpa kelaparan</Text>
                <Text style={[styles.description, { color: theme.accentForeground }]}>Makanan sampai ke orang yang membutuhkannya.</Text>
              </View>
            </View>
          </View>
        </View>
        <View style={[container, styles.section, styles.closing]}>
          <Text style={[heading, { textAlign: 'center' }]}>Siap berbagi makanan?</Text>
          <View style={styles.row}>{register}</View>
          <Pressable accessibilityRole="link" style={styles.navLink} onPress={() => router.push('/login')}>
            <Text style={[styles.navText, { color: theme.primary }]}>Saya sudah punya akun</Text>
          </Pressable>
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
  goal: { borderRadius: 24, padding: 26, gap: 14 },
  equal: { flex: 1 },
  goalTitle: { fontFamily: jakartaFont('bold'), fontSize: 20, lineHeight: 28, letterSpacing: -0.5 },
  closing: { alignItems: 'center', gap: 18 },
  footer: { borderTopWidth: 1, paddingVertical: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 },
});
