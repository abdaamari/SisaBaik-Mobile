import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#142844',
    foreground: '#102748',
    background: '#F6F9FF',
    textSecondary: '#52647C',
    mutedForeground: '#52647C',
    card: '#FFFFFF',
    primary: '#185DDC',
    primaryForeground: '#FFFFFF',
    secondary: '#DFECFF',
    secondaryForeground: '#134DAF',
    muted: '#EDF3FB',
    accent: '#FFEBB7',
    accentForeground: '#593E0B',
    border: '#DCE5F2',
    input: '#C5D3E6',
    ring: '#185DDC',
    destructive: '#C22F17',
    destructiveSoft: '#FDE4DE',
    destructiveInk: '#B32A14',
    fresh: '#218D50',
    freshSoft: '#E2F6E9',
    freshInk: '#12663A',
    soon: '#F2B01E',
    soonSoft: '#FDF0CF',
    soonInk: '#7A4F00',
    urgent: '#D4351C',
    urgentSoft: '#FDE4DE',
    urgentInk: '#B32A14',
  },
  dark: {
    text: '#EEF5FF',
    foreground: '#F5F9FF',
    background: '#0B1629',
    textSecondary: '#B4C5DC',
    mutedForeground: '#B4C5DC',
    card: '#14243D',
    primary: '#84B8FF',
    primaryForeground: '#071D3E',
    secondary: '#1E3962',
    secondaryForeground: '#C3DDFF',
    muted: '#1A3050',
    accent: '#493817',
    accentForeground: '#FFE7A9',
    border: '#2C4263',
    input: '#4E668B',
    ring: '#84B8FF',
    destructive: '#FF7A62',
    destructiveSoft: '#3D1812',
    destructiveInk: '#FF9A86',
    fresh: '#81DB9F',
    freshSoft: '#1E4830',
    freshInk: '#ACF0BE',
    soon: '#F5B93A',
    soonSoft: '#3A2D0C',
    soonInk: '#F5C96A',
    urgent: '#FF6B50',
    urgentSoft: '#3D1812',
    urgentInk: '#FF9A86',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Theme = {
  radius: 14,
  radiusXL: 22,
} as const;

export const fontFamily = 'PlusJakartaSans_400Regular';

export function jakartaFont(weight: 'regular' | 'semibold' | 'bold' | 'extrabold' = 'regular') {
  return {
    regular: 'PlusJakartaSans_400Regular',
    semibold: 'PlusJakartaSans_600SemiBold',
    bold: 'PlusJakartaSans_700Bold',
    extrabold: 'PlusJakartaSans_800ExtraBold',
  }[weight];
}

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: fontFamily,
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: fontFamily,
    serif: 'serif',
    rounded: fontFamily,
    mono: 'monospace',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
