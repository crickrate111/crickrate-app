import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Card, EmptyState } from '@/components/ui';
import { groundStats } from '@/features/stats/compute';
import { fmt, StatGrid } from '@/features/stats/stat-grid';
import { usePlayedMatches } from '@/features/stats/use-played';
import { space, useColors } from '@/theme';

export default function GroundScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const played = usePlayedMatches();
  const stats = useMemo(() => (played ? groundStats(played, id) : null), [played, id]);
  const ground = played?.find((p) => p.match.ground?.id === id)?.match.ground ?? null;

  if (!played || !stats) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (!ground) return <EmptyState android="stadium" ios="sportscourt" title="No matches at this ground yet" />;

  const decided = stats.batFirstWins + stats.chaseWins;
  const pct = (n: number) => (decided ? `${Math.round((n / decided) * 100)}%` : null);

  return (
    <>
      <Stack.Screen options={{ title: ground.name }} />
      <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <AppText variant="display">{ground.name}</AppText>
          <AppText color="muted">{[ground.city, 'Records from matches scored on this phone'].filter(Boolean).join(' · ')}</AppText>
        </View>

        <Card style={styles.card}>
          <AppText variant="label">Ground profile</AppText>
          <StatGrid
            stats={[
              { label: 'Matches', value: stats.matches },
              { label: 'Par score', value: fmt(stats.avgFirstInnings, 0) },
              { label: 'Bat first won', value: pct(stats.batFirstWins) },
              { label: 'Chasing won', value: pct(stats.chaseWins) },
            ]}
          />
          {stats.avgFirstInnings != null ? (
            <AppText variant="caption" color="muted">
              Par score is the average first-innings total in completed matches here
              {decided ? `. Teams batting first won ${stats.batFirstWins} of ${decided}` : ''}
              {stats.ties ? `, ${stats.ties} tied` : ''}.
            </AppText>
          ) : null}
        </Card>

        <Card style={styles.card}>
          <AppText variant="label">Team records</AppText>
          <Record label="Highest total" value={stats.highestTotal ? `${stats.highestTotal.runs}/${stats.highestTotal.wickets} · ${stats.highestTotal.team}` : null} />
          <Record label="Lowest total" value={stats.lowestTotal ? `${stats.lowestTotal.runs}/${stats.lowestTotal.wickets} · ${stats.lowestTotal.team}` : null} />
        </Card>

        <Leaders
          title="Most runs here"
          rows={stats.topBatters.map((b) => ({ id: b.playerId, name: b.name, value: `${b.runs}`, detail: `${b.innings} inns` }))}
          groundId={id}
        />
        <Leaders
          title="Most wickets here"
          rows={stats.topBowlers.map((b) => ({ id: b.playerId, name: b.name, value: `${b.wickets}`, detail: `${b.runs} runs` }))}
          groundId={id}
        />
      </ScrollView>
    </>
  );
}

function Record({ label, value }: { label: string; value: string | null }) {
  return (
    <View style={styles.row}>
      <AppText color="textSoft" style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="label">{value ?? '–'}</AppText>
    </View>
  );
}

function Leaders({
  title,
  rows,
  groundId,
}: {
  title: string;
  rows: { id: string; name: string; value: string; detail: string }[];
  groundId: string;
}) {
  if (!rows.length) return null;
  return (
    <Card style={styles.card}>
      <AppText variant="label">{title}</AppText>
      {rows.map((r, i) => (
        <Pressable
          key={r.id}
          onPress={() => router.push({ pathname: '/players/[id]', params: { id: r.id, groundId } })}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
          <AppText color="muted" style={styles.rank}>
            {i + 1}
          </AppText>
          <View style={styles.flex}>
            <AppText variant="label">
              {r.name}
              {i === 0 ? '  👑' : ''}
            </AppText>
            <AppText variant="caption" color="muted">
              {r.detail}
            </AppText>
          </View>
          <AppText variant="heading">{r.value}</AppText>
        </Pressable>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { marginTop: space.xxl },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  head: { gap: space.xs },
  card: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rank: { width: 18 },
});
