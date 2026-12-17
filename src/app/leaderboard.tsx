import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { ConfettiBurst } from '@/components/confetti-burst';
import { Card, ListSkeleton, Screen } from '@/components/screen';
import { SpringPressable } from '@/components/spring-pressable';
import { fontFamily, jakartaFont, Theme } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLoad } from '@/hooks/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { hapticImpact, hapticSelection, hapticSuccess } from '@/lib/haptics';
import { useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type LeaderboardRole = 'provider' | 'partner';
type MedalRank = 1 | 2 | 3;

type LeaderboardEntry = {
  rank: number;
  user_id: string;
  organization_name: string;
  username: string | null;
  avatar_url: string | null;
  total_units: number;
  completed_count: number;
};

type MedalPalette = {
  ribbonLight: string;
  ribbonMid: string;
  ribbonDark: string;
  ribbonTrim: string;
  edgeTop: string;
  edgeMid: string;
  edgeBot: string;
  faceLight: string;
  faceMid: string;
  faceDeep: string;
  faceEdge: string;
  wellDark: string;
  wellMid: string;
  wellBright: string;
  glyphLight: string;
  glyphShadow: string;
  ringGlow: string;
  podiumLedge: string;
  podiumTop: string;
  podiumMid: string;
  podiumBot: string;
  podiumBorder: string;
  pillBg: string;
  pillInk: string;
};

const MEDAL_PALETTES: Record<MedalRank, MedalPalette> = {
  1: {
    ribbonLight: '#F87171',
    ribbonMid: '#DC2626',
    ribbonDark: '#881337',
    ribbonTrim: '#FFE169',
    edgeTop: '#E59A12',
    edgeMid: '#A15C07',
    edgeBot: '#6B3802',
    faceLight: '#FFFCE0',
    faceMid: '#FFE169',
    faceDeep: '#F5B61F',
    faceEdge: '#C77A08',
    wellDark: '#B26706',
    wellMid: '#EEAB1A',
    wellBright: '#FFF3B0',
    glyphLight: '#FFFDF2',
    glyphShadow: '#7A4202',
    ringGlow: '#FFE169',
    podiumLedge: '#FFF6B8',
    podiumTop: '#FFDF6B',
    podiumMid: '#F5B014',
    podiumBot: '#A85C05',
    podiumBorder: 'rgba(255, 246, 184, 0.9)',
    pillBg: 'rgba(255, 225, 105, 0.22)',
    pillInk: '#FFF6B8',
  },
  2: {
    ribbonLight: '#60A5FA',
    ribbonMid: '#2563EB',
    ribbonDark: '#1E3A8A',
    ribbonTrim: '#E2E8F0',
    edgeTop: '#94A3B8',
    edgeMid: '#475569',
    edgeBot: '#1E293B',
    faceLight: '#FFFFFF',
    faceMid: '#E2E8F0',
    faceDeep: '#94A3B8',
    faceEdge: '#475569',
    wellDark: '#475569',
    wellMid: '#94A3B8',
    wellBright: '#F8FAFC',
    glyphLight: '#FFFFFF',
    glyphShadow: '#334155',
    ringGlow: '#E2E8F0',
    podiumLedge: '#FFFFFF',
    podiumTop: '#E2E8F0',
    podiumMid: '#94A3B8',
    podiumBot: '#475569',
    podiumBorder: 'rgba(255, 255, 255, 0.78)',
    pillBg: 'rgba(226, 232, 240, 0.2)',
    pillInk: '#F1F5F9',
  },
  3: {
    ribbonLight: '#34D399',
    ribbonMid: '#059669',
    ribbonDark: '#064E3B',
    ribbonTrim: '#FDBA74',
    edgeTop: '#C2591A',
    edgeMid: '#8C330D',
    edgeBot: '#4E1A05',
    faceLight: '#FFF1E2',
    faceMid: '#FDBA74',
    faceDeep: '#E06B22',
    faceEdge: '#9A3412',
    wellDark: '#7C2D12',
    wellMid: '#C85719',
    wellBright: '#FFDFBF',
    glyphLight: '#FFF7ED',
    glyphShadow: '#5C1C08',
    ringGlow: '#FDBA74',
    podiumLedge: '#FFE4C7',
    podiumTop: '#FDBA74',
    podiumMid: '#DD6B20',
    podiumBot: '#8C320B',
    podiumBorder: 'rgba(255, 228, 199, 0.8)',
    pillBg: 'rgba(253, 186, 116, 0.22)',
    pillInk: '#FFEDD5',
  },
};

const RANK_GLYPH_PATH: Record<MedalRank, string> = {
  1: 'M28.2 40.6 L31.7 37.5 V53.2 M27.4 53.2 H36.0',
  2: 'M26.5 41.2 C26.5 38.4, 29.0 37.2, 31.6 37.2 C34.5 37.2, 36.6 38.7, 36.6 41.1 C36.6 43.4, 34.9 45.0, 31.6 47.7 L26.3 52.8 H37.0',
  3: 'M26.8 39.6 C27.7 37.9, 29.4 37.2, 31.6 37.2 C34.5 37.2, 36.5 38.7, 36.5 41.0 C36.5 43.1, 34.8 44.7, 32.1 45.0 C35.1 45.3, 37.0 47.0, 37.0 49.5 C37.0 52.1, 34.7 53.6, 31.5 53.6 C29.0 53.6, 27.1 52.7, 26.2 51.0',
};

function formatCo2(units: number) {
  const kg = units * 1.1;
  return kg >= 100 ? `${Math.round(kg)} kg` : `${kg.toFixed(1)} kg`;
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'SB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const ChampionCrown = memo(function ChampionCrown({ size = 28 }: { size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `crownGrad_${uid}`;
  return (
    <Svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 36 26">
      <Defs>
        <LinearGradient id={gradId} x1="10%" y1="0%" x2="90%" y2="100%">
          <Stop offset="0%" stopColor="#FFFBEB" />
          <Stop offset="42%" stopColor="#FFE169" />
          <Stop offset="100%" stopColor="#D97706" />
        </LinearGradient>
      </Defs>
      <Path
        d="M4 21 L2 8 L11 14 L18 4 L25 14 L34 8 L32 21 Z"
        fill={`url(#${gradId})`}
        stroke="#B45309"
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      <Rect x={4.5} y={21} width={27} height={3.2} rx={1.6} fill="#F59E0B" />
      <Circle cx={18} cy={4} r={2.2} fill="#FFFBEB" />
      <Circle cx={2.4} cy={7.8} r={1.8} fill="#FFE169" />
      <Circle cx={33.6} cy={7.8} r={1.8} fill="#FFE169" />
      <Circle cx={18} cy={16.2} r={1.9} fill="#EF4444" />
    </Svg>
  );
});

/**
 * 3D glossy sculpted medal with woven satin ribbon, extruded metallic rim,
 * engraved laurel dots, embossed numeral, specular sheen, and 360° Y-axis spin.
 */
