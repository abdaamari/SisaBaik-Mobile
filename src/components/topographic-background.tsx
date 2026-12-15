import { memo, useId, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';

type Placement = 'topRight' | 'bottomLeft';

export function TopographicBackground({
  children,
  placement = 'topRight',
  style,
}: {
  children: ReactNode;
  placement?: Placement;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.container, style]}>
      <ContourLines placement={placement} />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const ContourLines = memo(function ContourLines({ placement }: { placement: Placement }) {
  const theme = useTheme();
  const gradientId = `topographic-${useId().replace(/:/g, '')}`;
  const placementStyle = placement === 'topRight' ? styles.topRight : styles.bottomLeft;

  return (
    <Svg
      pointerEvents="none"
      width={390}
      height={310}
      viewBox="0 0 390 310"
      style={[styles.pattern, placementStyle]}
    >
      <Defs>
        <LinearGradient id={gradientId} x1="0%" y1="100%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor={theme.foreground} stopOpacity={0} />
          <Stop offset="38%" stopColor={theme.foreground} stopOpacity={0.025} />
          <Stop offset="78%" stopColor={theme.foreground} stopOpacity={0.06} />
          <Stop offset="100%" stopColor={theme.foreground} stopOpacity={0.012} />
        </LinearGradient>
      </Defs>
      <Path
        d="M 408 -18 C 372 1 337 4 318 26 C 296 52 337 69 330 92 C 322 119 279 116 269 142 C 257 173 305 184 301 211 C 297 239 265 264 281 323"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={0.9}
      />
      <Path
        d="M 384 -24 C 350 -4 322 1 300 20 C 274 43 310 63 307 86 C 304 110 260 112 247 137 C 232 167 278 179 277 207 C 276 238 245 264 258 321"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={0.8}
      />
      <Path
        d="M 358 -28 C 329 -10 295 -6 275 14 C 252 37 284 55 280 78 C 275 104 236 105 224 132 C 211 161 252 174 253 201 C 254 233 225 263 237 319"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={1}
      />
      <Path
        d="M 331 -32 C 303 -16 272 -12 251 8 C 228 30 256 47 253 72 C 250 96 211 100 200 125 C 187 154 226 169 228 194 C 231 228 202 259 215 315"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={0.8}
      />
      <Path
        d="M 302 -38 C 274 -22 246 -17 226 3 C 204 24 229 40 226 64 C 223 89 187 94 176 119 C 163 147 198 161 202 188 C 206 220 181 251 191 309"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={0.9}
      />
      <Path
        d="M 272 -42 C 247 -27 218 -23 199 -3 C 178 18 201 33 198 57 C 194 82 161 87 149 111 C 136 138 170 153 174 180 C 179 211 155 242 166 303"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={0.75}
      />
      <Path
        d="M 241 -46 C 216 -32 191 -27 172 -8 C 152 12 173 27 169 51 C 165 75 135 80 123 104 C 110 130 140 145 145 171 C 151 202 129 235 138 296"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={0.85}
      />
    </Svg>
  );
});

const styles = StyleSheet.create({
  container: { position: 'relative', overflow: 'hidden' },
  content: { position: 'relative', zIndex: 1 },
  pattern: { position: 'absolute' },
  topRight: { top: -20, right: -110 },
  bottomLeft: { bottom: -20, left: -110, transform: [{ scaleX: -1 }, { scaleY: -1 }] },
});
