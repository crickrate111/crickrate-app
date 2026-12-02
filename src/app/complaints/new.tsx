import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, TextField } from '@/components/ui';
import { prettyDate, time12 } from '@/features/booking/format';
import { useBooking, useMyBookings } from '@/features/booking/hooks';
import { CATEGORIES, useOpenComplaint } from '@/features/complaints/api';
import { space, useColors } from '@/theme';

export default function NewComplaintScreen() {
  const { bookingId: fromBooking } = useLocalSearchParams<{ bookingId?: string }>();
  const c = useColors();
  const open = useOpenComplaint();
  const [category, setCategory] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(fromBooking ?? null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const preset = useBooking(fromBooking ?? '');
  const upcoming = useMyBookings('upcoming');
  const past = useMyBookings('past');
  const recent = [...(upcoming.data ?? []), ...(past.data ?? [])].slice(0, 8);
  const cat = CATEGORIES.find((x) => x.key === category);

  async function submit() {
    setError(null);
    if (!category) return setError('Pick what the problem is about.');
    if (text.trim().length < 10) return setError('Describe the problem in a few words.');
    try {
      const complaint = await open.mutateAsync({ category, text: text.trim(), bookingId: bookingId ?? undefined });
      router.replace({ pathname: '/complaints/[id]', params: { id: complaint.id } });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: c.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.section}>
          <AppText variant="label">What is it about?</AppText>
          <View style={styles.chips}>
            {CATEGORIES.map((x) => (
              <Chip key={x.key} label={x.label} selected={category === x.key} onPress={() => setCategory(x.key)} />
            ))}
          </View>
        </View>

        {fromBooking ? (
          preset.data ? (
            <Card style={styles.booking}>
              <AppText variant="caption" color="muted">
                About this booking
              </AppText>
              <AppText variant="label">
                {preset.data.venue?.name} · {preset.data.ground?.name}
              </AppText>
              <AppText variant="caption" color="textSoft">
                {prettyDate(preset.data.date)}, {time12(preset.data.start)} – {time12(preset.data.end)}
              </AppText>
            </Card>
          ) : null
        ) : cat?.needsVenue !== false && recent.length > 0 ? (
          <View style={styles.section}>
            <AppText variant="label">Which booking? (optional)</AppText>
            <AppText variant="caption" color="muted">
              Pick it so the venue sees your complaint and can reply.
            </AppText>
            <View style={styles.chips}>
              {recent.map((b) => (
                <Chip
                  key={b.id}
                  label={`${b.venue?.name ?? 'Venue'} · ${prettyDate(b.date)}`}
                  selected={bookingId === b.id}
                  onPress={() => setBookingId(bookingId === b.id ? null : b.id)}
                />
              ))}
            </View>
          </View>
        ) : null}

        <TextField
          label="What happened?"
          value={text}
          onChangeText={setText}
          multiline
          maxLength={2000}
          placeholder="Tell us what went wrong and what you’d like done about it."
          style={styles.textArea}
        />
        <AppText variant="caption" color="muted">
          CrickRate reads every complaint. {bookingId ? 'The venue will see it too and can reply. ' : ''}We’ll reply here, and by
          email if your account has one.
        </AppText>
        {error ? (
          <AppText variant="caption" color="live">
            {error}
          </AppText>
        ) : null}
        <Button title="Send" onPress={submit} loading={open.isPending} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  section: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  booking: { gap: 2 },
  textArea: { minHeight: 120, textAlignVertical: 'top' },
});
