import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { AppText, Button, EmptyState } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import { STATUS_TEXT, useComplaints, type Complaint } from '@/features/complaints/api';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { radius, space, useColors } from '@/theme';

export default function ComplaintsScreen() {
  const c = useColors();
  const { status } = useAuth();
  const complaints = useComplaints();
  const { refreshing, onRefresh } = usePullRefresh(complaints.refetch);

  if (status === 'loading') return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (status === 'signedOut') {
    return (
      <EmptyState
        android="support_agent"
        ios="questionmark.bubble"
        title="Sign in to get help"
        action={<Button title="Sign in" onPress={() => router.push('/sign-in')} />}
      />
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <FlatList
        data={complaints.data ?? []}
        keyExtractor={(x) => x.id}
        renderItem={({ item }) => <Row complaint={item} />}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText color="textSoft">
              Problem with a booking, a venue or the app? Tell us. When it’s about a venue, they see it too and can reply here.
            </AppText>
            <Button title="Raise a complaint" onPress={() => router.push('/complaints/new')} />
          </View>
        }
        ListEmptyComponent={
          complaints.isPending ? (
            <ActivityIndicator color={c.primary} style={styles.loader} />
          ) : complaints.isError ? (
            <AppText color="muted">{complaints.error.message}</AppText>
          ) : (
            <AppText color="muted" style={styles.empty}>
              You haven’t raised any complaints.
            </AppText>
          )
        }
      />
    </View>
  );
}

function Row({ complaint: x }: { complaint: Complaint }) {
  const c = useColors();
  const waiting = x.lastMessageBy && x.lastMessageBy !== 'player' && x.status !== 'closed';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/complaints/[id]', params: { id: x.id } })}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surface2 : c.surface, borderColor: waiting ? c.primary : c.border }]}>
      <View style={styles.rowTop}>
        <AppText variant="label" numberOfLines={1} style={styles.flex}>
          {x.subject}
        </AppText>
        <AppText variant="caption" color={x.status === 'resolved' || x.status === 'closed' ? 'success' : 'warning'}>
          {STATUS_TEXT[x.status]}
        </AppText>
      </View>
      <AppText variant="caption" color="muted">
        {x.ref} · {x.venue?.name ?? 'CrickRate'}
      </AppText>
      {x.lastMessage ? (
        <AppText variant="caption" color={waiting ? 'text' : 'textSoft'} numberOfLines={2}>
          {waiting ? 'New reply: ' : ''}
          {x.lastMessage.text}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { paddingVertical: space.xxl },
  list: { padding: space.lg, paddingBottom: space.xxl },
  header: { gap: space.md, marginBottom: space.lg },
  empty: { textAlign: 'center', paddingVertical: space.xl },
  row: { padding: space.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
