import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { AppBackground } from '@/components/app-background';
import { Brand } from '@/components/brand';
import { Coin3D } from '@/components/coin-3d';
import { JellySticker } from '@/components/jelly-sticker';
import { fontFamily, jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { hapticImpact, hapticSelection } from '@/lib/haptics';
import { themeLabel, useLanguage, type Language } from '@/lib/i18n';
import { markOnboardingSeen } from '@/lib/onboarding';
import { useThemePreference, type ThemePreference } from '@/lib/theme-preference';

type Slide = {
  id: 'save' | 'pickup' | 'impact' | 'sdg' | 'preferences';
  badge: string;
  badgeIcon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
};

const LANGUAGE_OPTIONS: { value: Language; code: string; label: string; sub: string }[] = [
  { value: 'id', code: 'ID', label: 'Indonesia', sub: 'Bahasa Indonesia' },
  { value: 'en', code: 'EN', label: 'English', sub: 'English (US)' },
];

const THEME_OPTIONS: { value: ThemePreference; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'system', icon: 'phone-portrait-outline' },
  { value: 'light', icon: 'sunny-outline' },
  { value: 'dark', icon: 'moon-outline' },
];

const SPRING_SNAPPY = { damping: 16, stiffness: 360, mass: 0.7 };
const SPRING_PILL = { damping: 20, stiffness: 280, mass: 0.8 };

function SpringButton({
  onPress,
  style,
  containerStyle,
  scaleTo = 0.96,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityState,
  children,
}: {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  scaleTo?: number;
  accessibilityRole?: 'button' | 'radio' | 'link';
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean; checked?: boolean };
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: opacity.get(),
  }));

  const handlePressIn = () => {
    if (reducedMotion) {
      opacity.set(0.85);
      return;
    }
    scale.set(withSpring(scaleTo, SPRING_SNAPPY));
    opacity.set(withTiming(0.92, { duration: 90 }));
  };

  const handlePressOut = () => {
    if (reducedMotion) {
      opacity.set(1);
      return;
    }
    scale.set(withSpring(1, SPRING_SNAPPY));
    opacity.set(withTiming(1, { duration: 140 }));
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      style={containerStyle}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

function LanguageOptionCard({
  opt,
  active,
  onSelect,
}: {
  opt: (typeof LANGUAGE_OPTIONS)[number];
  active: boolean;
  onSelect: () => void;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const checkScale = useSharedValue(active ? 1 : 0.65);

  useEffect(() => {
    if (reducedMotion) {
      checkScale.set(1);
      return;
    }
    checkScale.set(withSpring(active ? 1 : 0.72, { damping: 14, stiffness: 320 }));
  }, [active, reducedMotion, checkScale]);

  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.get() }],
  }));

  return (
    <SpringButton
      onPress={onSelect}
      scaleTo={0.95}
      containerStyle={{ flex: 1 }}
      accessibilityRole="radio"
      accessibilityState={{ selected: active, checked: active }}
      style={[
        styles.langOption,
        {
          backgroundColor: active ? theme.secondary : theme.muted,
          borderColor: active ? theme.primary : theme.border,
        },
      ]}
    >
      <View style={styles.langTop}>
        <View
          style={[
            styles.langCodeBadge,
            { backgroundColor: active ? theme.primary : theme.card },
          ]}
        >
          <Text
            style={[
              styles.langCodeText,
              { color: active ? theme.primaryForeground : theme.text },
            ]}
          >
            {opt.code}
          </Text>
        </View>
        <Animated.View style={checkStyle}>
          {active ? (
            <Ionicons name="checkmark-circle" size={18} color={theme.primary} />
          ) : (
            <View style={[styles.radioRing, { borderColor: theme.border }]} />
          )}
        </Animated.View>
      </View>
      <Text style={[styles.langTitle, { color: theme.text }]}>{opt.label}</Text>
      <Text numberOfLines={1} style={[styles.langSub, { color: theme.textSecondary }]}>
        {opt.sub}
      </Text>
    </SpringButton>
  );
}

