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
    text: '#F3F6FC',
    foreground: '#FFFFFF',
    background: '#090C12',
    textSecondary: '#94A3B8',
    mutedForeground: '#94A3B8',
    card: '#121722',
    primary: '#4F8CFF',
    primaryForeground: '#FFFFFF',
    secondary: '#172540',
    secondaryForeground: '#93C5FD',
    muted: '#1A2130',
    accent: '#2E2410',
    accentForeground: '#FDE68A',
    border: '#232C3D',
    input: '#323E54',
    ring: '#4F8CFF',
    destructive: '#F87171',
    destructiveSoft: '#311519',
    destructiveInk: '#FCA5A5',
    fresh: '#34D399',
    freshSoft: '#0F2E24',
    freshInk: '#6EE7B7',
    soon: '#FBBF24',
    soonSoft: '#2E230B',
    soonInk: '#FCD34D',
    urgent: '#F87171',
    urgentSoft: '#311519',
    urgentInk: '#FCA5A5',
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
