import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { fonts, radius, space, useColors } from '@/theme';

export type Stat = { label: string; value: string | number | null };

/** Compact grid of numbers, 4 per row. Null values show as "–". */
export function StatGrid({ stats }: { stats: Stat[] }) {
  const c = useColors();
  return (
    <View style={styles.grid}>
      {stats.map((s) => (
        <View key={s.label} style={[styles.tile, { backgroundColor: c.surface2 }]}>
          <AppText style={styles.value} numberOfLines={1}>
            {s.value ?? '–'}
          </AppText>
          <AppText variant="caption" color="muted" numberOfLines={1}>
            {s.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

export const fmt = (n: number | null, digits = 1) => (n == null || !Number.isFinite(n) ? null : n.toFixed(digits));

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { width: '23%', flexGrow: 1, paddingVertical: space.sm, paddingHorizontal: space.xs, borderRadius: radius.md, alignItems: 'center' },
  value: { fontFamily: fonts.black, fontSize: 18, fontVariant: ['tabular-nums'] },
});