const RankMedal3D = memo(function RankMedal3D({
  rank,
  size = 44,
  spinTrigger = 0,
  interactive = false,
  onPress,
}: {
  rank: MedalRank;
  size?: number;
  spinTrigger?: number;
  interactive?: boolean;
  onPress?: () => void;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const reducedMotion = useReducedMotion();
  const spinT = useSharedValue(0);
  const lastTriggerRef = useRef(spinTrigger);

  const runSpin = useCallback(() => {
    spinT.set(0);
    spinT.set(
      withTiming(1, {
        duration: reducedMotion ? 220 : 620,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [reducedMotion, spinT]);

  useEffect(() => {
    if (spinTrigger > lastTriggerRef.current) {
      lastTriggerRef.current = spinTrigger;
      runSpin();
    }
  }, [spinTrigger, runSpin]);

  // Single-value UI-thread animation: cosine scaleX spin + parabolic hop + pop.
  const animatedStyle = useAnimatedStyle(() => {
    const t = spinT.get();
    if (reducedMotion) {
      return {
        transform: [{ scale: 1 + 0.1 * Math.sin(t * Math.PI) }],
      };
    }
    const c = Math.cos(t * Math.PI * 2);
    const safeScaleX = Math.abs(c) < 0.04 ? (c >= 0 ? 0.04 : -0.04) : c;
    const arc = Math.sin(t * Math.PI);
    return {
      transform: [
        { translateY: -6.5 * arc },
        { rotate: `${Math.sin(t * Math.PI * 2) * -4}deg` },
        { scale: 1 + 0.14 * arc },
        { scaleX: safeScaleX },
      ],
    };
  });

  const p = MEDAL_PALETTES[rank];
  const height = Math.round(size * 1.18);
  const ribL = `mRibL_${uid}`;
  const ribR = `mRibR_${uid}`;
  const edgeG = `mEdge_${uid}`;
  const faceG = `mFace_${uid}`;
  const wellG = `mWell_${uid}`;
  const glowG = `mGlow_${uid}`;
  const clipId = `mClip_${uid}`;

  const svg = (
    <Svg width={size} height={height} viewBox="0 0 64 76">
      <Defs>
        <LinearGradient id={ribL} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={p.ribbonLight} />
          <Stop offset="55%" stopColor={p.ribbonMid} />
          <Stop offset="100%" stopColor={p.ribbonDark} />
        </LinearGradient>
        <LinearGradient id={ribR} x1="100%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={p.ribbonMid} />
          <Stop offset="100%" stopColor={p.ribbonDark} />
        </LinearGradient>
        <LinearGradient id={edgeG} x1="14%" y1="12%" x2="88%" y2="95%">
          <Stop offset="0%" stopColor={p.edgeTop} />
          <Stop offset="48%" stopColor={p.edgeMid} />
          <Stop offset="82%" stopColor={p.edgeBot} />
          <Stop offset="100%" stopColor={p.edgeTop} />
        </LinearGradient>
        <LinearGradient id={faceG} x1="15%" y1="8%" x2="86%" y2="92%">
          <Stop offset="0%" stopColor={p.faceLight} />
          <Stop offset="28%" stopColor={p.faceMid} />
          <Stop offset="70%" stopColor={p.faceDeep} />
          <Stop offset="100%" stopColor={p.faceEdge} />
        </LinearGradient>
        <LinearGradient id={wellG} x1="14%" y1="10%" x2="88%" y2="90%">
          <Stop offset="0%" stopColor={p.wellDark} />
          <Stop offset="36%" stopColor={p.wellMid} />
          <Stop offset="78%" stopColor={p.faceMid} />
          <Stop offset="100%" stopColor={p.wellBright} />
        </LinearGradient>
        <RadialGradient id={glowG} cx="30%" cy="24%" r="54%">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.62} />
          <Stop offset="58%" stopColor={p.faceLight} stopOpacity={0.14} />
          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
        <ClipPath id={clipId}>
          <Circle cx={31.5} cy={45.5} r={22.8} />
        </ClipPath>
      </Defs>

      {/* Dual V-shaped woven satin ribbon */}
      <Path d="M35.5 2 L50 2 L38 24 L29 24 Z" fill={`url(#${ribR})`} />
      <Path d="M14 2 L28.5 2 L35 24 L26 24 Z" fill={`url(#${ribL})`} />
      <Path
        d="M17.2 2.4 L27.6 22.8 M46.8 2.4 L36.4 22.8"
        stroke={p.ribbonTrim}
        strokeOpacity={0.6}
        strokeWidth={1.2}
      />

      {/* Metallic suspension clasp */}
      <Rect
        x={24.5}
        y={19.5}
        width={15}
        height={6.2}
        rx={2.8}
        fill={`url(#${faceG})`}
        stroke={p.edgeMid}
        strokeWidth={0.9}
      />

      {/* Soft contact shadow beneath medal */}
      <Ellipse cx={33} cy={72.5} rx={16.5} ry={2.8} fill="#041028" fillOpacity={0.34} />

      {/* 3D extruded metallic edge */}
      <Circle cx={33.4} cy={48.6} r={23.2} fill={`url(#${edgeG})`} />
      <Path
        d="M45.5 65.5 L47.4 67.6 M38.5 68.4 L40.2 70.6 M30.5 69.2 L31.8 71.4 M51.4 60.4 L53.4 62.2"
        stroke={p.faceLight}
        strokeOpacity={0.42}
        strokeWidth={1.2}
        strokeLinecap="round"
      />

      {/* Main outer metallic face */}
      <Circle cx={31.5} cy={45.5} r={23.2} fill={`url(#${faceG})`} />

      {/* Top-left bright specular rim arc */}
      <Path
        d="M13.5 36.8 A 20.8 20.8 0 0 1 42.2 26.8"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity={0.8}
        strokeWidth={1.7}
        strokeLinecap="round"
      />

      {/* Engraved laurel bead ring */}
      <Circle
        cx={31.5}
        cy={45.5}
        r={20.2}
        fill="none"
        stroke={p.edgeBot}
        strokeOpacity={0.28}
        strokeWidth={1.1}
        strokeDasharray="2.2 3.1"
      />

      {/* Recessed inner well */}
      <Circle cx={31.5} cy={45.5} r={17.5} fill={`url(#${wellG})`} />
      <Circle
        cx={31.5}
        cy={45.5}
        r={17.5}
        fill="none"
        stroke={p.edgeBot}
        strokeOpacity={0.36}
        strokeWidth={1.0}
      />
      <Circle
        cx={31.9}
        cy={45.9}
        r={16.4}
        fill="none"
        stroke={p.faceLight}
        strokeOpacity={0.5}
        strokeWidth={0.85}
      />

      {/* Subtle embossed background star watermark */}
      <Path
        d="M31.5 31.8 L34.6 38.6 L42.0 39.5 L36.4 44.5 L37.9 51.8 L31.5 48.2 L25.1 51.8 L26.6 44.5 L21.0 39.5 L28.4 38.6 Z"
        fill={p.faceLight}
        fillOpacity={0.2}
      />

      {/* 3D embossed rank numeral (drop shadow + raised metallic stroke) */}
      <G transform="translate(0.9 1.6)">
        <Path
          d={RANK_GLYPH_PATH[rank]}
          fill="none"
          stroke={p.glyphShadow}
          strokeOpacity={0.55}
          strokeWidth={4.3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>
      <Path
        d={RANK_GLYPH_PATH[rank]}
        fill="none"
        stroke={p.glyphLight}
        strokeWidth={4.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Diagonal glossy shine bands + sparkle glints */}
      <G clipPath={`url(#${clipId})`}>
        <Circle cx={31.5} cy={45.5} r={23.2} fill={`url(#${glowG})`} />
        <Rect
          x={-4}
          y={28}
          width={68}
          height={7.5}
          transform="rotate(-34 31.5 45.5)"
          fill="#FFFFFF"
          fillOpacity={0.24}
        />
        <Rect
          x={-4}
          y={39}
          width={68}
          height={2.8}
          transform="rotate(-34 31.5 45.5)"
          fill="#FFFFFF"
          fillOpacity={0.15}
        />
      </G>

      {/* Crisp star glint top-right */}
      <Path
        d="M46.5 29.5 L47.6 32.2 L50.3 33.3 L47.6 34.4 L46.5 37.1 L45.4 34.4 L42.7 33.3 L45.4 32.2 Z"
        fill="#FFFFFF"
        fillOpacity={rank === 1 ? 0.92 : 0.72}
      />
    </Svg>
  );

  if (!interactive) {
    return (
      <Animated.View style={[{ width: size, height }, animatedStyle]}>
        {svg}
      </Animated.View>
    );
  }

  return (
    <Pressable
      onPress={() => {
        if (rank === 1) hapticSuccess();
        else hapticImpact();
        runSpin();
        onPress?.();
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Medali peringkat ${rank}`}
    >
      <Animated.View style={[{ width: size, height }, animatedStyle]}>
        {svg}
      </Animated.View>
    </Pressable>
  );
});

const PodiumStageBackdrop = memo(function PodiumStageBackdrop() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgId = `galaBg_${uid}`;
  const burstId = `galaBurst_${uid}`;
  const spotCenterId = `galaSpotC_${uid}`;
  const spotSideId = `galaSpotS_${uid}`;
  const floorId = `galaFloor_${uid}`;

  return (
    <Svg
      pointerEvents="none"
      width="100%"
      height="100%"
      viewBox="0 0 360 360"
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
    >
      <Defs>
        {/* Deep royal twilight gala sky -> warm plum-amber horizon */}
        <LinearGradient id={bgId} x1="0.1" y1="0" x2="0.9" y2="1">
          <Stop offset="0%" stopColor="#1A0F38" />
          <Stop offset="48%" stopColor="#2A1454" />
          <Stop offset="82%" stopColor="#3B1954" />
          <Stop offset="100%" stopColor="#1B0E2E" />
        </LinearGradient>
        {/* Radiant golden championship sunburst behind #1 */}
        <RadialGradient id={burstId} cx="50%" cy="42%" r="54%">
          <Stop offset="0%" stopColor="#FFE169" stopOpacity={0.44} />
          <Stop offset="38%" stopColor="#F59E0B" stopOpacity={0.18} />
          <Stop offset="72%" stopColor="#EC4899" stopOpacity={0.07} />
          <Stop offset="100%" stopColor="#1A0F38" stopOpacity={0} />
        </RadialGradient>
        {/* Center stage spotlight cone */}
        <LinearGradient id={spotCenterId} x1="0.5" y1="0" x2="0.5" y2="1">
          <Stop offset="0%" stopColor="#FFF3B0" stopOpacity={0.28} />
          <Stop offset="65%" stopColor="#FACC15" stopOpacity={0.09} />
          <Stop offset="100%" stopColor="#FACC15" stopOpacity={0} />
        </LinearGradient>
        {/* Crossing side arena beams */}
        <LinearGradient id={spotSideId} x1="0.5" y1="0" x2="0.5" y2="1">
          <Stop offset="0%" stopColor="#F472B6" stopOpacity={0.22} />
          <Stop offset="100%" stopColor="#F472B6" stopOpacity={0} />
        </LinearGradient>
        {/* Reflective gala floor glow */}
        <RadialGradient id={floorId} cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor="#FDE047" stopOpacity={0.32} />
          <Stop offset="60%" stopColor="#A855F7" stopOpacity={0.14} />
          <Stop offset="100%" stopColor="#1B0E2E" stopOpacity={0} />
        </RadialGradient>
      </Defs>

      <Rect x={0} y={0} width={360} height={360} fill={`url(#${bgId})`} />
      <Rect x={0} y={0} width={360} height={360} fill={`url(#${burstId})`} />

      {/* Festive sunburst rays radiating from behind champion #1 (180, 148) */}
      <G fill="#FFE169" fillOpacity={0.08}>
        <Path d="M180 148 L145 -10 L215 -10 Z" />
        <Path d="M180 148 L255 -10 L322 -10 Z" />
        <Path d="M180 148 L370 30 L370 92 Z" />
        <Path d="M180 148 L370 142 L370 198 Z" />
        <Path d="M180 148 L38 -10 L105 -10 Z" />
        <Path d="M180 148 L-10 30 L-10 92 Z" />
        <Path d="M180 148 L-10 142 L-10 198 Z" />
      </G>

      {/* Crossing award-show spotlights */}
      <Path d="M138 0 L222 0 L282 285 L78 285 Z" fill={`url(#${spotCenterId})`} />
      <Path d="M0 0 L68 0 L215 275 L125 275 Z" fill={`url(#${spotSideId})`} />
      <Path d="M292 0 L360 0 L235 275 L145 275 Z" fill={`url(#${spotSideId})`} />

      {/* Illuminated stage horizon & floor reflection */}
      <Ellipse cx={180} cy={272} rx={195} ry={34} fill={`url(#${floorId})`} />
      <Path
        d="M12 268 Q 180 246 348 268"
        fill="none"
        stroke="#FFE169"
        strokeOpacity={0.34}
        strokeWidth={1.2}
      />

      {/* Festive confetti pieces & ribbons scattered in the air */}
      <Rect x={34} y={56} width={10} height={4.5} rx={2} transform="rotate(-28 34 56)" fill="#FFE169" fillOpacity={0.85} />
      <Rect x={78} y={38} width={8} height={4} rx={2} transform="rotate(24 78 38)" fill="#F472B6" fillOpacity={0.8} />
      <Rect x={274} y={44} width={9.5} height={4.5} rx={2} transform="rotate(-22 274 44)" fill="#38BDF8" fillOpacity={0.82} />
      <Rect x={318} y={76} width={9} height={4.2} rx={2} transform="rotate(34 318 76)" fill="#4ADE80" fillOpacity={0.8} />
      <Rect x={52} y={118} width={7.5} height={3.6} rx={1.8} transform="rotate(42 52 118)" fill="#FB923C" fillOpacity={0.78} />
      <Rect x={302} y={128} width={8} height={3.8} rx={1.9} transform="rotate(-36 302 128)" fill="#FFE169" fillOpacity={0.8} />
      <Circle cx={112} cy={72} r={2.6} fill="#38BDF8" fillOpacity={0.75} />
      <Circle cx={248} cy={68} r={2.8} fill="#F472B6" fillOpacity={0.78} />
      <Circle cx={26} cy={98} r={2.2} fill="#4ADE80" fillOpacity={0.7} />
      <Circle cx={336} cy={108} r={2.4} fill="#FFE169" fillOpacity={0.75} />

      {/* Bright celebratory 4-point star sparkles */}
      <Path
        d="M58 76 L60.2 81.5 L65.7 83.7 L60.2 85.9 L58 91.4 L55.8 85.9 L50.3 83.7 L55.8 81.5 Z"
        fill="#FFF3B0"
        fillOpacity={0.92}
      />
      <Path
        d="M304 54 L305.9 58.8 L310.7 60.7 L305.9 62.6 L304 67.4 L302.1 62.6 L297.3 60.7 L302.1 58.8 Z"
        fill="#FFF3B0"
        fillOpacity={0.9}
      />
      <Path
        d="M128 46 L129.3 49.4 L132.7 50.7 L129.3 52 L128 55.4 L126.7 52 L123.3 50.7 L126.7 49.4 Z"
        fill="#FFFFFF"
        fillOpacity={0.8}
      />
      <Path
        d="M236 42 L237.3 45.2 L240.5 46.5 L237.3 47.8 L236 51 L234.7 47.8 L231.5 46.5 L234.7 45.2 Z"
        fill="#FFFFFF"
        fillOpacity={0.82}
      />
    </Svg>
  );
});

const PodiumColumn = memo(function PodiumColumn({
  rank,
  entry,
  animKey,
  selected,
  isMe,
  spinTrigger,
  portionUnitLabel,
  emptyLabel,
  youLabel,
  onSelect,
}: {
  rank: MedalRank;
  entry: LeaderboardEntry | null;
  animKey: string;
  selected: boolean;
  isMe: boolean;
  spinTrigger: number;
  portionUnitLabel: string;
  emptyLabel: string;
  youLabel: string;
  onSelect: (rank: MedalRank, entry: LeaderboardEntry) => void;
}) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(1);
      return;
    }
    progress.set(0);
    const delayMs = rank === 1 ? 40 : rank === 2 ? 110 : 170;
    progress.set(
      withDelay(
        delayMs,
        withSpring(1, { damping: 14, stiffness: 185, mass: 0.78 })
      )
    );
  }, [animKey, progress, rank, reducedMotion]);

  const riseStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    const v = progress.get();
    return {
      opacity: interpolate(v, [0, 0.7, 1], [0, 1, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(v, [0, 1], [22, 0], Extrapolation.CLAMP) },
        { scale: interpolate(v, [0, 1], [0.93, 1], Extrapolation.CLAMP) },
      ],
    };
  });

  const p = MEDAL_PALETTES[rank];
  const isFirst = rank === 1;
  const avatarSize = isFirst ? 58 : 46;
  const medalSize = isFirst ? 52 : rank === 2 ? 42 : 36;
  const pedestalHeight = isFirst ? 112 : rank === 2 ? 90 : 74;

  return (
    <Animated.View style={[styles.podiumCol, isFirst && styles.podiumColCenter, riseStyle]}>
      <SpringPressable
        onPress={entry ? () => onSelect(rank, entry) : undefined}
        disabled={!entry}
        scaleTo={0.95}
        haptic={false}
        accessibilityLabel={
          entry
            ? `#${rank} ${entry.organization_name}, ${entry.total_units} ${portionUnitLabel}`
            : `#${rank} ${emptyLabel}`
        }
        style={styles.podiumPressable}
      >
        <View style={styles.podiumHeroTop}>
          {isFirst && entry ? (
            <View style={styles.crownWrap}>
              <ChampionCrown size={32} />
            </View>
          ) : null}

          <View style={styles.avatarGlowHost}>
            {isFirst && entry ? <View pointerEvents="none" style={styles.championAura} /> : null}
            <View
              style={[
                styles.podiumAvatarRing,
                {
                  width: avatarSize + 6,
                  height: avatarSize + 6,
                  borderRadius: (avatarSize + 6) / 2,
                  borderColor: entry ? p.ringGlow : 'rgba(255, 255, 255, 0.24)',
                  borderStyle: entry ? 'solid' : 'dashed',
                  backgroundColor: entry
                    ? 'rgba(26, 15, 56, 0.65)'
                    : 'rgba(255, 255, 255, 0.08)',
                },
              ]}
            >
              {entry?.avatar_url ? (
                <Image
                  source={entry.avatar_url}
                  cachePolicy="memory-disk"
                  contentFit="cover"
                  style={{
                    width: avatarSize,
                    height: avatarSize,
                    borderRadius: avatarSize / 2,
                  }}
                />
              ) : entry ? (
                <View
                  style={[
                    styles.podiumAvatarFallback,
                    {
                      width: avatarSize,
                      height: avatarSize,
                      borderRadius: avatarSize / 2,
                      backgroundColor: p.pillBg,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.podiumInitials,
                      {
                        fontSize: isFirst ? 18 : 14,
                        color: p.pillInk,
                      },
                    ]}
                  >
                    {getInitials(entry.organization_name)}
                  </Text>
                </View>
              ) : (
                <Ionicons
                  name="person-outline"
                  size={isFirst ? 22 : 18}
                  color="rgba(255, 255, 255, 0.42)"
                />
              )}

              {isMe ? (
                <View style={styles.podiumYouPill}>
                  <Text style={styles.podiumYouText}>{youLabel}</Text>
                </View>
              ) : null}
            </View>
          </View>

          <Text
            style={[
              styles.podiumName,
              isFirst && styles.podiumNameFirst,
              !entry && styles.podiumNameMuted,
            ]}
            numberOfLines={1}
          >
            {entry ? entry.organization_name : emptyLabel}
          </Text>

          <View
            style={[
              styles.podiumUnitsPill,
              {
                backgroundColor: entry
                  ? p.pillBg
                  : 'rgba(255, 255, 255, 0.08)',
                borderColor: entry
                  ? p.podiumBorder
                  : 'rgba(255, 255, 255, 0.14)',
              },
            ]}
          >
            <Text
              style={[
                styles.podiumUnitsText,
                {
                  color: entry ? p.pillInk : 'rgba(255, 255, 255, 0.45)',
                },
                isFirst && entry && styles.podiumUnitsTextFirst,
              ]}
              numberOfLines={1}
            >
              {entry ? `${entry.total_units} ${portionUnitLabel}` : '—'}
            </Text>
          </View>
        </View>

        {/* Lightweight Native 3D Metallic Stepped Podium Block */}
        <View
          style={[
            styles.pedestal,
            {
              height: pedestalHeight,
              borderColor: entry
                ? selected
                  ? '#FFFFFF'
                  : p.podiumBorder
                : 'rgba(255, 255, 255, 0.16)',
              borderWidth: entry && selected ? 1.8 : 1,
            },
          ]}
        >
          <View
            pointerEvents="none"
            style={[
              styles.pedestalSurfaceClip,
              {
                backgroundColor: entry
                  ? p.podiumMid
                  : 'rgba(255, 255, 255, 0.07)',
              },
            ]}
          >
            <View
              style={[
                styles.pedestalLedge,
                {
                  backgroundColor: entry
                    ? p.podiumLedge
                    : 'rgba(255, 255, 255, 0.16)',
                },
              ]}
            />
            {entry ? (
              <>
                <View
                  style={[
                    styles.pedestalUpperGloss,
                    { backgroundColor: p.podiumTop },
                  ]}
                />
                <View
                  style={[
                    styles.pedestalLowerShade,
                    { backgroundColor: p.podiumBot },
                  ]}
                />
                <View style={styles.pedestalSheenBar} />
              </>
            ) : null}
          </View>

          {entry ? (
            <View style={styles.pedestalMedalWrap}>
              <RankMedal3D
                rank={rank}
                size={medalSize}
                spinTrigger={spinTrigger}
              />
            </View>
          ) : (
            <Text style={styles.pedestalGhostNum}>#{rank}</Text>
          )}
        </View>
      </SpringPressable>
    </Animated.View>
  );
});

export default function LeaderboardScreen() {
  const { session, profile, status } = useAuth();
  const { pick } = useLanguage();
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const userId = session?.user.id;

  const [selectedRole, setSelectedRole] = useState<LeaderboardRole | null>(null);
  const [focusedUserId, setFocusedUserId] = useState<string | null>(null);
  const [spinCounts, setSpinCounts] = useState<Record<MedalRank, number>>({
    1: 0,
    2: 0,
    3: 0,
  });
  const [confettiKey, setConfettiKey] = useState(0);

  const activeRole: LeaderboardRole =
    selectedRole ?? (profile?.role === 'partner' ? 'partner' : 'provider');

  const { data: entries, loading, refreshing, error, refresh } = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (!userId) return [] as LeaderboardEntry[];
        const res = await supabase
          .rpc('get_impact_leaderboard', {
            p_role: activeRole,
            p_limit: 30,
          })
          .abortSignal(signal);
        if (res.error) throw new Error(res.error.message);
        const raw = (res.data ?? []) as LeaderboardEntry[];
        return raw.map((row) => ({
          ...row,
          rank: Number(row.rank),
          total_units: Number(row.total_units),
          completed_count: Number(row.completed_count),
        }));
      },
      [activeRole, userId]
    ),
    [] as LeaderboardEntry[]
  );

  const topThree = useMemo(
    () => entries.filter((e) => e.rank >= 1 && e.rank <= 3),
    [entries]
  );
  const restEntries = useMemo(
    () => entries.filter((e) => e.rank >= 4),
    [entries]
  );
  const totalPortions = useMemo(
    () => entries.reduce((sum, e) => sum + e.total_units, 0),
    [entries]
  );

  const rankOne = topThree.find((e) => e.rank === 1) ?? null;
  const rankTwo = topThree.find((e) => e.rank === 2) ?? null;
  const rankThree = topThree.find((e) => e.rank === 3) ?? null;

  const focusedEntry =
    topThree.find((e) => e.user_id === focusedUserId) ?? rankOne ?? null;

  const myEntry = useMemo(
    () => entries.find((e) => e.user_id === userId) ?? null,
    [entries, userId]
  );
  const entryAboveMe = useMemo(() => {
    if (!myEntry || myEntry.rank <= 1) return null;
    return entries.find((e) => e.rank === myEntry.rank - 1) ?? null;
  }, [entries, myEntry]);

  const handleSelectPodium = useCallback(
    (rank: MedalRank, entry: LeaderboardEntry) => {
      setFocusedUserId(entry.user_id);
      setSpinCounts((prev) => ({ ...prev, [rank]: prev[rank] + 1 }));
      if (rank === 1) {
        hapticSuccess();
        setConfettiKey((k) => k + 1);
      } else {
        hapticImpact();
      }
    },
    []
  );

  if (status === 'signedOut') return <Redirect href="/login" />;
  if (!profile) return null;

  const pending = loading && !refreshing;
  const portionUnitLabel = pick('porsi', 'portions');
  const completedUnitLabel =
    activeRole === 'provider'
      ? pick('donasi', 'donations')
      : pick('pesanan', 'orders');
  const youLabel = pick('Kamu', 'You');

  const handleSwitchRole = (nextRole: LeaderboardRole) => {
    if (nextRole === activeRole) return;
    hapticSelection();
    setSelectedRole(nextRole);
    setFocusedUserId(null);
  };

  const gapToNext =
    myEntry && entryAboveMe
      ? Math.max(1, entryAboveMe.total_units - myEntry.total_units + 1)
      : 0;
  const overtakeRatio =
    myEntry && entryAboveMe && entryAboveMe.total_units > 0
      ? Math.min(0.95, Math.max(0.08, myEntry.total_units / entryAboveMe.total_units))
      : 0;

  return (
    <View style={styles.root}>
      <Screen
        title={pick('Pahlawan Pangan', 'Food Heroes')}
        back
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.primary}
          />
        }
      >
        {/* Role Segmented Switcher */}
        <View
          style={[
            styles.segmentTrack,
            { backgroundColor: theme.muted, borderColor: theme.border },
          ]}
        >
          {(
            [
              {
                key: 'provider' as const,
                icon: 'storefront-outline' as const,
                label: pick('Penyedia Makanan', 'Food Providers'),
              },
              {
                key: 'partner' as const,
                icon: 'people-outline' as const,
                label: pick('Mitra Penyalur', 'Partners'),
              },
            ] as const
          ).map((tab) => {
            const active = activeRole === tab.key;
            return (
              <SpringPressable
                key={tab.key}
                onPress={() => handleSwitchRole(tab.key)}
                scaleTo={0.97}
                haptic={false}
                accessibilityState={{ selected: active }}
                style={[
                  styles.segmentBtn,
                  active && [
                    styles.segmentBtnActive,
                    {
                      backgroundColor: theme.card,
                      borderColor: isDark
                        ? 'rgba(255, 255, 255, 0.12)'
                        : theme.border,
                    },
                  ],
                ]}
              >
                <Ionicons
                  name={tab.icon}
                  size={15}
                  color={active ? theme.primary : theme.textSecondary}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.segmentText,
                    { color: active ? theme.text : theme.textSecondary },
                  ]}
                >
                  {tab.label}
                </Text>
              </SpringPressable>
            );
          })}
        </View>

        {error ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: theme.urgentSoft, borderColor: theme.urgent },
            ]}
          >
            <Ionicons name="alert-circle" size={18} color={theme.urgentInk} />
            <Text style={[styles.errorText, { color: theme.urgentInk }]}>
              {error}
            </Text>
          </View>
        ) : null}

        {pending ? (
          <ListSkeleton />
        ) : entries.length === 0 ? (
          <Card style={styles.emptyCard}>
            <View
              style={[
                styles.emptyIconBox,
                { backgroundColor: theme.secondary },
              ]}
            >
              <Ionicons name="trophy-outline" size={30} color={theme.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {pick('Belum ada peringkat tercatat', 'No rankings recorded yet')}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
              {activeRole === 'provider'
                ? pick(
                    'Begitu donasi makanan berhasil disalurkan, nama penyedia akan tampil otomatis di podium ini.',
                    'As soon as food donations are delivered, providers appear automatically on this podium.'
                  )
                : pick(
                    'Begitu penjemputan pesanan selesai, mitra penyalur akan naik otomatis ke podium ini.',
                    'Once pickup orders are completed, distribution partners appear automatically on this podium.'
                  )}
            </Text>
          </Card>
        ) : (
          <>
            {/* Festive Championship Gala Podium Arena */}
            <View style={styles.podiumArena}>
              <PodiumStageBackdrop />

              <View style={styles.podiumCardContent}>
                <View style={styles.podiumHeader}>
                  <View style={styles.podiumHeaderBadge}>
                    <Ionicons name="trophy" size={13} color="#FFE169" />
                    <Text style={styles.podiumHeaderBadgeText}>
                      {pick('Podium Pahlawan', 'Hero Podium')}
                    </Text>
                  </View>

                  <View style={styles.podiumTotalPill}>
                    <Ionicons name="leaf" size={12} color="#86EFAC" />
                    <Text style={styles.podiumTotalText}>
                      {totalPortions} {portionUnitLabel}
                    </Text>
                  </View>
                </View>

                {/* 3-Step Metallic Gala Podium Stage: #2 | #1 | #3 */}
                <View style={styles.podiumBlockGroup}>
                  <View style={styles.podiumStage}>
                    <PodiumColumn
                      rank={2}
                      entry={rankTwo}
                      animKey={activeRole}
                      selected={focusedEntry?.user_id === rankTwo?.user_id}
                      isMe={rankTwo?.user_id === userId}
                      spinTrigger={spinCounts[2]}
                      portionUnitLabel={portionUnitLabel}
                      emptyLabel={pick('Posisi #2', 'Spot #2')}
                      youLabel={youLabel}
                      onSelect={handleSelectPodium}
                    />
                    <PodiumColumn
                      rank={1}
                      entry={rankOne}
                      animKey={activeRole}
                      selected={focusedEntry?.user_id === rankOne?.user_id}
                      isMe={rankOne?.user_id === userId}
                      spinTrigger={spinCounts[1]}
                      portionUnitLabel={portionUnitLabel}
                      emptyLabel={pick('Juara #1', 'Spot #1')}
                      youLabel={youLabel}
                      onSelect={handleSelectPodium}
                    />
                    <PodiumColumn
                      rank={3}
                      entry={rankThree}
                      animKey={activeRole}
                      selected={focusedEntry?.user_id === rankThree?.user_id}
                      isMe={rankThree?.user_id === userId}
                      spinTrigger={spinCounts[3]}
                      portionUnitLabel={portionUnitLabel}
                      emptyLabel={pick('Posisi #3', 'Spot #3')}
                      youLabel={youLabel}
                      onSelect={handleSelectPodium}
                    />
                  </View>
                  {/* 2-Tier Illuminated Gala Stage Plinth */}
                  <View style={styles.stagePlinthTop} />
                  <View style={styles.stagePlinthBottom} />
                </View>

                {/* Spotlight Detail Strip for the selected podium hero */}
                {focusedEntry ? (
                  <View style={styles.spotlightBox}>
                    <View style={styles.spotlightTopRow}>
                      <View style={styles.spotlightIdentity}>
                        <View style={styles.spotlightTitleRow}>
                          <Text style={styles.spotlightRank}>
                            #{focusedEntry.rank}
                          </Text>
                          <Text style={styles.spotlightName} numberOfLines={1}>
                            {focusedEntry.organization_name}
                          </Text>
                          {focusedEntry.user_id === userId ? (
                            <View style={styles.spotlightMeChip}>
                              <Text style={styles.spotlightMeText}>
                                {youLabel}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        {focusedEntry.username ? (
                          <Text
                            style={styles.spotlightHandle}
                            numberOfLines={1}
                          >
                            @{focusedEntry.username}
                          </Text>
                        ) : null}
                      </View>
                      {focusedEntry.rank === 1 ? (
                        <SpringPressable
                          onPress={() => handleSelectPodium(1, focusedEntry)}
                          scaleTo={0.9}
                          haptic={false}
                          accessibilityLabel={pick(
                            'Rayakan juara',
                            'Celebrate champion'
                          )}
                          style={styles.cheerBtn}
                        >
                          <Ionicons name="sparkles" size={13} color="#422006" />
                          <Text style={styles.cheerBtnText}>
                            {pick('Rayakan', 'Cheer')}
                          </Text>
                        </SpringPressable>
                      ) : null}
                    </View>

                    <View style={styles.spotlightMetrics}>
                      <View style={styles.spotlightMetric}>
                        <Text style={styles.spotlightMetricVal}>
                          {focusedEntry.total_units}
                        </Text>
                        <Text style={styles.spotlightMetricLbl}>
                          {pick('Porsi selamat', 'Portions saved')}
                        </Text>
                      </View>
                      <View style={styles.spotlightDivider} />
                      <View style={styles.spotlightMetric}>
                        <Text style={styles.spotlightMetricValGreen}>
                          {formatCo2(focusedEntry.total_units)}
                        </Text>
                        <Text style={styles.spotlightMetricLbl}>
                          {pick('CO₂ dicegah', 'CO₂ prevented')}
                        </Text>
                      </View>
                      <View style={styles.spotlightDivider} />
                      <View style={styles.spotlightMetric}>
                        <Text style={styles.spotlightMetricVal}>
                          {focusedEntry.completed_count}
                        </Text>
                        <Text style={styles.spotlightMetricLbl}>
                          {completedUnitLabel}
                        </Text>
                      </View>
                    </View>
                  </View>
                ) : null}
              </View>
            </View>

            {/* Current User's Personal Rank Card */}
            {myEntry ? (
              <Card
                style={[
                  styles.myRankCard,
                  { borderColor: theme.primary },
                ]}
              >
                <View style={styles.myRankRow}>
                  <View style={styles.myRankLeft}>
                    {myEntry.rank <= 3 ? (
                      <RankMedal3D
                        rank={myEntry.rank as MedalRank}
                        size={38}
                        interactive
                        onPress={() => {
                          if (myEntry.rank === 1) {
                            setConfettiKey((k) => k + 1);
                          }
                        }}
                      />
                    ) : (
                      <View
                        style={[
                          styles.myRankBadge,
                          { backgroundColor: theme.secondary },
                        ]}
                      >
                        <Text
                          style={[
                            styles.myRankBadgeText,
                            { color: theme.primary },
                          ]}
                        >
                          #{myEntry.rank}
                        </Text>
                      </View>
                    )}

                    <View style={styles.myRankCopy}>
                      <View style={styles.myRankLabelRow}>
                        <Text
                          style={[
                            styles.myRankKicker,
                            { color: theme.primary },
                          ]}
                        >
                          {pick('Peringkat kamu', 'Your ranking')}
                        </Text>
                        <View
                          style={[
                            styles.myRankCo2Pill,
                            { backgroundColor: theme.freshSoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.myRankCo2Text,
                              { color: theme.freshInk },
                            ]}
                          >
                            {formatCo2(myEntry.total_units)} CO₂
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[styles.myRankName, { color: theme.text }]}
                        numberOfLines={1}
                      >
                        {myEntry.organization_name}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.myRankStatRight}>
                    <Text
                      style={[styles.myRankUnits, { color: theme.text }]}
                      numberOfLines={1}
                    >
                      {myEntry.total_units}
                    </Text>
                    <Text
                      style={[
                        styles.myRankUnitsSub,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {portionUnitLabel}
                    </Text>
                  </View>
                </View>

                {myEntry.rank === 1 && myEntry.total_units > 0 ? (
                  <View
                    style={[
                      styles.myRankBanner,
                      { backgroundColor: theme.soonSoft },
                    ]}
                  >
                    <Ionicons name="trophy" size={14} color={theme.soonInk} />
                    <Text
                      style={[
                        styles.myRankBannerText,
                        { color: theme.soonInk },
                      ]}
                    >
                      {pick(
                        'Kamu sedang memimpin papan peringkat! Pertahankan aksimu.',
                        'You are leading the board! Keep saving food.'
                      )}
                    </Text>
                  </View>
                ) : entryAboveMe ? (
                  <View style={styles.overtakeWrap}>
                    <View style={styles.overtakeHeader}>
                      <Text
                        style={[
                          styles.overtakeText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {pick(
                          `+${gapToNext} porsi lagi untuk menyalip ke peringkat #${myEntry.rank - 1}`,
                          `+${gapToNext} more portions to reach #${myEntry.rank - 1}`
                        )}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.overtakeTrack,
                        { backgroundColor: theme.muted },
                      ]}
                    >
                      <View
                        style={[
                          styles.overtakeFill,
                          {
                            backgroundColor: theme.primary,
                            width: `${Math.round(overtakeRatio * 100)}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.myRankBanner,
                      { backgroundColor: theme.secondary },
                    ]}
                  >
                    <Ionicons
                      name="sparkles-outline"
                      size={14}
                      color={theme.primary}
                    />
                    <Text
                      style={[
                        styles.myRankBannerText,
                        { color: theme.secondaryForeground },
                      ]}
                    >
                      {activeRole === 'provider'
                        ? pick(
                            'Selesaikan donasi pertamamu untuk mulai naik peringkat!',
                            'Complete your first donation to start climbing!'
                          )
                        : pick(
                            'Selesaikan penjemputan pertamamu untuk mulai naik peringkat!',
                            'Complete your first pickup to start climbing!'
                          )}
                    </Text>
                  </View>
                )}
              </Card>
            ) : null}

            {/* Ranked List (#4 and beyond) */}
            {restEntries.length > 0 ? (
              <View style={styles.listSection}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {pick('Peringkat berikutnya', 'Next in rankings')}
                </Text>

                <View style={styles.rankList}>
                  {restEntries.map((item) => {
                    const isMe = item.user_id === userId;
                    return (
                      <View
                        key={item.user_id}
                        style={[
                          styles.rankRow,
                          {
                            backgroundColor: isMe
                              ? theme.secondary
                              : theme.card,
                            borderColor: isMe ? theme.primary : theme.border,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.rankNumBox,
                            {
                              backgroundColor: isMe
                                ? theme.primary
                                : theme.muted,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.rankNumText,
                              {
                                color: isMe
                                  ? theme.primaryForeground
                                  : theme.textSecondary,
                              },
                            ]}
                          >
                            #{item.rank}
                          </Text>
                        </View>

                        {item.avatar_url ? (
                          <Image
                            source={item.avatar_url}
                            cachePolicy="memory-disk"
                            contentFit="cover"
                            style={styles.rowAvatar}
                          />
                        ) : (
                          <View
                            style={[
                              styles.rowAvatarFallback,
                              { backgroundColor: theme.muted },
                            ]}
                          >
                            <Text
                              style={[
                                styles.rowInitials,
                                { color: theme.primary },
                              ]}
                            >
                              {getInitials(item.organization_name)}
                            </Text>
                          </View>
                        )}

                        <View style={styles.rowCopy}>
                          <View style={styles.rowNameLine}>
                            <Text
                              style={[styles.rowName, { color: theme.text }]}
                              numberOfLines={1}
                            >
                              {item.organization_name}
                            </Text>
                            {isMe ? (
                              <View
                                style={[
                                  styles.rowMePill,
                                  { backgroundColor: theme.primary },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.rowMeText,
                                    { color: theme.primaryForeground },
                                  ]}
                                >
                                  {youLabel}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                          <Text
                            style={[
                              styles.rowMeta,
                              { color: theme.textSecondary },
                            ]}
                            numberOfLines={1}
                          >
                            {item.completed_count} {completedUnitLabel} ·{' '}
                            {formatCo2(item.total_units)} CO₂
                          </Text>
                        </View>

                        <View style={styles.rowRight}>
                          <Text
                            style={[styles.rowUnits, { color: theme.text }]}
                          >
                            {item.total_units}
                          </Text>
                          <Text
                            style={[
                              styles.rowUnitsLabel,
                              { color: theme.textSecondary },
                            ]}
                          >
                            {portionUnitLabel}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.infoNote,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <View
                  style={[
                    styles.infoNoteIcon,
                    { backgroundColor: theme.freshSoft },
                  ]}
                >
                  <Ionicons name="leaf" size={16} color={theme.fresh} />
                </View>
                <Text
                  style={[styles.infoNoteText, { color: theme.textSecondary }]}
                >
                  {pick(
                    'Setiap porsi yang berhasil disalurkan otomatis tercatat dan menghitung penghematan emisi CO₂.',
                    'Every delivered portion is tracked automatically along with estimated CO₂ emissions prevented.'
                  )}
                </Text>
              </View>
            )}
          </>
        )}
      </Screen>

      <ConfettiBurst burstKey={confettiKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  /* Role Switcher */
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segmentBtnActive: {
    ...Platform.select({
      ios: {
        shadowColor: '#0E3075',
        shadowOpacity: 0.08,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      android: {
        elevation: 2,
      },
      default: {
        boxShadow: '0 2px 8px rgba(14, 48, 117, 0.08)',
      },
    }),
  },
  segmentText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 13,
    letterSpacing: -0.15,
  },

  /* Error Banner */
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  errorText: {
    flex: 1,
    fontFamily: jakartaFont('semibold'),
    fontSize: 13,
  },

  /* Empty State */
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 10,
  },
  emptyIconBox: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 17,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 290,
  },

  /* Festive Championship Gala Podium Arena */
  podiumArena: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 225, 105, 0.34)',
    backgroundColor: '#1A0F38',
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#2A1454',
        shadowOpacity: 0.28,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      },
      android: {
        elevation: 8,
      },
      default: {
        boxShadow: '0 12px 28px rgba(26, 15, 56, 0.28)',
      },
    }),
  },
  podiumCardContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 14,
  },
  podiumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  podiumHeaderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 225, 105, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 225, 105, 0.44)',
  },
  podiumHeaderBadgeText: {
    color: '#FFF3B0',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 11.5,
    letterSpacing: -0.1,
  },
  podiumTotalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 8, 36, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(134, 239, 172, 0.34)',
  },
  podiumTotalText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 11.5,
  },

  /* 3-Step Podium Stage */
  podiumBlockGroup: {
    paddingTop: 6,
  },
  podiumStage: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 7,
  },
  stagePlinthTop: {
    height: 7,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: 'rgba(255, 225, 105, 0.28)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 243, 176, 0.55)',
    marginTop: -2,
    marginHorizontal: -2,
  },
  stagePlinthBottom: {
    height: 7,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    backgroundColor: 'rgba(12, 6, 28, 0.6)',
    marginHorizontal: -6,
  },
  podiumCol: {
    flex: 1,
    minWidth: 0,
  },
  podiumColCenter: {
    flex: 1.14,
  },
  podiumPressable: {
    alignItems: 'center',
    width: '100%',
    gap: 8,
  },
  podiumHeroTop: {
    alignItems: 'center',
    width: '100%',
    gap: 5,
  },
  crownWrap: {
    marginBottom: -3,
  },
  avatarGlowHost: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  championAura: {
    position: 'absolute',
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: 'rgba(255, 225, 105, 0.22)',
  },
  podiumAvatarRing: {
    borderWidth: 2.4,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  podiumAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  podiumInitials: {
    fontFamily: jakartaFont('extrabold'),
    letterSpacing: -0.3,
  },
  podiumYouPill: {
    position: 'absolute',
    bottom: -6,
    backgroundColor: '#FFE169',
    paddingHorizontal: 6.5,
    paddingVertical: 1.5,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#1A0F38',
  },
  podiumYouText: {
    color: '#422006',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 9,
    letterSpacing: -0.1,
  },
  podiumName: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 12,
    letterSpacing: -0.2,
    textAlign: 'center',
    marginTop: 2,
    paddingHorizontal: 2,
  },
  podiumNameFirst: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 13.5,
  },
  podiumNameMuted: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontFamily: jakartaFont('semibold'),
  },
  podiumUnitsPill: {
    paddingHorizontal: 8.5,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  podiumUnitsText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 10.5,
  },
  podiumUnitsTextFirst: {
    fontFamily: jakartaFont('extrabold'),
  },

  /* 3D Metallic Podium Block */
  pedestal: {
    width: '100%',
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pedestalSurfaceClip: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    overflow: 'hidden',
  },
  pedestalLedge: {
    height: 9,
    width: '100%',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.55)',
    zIndex: 2,
  },
  pedestalUpperGloss: {
    position: 'absolute',
    top: 9,
    left: 0,
    right: 0,
    height: '42%',
    opacity: 0.7,
  },
  pedestalLowerShade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '44%',
    opacity: 0.65,
  },
  pedestalSheenBar: {
    position: 'absolute',
    top: -10,
    left: -18,
    right: -18,
    height: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    transform: [{ rotate: '-16deg' }, { translateY: 28 }],
  },
  pedestalMedalWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 5,
    zIndex: 2,
  },
  pedestalGhostNum: {
    color: 'rgba(255, 255, 255, 0.34)',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 20,
    letterSpacing: -0.5,
  },

  /* Spotlight Detail Box */
  spotlightBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 225, 105, 0.28)',
    backgroundColor: 'rgba(15, 8, 36, 0.58)',
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 10,
  },
  spotlightTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  spotlightIdentity: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  spotlightTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  spotlightRank: {
    color: '#FFE169',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 14,
  },
  spotlightName: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 14.5,
    letterSpacing: -0.2,
  },
  spotlightMeChip: {
    backgroundColor: 'rgba(255, 225, 105, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 225, 105, 0.45)',
    paddingHorizontal: 6.5,
    paddingVertical: 1.5,
    borderRadius: 999,
  },
  spotlightMeText: {
    color: '#FFF3B0',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 10,
  },
  spotlightHandle: {
    color: 'rgba(255, 255, 255, 0.68)',
    fontFamily,
    fontSize: 11.5,
  },
  cheerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: 999,
    backgroundColor: '#FFE169',
    borderWidth: 1,
    borderColor: '#FFF6B8',
  },
  cheerBtnText: {
    color: '#422006',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 11.5,
  },
  spotlightMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  spotlightMetric: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  spotlightMetricVal: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 15,
    letterSpacing: -0.3,
  },
  spotlightMetricValGreen: {
    color: '#86EFAC',
    fontFamily: jakartaFont('extrabold'),
    fontSize: 15,
    letterSpacing: -0.3,
  },
  spotlightMetricLbl: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontFamily,
    fontSize: 11,
  },
  spotlightDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },

  /* Personal Rank Card */
  myRankCard: {
    padding: 15,
    gap: 11,
  },
  myRankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  myRankLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    minWidth: 0,
  },
  myRankBadge: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  myRankBadgeText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 15,
    letterSpacing: -0.3,
  },
  myRankCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  myRankLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  myRankKicker: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 11.5,
    letterSpacing: -0.1,
  },
  myRankCo2Pill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  myRankCo2Text: {
    fontFamily: jakartaFont('bold'),
    fontSize: 10.5,
  },
  myRankName: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 15.5,
    letterSpacing: -0.25,
  },
  myRankStatRight: {
    alignItems: 'flex-end',
  },
  myRankUnits: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 21,
    lineHeight: 24,
    letterSpacing: -0.5,
  },
  myRankUnitsSub: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 11,
  },
  myRankBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8.5,
    borderRadius: 12,
  },
  myRankBannerText: {
    flex: 1,
    fontFamily: jakartaFont('semibold'),
    fontSize: 12.5,
    lineHeight: 17.5,
  },
  overtakeWrap: {
    gap: 6,
  },
  overtakeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  overtakeText: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 12.5,
  },
  overtakeTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  overtakeFill: {
    height: '100%',
    borderRadius: 999,
  },

  /* Ranked List (#4+) */
  listSection: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 17,
    letterSpacing: -0.35,
  },
  rankList: {
    gap: 9,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 18,
    borderWidth: 1,
  },
  rankNumBox: {
    minWidth: 34,
    height: 30,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankNumText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 12.5,
    letterSpacing: -0.2,
  },
  rowAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  rowAvatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowInitials: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 13.5,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowName: {
    flexShrink: 1,
    fontFamily: jakartaFont('bold'),
    fontSize: 14.5,
    letterSpacing: -0.2,
  },
  rowMePill: {
    paddingHorizontal: 6.5,
    paddingVertical: 1.5,
    borderRadius: 999,
  },
  rowMeText: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 10,
  },
  rowMeta: {
    fontFamily,
    fontSize: 12,
  },
  rowRight: {
    alignItems: 'flex-end',
  },
  rowUnits: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 16,
    letterSpacing: -0.3,
  },
  rowUnitsLabel: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 11,
  },

  /* Bottom Info Note */
  infoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
  },
  infoNoteIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoNoteText: {
    flex: 1,
    fontFamily,
    fontSize: 12.5,
    lineHeight: 18,
  },
});
