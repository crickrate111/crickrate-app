import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { space } from '@/theme';

import type { useLiveShare } from './use-live-share';

/** Header button: "Share" before sharing, "● Live" (tap for options) after. */
export function LiveShareButton({ live }: { live: ReturnType<typeof useLiveShare> }) {
  if (live.busy) return <ActivityIndicator color="#fb923c" />;
  const shared = !!live.code;
  const dot = live.status === 'offline' ? '#f59e0b' : live.status === 'pending' ? '#fde68a' : '#ef4444';
  return (
    <Pressable onPress={live.openMenu} hitSlop={10} accessibilityRole="button" accessibilityLabel={shared ? 'Live link options' : 'Share live score'}>
      <View style={styles.row}>
        {shared ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
        <AppText variant="label" style={styles.text}>
          {shared ? 'Live' : 'Share'}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { color: '#fb923c' },
});
