import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, EmptyState } from '@/components/ui';
import { deleteTournament } from '@/features/tournaments/db';
import { FORMAT_LABEL } from '@/features/tournaments/labels';
import { formatNrr, MVP_FORMULA, sourceLabel } from '@/features/tournaments/logic';
import { useTournament, type FixtureView, type Leader } from '@/features/tournaments/use-tournament';
import { space, useColors } from '@/theme';

type Tab = 'fixtures' | 'table' | 'leaders';

export default function TournamentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const db = useSQLiteContext();
  const t = useTournament(id);
  const [tab, setTab] = useState<Tab>('fixtures');

  if (t === undefined) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (t === null) return <EmptyState android="error" ios="exclamationmark.triangle" title="Tournament not found" />;

  const { tournament } = t;
  const hasTable = tournament.format !== 'knockout';
  const labelOf = (ref: string) => t.fixtures.find((f) => f.id === ref)?.label ?? 'previous match';

  function confirmDelete() {
    Alert.alert(`Delete ${tournament.name}?`, 'Fixtures and the table are removed. Scored matches stay in your match list.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTournament(db, tournament.id);
          router.back();
        },
      },
    ]);
  }

  return (
    <>
      <Stack.Screen options={{ title: tournament.name }} />
      <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <AppText variant="title">{tournament.name}</AppText>
          <AppText variant="caption" color="muted">
            {FORMAT_LABEL[tournament.format]} · {t.teamIds.length} teams · {tournament.overs} overs · {t.played}/{t.fixtures.length} played
          </AppText>
        </View>

        {t.champion ? (
          <Card style={[styles.champion, { borderColor: c.primary, backgroundColor: c.primarySoft }]}>
            <AppText style={styles.trophy}>🏆</AppText>
            <View style={styles.flex}>
              <AppText variant="eyebrow" color="primary">
                Champions
              </AppText>
              <AppText variant="title">{t.teamName(t.champion)}</AppText>
              {t.leaders.mvp[0] ? (
                <AppText variant="caption" color="textSoft">
                  Player of the tournament: {t.leaders.mvp[0].name}
                </AppText>
              ) : null}
            </View>
          </Card>
        ) : null}

        <View style={styles.tabs}>
          <Chip label="Fixtures" selected={tab === 'fixtures'} onPress={() => setTab('fixtures')} />
          {hasTable ? <Chip label="Points table" selected={tab === 'table'} onPress={() => setTab('table')} /> : null}
          <Chip label="Leaders" selected={tab === 'leaders'} onPress={() => setTab('leaders')} />
        </View>

        {tab === 'fixtures' ? (
          <View style={styles.list}>
            {t.fixtures.map((f, i) => (
              <View key={f.id} style={styles.list}>
                {i === 0 || t.fixtures[i - 1].stage !== f.stage ? (
                  <AppText variant="eyebrow" color="primary" style={styles.stage}>
                    {f.stage === 'league' ? 'League' : f.stage === 'quarter' ? 'Quarter-finals' : f.stage === 'semi' ? 'Semi-finals' : 'Final'}
                  </AppText>
                ) : null}
                <FixtureCard f={f} teamName={t.teamName} labelOf={labelOf} />
              </View>
            ))}
          </View>
        ) : null}

        {tab === 'table' && hasTable ? (
          <Card style={styles.card}>
            <TableRow head cells={['Team', 'P', 'W', 'L', 'T', 'Pts', 'NRR']} />
            {t.table.map((r, i) => {
              const qualifies = tournament.format === 'league_knockout' && i < tournament.rules.qualifiers;
              return (
                <View key={r.teamId} style={[styles.tableRow, qualifies && { borderLeftColor: c.primary }]}>
                  <TableRow
                    cells={[`${i + 1}. ${t.teamName(r.teamId)}`, r.played, r.won, r.lost, r.tied, r.points, r.played ? formatNrr(r.nrr) : '–']}
                  />
                </View>
              );
            })}
            <AppText variant="caption" color="muted">
              Win {tournament.rules.pointsWin} pts · Tie {tournament.rules.pointsTie} pt. Ties on points are split by net run rate.
              {tournament.format === 'league_knockout' ? ` Top ${tournament.rules.qualifiers} (marked) go to the knockouts.` : ''}
            </AppText>
          </Card>
        ) : null}

        {tab === 'leaders' ? (
          t.played === 0 ? (
            <Card>
              <AppText color="muted">Leaderboards appear once matches are scored.</AppText>
            </Card>
          ) : (
            <>
              <Leaders title="Player of the tournament" unit="pts" rows={t.leaders.mvp} note={MVP_FORMULA} />
              <Leaders title="Most runs" unit="runs" rows={t.leaders.runs} />
              <Leaders title="Most wickets" unit="wkts" rows={t.leaders.wickets} />
              <Leaders title="Most sixes" unit="6s" rows={t.leaders.sixes} />
            </>
          )
        ) : null}

        <Button title="Delete tournament" variant="secondary" onPress={confirmDelete} />
      </ScrollView>
    </>
  );
}

