import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, TextField } from '@/components/ui';
import { fonts, space, useColors } from '@/theme';

import type { Booking, Review } from './api';
import { useSubmitReview, useVenueReviews } from './hooks';

// ---------- Stars ----------

export function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  const c = useColors();
  return (
    <AppText style={{ color: c.primary, fontSize: size, lineHeight: size + 4, letterSpacing: 1 }}>
      {'★'.repeat(Math.round(rating))}
      <AppText style={{ color: c.surface3, fontSize: size }}>{'★'.repeat(5 - Math.round(rating))}</AppText>
    </AppText>
  );
}

const WORDS = ['', 'Poor', 'Below average', 'Good', 'Very good', 'Excellent'];

function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const c = useColors();
  return (
    <View style={styles.pickerRow}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}>
          <AppText style={{ fontSize: 34, lineHeight: 40, color: n <= value ? c.primary : c.surface3 }}>★</AppText>
        </Pressable>
      ))}
      <AppText variant="label" color="textSoft" style={styles.pickerWord}>
        {WORDS[value]}
      </AppText>
    </View>
  );
}

// ---------- Rate a booking ----------

/** "Rate your game" on a completed booking, or the player's review (editable for 7 days). */
export function RateCard({ booking }: { booking: Booking }) {
  const submit = useSubmitReview();
  const existing = booking.review;
  const [editing, setEditing] = useState(!existing);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [text, setText] = useState(existing?.text ?? '');
  const [error, setError] = useState<string | null>(null);

  if (!existing && !booking.canReview) return null;

  async function save() {
    if (rating < 1) return setError('Tap the stars to rate.');
    setError(null);
    try {
      await submit.mutateAsync({ id: booking.id, rating, text: text.trim() });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  if (existing && !editing) {
    return (
      <Card style={styles.card}>
        <AppText variant="label">Your review</AppText>
        <Stars rating={existing.rating} size={20} />
        {existing.text ? <AppText color="textSoft">{existing.text}</AppText> : null}
        {existing.ownerReply ? <OwnerReply text={existing.ownerReply.text} /> : null}
        {booking.canReview ? <Button title="Edit review" variant="secondary" onPress={() => setEditing(true)} /> : null}
      </Card>
    );
  }

  return (
    <Card style={styles.card}>
      <AppText variant="heading">{existing ? 'Edit your review' : 'How was the ground?'}</AppText>
      <AppText variant="caption" color="muted">
        Your rating helps other players pick a good ground. Your first name and initial are shown with it.
      </AppText>
      <StarPicker value={rating} onChange={setRating} />
      <TextField
        label="Tell others about it (optional)"
        value={text}
        onChangeText={setText}
        multiline
        maxLength={1000}
        placeholder="Pitch, lights, staff, parking…"
        style={styles.textArea}
      />
      {error ? (
        <AppText variant="caption" color="live">
          {error}
        </AppText>
      ) : null}
      <Button title={existing ? 'Save review' : 'Post review'} onPress={save} loading={submit.isPending} disabled={rating < 1} />
    </Card>
  );
}

function OwnerReply({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={[styles.reply, { backgroundColor: c.surface2, borderColor: c.primary }]}>
      <AppText variant="caption" style={{ fontFamily: fonts.bold, color: c.textSoft }}>
        Reply from the venue
      </AppText>
      <AppText variant="caption" color="textSoft">
        {text}
      </AppText>
    </View>
  );
}

// ---------- Venue reviews ----------

function ReviewItem({ review }: { review: Review }) {
  const c = useColors();
  const date = new Date(review.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <View style={[styles.item, { borderColor: c.border }]}>
      <View style={styles.itemHead}>
        <Stars rating={review.rating} />
        <AppText variant="caption" color="muted">
          {date}
        </AppText>
      </View>
      <AppText variant="label">
        {review.author}
        {review.ground ? (
          <AppText variant="caption" color="muted">
            {'  '}
            {review.ground}
          </AppText>
        ) : null}
      </AppText>
      {review.text ? <AppText color="textSoft">{review.text}</AppText> : null}
      {review.ownerReply ? <OwnerReply text={review.ownerReply.text} /> : null}
    </View>
  );
}

/** Rating summary + reviews list on the venue screen. */
export function ReviewsSection({ venueId, avg, count }: { venueId: string; avg: number; count: number }) {
  const c = useColors();
  const reviews = useVenueReviews(venueId);
  const breakdown = reviews.data?.pages[0]?.breakdown;
  const list = reviews.data?.pages.flatMap((p) => p.reviews) ?? [];

  return (
    <Card style={styles.card}>
      <AppText variant="label">Reviews</AppText>
      {count === 0 ? (
        <AppText color="muted">No reviews yet. Players can rate this venue after they play here.</AppText>
      ) : (
        <View style={styles.summary}>
          <View style={styles.summaryScore}>
            <AppText variant="display">{avg.toFixed(1)}</AppText>
            <Stars rating={avg} />
            <AppText variant="caption" color="muted">
              {count} review{count === 1 ? '' : 's'}
            </AppText>
          </View>
          {breakdown ? (
            <View style={styles.bars}>
              {[5, 4, 3, 2, 1].map((s) => {
                const n = breakdown[String(s)] ?? 0;
                return (
                  <View key={s} style={styles.barRow}>
                    <AppText variant="caption" color="muted" style={styles.barLabel}>
                      {s}★
                    </AppText>
                    <View style={[styles.barTrack, { backgroundColor: c.surface2 }]}>
                      <View style={[styles.barFill, { backgroundColor: c.primary, width: `${count ? (n / count) * 100 : 0}%` }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      )}
      {reviews.isPending && count > 0 ? <ActivityIndicator color={c.primary} /> : null}
      {list.map((r) => (
        <ReviewItem key={r.id} review={r} />
      ))}
      {reviews.hasNextPage ? (
        <Button title="More reviews" variant="secondary" onPress={() => reviews.fetchNextPage()} loading={reviews.isFetchingNextPage} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  pickerWord: { marginLeft: space.sm },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  reply: { borderLeftWidth: 3, borderRadius: 8, padding: space.sm, gap: 2, marginTop: space.xs },
  item: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.md, gap: 4 },
  itemHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  summary: { flexDirection: 'row', gap: space.lg, alignItems: 'center' },
  summaryScore: { alignItems: 'center', minWidth: 80 },
  bars: { flex: 1, gap: 4 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  barLabel: { width: 24 },
  barTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
});
