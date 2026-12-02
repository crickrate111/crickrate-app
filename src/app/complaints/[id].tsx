import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, EmptyState, TextField } from '@/components/ui';
import { prettyDate } from '@/features/booking/format';
import { STATUS_TEXT, useCloseComplaint, useComplaint, useReply } from '@/features/complaints/api';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { radius, space, useColors } from '@/theme';

const ROLE = { player: 'You', owner: 'Venue', admin: 'CrickRate' } as const;

export default function ComplaintScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const complaint = useComplaint(id);
  const reply = useReply(id);
  const close = useCloseComplaint(id);
  const [text, setText] = useState('');
  const { refreshing, onRefresh } = usePullRefresh(complaint.refetch);

  if (complaint.isPending) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (complaint.isError || !complaint.data) {
    return (
      <EmptyState
        android="support_agent"
        ios="questionmark.bubble"
        title="Complaint not found"
        message={complaint.error?.message}
        action={<Button title="Back" variant="secondary" onPress={() => router.back()} />}
      />
    );
  }
  const x = complaint.data;

  async function send() {
    try {
      await reply.mutateAsync(text.trim());
      setText('');
    } catch (err) {
      Alert.alert('Couldn’t send', err instanceof Error ? err.message : String(err));
    }
  }

  function confirmClose() {
    Alert.alert('Close this complaint?', 'Do this when the problem is sorted. You can raise a new one anytime.', [
      { text: 'Not yet', style: 'cancel' },
      { text: 'Close it', onPress: () => close.mutate(undefined) },
    ]);
  }

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: c.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: x.ref }} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />}>
        <Card style={styles.head}>
          <AppText variant="heading">{x.subject}</AppText>
          <AppText variant="caption" color="muted">
            {x.categoryLabel} · {x.venue?.name ?? 'CrickRate'}
            {x.booking ? ` · booking ${prettyDate(x.booking.date)}, ${x.booking.time}` : ''}
          </AppText>
          <AppText variant="label" color={x.status === 'resolved' || x.status === 'closed' ? 'success' : 'warning'}>
            {STATUS_TEXT[x.status]}
          </AppText>
        </Card>

        {(x.messages ?? []).map((m) => (
          <View
            key={m.id}
            style={[
              styles.bubble,
              m.mine
                ? { alignSelf: 'flex-end', backgroundColor: c.primarySoft }
                : { alignSelf: 'flex-start', backgroundColor: c.surface, borderColor: m.from === 'admin' ? c.primary : c.border, borderWidth: 1 },
            ]}>
            <AppText variant="caption" color="muted">
              {m.mine ? 'You' : `${m.name} · ${ROLE[m.from]}`} ·{' '}
              {new Date(m.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
            </AppText>
            <AppText>{m.text}</AppText>
          </View>
        ))}
      </ScrollView>

      {x.status === 'closed' ? (
        <View style={[styles.footer, { borderColor: c.border, paddingBottom: insets.bottom + space.md }]}>
          <AppText color="muted">This complaint is closed.</AppText>
        </View>
      ) : (
        <View style={[styles.footer, { backgroundColor: c.surface, borderColor: c.border, paddingBottom: insets.bottom + space.md }]}>
          <TextField label="Reply" value={text} onChangeText={setText} multiline maxLength={2000} style={styles.input} />
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button title="Mark as sorted" variant="secondary" onPress={confirmClose} loading={close.isPending} />
            </View>
            <View style={styles.flex}>
              <Button title="Send" onPress={send} loading={reply.isPending} disabled={text.trim().length < 2} />
            </View>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { paddingVertical: space.xxl },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xl },
  head: { gap: 4 },
  bubble: { maxWidth: '88%', borderRadius: radius.lg, padding: space.md, gap: 2 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.lg, paddingTop: space.md, gap: space.sm },
  input: { maxHeight: 120 },
  actions: { flexDirection: 'row', gap: space.sm },
});
