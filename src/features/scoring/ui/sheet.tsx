import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui';
import { radius, space, useColors } from '@/theme';

/**
 * Bottom sheet for scoring decisions. When `onClose` is omitted the sheet can't be dismissed
 * (e.g. "pick the next batter" must be answered — or undone via `footer`).
 */
export function Sheet({
  visible,
  title,
  subtitle,
  onClose,
  footer,
  children,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose?: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose ?? (() => {})} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.backdrop} onPress={onClose} disabled={!onClose} />
        <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + space.lg }]}>
          <View style={[styles.grabber, { backgroundColor: c.surface3 }]} />
          <View style={styles.header}>
            <View style={styles.flex}>
              <AppText variant="title">{title}</AppText>
              {subtitle ? (
                <AppText variant="caption" color="muted">
                  {subtitle}
                </AppText>
              ) : null}
            </View>
            {onClose ? (
              <Pressable onPress={onClose} hitSlop={12}>
                <AppText variant="label" color="primary">
                  Cancel
                </AppText>
              </Pressable>
            ) : null}
          </View>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space.sm,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: space.sm },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingHorizontal: space.xl, paddingBottom: space.md },
  body: { flexGrow: 0 },
  bodyContent: { paddingHorizontal: space.xl, gap: space.sm, paddingBottom: space.md },
  footer: { paddingHorizontal: space.xl, paddingTop: space.sm, gap: space.sm },
});
