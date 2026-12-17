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
  const heroBg = isDark ? '#17325C' : theme.primary;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: heroBg,
          borderColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.26)',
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
            <Stop offset="0%" stopColor={isDark ? '#0D2042' : '#0E3D9E'} />
            <Stop offset="54%" stopColor={isDark ? '#153363' : '#185DDC'} />
            <Stop offset="100%" stopColor={isDark ? '#214A8B' : '#3280FA'} />
          </LinearGradient>
          <RadialGradient id={glowId} cx="90%" cy="18%" r="55%">
            <Stop
              offset="0%"
              stopColor={isDark ? '#60A5FA' : '#FFEBB7'}
              stopOpacity={isDark ? 0.22 : 0.3}
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#60A5FA' : '#FFEBB7'}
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

  return (
    <View
      style={[
        styles.glassStrip,
        !liquidGlass && {
          backgroundColor: isDark ? 'rgba(6, 18, 42, 0.44)' : 'rgba(8, 30, 84, 0.28)',
        },
        Platform.OS === 'web' && !liquidGlass ? styles.glassWebBlur : null,
        style,
      ]}
    >
      {liquidGlass ? (
        <GlassView
          glassEffectStyle="clear"
          colorScheme="dark"
          tintColor={isDark ? 'rgba(6, 18, 42, 0.42)' : 'rgba(8, 30, 86, 0.26)'}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      ) : null}
      <View pointerEvents="none" style={styles.glassSpecular} />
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
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#041230',
        shadowOpacity: 0.24,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: {
        elevation: 3,
      },
      default: {
        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.34), 0 6px 14px rgba(4, 18, 48, 0.2)',
      },
    }),
  },
  glassWebBlur: {
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
  } as ViewStyle,
  glassSpecular: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.44)',
  },
  glassInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
});
