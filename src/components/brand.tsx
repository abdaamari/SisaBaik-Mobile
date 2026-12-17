import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function BrandMark({
  size = 24,
  color,
  heartColor,
}: {
  size?: number;
  color?: string;
  heartColor?: string;
}) {
  const theme = useTheme();
  const fill = color ?? theme.primary;
  const heart = heartColor ?? theme.background;
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44">
      <Path
        fill={fill}
        d="M2 21Q2 19 4 19H40Q42 19 42 21C41 30 35 37 26 38H18C9 37 3 30 2 21ZM20 16C11 17 6 12 5 4Q19 3 20 16ZM23 16Q24 1 40 1Q40 16 23 16Z"
      />
      <Path
        fill={heart}
        d="M22 34C20 32 14 29 15 25C16 22 20 22 22 25C24 22 28 22 29 25C30 29 24 32 22 34Z"
      />
    </Svg>
  );
}

export function Brand() {
  const theme = useTheme();
  return (
    <View style={styles.brand}>
      <BrandMark size={40} color={theme.primary} heartColor={theme.background} />
      <Text style={[styles.name, { color: theme.foreground }]}>
        Sisa<Text style={{ color: theme.primary }}>Baik</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  name: { fontFamily: jakartaFont('extrabold'), fontSize: 26, letterSpacing: -1.2 },
});