function AnimatedDot({
  active,
  onPress,
  label,
}: {
  active: boolean;
  onPress: () => void;
  label: string;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const dotWidth = useSharedValue(active ? 26 : 8);

  useEffect(() => {
    const target = active ? 26 : 8;
    dotWidth.set(reducedMotion ? target : withSpring(target, SPRING_PILL));
  }, [active, reducedMotion, dotWidth]);

  const dotStyle = useAnimatedStyle(() => ({
    width: dotWidth.get(),
  }));

  return (
    <SpringButton
      onPress={onPress}
      scaleTo={0.85}
      accessibilityLabel={label}
      style={styles.dotHit}
    >
      <Animated.View
        style={[
          styles.dot,
          { backgroundColor: active ? theme.primary : theme.border },
          dotStyle,
        ]}
      />
    </SpringButton>
  );
}

function PrimaryCtaButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const arrowX = useSharedValue(0);

  const btnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: arrowX.get() }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        if (reducedMotion) return;
        scale.set(withSpring(0.965, SPRING_SNAPPY));
        arrowX.set(withSpring(4, SPRING_SNAPPY));
      }}
      onPressOut={() => {
        if (reducedMotion) return;
        scale.set(withSpring(1, SPRING_SNAPPY));
        arrowX.set(withSpring(0, SPRING_SNAPPY));
      }}
      accessibilityRole="button"
      style={styles.primaryBtnWrap}
    >
      <Animated.View style={[styles.primaryBtn, { backgroundColor: theme.primary }, btnStyle]}>
        <Text style={[styles.primaryBtnText, { color: theme.primaryForeground }]}>
          {label}
        </Text>
        <Animated.View style={arrowStyle}>
          <Ionicons name="arrow-forward" size={19} color={theme.primaryForeground} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

function PreferencesCard() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { lang, setLang, pick } = useLanguage();
  const { preference, setPreference } = useThemePreference();
  const [trackWidth, setTrackWidth] = useState(0);

  const activeThemeIdx = Math.max(
    0,
    THEME_OPTIONS.findIndex((opt) => opt.value === preference)
  );
  const slotWidth = trackWidth > 8 ? (trackWidth - 8) / THEME_OPTIONS.length : 0;
  const pillX = useSharedValue(0);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const target = activeThemeIdx * slotWidth;
    pillX.set(reducedMotion ? target : withSpring(target, SPRING_PILL));
  }, [activeThemeIdx, slotWidth, reducedMotion, pillX]);

  const slidingPillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.get() }],
  }));

  return (
    <View style={[styles.prefCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      {/* Language Picker */}
      <View style={styles.prefSection}>
        <View style={styles.prefHeader}>
          <View style={[styles.prefHeaderIcon, { backgroundColor: theme.secondary }]}>
            <Ionicons name="language-outline" size={16} color={theme.primary} />
          </View>
          <Text style={[styles.prefLabel, { color: theme.text }]}>
            {pick('Bahasa Aplikasi', 'App Language')}
          </Text>
        </View>

        <View style={styles.langRow}>
          {LANGUAGE_OPTIONS.map((opt) => (
            <LanguageOptionCard
              key={opt.value}
              opt={opt}
              active={lang === opt.value}
              onSelect={() => {
                if (lang === opt.value) return;
                hapticSelection();
                setLang(opt.value);
              }}
            />
          ))}
        </View>
      </View>

      <View style={[styles.prefDivider, { backgroundColor: theme.border }]} />

      {/* Theme Picker with Smooth Sliding Pill */}
      <View style={styles.prefSection}>
        <View style={styles.prefHeader}>
          <View style={[styles.prefHeaderIcon, { backgroundColor: theme.secondary }]}>
            <Ionicons name="contrast-outline" size={16} color={theme.primary} />
          </View>
          <Text style={[styles.prefLabel, { color: theme.text }]}>
            {pick('Mode Tampilan', 'Appearance')}
          </Text>
        </View>

        <View
          onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
          style={[styles.themeTrack, { backgroundColor: theme.muted, borderColor: theme.border }]}
        >
          {slotWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.themeSlidingPill,
                { width: slotWidth, backgroundColor: theme.primary },
                slidingPillStyle,
              ]}
            />
          ) : null}

          {THEME_OPTIONS.map((opt) => {
            const active = preference === opt.value;
            return (
              <SpringButton
                key={opt.value}
                onPress={() => {
                  if (active) return;
                  hapticSelection();
                  setPreference(opt.value);
                }}
                scaleTo={0.94}
                containerStyle={{ flex: 1 }}
                accessibilityRole="radio"
                accessibilityState={{ selected: active, checked: active }}
                style={styles.themeOption}
              >
                <Ionicons
                  name={opt.icon}
                  size={16}
                  color={active ? theme.primaryForeground : theme.textSecondary}
                />
                <Text
                  style={[
                    styles.themeOptionText,
                    { color: active ? theme.primaryForeground : theme.textSecondary },
                  ]}
                >
                  {themeLabel(opt.value, lang)}
                </Text>
              </SpringButton>
            );
          })}
        </View>
      </View>

      <Text style={[styles.prefHint, { color: theme.textSecondary }]}>
        {pick(
          'Bisa diubah kapan saja di halaman Profil.',
          'You can change this anytime in Profile.'
        )}
      </Text>
    </View>
  );
}

