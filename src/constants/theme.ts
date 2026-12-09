/**
 * Token visual mobile mengikuti CSS variable di web (src/app/globals.css).
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#082A33',
    background: '#F0FCFE',
    textSecondary: '#2D6A7A',
    card: '#FFFFFF',
    primary: '#71C9CE',
    primaryForeground: '#04232B',
    secondary: '#CBF1F5',
    muted: '#E3FDFD',
    border: '#BFE8EE',
    input: '#A6E3E9',
    destructive: '#C22F17',
    destructiveSoft: '#FDE4DE',
    destructiveInk: '#B32A14',
    soon: '#F2B01E',
    soonSoft: '#FDF0CF',
    soonInk: '#7A4F00',
    urgent: '#D4351C',
    urgentSoft: '#FDE4DE',
    urgentInk: '#B32A14',
  },
  dark: {
    text: '#DFF9FB',
    background: '#030B10',
    textSecondary: '#7FD4E0',
    card: '#0A1E28',
    primary: '#71C9CE',
    primaryForeground: '#030B10',
    secondary: '#153A46',
    muted: '#153A46',
    border: '#1E4A5A',
    input: '#2D6A7A',
    destructive: '#FF7A62',
    destructiveSoft: '#3D1812',
    destructiveInk: '#FF9A86',
    soon: '#F5B93A',
    soonSoft: '#3A2D0C',
    soonInk: '#F5C96A',
    urgent: '#FF6B50',
    urgentSoft: '#3D1812',
    urgentInk: '#FF9A86',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const fontFamily = 'PlusJakartaSans';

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
