import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useReducedMotion } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';

import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useNow } from '@/hooks/use-now';
import { BrandMark } from './brand';
import { SpringPressable } from './spring-pressable';

const examples = [
  { name: 'Nasi goreng sayur', from: 'Resto Sari Rasa', amount: '40 porsi', image: require('../../assets/images/nasi.jpg'), minutes: 348 },
  { name: 'Croissant mentega', from: 'Toko Roti Pagi Hari', amount: '25 buah', image: require('../../assets/images/croissant.jpg'), minutes: 53 },
  { name: 'Aneka buah segar', from: 'Kebun Kita', amount: '12 kg', image: require('../../assets/images/buah.jpg'), minutes: 860 },
  { name: 'Tahu tumis sayuran', from: 'Katering Bu Wati', amount: '20 porsi', image: require('../../assets/images/tahu.jpg'), minutes: 135 },
  { name: 'Roti kayu manis', from: 'Dapur Sore', amount: '15 buah', image: require('../../assets/images/roti.jpg'), minutes: 420 },
];

export function MealArt({ wide }: { wide: boolean }) {
  const theme = useTheme();
  return (
    <View pointerEvents="none" style={[styles.art, wide && styles.artWide]}>
      <Svg width="100%" height="100%" viewBox="0 0 660 550" style={StyleSheet.absoluteFill}>
        <Path fill={theme.secondary} d="M114 207C155 69 333 -5 456 65S659 319 543 434C456 524 355 493 253 464S64 370 114 207Z" />
        <Path fill="none" stroke={theme.primary} strokeWidth={2.5} strokeDasharray="7 8" strokeLinecap="round"
          d="M14 296C55 299 91 255 68 241C41 225 42 287 101 275C129 269 128 240 146 218M493 62C595 78 655 206 585 300" />
        <Path fill="none" stroke={theme.primary} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" d="M122 219L146 214L148 239" />
        <Path stroke="#FFB72A" strokeWidth={8} strokeLinecap="round" fill="none" d="M127 92L159 119M166 66L183 103M103 136L143 145" />
        <Path fill="#FFB72A" d="M605 213Q608 190 625 189Q608 186 605 163Q601 186 585 189Q601 191 605 213Z" />
      </Svg>
      <Image source={require('../../assets/images/berbagi.webp')} contentFit="contain" style={StyleSheet.absoluteFill} accessibilityLabel="Semangkuk makanan dengan beragam sayuran segar" />
      <Image source={require('../../assets/images/stiker.png')} style={styles.stamp} accessibilityLabel="Selamatkan makanan" />
    </View>
  );
}

const Elapsed = createContext(0);

function GalleryClock({ children, onMinute }: { children: ReactNode; onMinute: (minute: number) => void }) {
  const [start] = useState(Date.now);
  const seconds = Math.floor((useNow(1000) - start) / 1000);
  const minute = Math.floor(seconds / 60);
  useEffect(() => onMinute(minute), [minute, onMinute]);
  return <Elapsed.Provider value={seconds}>{children}</Elapsed.Provider>;
}

function Countdown({ minutes }: { minutes: number }) {
  const theme = useTheme();
  const seconds = Math.max(0, minutes * 60 - useContext(Elapsed));
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
  const tone = seconds < 3600 ? theme.urgentInk : seconds < 43200 ? theme.soonInk : theme.freshInk;
  return (
    <>
      <Ionicons name="time-outline" size={17} color={tone} />
      <Text style={[styles.time, { color: tone }]}>{seconds ? clock : 'Waktu habis'}</Text>
    </>
  );
}

