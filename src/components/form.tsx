import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/ui';
import { fonts, radius, space, useColors } from '@/theme';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="eyebrow" color="primary">
        {title}
      </AppText>
      {children}
    </View>
  );
}

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const c = useColors();
  const btn = (delta: number, text: string) => {
    const next = value + delta;
    const disabled = next < min || next > max;
    return (
      <Pressable
        onPress={() => onChange(next)}
        disabled={disabled}
        hitSlop={6}
        style={[styles.stepBtn, { backgroundColor: c.surface2, borderColor: c.border, opacity: disabled ? 0.4 : 1 }]}>
        <AppText style={styles.stepText}>{text}</AppText>
      </Pressable>
    );
  };
  return (
    <View style={styles.stepper}>
      <AppText color="textSoft" style={styles.flex}>
        {label}
      </AppText>
      {btn(-1, '−')}
      <AppText style={styles.stepValue}>{value}</AppText>
      {btn(1, '+')}
    </View>
  );
}

export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <View style={styles.stepper}>
      <View style={styles.flex}>
        <AppText color="textSoft">{label}</AppText>
        {hint ? (
          <AppText variant="caption" color="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.surface3 }} thumbColor="#ffffff" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: space.md },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepBtn: { width: 40, height: 40, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: fonts.bold, fontSize: 20 },
  stepValue: { fontFamily: fonts.black, fontSize: 18, minWidth: 28, textAlign: 'center' },
});