function SlideArtwork({ id }: { id: Slide['id'] }) {
  const theme = useTheme();
  const { pick } = useLanguage();

  if (id === 'preferences') {
    return <PreferencesCard />;
  }

  if (id === 'save') {
    return (
      <View style={styles.artStage}>
        <Svg width={270} height={240} viewBox="0 0 270 240" style={StyleSheet.absoluteFill}>
          <Circle cx={135} cy={122} r={98} fill={theme.secondary} />
          <Circle cx={216} cy={52} r={24} fill={theme.accent} />
          <Path
            d="M36 164 C 52 198, 92 214, 134 214"
            stroke={theme.primary}
            strokeWidth={2.5}
            strokeDasharray="6 6"
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
        <Image
          source={require('../../assets/images/berbagi.webp')}
          contentFit="contain"
          style={styles.heroFoodImage}
          accessibilityLabel={pick('Semangkuk makanan segar SisaBaik', 'A bowl of fresh SisaBaik food')}
        />
        <JellySticker
          containerStyle={styles.heroSticker}
          style={{ width: 72, height: 72 }}
          accessibilityLabel={pick('Stiker Selamatkan Makanan', 'Rescue Food sticker')}
        />
      </View>
    );
  }

  if (id === 'pickup') {
    return (
      <View style={styles.artStage}>
        <Svg width={270} height={240} viewBox="0 0 270 240" style={StyleSheet.absoluteFill}>
          <Circle cx={135} cy={122} r={96} fill={theme.secondary} />
          <Circle cx={56} cy={58} r={20} fill={theme.freshSoft} />
        </Svg>

        <View style={[styles.mockCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.mockTop}>
            <View style={[styles.mockIcon, { backgroundColor: theme.freshSoft }]}>
              <Ionicons name="location" size={20} color={theme.freshInk} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.mockTitle, { color: theme.text }]}>
                {pick('Nasi Goreng Sayur', 'Vegetable Fried Rice')}
              </Text>
              <Text style={[styles.mockSub, { color: theme.textSecondary }]}>
                {pick('25 porsi · 1,2 km dari Anda', '25 portions · 1.2 km away')}
              </Text>
            </View>
            <View style={[styles.mockBadge, { backgroundColor: theme.freshSoft }]}>
              <Text style={[styles.mockBadgeText, { color: theme.freshInk }]}>
                {pick('Tersedia', 'Available')}
              </Text>
            </View>
          </View>

          <View style={[styles.mockDivider, { backgroundColor: theme.border }]} />

          <View style={styles.mockSteps}>
            {[
              { label: pick('Diklaim', 'Claimed'), done: true },
              { label: pick('Dijemput', 'Picked up'), done: true },
              { label: pick('Selesai', 'Done'), done: false },
            ].map((step) => (
              <View key={step.label} style={styles.mockStepItem}>
                <View
                  style={[
                    styles.mockDot,
                    { backgroundColor: step.done ? theme.primary : theme.muted },
                  ]}
                >
                  {step.done ? (
                    <Ionicons name="checkmark" size={11} color={theme.primaryForeground} />
                  ) : null}
                </View>
                <Text style={[styles.mockStepText, { color: step.done ? theme.text : theme.textSecondary }]}>
                  {step.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.floatingChatChip, { backgroundColor: theme.primary }]}>
          <Ionicons name="chatbubble-ellipses" size={15} color={theme.primaryForeground} />
          <Text style={[styles.floatingChatText, { color: theme.primaryForeground }]}>
            {pick('Chat langsung dengan penyedia', 'Chat directly with provider')}
          </Text>
        </View>
      </View>
    );
  }

  if (id === 'sdg') {
    const sdgItems = [
      {
        num: '2',
        color: '#DDA63A',
        icon: 'restaurant' as const,
        title: pick('Tanpa Kelaparan', 'Zero Hunger'),
        desc: pick('Salurkan makanan layak ke yang membutuhkan', 'Deliver good food to people in need'),
      },
      {
        num: '12',
        color: '#BF8B2E',
        icon: 'sync' as const,
        title: pick('Konsumsi Bertanggung Jawab', 'Responsible Consumption'),
        desc: pick('Target 12.3: kurangi limbah pangan', 'Target 12.3: halve food waste'),
      },
      {
        num: '13',
        color: '#3F7E44',
        icon: 'earth' as const,
        title: pick('Penanganan Perubahan Iklim', 'Climate Action'),
        desc: pick('Cegah emisi metana dari sampah makanan', 'Prevent methane from wasted food'),
      },
    ];

    return (
      <View style={styles.artStage}>
        <Svg width={270} height={240} viewBox="0 0 270 240" style={StyleSheet.absoluteFill}>
          <Circle cx={135} cy={122} r={98} fill={theme.freshSoft} />
          <Circle cx={48} cy={56} r={18} fill={theme.accent} />
          <Circle cx={224} cy={190} r={22} fill={theme.secondary} />
        </Svg>

        <View style={[styles.mockCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.sdgList}>
            {sdgItems.map((item) => (
              <View key={item.num} style={[styles.sdgRow, { backgroundColor: theme.muted }]}>
                <View style={[styles.sdgBadgeBox, { backgroundColor: item.color }]}>
                  <Text style={styles.sdgBadgeNum}>{item.num}</Text>
                  <Ionicons name={item.icon} size={11} color="#FFFFFF" />
                </View>
                <View style={styles.sdgCopy}>
                  <Text style={[styles.sdgTitle, { color: theme.text }]} numberOfLines={1}>
                    SDG {item.num} · {item.title}
                  </Text>
                  <Text style={[styles.sdgDesc, { color: theme.textSecondary }]} numberOfLines={1}>
                    {item.desc}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.artStage}>
      <Svg width={270} height={240} viewBox="0 0 270 240" style={StyleSheet.absoluteFill}>
        <Circle cx={135} cy={122} r={96} fill={theme.accent} />
        <Circle cx={216} cy={182} r={24} fill={theme.freshSoft} />
      </Svg>

      <View style={[styles.mockCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.impactGrid}>
          <View style={[styles.impactTile, { backgroundColor: theme.freshSoft }]}>
            <Ionicons name="leaf" size={22} color={theme.freshInk} />
            <Text style={[styles.impactNum, { color: theme.freshInk }]}>120+</Text>
            <Text style={[styles.impactCap, { color: theme.freshInk }]}>
              {pick('Porsi selamat', 'Meals saved')}
            </Text>
          </View>
          <View style={[styles.impactTile, { backgroundColor: theme.secondary }]}>
            <Ionicons name="earth" size={22} color={theme.primary} />
            <Text style={[styles.impactNum, { color: theme.primary }]}>132 kg</Text>
            <Text style={[styles.impactCap, { color: theme.secondaryForeground }]}>
              {pick('CO₂ dicegah', 'CO₂ prevented')}
            </Text>
          </View>
        </View>

        <View style={[styles.pointsStrip, { backgroundColor: theme.primary }]}>
          <Coin3D size={20} interactive />
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.84}
            style={[styles.pointsStripText, { color: theme.primaryForeground }]}
          >
            {pick('+10 poin tiap donasi tersalurkan', '+10 pts per delivered donation')}
          </Text>
        </View>
      </View>
    </View>
  );
}

export default function Onboarding() {
  const theme = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { status, profile } = useAuth();
  const { lang, pick } = useLanguage();
  const { preference } = useThemePreference();
  const listRef = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);

  const slides = useMemo<Slide[]>(
    () => [
      {
        id: 'save',
        badge: pick('Berbagi Makanan', 'Share Surplus Food'),
        badgeIcon: 'leaf',
        title: pick('Jangan buang yang masih baik.', 'Don’t waste good food.'),
        body: pick(
          'Hubungkan surplus makanan layak konsumsi dari restoran, katering, dan toko roti ke penerima yang membutuhkan.',
          'Connect quality surplus food from restaurants, caterers, and bakeries to communities who need it.'
        ),
      },
      {
        id: 'pickup',
        badge: pick('Penjemputan Cepat', 'Fast Pickup'),
        badgeIcon: 'navigate',
        title: pick('Terhubung dengan mitra terverifikasi.', 'Connect with verified partners.'),
        body: pick(
          'Pantau sisa waktu kelayakan, lihat titik lokasi di peta, dan koordinasi langsung lewat chat realtime.',
          'Track freshness windows, view pickup locations on the map, and coordinate live via realtime chat.'
        ),
      },
      {
        id: 'impact',
        badge: pick('Poin & Dampak Nyata', 'Points & Real Impact'),
        badgeIcon: 'sparkles',
        title: pick('Raih poin, kurangi limbah pangan.', 'Earn points, cut food waste.'),
        body: pick(
          'Setiap donasi yang tersalurkan memberi poin kebaikan yang bisa ditukar hadiah sekaligus mencegah emisi CO₂ dari sampah makanan.',
          'Every delivered donation earns points redeemable for rewards while preventing CO₂ emissions from food waste.'
        ),
      },
      {
        id: 'sdg',
        badge: pick('Dukung SDG PBB', 'UN SDGs Alignment'),
        badgeIcon: 'globe-outline',
        title: pick('Beraksi untuk SDG 2, 12 & 13.', 'Acting on SDG 2, 12 & 13.'),
        body: pick(
          'SisaBaik berkontribusi langsung pada Tujuan Pembangunan Berkelanjutan PBB: mengakhiri kelaparan, menekan limbah pangan, dan menjaga iklim bumi.',
          'SisaBaik directly supports UN Sustainable Development Goals: ending hunger, cutting food waste, and protecting our climate.'
        ),
      },
      {
        id: 'preferences',
        badge: pick('Personalisasi', 'Personalize'),
        badgeIcon: 'options',
        title: pick('Sesuaikan bahasa & tampilanmu.', 'Set your language & theme.'),
        body: pick(
          'Pilih bahasa dan mode tema yang paling nyaman sebelum mulai menjelajahi SisaBaik.',
          'Pick your preferred language and appearance mode before getting started with SisaBaik.'
        ),
      },
    ],
    [pick]
  );

  if (status === 'signedIn' && profile) return <Redirect href={ROLE_HOME[profile.role]} />;
  if (status === 'no-profile') return <Redirect href="/complete-profile" />;

  const isLast = index === slides.length - 1;

  const handleScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1));
    if (next !== index && next >= 0 && next < slides.length) {
      hapticSelection();
      setIndex(next);
    }
  };

  const finishTo = async (destination: '/login' | '/register') => {
    hapticImpact();
    await markOnboardingSeen();
    router.replace(destination);
  };

  const goToSlide = (target: number) => {
    if (target === index || target < 0 || target >= slides.length) return;
    hapticSelection();
    setIndex(target);
    listRef.current?.scrollToIndex({ index: target, animated: true });
  };

  const goNext = () => {
    if (isLast) {
      void finishTo('/register');
      return;
    }
    goToSlide(index + 1);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <AppBackground />
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Brand />
        {!isLast ? (
          <SpringButton
            onPress={() => void finishTo('/login')}
            scaleTo={0.92}
            style={[styles.skipBtn, { backgroundColor: theme.muted }]}
          >
            <Text style={[styles.skipText, { color: theme.textSecondary }]}>
              {pick('Lewati', 'Skip')}
            </Text>
          </SpringButton>
        ) : null}
      </View>

      {/* Swipeable Slides */}
      <FlatList
        ref={listRef}
        data={slides}
        extraData={`${lang}-${preference}`}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        onMomentumScrollEnd={handleScrollEnd}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => (
          <ScrollView
            style={{ width }}
            contentContainerStyle={styles.slide}
            showsVerticalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
          >
            <SlideArtwork id={item.id} />

            <View style={styles.copyBlock}>
              <View style={[styles.eyebrow, { backgroundColor: theme.secondary }]}>
                <Ionicons name={item.badgeIcon} size={14} color={theme.primary} />
                <Text style={[styles.eyebrowText, { color: theme.secondaryForeground }]}>
                  {item.badge}
                </Text>
              </View>
              <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
                {item.title}
              </Text>
              <Text style={[styles.body, { color: theme.textSecondary }]}>
                {item.body}
              </Text>
            </View>
          </ScrollView>
        )}
      />

      {/* Footer Controls */}
      <View style={styles.footer}>
        <View
          style={styles.dots}
          accessibilityLabel={pick(
            `Halaman ${index + 1} dari ${slides.length}`,
            `Page ${index + 1} of ${slides.length}`
          )}
        >
          {slides.map((s, i) => (
            <AnimatedDot
              key={s.id}
              active={i === index}
              onPress={() => goToSlide(i)}
              label={pick(`Ke halaman ${i + 1}`, `Go to page ${i + 1}`)}
            />
          ))}
        </View>

        <PrimaryCtaButton
          label={isLast ? pick('Mulai Sekarang', 'Get Started') : pick('Lanjut', 'Next')}
          onPress={goNext}
        />

        <SpringButton
          onPress={() => void finishTo('/login')}
          scaleTo={0.95}
          accessibilityRole="link"
          style={styles.loginLink}
        >
          <Text style={[styles.loginLinkText, { color: theme.textSecondary }]}>
            {pick('Sudah punya akun? ', 'Already have an account? ')}
            <Text style={{ color: theme.primary, fontFamily: jakartaFont('bold') }}>
              {pick('Masuk', 'Sign In')}
            </Text>
          </Text>
        </SpringButton>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
    minHeight: 54,
  },
  skipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  skipText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
  },

  slide: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    gap: 24,
  },

  prefCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 14,
    boxShadow: '0 10px 26px rgba(18, 52, 114, 0.08)',
  },
  prefSection: { gap: 10 },
  prefHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  prefHeaderIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefLabel: { fontFamily: jakartaFont('extrabold'), fontSize: 14.5 },
  prefDivider: { height: StyleSheet.hairlineWidth },
  langRow: { flexDirection: 'row', gap: 10 },
  langOption: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 12,
    gap: 4,
  },
  langTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  langCodeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  langCodeText: { fontFamily: jakartaFont('extrabold'), fontSize: 11.5 },
  radioRing: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5 },
  langTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 14.5 },
  langSub: { fontFamily, fontSize: 11.5 },

  themeTrack: {
    position: 'relative',
    flexDirection: 'row',
    padding: 4,
    borderRadius: 15,
    borderWidth: 1,
  },
  themeSlidingPill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 11,
    boxShadow: '0 3px 10px rgba(24, 93, 220, 0.24)',
  },
  themeOption: {
    minHeight: 40,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  themeOptionText: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },
  prefHint: { fontFamily, fontSize: 12, textAlign: 'center' },

  artStage: {
    width: 270,
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  heroFoodImage: {
    width: 220,
    height: 210,
  },
  heroSticker: {
    position: 'absolute',
    right: 6,
    bottom: 10,
    width: 72,
    height: 72,
  },

  mockCard: {
    width: 256,
    borderRadius: 22,
    borderWidth: 1,
    padding: 15,
    gap: 12,
    boxShadow: '0 10px 26px rgba(18, 52, 114, 0.1)',
  },
  mockTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mockIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  mockTitle: { fontFamily: jakartaFont('bold'), fontSize: 14 },
  mockSub: { fontFamily, fontSize: 11.5 },
  mockBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  mockBadgeText: { fontFamily: jakartaFont('bold'), fontSize: 10.5 },
  mockDivider: { height: StyleSheet.hairlineWidth },
  mockSteps: { flexDirection: 'row', justifyContent: 'space-between' },
  mockStepItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  mockDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  mockStepText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  floatingChatChip: {
    position: 'absolute',
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  floatingChatText: { fontFamily: jakartaFont('bold'), fontSize: 12 },

  impactGrid: { flexDirection: 'row', gap: 10 },
  impactTile: { flex: 1, borderRadius: 16, padding: 12, gap: 4, alignItems: 'center' },
  impactNum: { fontFamily: jakartaFont('extrabold'), fontSize: 20, letterSpacing: -0.5, textAlign: 'center' },
  impactCap: { fontFamily: jakartaFont('semibold'), fontSize: 11.5, textAlign: 'center' },
  pointsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  pointsStripText: {
    flexShrink: 1,
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
    textAlign: 'center',
  },

  copyBlock: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 10,
  },
  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  eyebrowText: { fontFamily: jakartaFont('bold'), fontSize: 12.5 },
  title: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 26,
    lineHeight: 33,
    letterSpacing: -0.8,
    textAlign: 'center',
  },
  body: {
    fontFamily,
    fontSize: 14.5,
    lineHeight: 22,
    textAlign: 'center',
  },

  footer: {
    paddingHorizontal: 24,
    paddingBottom: 16,
    paddingTop: 8,
    gap: 14,
    alignItems: 'center',
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 4,
  },
  dotHit: {
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  primaryBtnWrap: {
    width: '100%',
    maxWidth: 380,
  },
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 54,
    borderRadius: 18,
    paddingHorizontal: 24,
  },
  primaryBtnText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 16,
  },
  loginLink: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  loginLinkText: {
    fontFamily,
    fontSize: 14.5,
  },
  sdgList: {
    gap: 8,
  },
  sdgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 14,
  },
  sdgBadgeBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  sdgBadgeNum: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 12,
    lineHeight: 13,
  },
  sdgCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  sdgTitle: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12.5,
  },
  sdgDesc: {
    fontFamily,
    fontSize: 11,
  },
});
