import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { brandBar, fonts, space } from '@/theme';

/** Dark top bar with the white wordmark, matching the website's navbar in both themes. */
export function BrandHeader({ title, right }: { title?: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
      {title ? (
        <Text style={styles.title}>{title}</Text>
      ) : (
        <Image
          source={require('@/assets/images/wordmark-white.png')}
          style={styles.wordmark}
          contentFit="contain"
          accessibilityLabel="CrickRate"
        />
      )}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: brandBar,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
  },
  // Source is 600x139.
  wordmark: { width: 150, height: 35 },
  title: { fontFamily: fonts.heading, fontSize: 20, color: '#ffffff' },
});
