import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useColorScheme } from '@/hooks/use-color-scheme';

/**
 * Soft Ambient Mesh background shared across app screens.
 * Uses subtle radial gradients tuned for SisaBaik's light and dark palettes
 * so white/elevated cards pop cleanly without hurting text legibility.
 */
export const AppBackground = memo(function AppBackground() {
  const isDark = useColorScheme() === 'dark';
  const linePrimary = isDark ? '#4F8CFF' : '#185DDC';
  const lineWarm = isDark ? '#FDE68A' : '#C98A1A';
  const lineMint = isDark ? '#34D399' : '#218D50';

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 390 844"
        preserveAspectRatio="xMidYMid slice"
      >
        <Defs>
          <RadialGradient id="sisabaik-bg-blue" cx="90%" cy="6%" r="60%" fx="90%" fy="6%">
            <Stop offset="0%" stopColor={isDark ? '#2563EB' : '#185DDC'} stopOpacity={isDark ? 0.16 : 0.14} />
            <Stop offset="52%" stopColor={isDark ? '#1D4ED8' : '#5E97F6'} stopOpacity={isDark ? 0.05 : 0.05} />
            <Stop offset="100%" stopColor={isDark ? '#090C12' : '#F6F9FF'} stopOpacity={0} />
          </RadialGradient>

          <RadialGradient id="sisabaik-bg-warm" cx="6%" cy="38%" r="54%" fx="6%" fy="38%">
            <Stop offset="0%" stopColor={isDark ? '#D97706' : '#FFE4A3'} stopOpacity={isDark ? 0.07 : 0.42} />
            <Stop offset="52%" stopColor={isDark ? '#B45309' : '#FFEBB7'} stopOpacity={isDark ? 0.025 : 0.15} />
            <Stop offset="100%" stopColor={isDark ? '#090C12' : '#F6F9FF'} stopOpacity={0} />
          </RadialGradient>

          <RadialGradient id="sisabaik-bg-mint" cx="88%" cy="88%" r="56%" fx="88%" fy="88%">
            <Stop offset="0%" stopColor={isDark ? '#10B981' : '#218D50'} stopOpacity={isDark ? 0.09 : 0.09} />
            <Stop offset="54%" stopColor={isDark ? '#059669' : '#7AD3A0'} stopOpacity={isDark ? 0.03 : 0.035} />
            <Stop offset="100%" stopColor={isDark ? '#090C12' : '#F6F9FF'} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Rect x="0" y="0" width="390" height="844" fill="url(#sisabaik-bg-blue)" />
        <Rect x="0" y="0" width="390" height="844" fill="url(#sisabaik-bg-warm)" />
        <Rect x="0" y="0" width="390" height="844" fill="url(#sisabaik-bg-mint)" />

        {/* Rich layered flowing abstract contour lines */}
        <G fill="none" strokeLinecap="round">
          {/* Top sweeping blue ribbon (4 parallel contours) */}
          <Path
            d="M-50 88 C 52 24, 166 146, 286 64 C 344 26, 386 16, 440 42"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.1 : 0.085}
            strokeWidth={1.5}
          />
          <Path
            d="M-50 112 C 62 48, 174 170, 294 88 C 350 50, 390 40, 440 66"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.08 : 0.065}
            strokeWidth={1.25}
          />
          <Path
            d="M-40 136 C 72 72, 184 194, 304 112 C 356 76, 394 64, 440 88"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.06 : 0.05}
            strokeWidth={1.05}
          />
          <Path
            d="M-30 160 C 82 98, 196 218, 316 138 C 364 104, 398 92, 440 112"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.042 : 0.036}
            strokeWidth={0.9}
          />

          {/* Upper-mid diagonal organic arc */}
          <Path
            d="M-50 256 C 42 292, 134 210, 248 258 C 324 290, 384 262, 440 226"
            stroke={lineMint}
            strokeOpacity={isDark ? 0.085 : 0.075}
            strokeWidth={1.3}
          />
          <Path
            d="M-50 278 C 48 314, 142 232, 256 280 C 330 310, 388 284, 440 248"
            stroke={lineMint}
            strokeOpacity={isDark ? 0.055 : 0.05}
            strokeWidth={1.0}
          />

          {/* Mid-left warm sweeping ribbon (4 parallel contours) */}
          <Path
            d="M-50 368 C 44 316, 128 418, 236 388 C 318 364, 372 318, 440 344"
            stroke={lineWarm}
            strokeOpacity={isDark ? 0.095 : 0.11}
            strokeWidth={1.45}
          />
          <Path
            d="M-50 392 C 52 340, 138 442, 246 412 C 326 388, 378 342, 440 368"
            stroke={lineWarm}
            strokeOpacity={isDark ? 0.07 : 0.08}
            strokeWidth={1.15}
          />
          <Path
            d="M-50 416 C 60 364, 148 466, 256 436 C 334 412, 384 368, 440 392"
            stroke={lineWarm}
            strokeOpacity={isDark ? 0.048 : 0.055}
            strokeWidth={0.95}
          />
          <Path
            d="M-40 440 C 68 390, 158 488, 266 458 C 342 436, 390 394, 440 416"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.045 : 0.04}
            strokeWidth={0.85}
          />

          {/* Lower-mid sweeping blue counter-wave */}
          <Path
            d="M-50 546 C 56 594, 154 492, 274 554 C 340 588, 390 568, 440 532"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.085 : 0.07}
            strokeWidth={1.35}
          />
          <Path
            d="M-50 570 C 64 618, 162 516, 282 578 C 346 610, 394 592, 440 556"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.058 : 0.048}
            strokeWidth={1.05}
          />
          <Path
            d="M-40 594 C 72 640, 170 540, 290 600 C 352 632, 398 614, 440 580"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.04 : 0.032}
            strokeWidth={0.85}
          />

          {/* Bottom flowing mint & blue ribbon (4 parallel contours) */}
          <Path
            d="M-50 688 C 62 744, 168 624, 286 686 C 346 718, 388 712, 440 684"
            stroke={lineMint}
            strokeOpacity={isDark ? 0.095 : 0.085}
            strokeWidth={1.45}
          />
          <Path
            d="M-50 712 C 70 768, 176 648, 294 710 C 352 740, 392 736, 440 708"
            stroke={lineMint}
            strokeOpacity={isDark ? 0.07 : 0.06}
            strokeWidth={1.15}
          />
          <Path
            d="M-50 736 C 78 792, 184 672, 302 734 C 358 764, 396 758, 440 732"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.06 : 0.05}
            strokeWidth={1.0}
          />
          <Path
            d="M-40 760 C 86 814, 192 696, 310 758 C 364 786, 402 780, 440 756"
            stroke={linePrimary}
            strokeOpacity={isDark ? 0.042 : 0.035}
            strokeWidth={0.85}
          />

          {/* Subtle concentric geometric accent rings at corners */}
          <Circle cx={356} cy={78} r={74} stroke={linePrimary} strokeOpacity={isDark ? 0.06 : 0.05} strokeWidth={1} />
          <Circle cx={356} cy={78} r={106} stroke={linePrimary} strokeOpacity={isDark ? 0.04 : 0.035} strokeWidth={0.9} />
          <Circle cx={28} cy={470} r={66} stroke={lineWarm} strokeOpacity={isDark ? 0.055 : 0.065} strokeWidth={1} />
          <Circle cx={344} cy={776} r={82} stroke={lineMint} strokeOpacity={isDark ? 0.065 : 0.055} strokeWidth={1} />
        </G>

        {/* Fine floating accent dots */}
        <G>
          <Circle cx={62} cy={142} r={2.4} fill={linePrimary} fillOpacity={isDark ? 0.16 : 0.14} />
          <Circle cx={314} cy={214} r={2} fill={lineMint} fillOpacity={isDark ? 0.16 : 0.15} />
          <Circle cx={88} cy={352} r={2.6} fill={lineWarm} fillOpacity={isDark ? 0.16 : 0.2} />
          <Circle cx={336} cy={468} r={2.2} fill={linePrimary} fillOpacity={isDark ? 0.15 : 0.13} />
          <Circle cx={52} cy={622} r={2.4} fill={lineMint} fillOpacity={isDark ? 0.15 : 0.14} />
          <Circle cx={292} cy={748} r={2.5} fill={linePrimary} fillOpacity={isDark ? 0.16 : 0.14} />
        </G>
      </Svg>
    </View>
  );
});