function FixtureCard({ f, teamName, labelOf }: { f: FixtureView; teamName: (id: string | null) => string; labelOf: (ref: string) => string }) {
  const c = useColors();
  const a = f.a ? teamName(f.a) : sourceLabel(f.sourceA, labelOf);
  const b = f.b ? teamName(f.b) : sourceLabel(f.sourceB, labelOf);
  const done = !!f.state?.result;
  const tied = f.state?.result?.type === 'tie';

  let action: { text: string; onPress: () => void } | null = null;
  if (f.match && !done) action = { text: 'Continue scoring', onPress: () => router.push({ pathname: '/match/[id]', params: { id: f.match!.id } }) };
  else if (!f.match && f.a && f.b)
    action = { text: 'Start match', onPress: () => router.push({ pathname: '/match/new', params: { fixtureId: f.id, teamA: f.a!, teamB: f.b! } }) };

  return (
    <Pressable
      disabled={!done}
      onPress={() => f.match && router.push({ pathname: '/match/[id]/scorecard', params: { id: f.match.id } })}>
      {({ pressed }) => (
        <Card style={[styles.fixture, pressed && { backgroundColor: c.surface2 }]}>
          <AppText variant="caption" color="muted">
            {f.label}
          </AppText>
          <AppText variant="heading">
            {a} vs {b}
          </AppText>
          {done ? (
            <AppText variant="label" color="primary">
              {f.state!.result!.text}
              {tied && f.stage !== 'league' ? ' · knockout tie: no winner recorded' : ''}
            </AppText>
          ) : f.match ? (
            <AppText variant="caption" color="live">
              In progress
            </AppText>
          ) : !f.a || !f.b ? (
            <AppText variant="caption" color="muted">
              Teams decided by earlier results
            </AppText>
          ) : null}
          {action ? (
            <Pressable onPress={action.onPress} hitSlop={6} style={styles.action}>
              <AppText variant="label" color="primary">
                {action.text} →
              </AppText>
            </Pressable>
          ) : null}
        </Card>
      )}
    </Pressable>
  );
}

function TableRow({ cells, head }: { cells: (string | number)[]; head?: boolean }) {
  return (
    <View style={styles.row}>
      {cells.map((cell, i) => (
        <AppText
          key={i}
          variant={head ? 'caption' : i === 0 || i === 5 ? 'label' : 'body'}
          color={head ? 'muted' : 'text'}
          numberOfLines={1}
          style={i === 0 ? styles.teamCell : i === 6 ? styles.nrrCell : styles.numCell}>
          {cell}
        </AppText>
      ))}
    </View>
  );
}

function Leaders({ title, unit, rows, note }: { title: string; unit: string; rows: Leader[]; note?: string }) {
  if (!rows.length) return null;
  return (
    <Card style={styles.card}>
      <AppText variant="label">{title}</AppText>
      {rows.map((r, i) => (
        <Pressable
          key={r.playerId}
          onPress={() => router.push({ pathname: '/players/[id]', params: { id: r.playerId } })}
          style={({ pressed }) => [styles.leader, pressed && { opacity: 0.6 }]}>
          <AppText color="muted" style={styles.rank}>
            {i + 1}
          </AppText>
          <View style={styles.flex}>
            <AppText variant="label">{r.name}</AppText>
            <AppText variant="caption" color="muted">
              {[r.teamName, r.detail].filter(Boolean).join(' · ')}
            </AppText>
          </View>
          <AppText variant="heading">{r.value}</AppText>
          <AppText variant="caption" color="muted">
            {unit}
          </AppText>
        </Pressable>
      ))}
      {note ? (
        <AppText variant="caption" color="muted">
          {note}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { marginTop: space.xxl },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  head: { gap: 2 },
  champion: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 1 },
  trophy: { fontSize: 36, lineHeight: 44 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  list: { gap: space.sm },
  stage: { marginTop: space.sm },
  fixture: { gap: 2 },
  action: { marginTop: space.xs, alignSelf: 'flex-start' },
  card: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center' },
  tableRow: { borderLeftWidth: 3, borderLeftColor: 'transparent', paddingLeft: space.xs },
  teamCell: { flex: 1, paddingRight: space.xs },
  numCell: { width: 28, textAlign: 'right', fontVariant: ['tabular-nums'] },
  nrrCell: { width: 58, textAlign: 'right', fontVariant: ['tabular-nums'] },
  leader: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 2 },
  rank: { width: 18 },
});
