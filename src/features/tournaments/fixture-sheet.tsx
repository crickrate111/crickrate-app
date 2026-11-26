import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Chip } from '@/components/ui';
import { GroundField } from '@/features/grounds/ground-picker';
import type { Ground } from '@/features/scoring/db';
import { Sheet } from '@/features/scoring/ui/sheet';
import { space } from '@/theme';

export type FixtureDraft = { teamA: string; teamB: string; scheduledAt: number | null; groundId: string | null };

const DAY = 24 * 60 * 60 * 1000;
const DAYS_AHEAD = 60;
// 5:00 AM to 9:00 PM in 30-minute steps (minutes after midnight).
const TIMES = Array.from({ length: 33 }, (_, i) => 5 * 60 + i * 30);
const DEFAULT_TIME = 9 * 60;

function startOfDay(ms: number) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function formatDay(ms: number) {
  const today = startOfDay(Date.now());
  const day = startOfDay(ms);
  if (day === today) return 'Today';
  if (day === today + DAY) return 'Tomorrow';
  return new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatTime(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export function formatSchedule(ms: number) {
  const d = new Date(ms);
  return `${formatDay(ms)} · ${formatTime(d.getHours() * 60 + d.getMinutes())}`;
}

/**
 * Add a league match, or edit one that hasn't been played: teams (league only), date and
 * time, and ground. Knockout teams come from results, so they aren't editable.
 */
export function FixtureSheet({
  title,
  teams,
  editTeams,
  initial,
  initialGround,
  onClose,
  onSave,
  onDelete,
}: {
  title: string;
  teams: { id: string; name: string }[];
  editTeams: boolean;
  initial: FixtureDraft;
  initialGround: Ground | null;
  onClose: () => void;
  /** Resolves to an error message, or null when saved. */
  onSave: (draft: FixtureDraft) => Promise<string | null>;
  onDelete?: () => void;
}) {
  const [teamA, setTeamA] = useState(initial.teamA);
  const [teamB, setTeamB] = useState(initial.teamB);
  const [day, setDay] = useState<number | null>(initial.scheduledAt ? startOfDay(initial.scheduledAt) : null);
  const [time, setTime] = useState<number>(
    initial.scheduledAt ? new Date(initial.scheduledAt).getHours() * 60 + new Date(initial.scheduledAt).getMinutes() : DEFAULT_TIME,
  );
  const [ground, setGround] = useState<Ground | null>(initialGround);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // The next 60 days, plus an already-set date that's in the past or further out.
  const [days] = useState(() => {
    const today = startOfDay(Date.now());
    const list = Array.from({ length: DAYS_AHEAD }, (_, i) => today + i * DAY);
    const set = initial.scheduledAt ? startOfDay(initial.scheduledAt) : null;
    if (set !== null && !list.includes(set)) list.unshift(set);
    return list;
  });

  async function save() {
    if (editTeams) {
      if (!teamA || !teamB) return setError('Pick both teams.');
      if (teamA === teamB) return setError('Pick two different teams.');
    }
    setError(null);
    setSaving(true);
    const scheduledAt = day === null ? null : new Date(day).setHours(Math.floor(time / 60), time % 60, 0, 0);
    const err = await onSave({ teamA, teamB, scheduledAt, groundId: ground?.id ?? null });
    setSaving(false);
    if (err) setError(err);
  }

  return (
    <Sheet visible title={title} onClose={onClose} footer={<Button title="Save" onPress={save} loading={saving} />}>
      {editTeams ? (
        <>
          <AppText variant="eyebrow" color="muted">
            Team 1
          </AppText>
          <View style={styles.wrap}>
            {teams.map((t) => (
              <Chip key={t.id} label={t.name} selected={teamA === t.id} onPress={() => setTeamA(t.id)} />
            ))}
          </View>
          <AppText variant="eyebrow" color="muted" style={styles.section}>
            Team 2
          </AppText>
          <View style={styles.wrap}>
            {teams
              .filter((t) => t.id !== teamA)
              .map((t) => (
                <Chip key={t.id} label={t.name} selected={teamB === t.id} onPress={() => setTeamB(t.id)} />
              ))}
          </View>
        </>
      ) : null}

      <AppText variant="eyebrow" color="muted" style={styles.section}>
        Date
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Chip label="No date" selected={day === null} onPress={() => setDay(null)} />
        {days.map((d) => (
          <Chip key={d} label={formatDay(d)} selected={day === d} onPress={() => setDay(d)} />
        ))}
      </ScrollView>

      {day !== null ? (
        <>
          <AppText variant="eyebrow" color="muted" style={styles.section}>
            Start time
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {(TIMES.includes(time) ? TIMES : [time, ...TIMES]).map((m) => (
              <Chip key={m} label={formatTime(m)} selected={time === m} onPress={() => setTime(m)} />
            ))}
          </ScrollView>
        </>
      ) : null}

      <AppText variant="eyebrow" color="muted" style={styles.section}>
        Ground
      </AppText>
      <GroundField value={ground} onChange={setGround} />

      {error ? (
        <AppText variant="label" color="live">
          {error}
        </AppText>
      ) : null}
      {onDelete ? (
        <Pressable onPress={onDelete} hitSlop={8} style={styles.delete}>
          <AppText variant="label" color="live">
            Delete this match
          </AppText>
        </Pressable>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { gap: space.sm },
  section: { marginTop: space.sm },
  delete: { marginTop: space.md, paddingVertical: space.xs },
});
