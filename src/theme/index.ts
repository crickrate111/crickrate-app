/**
 * CrickRate design tokens — mirrored from the website's app/globals.css
 * (C:\Users\aryas\Desktop\crickrate). Keep the two in sync.
 */
import { useColorScheme } from 'react-native';

const light = {
  background: '#fafaf9',
  surface: '#ffffff',
  surface2: '#f5f5f4',
  surface3: '#ececea',

  primary: '#f97316',
  primary2: '#ea580c',
  primarySoft: '#ffedd5',
  onPrimary: '#ffffff',

  live: '#ef4444',
  liveSoft: 'rgba(239, 68, 68, 0.12)',
  success: '#22c55e',
  warning: '#f59e0b',

  text: '#1c1917',
  textSoft: '#44403c',
  muted: '#78716c',
  muted2: '#a8a29e',

  border: 'rgba(28, 25, 23, 0.1)',
  borderPrimary: 'rgba(249, 115, 22, 0.35)',
};

const dark: typeof light = {
  background: '#080b10',
  surface: '#10151d',
  surface2: '#171e28',
  surface3: '#202936',

  primary: '#fb923c',
  primary2: '#f97316',
  primarySoft: 'rgba(251, 146, 60, 0.16)',
  onPrimary: '#ffffff',

  live: '#ef4444',
  liveSoft: 'rgba(239, 68, 68, 0.16)',
  success: '#22c55e',
  warning: '#f59e0b',

  text: '#ffffff',
  textSoft: '#d9dee7',
  muted: '#9aa4b2',
  muted2: '#6f7a89',

  border: 'rgba(255, 255, 255, 0.08)',
  borderPrimary: 'rgba(251, 146, 60, 0.3)',
};

export const palette = { light, dark };
export type Colors = typeof light;
export type ColorName = keyof Colors;

/** The website's navbar is always dark with the white wordmark; the app header matches. */
export const brandBar = '#080b10';

export const radius = { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/**
 * Website fonts: Inter (body) + Merriweather (headings).
 * On Android a custom font's weight must be picked by family name, not fontWeight.
 */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  black: 'Inter_800ExtraBold',
  heading: 'Merriweather_800ExtraBold',
} as const;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}
