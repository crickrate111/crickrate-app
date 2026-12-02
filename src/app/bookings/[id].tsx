import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, EmptyState } from '@/components/ui';
import type { Booking } from '@/features/booking/api';
import { describeRefundTiers, prettyDate, rupees, time12, toInstant } from '@/features/booking/format';
import { useBooking, useCancelBooking } from '@/features/booking/hooks';
import { RateCard } from '@/features/booking/reviews-ui';
import { StatusPill } from '@/features/booking/ui';
import { formatPhone } from '@/lib/phone';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { space, useColors } from '@/theme';

export default function BookingScreen() {
  const { id, new: isNew } = useLocalSearchParams<{ id: string; new?: string }>();
  const c = useColors();
  const booking = useBooking(id);
  const cancel = useCancelBooking();
  const { refreshing, onRefresh } = usePullRefresh(booking.refetch);
  const [justBooked] = useState(isNew === '1');

  if (booking.isPending) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (booking.isError || !booking.data) {
    return (
      <EmptyState
        android="event_busy"
        ios="calendar.badge.exclamationmark"
        title="Booking not found"
        message={booking.error?.message}
        action={<Button title="My bookings" variant="secondary" onPress={() => router.replace('/bookings')} />}
      />
    );
  }
  const b = booking.data;
  const v = b.venue;
  const started = toInstant(b.date, b.startMin) <= new Date();

  function confirmCancel() {
    const paidOnline = b.paymentMode === 'online' && b.paymentStatus !== 'unpaid';
    const message = paidOnline
      ? `You'll get ${b.cancellation.refundPercent}% of what you paid back, as per the venue's policy.`
      : b.status === 'confirmed'
        ? 'The venue will be told. If you already paid them directly, ask them about a refund.'
        : 'Your request will be withdrawn.';
    Alert.alert('Cancel this booking?', message, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel booking',
        style: 'destructive',
        onPress: () =>
          cancel.mutate(
            { id: b.id, reason: '' },
            { onError: (err) => Alert.alert('Couldn’t cancel', err instanceof Error ? err.message : String(err)) },
          ),
      },
    ]);
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />}>
      <StatusBanner booking={b} justBooked={justBooked} />

      <RateCard booking={b} />

      <Card style={styles.card}>
        <AppText variant="title">{v?.name}</AppText>
        <AppText color="muted">
          {b.ground?.name}
          {b.sessionLabel ? ` · ${b.sessionLabel}` : ''}
        </AppText>
        <AppText variant="heading">
          {prettyDate(b.date)} · {time12(b.start)} – {time12(b.end)}
        </AppText>
        <StatusPill status={b.status} />
        {b.teamName ? <AppText color="textSoft">Team: {b.teamName}</AppText> : null}
        {b.note ? <AppText color="textSoft">Your note: {b.note}</AppText> : null}
        {b.cancelReason && ['cancelled', 'rejected'].includes(b.status) ? (
          <AppText color="textSoft">
            {b.cancelledBy === 'player' ? 'You cancelled' : 'Reason from the venue'}: {b.cancelReason}
          </AppText>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <AppText variant="label">Payment</AppText>
        <AppText variant="heading">{rupees(b.pricePaise)}</AppText>
        <AppText color="textSoft">
          {b.paymentMode === 'at_venue'
            ? 'Pay the venue directly by cash or UPI. CrickRate doesn’t handle this payment.'
            : 'Paid online.'}
        </AppText>
        {b.paymentMode === 'at_venue' && v?.upiId ? (
          <AppText selectable variant="label">
            Venue UPI ID: {v.upiId}
          </AppText>
        ) : null}
      </Card>

      {v ? (
        <Card style={styles.card}>
          <AppText variant="label">Venue</AppText>
          <AppText color="textSoft">{v.address}</AppText>
          <AppText color="textSoft">{formatPhone(v.contactPhone)}</AppText>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button title="Call" variant="secondary" onPress={() => Linking.openURL(`tel:${v.contactPhone}`)} />
            </View>
            <View style={styles.flex}>
              <Button title="WhatsApp" variant="secondary" onPress={() => openWhatsApp(b)} />
            </View>
          </View>
          {v.location ? (
            <Button
              title="Directions"
              variant="secondary"
              onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${v.location!.lat},${v.location!.lng}`)}
            />
          ) : null}
        </Card>
      ) : null}

      {b.status === 'confirmed' ? (
        <Button
          title="Start a match here"
          onPress={() =>
            router.push({
              pathname: '/match/new',
              params: {
                groundName: v?.name ?? '',
                groundCity: v?.city ?? '',
                groundLat: v?.location ? String(v.location.lat) : '',
                groundLng: v?.location ? String(v.location.lng) : '',
                bookingTeam: b.teamName ?? '',
              },
            })
          }
        />
      ) : null}

      <Card style={styles.card}>
        <AppText variant="label">Cancellation policy</AppText>
        {describeRefundTiers(b.cancellation.policy).map((line) => (
          <AppText key={line} variant="caption" color="textSoft">
            • {line}
          </AppText>
        ))}
        {b.canCancel ? (
          <Button title="Cancel booking" variant="secondary" onPress={confirmCancel} loading={cancel.isPending} />
        ) : started && ['confirmed', 'requested'].includes(b.status) ? (
          <AppText variant="caption" color="muted">
            This booking has started. Call the venue if you need help.
          </AppText>
        ) : null}
      </Card>

      <Button
        title="Report a problem"
        variant="secondary"
        onPress={() => router.push({ pathname: '/complaints/new', params: { bookingId: b.id } })}
      />
    </ScrollView>
  );
}

function StatusBanner({ booking: b, justBooked }: { booking: Booking; justBooked: boolean }) {
  const c = useColors();
  let title: string;
  let body: string;
  let tone: 'success' | 'warning' | 'live' | 'muted';
  switch (b.status) {
    case 'requested': {
      const until = b.holdExpiresAt ? new Date(b.holdExpiresAt) : null;
      title = justBooked ? 'Request sent!' : 'Waiting for the venue';
      body = `${b.venue?.name ?? 'The venue'} will confirm your booking${until ? ` by ${until.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : ''}. Call them to arrange payment and speed things up.`;
      tone = 'warning';
      break;
    }
    case 'confirmed':
      title = 'Booking confirmed';
      body = 'See you at the ground! Pay the venue as agreed.';
      tone = 'success';
      break;
    case 'rejected':
      title = 'The venue declined this request';
      body = 'Try another slot or venue.';
      tone = 'live';
      break;
    case 'expired':
      title = 'Request expired';
      body = 'The venue didn’t respond in time, so the slot was released. Try booking again or call them.';
      tone = 'live';
      break;
    case 'cancelled':
      title = 'Booking cancelled';
      body = b.cancelledBy === 'player' ? 'You cancelled this booking.' : 'The venue cancelled this booking.';
      tone = 'live';
      break;
    case 'completed':
      title = 'Played';
      body = 'Hope you had a great game.';
      tone = 'muted';
      break;
    default:
      title = 'Waiting for payment';
      body = '';
      tone = 'warning';
  }
  return (
    <View style={[styles.banner, { borderColor: c[tone], backgroundColor: c.surface }]}>
      <AppText variant="heading" style={{ color: c[tone] }}>
        {title}
      </AppText>
      {body ? <AppText color="textSoft">{body}</AppText> : null}
    </View>
  );
}

function openWhatsApp(b: Booking) {
  if (!b.venue) return;
  const text = `Hi, I've booked ${b.ground?.name ?? 'a slot'} at ${b.venue.name} on CrickRate for ${prettyDate(b.date)}, ${time12(b.start)} – ${time12(b.end)}.`;
  Linking.openURL(`https://wa.me/${b.venue.contactPhone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`);
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { paddingVertical: space.xxl },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  card: { gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
  banner: { borderLeftWidth: 4, borderRadius: 12, padding: space.lg, gap: space.xs },
});
