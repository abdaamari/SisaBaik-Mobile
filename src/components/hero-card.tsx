import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useId, useMemo, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

function useLiquidGlassAvailable() {
  return useMemo(() => {
    if (Platform.OS !== 'ios') return false;
    try {
      return isLiquidGlassAvailable();
    } catch {
      return false;
    }
  }, []);
}

export function HeroCard({
  children,
  style,
  contentStyle,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `heroGrad_${uid}`;
  const glowId = `heroGlow_${uid}`;
  const heroBg = isDark ? '#1746AB' : theme.primary;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: heroBg,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.26)',
        },
        isDark ? styles.shadowDark : styles.shadowLight,
        style,
      ]}
    >
      <Svg
        pointerEvents="none"
        width="100%"
        height="100%"
        viewBox="0 0 360 180"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={isDark ? '#0E265E' : '#0E3D9E'} />
            <Stop offset="54%" stopColor={isDark ? '#1746AB' : '#185DDC'} />
            <Stop offset="100%" stopColor={isDark ? '#2563EB' : '#3280FA'} />
          </LinearGradient>
          <RadialGradient id={glowId} cx="90%" cy="18%" r="55%">
            <Stop
              offset="0%"
              stopColor={isDark ? '#7CC4FF' : '#FFEBB7'}
              stopOpacity={isDark ? 0.26 : 0.3}
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#7CC4FF' : '#FFEBB7'}
              stopOpacity={0}
            />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={360} height={180} fill={`url(#${gradId})`} />
        <Rect x={0} y={0} width={360} height={180} fill={`url(#${glowId})`} />
        <Path
          d="M-10 146 C 65 102, 175 172, 275 118 C 318 95, 344 84, 370 94"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={isDark ? 0.09 : 0.15}
          strokeWidth={1.25}
        />
        <Path
          d="M-10 170 C 80 128, 198 184, 306 134 C 336 120, 354 114, 370 120"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={isDark ? 0.06 : 0.1}
          strokeWidth={1}
        />
        <Circle cx={328} cy={28} r={54} fill="#FFFFFF" fillOpacity={isDark ? 0.04 : 0.07} />
      </Svg>

      <View style={[styles.content, contentStyle]}>{children}</View>
    </View>
  );
}

export function HeroGlassStrip({
  children,
  style,
  contentStyle,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const isDark = useColorScheme() === 'dark';
  const liquidGlass = useLiquidGlassAvailable();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const fillGradId = `glassFill_${uid}`;
  const sheenGradId = `glassSheen_${uid}`;
  const rimGradId = `glassRim_${uid}`;

  const isAndroid = Platform.OS === 'android';

  return (
    <View
      style={[
        styles.glassStrip,
        {
          borderColor: isDark
            ? 'rgba(196, 224, 255, 0.28)'
            : 'rgba(255, 255, 255, 0.42)',
        },
        isAndroid && {
          backgroundColor: isDark
            ? 'rgba(255, 255, 255, 0.12)'
            : 'rgba(255, 255, 255, 0.18)',
        },
        Platform.OS === 'web' && !liquidGlass ? styles.glassWebBlur : null,
        style,
      ]}
    >
      {liquidGlass ? (
        <GlassView
          glassEffectStyle="clear"
          colorScheme={isDark ? 'dark' : 'light'}
          tintColor={
            isDark
              ? 'rgba(170, 208, 255, 0.14)'
              : 'rgba(255, 255, 255, 0.16)'
          }
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      ) : null}

      {isAndroid ? (
        <View
          pointerEvents="none"
          style={[
            styles.androidTopRim,
            {
              backgroundColor: isDark
                ? 'rgba(255, 255, 255, 0.28)'
                : 'rgba(255, 255, 255, 0.46)',
            },
          ]}
        />
      ) : (
        /* Luminous frosted-crystal gradient + diagonal glass sheen */
        <Svg
          pointerEvents="none"
          width="100%"
          height="100%"
          viewBox="0 0 320 64"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id={fillGradId} x1="0" y1="0" x2="0" y2="1">
              <Stop
                offset="0%"
                stopColor="#FFFFFF"
                stopOpacity={liquidGlass ? (isDark ? 0.14 : 0.22) : isDark ? 0.18 : 0.28}
              />
              <Stop
                offset="48%"
                stopColor="#E8F2FF"
                stopOpacity={liquidGlass ? (isDark ? 0.06 : 0.1) : isDark ? 0.09 : 0.14}
              />
              <Stop
                offset="100%"
                stopColor="#B8D8FF"
                stopOpacity={liquidGlass ? (isDark ? 0.08 : 0.12) : isDark ? 0.12 : 0.18}
              />
            </LinearGradient>
            <LinearGradient id={sheenGradId} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.24 : 0.34} />
              <Stop offset="45%" stopColor="#FFFFFF" stopOpacity={0.05} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={rimGradId} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.05} />
              <Stop offset="25%" stopColor="#FFFFFF" stopOpacity={0.78} />
              <Stop offset="75%" stopColor="#FFFFFF" stopOpacity={0.65} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.05} />
            </LinearGradient>
          </Defs>

          <Rect x={0} y={0} width={320} height={64} fill={`url(#${fillGradId})`} />
          {/* Soft upper-left curved glass reflection */}
          <Path
            d="M0 0 H215 C175 26, 98 38, 0 42 Z"
            fill={`url(#${sheenGradId})`}
          />
          {/* Crisp top specular edge */}
          <Rect x={0} y={0} width={320} height={1.4} fill={`url(#${rimGradId})`} />
        </Svg>
      )}

      <View style={[styles.glassInner, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  content: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 11,
  },
  shadowLight: {
    ...Platform.select({
      ios: {
        shadowColor: '#10409E',
        shadowOpacity: 0.22,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
      },
      android: {
        elevation: 7,
      },
      default: {
        boxShadow: '0 10px 24px rgba(18, 72, 184, 0.22)',
      },
    }),
  },
  shadowDark: {
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.34,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
      },
      android: {
        elevation: 7,
      },
      default: {
        boxShadow: '0 10px 24px rgba(0, 0, 0, 0.34)',
      },
    }),
  },
  glassStrip: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#061A4A',
        shadowOpacity: 0.2,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
      },
      android: {},
      default: {
        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.52), 0 6px 16px rgba(6, 26, 74, 0.2)',
      },
    }),
  },
  androidTopRim: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
  },
  glassWebBlur: {
    backdropFilter: 'blur(18px) saturate(160%)',
    WebkitBackdropFilter: 'blur(18px) saturate(160%)',
  } as ViewStyle,
  glassInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
