import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, Chip, EmptyState, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import type { PublicGround, Slot, VenueDetail } from '@/features/booking/api';
import { describeRefundTiers, prettyDate, rupees, time12, todayIST } from '@/features/booking/format';
import { useRequestBooking, useSlots, useVenue } from '@/features/booking/hooks';
import { nextSelection, selectionSummary } from '@/features/booking/selection';
import { ReviewsSection } from '@/features/booking/reviews-ui';
import { DateStrip, PhotoStrip, Rating, SlotGrid } from '@/features/booking/ui';
import { Sheet } from '@/features/scoring/ui/sheet';
import { ApiError } from '@/lib/api';
import { toE164 } from '@/lib/phone';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { radius, space, useColors } from '@/theme';

const SURFACE: Record<string, string> = {
  artificial_turf: 'Artificial turf',
  astroturf: 'Astroturf',
  natural_grass: 'Natural grass',
  matting: 'Matting',
  cement: 'Cement',
};

export default function VenueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const venue = useVenue(id);
  const [groundId, setGroundId] = useState<string | null>(null);
  const [date, setDate] = useState(todayIST());
  const [selected, setSelected] = useState<string[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);

  const ground = venue.data?.grounds.find((g) => g.id === groundId) ?? venue.data?.grounds[0];
  const slots = useSlots(ground?.id, date);
  const { refreshing, onRefresh } = usePullRefresh(async () => Promise.all([venue.refetch(), slots.refetch()]));
  const summary = selectionSummary(slots.data ?? [], selected);

  if (venue.isPending) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (venue.isError || !venue.data) {
    return (
      <EmptyState
        android="stadium"
        ios="sportscourt"
        title="Venue not available"
        message={venue.error?.message ?? 'It may have been removed.'}
        action={<Button title="Back" variant="secondary" onPress={() => router.back()} />}
      />
    );
  }
  const v = venue.data;
  const canBook = v.policies.allowPayAtVenue;

  function changeGround(g: PublicGround) {
    setGroundId(g.id);
    setSelected([]);
  }
  function changeDate(d: string) {
    setDate(d);
    setSelected([]);
  }

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Stack.Screen options={{ title: v.name }} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: summary ? 120 + insets.bottom : space.xxl }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />}>
        <PhotoStrip photos={[...(ground?.photos ?? []), ...v.photos]} />

        <View style={styles.padded}>
          <AppText variant="display">{v.name}</AppText>
          <AppText color="muted">{[v.address.line1, v.address.line2, v.city].filter(Boolean).join(', ')}</AppText>
          <View style={styles.row}>
            <Rating avg={v.rating.avg} count={v.rating.count} />
          </View>
          <View style={styles.actions}>
            <View style={styles.flex}>
              <Button title="Call" variant="secondary" onPress={() => Linking.openURL(`tel:${v.contactPhone}`)} />
            </View>
            {v.location ? (
              <View style={styles.flex}>
                <Button title="Directions" variant="secondary" onPress={() => openDirections(v)} />
              </View>
            ) : null}
          </View>
          {v.description ? <AppText color="textSoft">{v.description}</AppText> : null}
          {v.amenities.length ? (
            <AppText variant="caption" color="muted">
              {v.amenities.join(' · ')}
            </AppText>
          ) : null}
        </View>

        {v.grounds.length > 1 ? (
          <View style={[styles.padded, styles.chips]}>
            {v.grounds.map((g) => (
              <Chip key={g.id} label={g.name} selected={g.id === ground?.id} onPress={() => changeGround(g)} />
            ))}
          </View>
        ) : null}

        {ground ? (
          <View style={styles.padded}>
            <Card style={styles.groundCard}>
              <AppText variant="heading">{ground.name}</AppText>
              <AppText variant="caption" color="muted">
                {[ground.type === 'turf' ? 'Turf · hourly slots' : 'Full ground · sessions', ground.surface ? SURFACE[ground.surface] : null, ground.size]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
              {ground.description ? <AppText color="textSoft">{ground.description}</AppText> : null}
            </Card>
          </View>
        ) : null}

        <View style={styles.section}>
          <AppText variant="label" style={styles.padded}>
            Pick a date
          </AppText>
          <DateStrip value={date} onChange={changeDate} days={v.policies.maxAdvanceDays} />
        </View>

        <View style={[styles.padded, styles.section]}>
          <AppText variant="label">
            {ground?.type === 'ground' ? 'Pick a session' : 'Pick your slots'}
            <AppText variant="caption" color="muted">
              {ground?.type === 'turf' ? '  Tap the next slot to book longer' : ''}
            </AppText>
          </AppText>
          {slots.isPending ? (
            <ActivityIndicator color={c.primary} style={styles.loader} />
          ) : slots.isError ? (
            <AppText color="muted">{slots.error.message}</AppText>
          ) : (slots.data ?? []).length === 0 ? (
            <Card>
              <AppText color="muted">Closed on {prettyDate(date)}. Try another day.</AppText>
            </Card>
          ) : (
            <SlotGrid
              slots={slots.data!}
              selected={selected}
              onTap={(key) => setSelected((cur) => nextSelection(slots.data!, cur, key, ground!.type))}
            />
          )}
        </View>

        <View style={styles.padded}>
          <Card style={styles.policy}>
            <AppText variant="label">Cancellation & payment</AppText>
            {describeRefundTiers(v.policies.refundTiers).map((line) => (
              <AppText key={line} variant="caption" color="textSoft">
                • {line}
              </AppText>
            ))}
            <AppText variant="caption" color="textSoft">
              • Pay the venue directly (cash or UPI). Online payment is coming soon.
            </AppText>
            {v.policies.text ? (
              <AppText variant="caption" color="muted">
                {v.policies.text}
              </AppText>
            ) : null}
          </Card>
        </View>

        <View style={styles.padded}>
          <ReviewsSection venueId={v.id} avg={v.rating.avg} count={v.rating.count} />
        </View>
      </ScrollView>

      {summary && ground ? (
        <View style={[styles.bar, { backgroundColor: c.surface, borderColor: c.border, paddingBottom: insets.bottom + space.md }]}>
          <View style={styles.flex}>
            <AppText variant="label">
              {summary.first.label ? `${summary.first.label}, ` : ''}
              {time12(summary.first.start)} – {time12(summary.last.end)}
            </AppText>
            <AppText variant="caption" color="muted">
              {prettyDate(date)} · {rupees(summary.pricePaise)}
            </AppText>
          </View>
          <Button title={canBook ? 'Book' : 'Coming soon'} disabled={!canBook} onPress={() => setSheetOpen(true)} />
        </View>
      ) : null}

      {summary && ground ? (
        <BookSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          venue={v}
          ground={ground}
          date={date}
          summary={summary}
          onBooked={(bookingId) => {
            setSheetOpen(false);
            setSelected([]);
            router.push(`/bookings/${bookingId}?new=1`);
          }}
        />
      ) : null}
    </View>
  );
}

