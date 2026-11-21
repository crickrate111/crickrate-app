import type { Extra } from '@crickrate/scoring-engine';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fonts, radius, space, useColors } from '@/theme';

type Key = { label: string; onPress: () => void; tone?: 'run' | 'boundary' | 'extra' | 'wicket' | 'muted'; disabled?: boolean };

export function Keypad({
  disabled,
  canUndo,
  onRuns,
  onExtra,
  onWicket,
  onUndo,
  onMore,
}: {
  disabled: boolean;
  canUndo: boolean;
  onRuns: (runs: number) => void;
  onExtra: (extra: Extra) => void;
  onWicket: () => void;
  onUndo: () => void;
  onMore: () => void;
}) {
  const rows: Key[][] = [
    [0, 1, 2, 3].map((n) => ({ label: String(n), onPress: () => onRuns(n), tone: 'run' })),
    [
      { label: '4', onPress: () => onRuns(4), tone: 'boundary' },
      { label: '6', onPress: () => onRuns(6), tone: 'boundary' },
      { label: '5', onPress: () => onRuns(5), tone: 'run' },
      { label: 'Undo', onPress: onUndo, tone: 'muted', disabled: !canUndo },
    ],
    [
      { label: 'Wd', onPress: () => onExtra('wide'), tone: 'extra' },
      { label: 'Nb', onPress: () => onExtra('noball'), tone: 'extra' },
      { label: 'Bye', onPress: () => onExtra('bye'), tone: 'extra' },
      { label: 'Lb', onPress: () => onExtra('legbye'), tone: 'extra' },
    ],
    [
      { label: 'Wicket', onPress: onWicket, tone: 'wicket' },
      { label: 'More', onPress: onMore, tone: 'muted' },
    ],
  ];

  return (
    <View style={styles.pad}>
      {rows.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map((k) => (
            <KeyButton key={k.label} k={k} disabled={disabled && k.label !== 'Undo'} />
          ))}
        </View>
      ))}
    </View>
  );
}

function KeyButton({ k, disabled }: { k: Key; disabled: boolean }) {
  const c = useColors();
  const palette = {
    run: { bg: c.surface, fg: c.text, border: c.border },
    boundary: { bg: c.primary, fg: '#ffffff', border: c.primary },
    extra: { bg: c.primarySoft, fg: c.primary2, border: c.borderPrimary },
    wicket: { bg: c.live, fg: '#ffffff', border: c.live },
    muted: { bg: c.surface2, fg: c.textSoft, border: c.border },
  }[k.tone ?? 'run'];
  const off = disabled || k.disabled;
  return (
    <Pressable
      onPress={k.onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.key,
        k.tone === 'wicket' || (k.tone === 'muted' && k.label === 'More') ? styles.keyWide : null,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: off ? 0.4 : pressed ? 0.75 : 1 },
      ]}>
      <Text style={[styles.keyText, { color: palette.fg }, k.label.length > 2 && styles.keyTextSmall]}>{k.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  key: {
    flex: 1,
    height: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyWide: { flex: 2 },
  keyText: { fontFamily: fonts.black, fontSize: 22 },
  keyTextSmall: { fontSize: 16, fontFamily: fonts.bold },
});