export function DonationGallery({ width }: { width: number }) {
  const theme = useTheme();
  const gallery = useRef<Animated.ScrollView>(null);
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [claimed, setClaimed] = useState<string[]>([]);
  const [minute, setMinute] = useState(0);
  const columns = width >= 870 ? 3 : width >= 565 ? 2 : 1;
  const gap = width >= 870 ? 24 : 14;
  const step = (width + gap) / columns;
  const last = examples.length - columns;

  const onScroll = useAnimatedScrollHandler((event, context) => {
    const next = Math.max(0, Math.min(last, Math.round(event.contentOffset.x / step)));
    if (context.index !== next) {
      context.index = next;
      scheduleOnRN(setIndex, next);
    }
  });

  return (
    <View style={styles.gallery}>
      <View style={styles.between}>
        <View style={styles.sectionTitle}>
          <Text accessibilityRole="header" style={[styles.heading, { color: theme.text, fontSize: width < 565 ? 23 : 32 }]}>
            Donasi Tersedia
          </Text>
          {width >= 565 ? (
            <View style={[styles.count, { backgroundColor: theme.secondary }]}>
              <Text style={[styles.bold, { color: theme.secondaryForeground }]}>
                {examples.filter(item => !claimed.includes(item.name) && item.minutes > minute).length}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.row}>
          {[-1, 1].map(direction => {
            const disabled = direction < 0 ? index === 0 : index >= last;
            return (
              <SpringPressable
                key={direction}
                accessibilityRole="button"
                accessibilityLabel={direction < 0 ? 'Donasi sebelumnya' : 'Donasi berikutnya'}
                disabled={disabled}
                scaleTo={0.9}
                onPress={() => gallery.current?.scrollTo({ x: (Math.min(index, last) + direction) * step, animated: !reducedMotion })}
                style={[
                  styles.arrow,
                  { borderColor: disabled ? theme.border : theme.primary, backgroundColor: theme.card, opacity: disabled ? 0.5 : 1 },
                ]}
              >
                <Ionicons name={direction < 0 ? 'arrow-back' : 'arrow-forward'} size={21} color={disabled ? theme.textSecondary : theme.primary} />
              </SpringPressable>
            );
          })}
        </View>
      </View>
      <GalleryClock onMinute={setMinute}>
      <Animated.ScrollView
        horizontal
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={step}
        disableIntervalMomentum
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ gap }}
        ref={gallery}
      >
        {examples.map(item => {
          const done = claimed.includes(item.name);
          const closed = done || item.minutes <= minute;
          return (
            <View key={item.name} style={[styles.card, { width: step - gap, borderColor: theme.border }]}>
              <Image source={item.image} style={styles.photo} accessibilityLabel={item.name} />
              <View style={[styles.timer, { backgroundColor: theme.card }]}>
                {done ? <>
                  <Ionicons name="checkmark-circle" size={17} color={theme.primary} />
                  <Text style={[styles.time, { color: theme.primary }]}>Diklaim</Text>
                </> : <Countdown minutes={item.minutes} />}
              </View>
              <View style={styles.details}>
                <Text style={[styles.subtitle, { color: theme.text }]}>{item.name}</Text>
                <View style={styles.row}>
                  <Ionicons name="storefront-outline" size={17} color={theme.textSecondary} />
                  <Text style={[styles.info, { color: theme.textSecondary }]}>{item.from}</Text>
                </View>
                <View style={[styles.between, styles.claimRow, { borderTopColor: theme.border }]}>
                  <View style={styles.row}>
                    <Ionicons name="restaurant-outline" size={17} color={theme.primary} />
                    <Text style={[styles.bold, { color: theme.text }]}>{item.amount}</Text>
                  </View>
                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityLabel={`${done ? 'Diklaim' : closed ? 'Ditutup' : 'Simulasikan klaim'} ${item.name}`}
                    disabled={closed}
                    scaleTo={0.94}
                    haptic="impact"
                    onPress={() => setClaimed(current => [...current, item.name])}
                    style={[styles.claim, { backgroundColor: closed ? theme.muted : theme.primary }]}
                  >
                    <Text style={[styles.bold, { color: closed ? theme.textSecondary : theme.primaryForeground }]}>
                      {done ? 'Diklaim' : closed ? 'Ditutup' : 'Coba klaim'}
                    </Text>
                  </SpringPressable>
                </View>
              </View>
            </View>
          );
        })}
      </Animated.ScrollView>
      </GalleryClock>
      <View style={styles.row}>
        <Ionicons name="information-circle-outline" size={18} color={theme.textSecondary} />
        <Text accessibilityLiveRegion="polite" style={[styles.info, { color: theme.textSecondary }]}>
          {claimed.length ? `${claimed.length} donasi contoh diklaim. ` : ''}Simulasi ini menggunakan data contoh. Klaim tidak membuat pesanan.
        </Text>
      </View>
    </View>
  );
}

const steps = [
  { icon: 'create-outline', title: 'Penyedia mencatat', body: 'Catat jenis makanan, jumlah porsi, dan batas waktu layak konsumsi.' },
  { icon: 'basket-outline', title: 'Mitra mengklaim', body: 'Mitra terverifikasi memilih donasi yang bisa dijemput tepat waktu.' },
  { icon: 'heart-outline', title: 'Makanan sampai', body: 'Mitra menjemput makanan dan mencatat penyalurannya sampai selesai.' },
] as const;

export function Steps({ wide }: { wide: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 30, flexDirection: wide ? 'row' : 'column' }}>
      {steps.map((step, index) => (
        <View key={step.title} style={[styles.step, wide && { flex: 1 }]}>
          {step.icon === 'basket-outline' ? (
            <BrandMark size={32} color={theme.primary} heartColor={theme.background} />
          ) : (
            <Ionicons name={step.icon} size={32} color={theme.primary} />
          )}
          <Text style={[styles.subtitle, { color: theme.text }]}>{index + 1}. {step.title}</Text>
          <Text style={[styles.body, { color: theme.textSecondary }]}>{step.body}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  art: { aspectRatio: 1.2, width: '110%', maxWidth: 500 },
  artWide: { width: '54%', marginLeft: '-3%', maxWidth: 660 },
  stamp: { position: 'absolute', width: '21%', aspectRatio: 1, right: '8%', bottom: '12%' },
  gallery: { gap: 24 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 14, flexShrink: 1 },
  heading: { fontFamily: jakartaFont('extrabold'), letterSpacing: -1.1 },
  count: { minWidth: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  card: { borderRadius: 22, overflow: 'hidden', borderWidth: 1 },
  photo: { width: '100%', aspectRatio: 1.87 },
  timer: { position: 'absolute', top: 15, left: 15, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22, paddingVertical: 8, paddingHorizontal: 12 },
  time: { fontFamily: jakartaFont('bold'), fontSize: 14, fontVariant: ['tabular-nums'] },
  details: { padding: 19, gap: 10, flexGrow: 1 },
  subtitle: { fontFamily: jakartaFont('extrabold'), letterSpacing: -0.55, fontSize: 20 },
  bold: { fontFamily: jakartaFont('bold'), fontSize: 15 },
  info: { fontFamily: jakartaFont(), fontSize: 14, lineHeight: 21, flexShrink: 1 },
  claimRow: { borderTopWidth: 1, paddingTop: 14, marginTop: 'auto' },
  claim: { minHeight: 44, paddingHorizontal: 18, borderRadius: 30, justifyContent: 'center' },
  step: { gap: 12 },
  body: { fontFamily: jakartaFont(), fontSize: 16, lineHeight: 25 },
});