function openDirections(v: VenueDetail) {
  if (!v.location) return;
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${v.location.lat},${v.location.lng}`);
}

function BookSheet({
  visible,
  onClose,
  venue,
  ground,
  date,
  summary,
  onBooked,
}: {
  visible: boolean;
  onClose: () => void;
  venue: VenueDetail;
  ground: PublicGround;
  date: string;
  summary: NonNullable<ReturnType<typeof selectionSummary<Slot>>>;
  onBooked: (bookingId: string) => void;
}) {
  const { status, profile } = useAuth();
  const request = useRequestBooking();
  const [teamName, setTeamName] = useState('');
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const needsPhone = !profile?.phone;
  const needsName = !profile?.name;

  async function submit() {
    setError(null);
    const e164 = needsPhone ? toE164(phone) : null;
    if (needsPhone && (!e164 || !e164.startsWith('+91'))) return setError('Enter a valid 10-digit Indian mobile number.');
    if (needsName && name.trim().length < 2) return setError('Enter your name.');
    try {
      const booking = await request.mutateAsync({
        groundId: ground.id,
        date,
        startMin: summary.startMin,
        endMin: summary.endMin,
        paymentMode: 'at_venue',
        teamName: teamName.trim() || undefined,
        note: note.trim() || undefined,
        phone: e164 ?? undefined,
        name: needsName ? name.trim() : undefined,
      });
      setTeamName('');
      setNote('');
      onBooked(booking.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (err instanceof ApiError && err.status === 409) {
        Alert.alert('Slot no longer available', message);
        onClose();
      } else setError(message);
    }
  }

  if (status !== 'signedIn') {
    return (
      <Sheet visible={visible} title="Sign in to book" onClose={onClose}>
        <AppText color="textSoft">Sign in with your phone number so the venue can confirm your booking.</AppText>
        <Button
          title="Sign in"
          onPress={() => {
            onClose();
            router.push('/sign-in');
          }}
        />
      </Sheet>
    );
  }

  return (
    <Sheet
      visible={visible}
      title="Request booking"
      subtitle={`${venue.name} · ${ground.name}`}
      onClose={onClose}
      footer={<Button title={`Request · ${rupees(summary.pricePaise)}`} onPress={submit} loading={request.isPending} />}>
      <Card style={styles.summary}>
        <AppText variant="heading">
          {summary.first.label ? `${summary.first.label}, ` : ''}
          {time12(summary.first.start)} – {time12(summary.last.end)}
        </AppText>
        <AppText color="muted">
          {prettyDate(date)} · {rupees(summary.pricePaise)} · pay at venue
        </AppText>
      </Card>
      {needsName ? <TextField label="Your name" value={name} onChangeText={setName} autoCapitalize="words" /> : null}
      {needsPhone ? (
        <TextField label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" prefix="+91" placeholder="98765 43210" />
      ) : null}
      <TextField label="Team name (optional)" value={teamName} onChangeText={setTeamName} maxLength={60} />
      <TextField label="Note for the venue (optional)" value={note} onChangeText={setNote} maxLength={300} placeholder="e.g. We need 2 extra balls" />
      <AppText variant="caption" color="muted">
        The venue gets your request and confirms it, usually after you pay them directly by cash or UPI. Your slot is held
        while they decide. Your name and phone number will be shared with the venue. Payments are between you and the venue;
        CrickRate isn’t responsible for them.
      </AppText>
      {error ? (
        <AppText variant="caption" color="live">
          {error}
        </AppText>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { paddingVertical: space.xl },
  content: { paddingTop: space.lg, gap: space.lg },
  padded: { paddingHorizontal: space.lg, gap: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  groundCard: { gap: space.xs },
  section: { gap: space.md },
  policy: { gap: space.xs },
  summary: { gap: space.xs },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
});
