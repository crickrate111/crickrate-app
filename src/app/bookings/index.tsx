import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, EmptyState } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import type { Booking } from '@/features/booking/api';
import { prettyDate, rupees, time12 } from '@/features/booking/format';
import { useMyBookings } from '@/features/booking/hooks';
import { StatusPill } from '@/features/booking/ui';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { radius, space, useColors } from '@/theme';

export default function MyBookingsScreen() {
  const c = useColors();
  const { status } = useAuth();
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');
  const bookings = useMyBookings(scope);
  const { refreshing, onRefresh } = usePullRefresh(bookings.refetch);

  if (status === 'loading') return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (status === 'signedOut') {
    return (
      <EmptyState
        android="event"
        ios="calendar"
        title="Sign in to see your bookings"
        action={<Button title="Sign in" onPress={() => router.push('/sign-in')} />}
      />
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <View style={styles.tabs}>
        <Chip label="Upcoming" selected={scope === 'upcoming'} onPress={() => setScope('upcoming')} />
        <Chip label="Past & cancelled" selected={scope === 'past'} onPress={() => setScope('past')} />
      </View>
      {bookings.isPending ? (
        <ActivityIndicator color={c.primary} style={styles.loader} />
      ) : bookings.isError ? (
        <EmptyState
          android="wifi_off"
          ios="wifi.slash"
          title="Couldn’t load bookings"
          message={bookings.error.message}
          action={<Button title="Try again" variant="secondary" onPress={() => bookings.refetch()} />}
        />
      ) : (
        <FlatList
          data={bookings.data}
          keyExtractor={(b) => b.id}
          renderItem={({ item }) => <BookingRow booking={item} />}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />}
          ListEmptyComponent={
            <EmptyState
              android="event"
              ios="calendar"
              title={scope === 'upcoming' ? 'No upcoming bookings' : 'Nothing here yet'}
              message={scope === 'upcoming' ? 'Find a turf or ground near you and book a slot.' : undefined}
              action={scope === 'upcoming' ? <Button title="Book a ground" onPress={() => router.push('/venues')} /> : undefined}
            />
          }
        />
      )}
    </View>
  );
}

function BookingRow({ booking: b }: { booking: Booking }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.push(`/bookings/${b.id}`)}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surface2 : c.surface, borderColor: c.border }]}>
      <View style={[styles.flex, styles.rowBody]}>
        <AppText variant="heading" numberOfLines={1}>
          {b.venue?.name ?? 'Venue'}
        </AppText>
        <AppText variant="caption" color="muted" numberOfLines={1}>
          {b.ground?.name}
          {b.sessionLabel ? ` · ${b.sessionLabel}` : ''}
        </AppText>
        <AppText variant="label">
          {prettyDate(b.date)} · {time12(b.start)} – {time12(b.end)}
        </AppText>
        <StatusPill status={b.status} />
        {b.canReview && !b.review ? (
          <AppText variant="caption" color="primary">
            ★ Rate your game
          </AppText>
        ) : null}
      </View>
      <AppText variant="heading">{rupees(b.pricePaise)}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { paddingVertical: space.xxl },
  tabs: { flexDirection: 'row', gap: space.sm, padding: space.lg, paddingBottom: space.sm },
  list: { padding: space.lg, paddingTop: space.sm, paddingBottom: space.xxl, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowBody: { gap: space.xs },
});
