import Ionicons from '@expo/vector-icons/Ionicons';
import { useId, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { fontFamily, jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hapticImpact, hapticSelection, hapticSuccess } from '@/lib/haptics';
import { useLanguage } from '@/lib/i18n';
import { SpringPressable } from './spring-pressable';

export type ImpactShareData = {
  organizationName: string;
  role: 'provider' | 'partner' | 'admin';
  portions: number;
  completedCount?: number;
  rank?: number | null;
};

type PosterStyle = 'blue' | 'gala';

const MARK_BOWL_PATH =
  'M2 21Q2 19 4 19H40Q42 19 42 21C41 30 35 37 26 38H18C9 37 3 30 2 21ZM20 16C11 17 6 12 5 4Q19 3 20 16ZM23 16Q24 1 40 1Q40 16 23 16Z';
const MARK_HEART_PATH =
  'M22 34C20 32 14 29 15 25C16 22 20 22 22 25C24 22 28 22 29 25C30 29 24 32 22 34Z';

function formatCo2(portions: number) {
  const kg = portions * 1.1;
  return kg >= 100 ? `${Math.round(kg)} kg` : `${kg.toFixed(1)} kg`;
}

function truncateText(text: string, maxLen: number) {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function ImpactShareSheet({
  visible,
  data,
  onClose,
}: {
  visible: boolean;
  data: ImpactShareData | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { pick } = useLanguage();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const svgRef = useRef<Svg | null>(null);
  const [posterStyle, setPosterStyle] = useState<PosterStyle>('blue');
  const [sharingImage, setSharingImage] = useState(false);

  if (!data) return null;

  const co2Label = formatCo2(data.portions);
  const roleText =
    data.role === 'provider'
      ? pick('Penyedia Makanan', 'Food Provider')
      : data.role === 'partner'
        ? pick('Mitra Penyalur', 'Distribution Partner')
        : pick('Komunitas SisaBaik', 'SisaBaik Community');
  const completedLabel =
    data.role === 'partner'
      ? pick('Pesanan selesai', 'Orders completed')
      : pick('Donasi tersalurkan', 'Donations delivered');
  const orgTitle = truncateText(data.organizationName || 'SisaBaik', 26);

  const shareMessage = [
    `🌱 ${pick('Dampak Kebaikan di SisaBaik', 'Food Rescue Impact on SisaBaik')}`,
    data.rank
      ? `🏆 ${pick(`Peringkat #${data.rank} Pahlawan Pangan`, `Ranked #${data.rank} Food Hero`)}`
      : null,
    `• ${orgTitle} (${roleText})`,
    `• ${data.portions} ${pick('porsi makanan diselamatkan', 'food portions rescued')}`,
    `• ${co2Label} ${pick('emisi CO₂ dicegah', 'CO₂ emissions prevented')}`,
    typeof data.completedCount === 'number'
      ? `• ${data.completedCount} ${completedLabel.toLowerCase()}`
      : null,
    '',
    pick('Jangan buang yang masih baik. — SisaBaik', "Don't waste what's still good. — SisaBaik"),
  ]
    .filter(Boolean)
    .join('\n');

  const handleShareText = async () => {
    hapticSelection();
    try {
      await Share.share({ message: shareMessage });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleShareImage = async () => {
    if (sharingImage) return;
    hapticImpact();

    if (Platform.OS === 'web') {
      await handleShareText();
      return;
    }

    setSharingImage(true);
    try {
      const svgNode = svgRef.current as (Svg & { toDataURL?: (cb: (b64: string) => void) => void }) | null;
      if (!svgNode?.toDataURL) {
        await handleShareText();
        return;
      }

      // Lazy-load native Expo modules so older dev-client builds without
      // ExpoSharing / ExpoFileSystem compiled in never crash on launch.
      let fsMod: typeof import('expo-file-system') | null = null;
      try {
        fsMod = await import('expo-file-system');
      } catch {
        fsMod = null;
      }

      if (!fsMod?.File || !fsMod?.Paths) {
        await handleShareText();
        return;
      }

      const base64 = await new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('timeout')), 4000);
        svgNode.toDataURL?.((encoded: string) => {
          clearTimeout(timeout);
          resolve(encoded);
        });
      });

      const file = new fsMod.File(fsMod.Paths.cache, `sisabaik-dampak-${Date.now()}.png`);
      file.write(base64, { encoding: 'base64' });

      let sharingMod: typeof import('expo-sharing') | null = null;
      try {
        sharingMod = await import('expo-sharing');
      } catch {
        sharingMod = null;
      }

      if (sharingMod && (await sharingMod.isAvailableAsync())) {
        hapticSuccess();
        await sharingMod.shareAsync(file.uri, {
          mimeType: 'image/png',
          UTI: 'public.png',
          dialogTitle: pick('Bagikan Kartu Dampak SisaBaik', 'Share SisaBaik Impact Card'),
        });
        return;
      }

      // Native iOS fallback when ExpoSharing isn't in the current dev-client binary
      if (Platform.OS === 'ios') {
        hapticSuccess();
        await Share.share({ url: file.uri, message: shareMessage });
        return;
      }

      await handleShareText();
    } catch {
      Alert.alert(
        pick('Gagal membuat gambar', 'Could not export image'),
        pick(
          'Kartu teks tetap bisa dibagikan langsung.',
          'You can still share your impact summary as text.'
        )
      );
    } finally {
      setSharingImage(false);
    }
  };

  const isGala = posterStyle === 'gala';
  const bgGradId = `impBg_${uid}`;
  const glowId = `impGlow_${uid}`;
  const accentGradId = `impAcc_${uid}`;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel={pick('Tutup pratinjau kartu dampak', 'Close impact card preview')}
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.card,
              paddingBottom: Math.max(insets.bottom, 18) + 6,
            },
          ]}
        >
          {/* Sheet Header */}
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleWrap}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>
                {pick('Kartu Dampak SisaBaik', 'SisaBaik Impact Card')}
              </Text>
              <Text style={[styles.sheetSub, { color: theme.textSecondary }]}>
                {pick('Siap dibagikan ke WhatsApp & IG Story', 'Ready to share to WhatsApp & IG Story')}
              </Text>
            </View>
            <SpringPressable
              onPress={onClose}
              scaleTo={0.88}
              accessibilityLabel={pick('Tutup', 'Close')}
              style={[styles.closeBtn, { backgroundColor: theme.muted }]}
            >
              <Ionicons name="close" size={19} color={theme.text} />
            </SpringPressable>
          </View>

          {/* Style Switcher */}
          <View style={styles.styleRow}>
            {(
              [
                { key: 'blue' as const, label: pick('Biru SisaBaik', 'SisaBaik Blue'), swatch: '#185DDC' },
                { key: 'gala' as const, label: pick('Ungu Podium', 'Podium Violet'), swatch: '#2F1563' },
              ] as const
            ).map((opt) => {
              const active = posterStyle === opt.key;
              return (
                <SpringPressable
                  key={opt.key}
                  onPress={() => {
                    hapticSelection();
                    setPosterStyle(opt.key);
                  }}
                  scaleTo={0.96}
                  haptic={false}
                  style={[
                    styles.styleChip,
                    {
                      backgroundColor: active ? theme.secondary : theme.muted,
                      borderColor: active ? theme.primary : 'transparent',
                    },
                  ]}
                >
                  <View style={[styles.styleSwatch, { backgroundColor: opt.swatch }]} />
                  <Text
                    style={[
                      styles.styleChipText,
                      { color: active ? theme.primary : theme.textSecondary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </SpringPressable>
              );
            })}
          </View>

          {/* High-Res 4:5 SVG Poster Preview (exports directly to crisp PNG) */}
          <View style={styles.posterFrame}>
            <Svg
              ref={svgRef}
              width={268}
              height={335}
              viewBox="0 0 540 675"
            >
              <Defs>
                <LinearGradient id={bgGradId} x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0%" stopColor={isGala ? '#180B36' : '#0D3894'} />
                  <Stop offset="52%" stopColor={isGala ? '#2B135C' : '#185DDC'} />
                  <Stop offset="100%" stopColor={isGala ? '#14082C' : '#317EF8'} />
                </LinearGradient>
                <RadialGradient id={glowId} cx="50%" cy="32%" r="48%">
                  <Stop offset="0%" stopColor="#FFE169" stopOpacity={isGala ? 0.28 : 0.22} />
                  <Stop offset="100%" stopColor="#FFE169" stopOpacity={0} />
                </RadialGradient>
                <LinearGradient id={accentGradId} x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0%" stopColor="#FFE169" />
                  <Stop offset="100%" stopColor="#F5B61F" />
                </LinearGradient>
              </Defs>

              {/* Poster Background */}
              <Rect x={0} y={0} width={540} height={675} rx={36} fill={`url(#${bgGradId})`} />
              <Rect x={0} y={0} width={540} height={675} rx={36} fill={`url(#${glowId})`} />

              {/* Decorative soft waves */}
              <Path
                d="M-20 510 C 120 430, 320 570, 560 465"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={0.11}
                strokeWidth={2.4}
              />
              <Path
                d="M-20 560 C 150 485, 360 615, 560 520"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={0.07}
                strokeWidth={2}
              />
              <Circle cx={485} cy={95} r={92} fill="#FFFFFF" fillOpacity={0.05} />

              {/* Top Brand Mark + SisaBaik Wordmark */}
              <G transform="translate(46 42)">
                <Rect x={0} y={0} width={48} height={48} rx={15} fill="#FFFFFF" fillOpacity={0.18} />
                <G transform="translate(8 8) scale(0.73)">
                  <Path fill="#FFFFFF" d={MARK_BOWL_PATH} />
                  <Path fill={isGala ? '#2B135C' : '#185DDC'} d={MARK_HEART_PATH} />
                </G>
                <SvgText
                  x={62}
                  y={33}
                  fill="#FFFFFF"
                  fontSize={26}
                  fontWeight="800"
                >
                  SisaBaik
                </SvgText>
              </G>

              {/* Optional Rank Badge top-right */}
              {data.rank ? (
                <G transform="translate(346 46)">
                  <Rect x={0} y={0} width={148} height={40} rx={20} fill={`url(#${accentGradId})`} />
                  <SvgText
                    x={74}
                    y={26}
                    fill="#3B1E02"
                    fontSize={16}
                    fontWeight="800"
                    textAnchor="middle"
                  >
                    {pick(`Peringkat #${data.rank}`, `Rank #${data.rank}`)}
                  </SvgText>
                </G>
              ) : null}

              {/* Role Pill */}
              <Rect x={165} y={134} width={210} height={34} rx={17} fill="#FFFFFF" fillOpacity={0.16} />
              <SvgText
                x={270}
                y={156}
                fill="#FFF3B0"
                fontSize={14.5}
                fontWeight="700"
                textAnchor="middle"
              >
                {roleText}
              </SvgText>

              {/* Organization Name */}
              <SvgText
                x={270}
                y={212}
                fill="#FFFFFF"
                fontSize={30}
                fontWeight="800"
                textAnchor="middle"
              >
                {orgTitle}
              </SvgText>

              {/* Giant Hero Metric Card */}
              <Rect
                x={46}
                y={246}
                width={448}
                height={176}
                rx={28}
                fill="#0A0620"
                fillOpacity={isGala ? 0.44 : 0.28}
              />
              <SvgText
                x={270}
                y={338}
                fill="#FFE169"
                fontSize={86}
                fontWeight="800"
                textAnchor="middle"
              >
                {String(data.portions)}
              </SvgText>
              <SvgText
                x={270}
                y={386}
                fill="#FFFFFF"
                fontSize={20}
                fontWeight="700"
                textAnchor="middle"
              >
                {pick('Porsi Makanan Diselamatkan', 'Food Portions Rescued')}
              </SvgText>

              {/* 2 Secondary Stat Boxes */}
              <Rect x={46} y={442} width={214} height={112} rx={24} fill="#FFFFFF" fillOpacity={0.96} />
              <SvgText
                x={153}
                y={496}
                fill="#15803D"
                fontSize={32}
                fontWeight="800"
                textAnchor="middle"
              >
                {co2Label}
              </SvgText>
              <SvgText
                x={153}
                y={528}
                fill="#475569"
                fontSize={15}
                fontWeight="700"
                textAnchor="middle"
              >
                {pick('Emisi CO₂ Dicegah', 'CO₂ Prevented')}
              </SvgText>

              <Rect x={280} y={442} width={214} height={112} rx={24} fill="#FFFFFF" fillOpacity={0.96} />
              <SvgText
                x={387}
                y={496}
                fill={isGala ? '#2B135C' : '#1449B8'}
                fontSize={32}
                fontWeight="800"
                textAnchor="middle"
              >
                {typeof data.completedCount === 'number'
                  ? String(data.completedCount)
                  : data.rank
                    ? `#${data.rank}`
                    : '100%'}
              </SvgText>
              <SvgText
                x={387}
                y={528}
                fill="#475569"
                fontSize={15}
                fontWeight="700"
                textAnchor="middle"
              >
                {typeof data.completedCount === 'number'
                  ? completedLabel
                  : pick('Pahlawan Pangan', 'Food Hero')}
              </SvgText>

              {/* Footer Tagline */}
              <SvgText
                x={270}
                y={608}
                fill="#FFFFFF"
                fillOpacity={0.9}
                fontSize={16}
                fontWeight="700"
                textAnchor="middle"
              >
                {pick('Jangan buang yang masih baik.', "Don't waste what's still good.")}
              </SvgText>
              <SvgText
                x={270}
                y={636}
                fill="#FFE169"
                fillOpacity={0.86}
                fontSize={14}
                fontWeight="700"
                textAnchor="middle"
              >
                sisabaik.id
              </SvgText>
            </Svg>
          </View>

          {/* Share Action Buttons */}
          <View style={styles.actions}>
            <SpringPressable
              onPress={() => void handleShareImage()}
              disabled={sharingImage}
              scaleTo={0.97}
              haptic={false}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              {sharingImage ? (
                <ActivityIndicator size="small" color={theme.primaryForeground} />
              ) : (
                <Ionicons name="share-social" size={18} color={theme.primaryForeground} />
              )}
              <Text style={[styles.primaryBtnText, { color: theme.primaryForeground }]}>
                {sharingImage
                  ? pick('Menyiapkan kartu…', 'Preparing card…')
                  : pick('Bagikan Gambar', 'Share Image')}
              </Text>
            </SpringPressable>

            <SpringPressable
              onPress={() => void handleShareText()}
              disabled={sharingImage}
              scaleTo={0.95}
              haptic={false}
              style={[styles.secondaryBtn, { backgroundColor: theme.muted }]}
              accessibilityLabel={pick('Bagikan sebagai teks', 'Share as text')}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.text} />
              <Text style={[styles.secondaryBtnText, { color: theme.text }]}>
                {pick('Teks', 'Text')}
              </Text>
            </SpringPressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 12, 28, 0.62)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 18,
    paddingHorizontal: 20,
    gap: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sheetTitleWrap: {
    flex: 1,
    gap: 2,
  },
  sheetTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 18,
    letterSpacing: -0.35,
  },
  sheetSub: {
    fontFamily,
    fontSize: 12.5,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  styleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  styleChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.2,
  },
  styleSwatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  styleChipText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 12.5,
  },
  posterFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 14.5,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 16,
  },
  secondaryBtnText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14,
  },
});
