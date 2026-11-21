import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import type { ComponentRef, ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';

import { fonts, radius, space, useColors, type ColorName } from '@/theme';

// ---------- Text ----------

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'eyebrow';

export function AppText({
  variant = 'body',
  color = 'text',
  style,
  ...rest
}: TextProps & { variant?: Variant; color?: ColorName }) {
  const c = useColors();
  return <Text style={[{ color: c[color] }, textStyles[variant], style]} {...rest} />;
}

const textStyles = StyleSheet.create({
  display: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 34 },
  title: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 28 },
  heading: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  // Matches the website's small uppercase orange kicker labels.
  eyebrow: { fontFamily: fonts.black, fontSize: 11, lineHeight: 14, letterSpacing: 1.2, textTransform: 'uppercase' },
});

// ---------- Icon ----------

export function Icon({
  android,
  ios,
  size = 22,
  color = 'text',
}: {
  android: AndroidSymbol;
  ios: SFSymbol;
  size?: number;
  color?: ColorName;
}) {
  const c = useColors();
  return <SymbolView name={{ android, ios }} size={size} tintColor={c[color]} />;
}

// ---------- Layout ----------

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }, style]}>{children}</View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <AppText variant="title">{title}</AppText>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={12}>
          <AppText variant="label" color="primary">
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------- Controls ----------

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'onPrimary';
  disabled?: boolean;
  loading?: boolean;
}) {
  const c = useColors();
  const bg = { primary: c.primary, secondary: c.surface2, onPrimary: '#ffffff' }[variant];
  const fg = { primary: c.onPrimary, secondary: c.text, onPrimary: c.primary2 }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: c.primary, borderColor: c.primary }
          : { backgroundColor: c.surface, borderColor: c.border },
      ]}>
      <Text style={[styles.chipText, { color: selected ? c.onPrimary : c.textSoft }]}>{label}</Text>
    </Pressable>
  );
}

export function LivePill() {
  const c = useColors();
  return (
    <View style={[styles.pill, { backgroundColor: c.liveSoft }]}>
      <View style={[styles.dot, { backgroundColor: c.live }]} />
      <Text style={[styles.pillText, { color: c.live }]}>LIVE</Text>
    </View>
  );
}

export function TextField({
  label,
  error,
  prefix,
  style,
  ...rest
}: TextInputProps & { label: string; error?: string | null; prefix?: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <AppText variant="label" color="textSoft">
        {label}
      </AppText>
      <View
        style={[
          styles.inputWrap,
          { backgroundColor: c.surface, borderColor: error ? c.live : c.border },
        ]}>
        {prefix ? <Text style={[styles.input, styles.prefix, { color: c.muted }]}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={c.muted2}
          selectionColor={c.primary}
          cursorColor={c.primary}
          style={[styles.input, styles.inputFlex, { color: c.text }, style]}
          {...rest}
        />
      </View>
      {error ? (
        <AppText variant="caption" color="live">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

// ---------- States ----------

export function EmptyState({
  android,
  ios,
  title,
  message,
  action,
}: {
  android: AndroidSymbol;
  ios: SFSymbol;
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: c.primarySoft }]}>
        <Icon android={android} ios={ios} size={30} color="primary" />
      </View>
      <AppText variant="heading" style={styles.center}>
        {title}
      </AppText>
      {message ? (
        <AppText color="muted" style={styles.center}>
          {message}
        </AppText>
      ) : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.md,
  },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.bold, fontSize: 15 },
  chip: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  chipText: { fontFamily: fonts.semibold, fontSize: 13 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontFamily: fonts.black, fontSize: 10, letterSpacing: 0.8 },
  field: { gap: space.xs },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    minHeight: 52,
  },
  input: { fontFamily: fonts.semibold, fontSize: 17 },
  inputFlex: { flex: 1, paddingVertical: space.md },
  prefix: { marginRight: space.sm },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xxl, paddingHorizontal: space.xl },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  center: { textAlign: 'center' },
});
