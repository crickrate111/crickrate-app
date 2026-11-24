import { economy, formatOvers, strikeRate } from '@crickrate/scoring-engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText, Card, Chip, EmptyState } from '@/components/ui';
import type { BatHand } from '@/features/scoring/db';
import { handOf, summarise } from '@/features/scoring/shots';
import { WagonWheel } from '@/features/scoring/ui/field';
import { battingAverage, bowlingAverage, bowlingStrikeRate, playerGrounds, playerStats } from '@/features/stats/compute';
import { fmt, StatGrid } from '@/features/stats/stat-grid';
import { usePlayedMatches } from '@/features/stats/use-played';
import { getPlayer, teamsOfPlayer, type SavedPlayer } from '@/features/teams/db';
import { formatPhone } from '@/lib/phone';
import { space, useColors } from '@/theme';

export default function PlayerScreen() {
  const { id, groundId: initialGround } = useLocalSearchParams<{ id: string; groundId?: string }>();
  const c = useColors();
  const db = useSQLiteContext();
  const { width } = useWindowDimensions();
  const played = usePlayedMatches();
  const [player, setPlayer] = useState<SavedPlayer | null>(null);
  const [teams, setTeams] = useState<string[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [groundId, setGroundId] = useState<string | null>(initialGround ?? null);
  const [wheel, setWheel] = useState<'hit' | 'conceded'>('hit');

  useEffect(() => {
    getPlayer(db, id).then(setPlayer).catch(() => {});
    teamsOfPlayer(db, id).then(setTeams).catch(() => {});
  }, [db, id]);

  const stats = useMemo(() => (played ? playerStats(played, id, { groundId, year }) : null), [played, id, groundId, year]);
  const grounds = useMemo(() => (played ? playerGrounds(played, id, year) : []), [played, id, year]);
  const years = useMemo(() => {
    const ys = new Set<number>();
    for (const p of played ?? []) {
      const inMatch = p.match.players.some((pl) => pl.id === id);
      if (inMatch) ys.add(new Date(p.match.createdAt).getFullYear());
    }
    return [...ys].sort((a, b) => b - a);
  }, [played, id]);

  if (!played || !stats) return <ActivityIndicator color={c.primary} style={styles.loader} />;

  // Name from the saved player, else from any match they played in.
  const name = player?.name ?? played.flatMap((p) => p.match.players).find((p) => p.id === id)?.name ?? 'Player';
  const hand: BatHand = player?.bats ?? (played.length ? handOf(played.flatMap((p) => p.match.players), id) : 'right');
  const bat = stats.batting;
  const bowl = stats.bowling;
  const ground = grounds.find((g) => g.ground.id === groundId)?.ground;
  const shots = wheel === 'hit' ? stats.shotsHit : stats.shotsConceded;
  const summary = summarise(shots);
  const allPlayers = played.flatMap((p) => p.match.players);
  const size = Math.min(width - space.lg * 4, 320);

  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <AppText variant="display">{name}</AppText>
          <AppText color="muted">
            {[teams.join(', '), player?.phone ? formatPhone(player.phone) : null, roleText(player)].filter(Boolean).join(' · ') ||
              'Stats from matches scored on this phone'}
          </AppText>
        </View>

        {years.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="All years" selected={year === null} onPress={() => setYear(null)} />
            {years.map((y) => (
              <Chip key={y} label={String(y)} selected={year === y} onPress={() => setYear(y)} />
            ))}
          </ScrollView>
        ) : null}
        {grounds.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="All grounds" selected={groundId === null} onPress={() => setGroundId(null)} />
            {grounds.map(({ ground: g }) => (
              <Chip key={g.id} label={g.name} selected={groundId === g.id} onPress={() => setGroundId(g.id)} />
            ))}
          </ScrollView>
        ) : null}

        {ground ? (
          <Pressable onPress={() => router.push({ pathname: '/grounds/[id]', params: { id: ground.id } })} hitSlop={6}>
            <AppText variant="label" color="primary">
              At {ground.name}: see ground records →
            </AppText>
          </Pressable>
        ) : null}

        {stats.matches === 0 ? (
          <EmptyState android="sports_cricket" ios="figure.cricket" title="No matches yet" message="Stats appear after this player bats, bowls or takes a catch in a scored match." />
        ) : (
          <>
            <Card style={styles.card}>
              <AppText variant="label">Batting</AppText>
              <StatGrid
                stats={[
                  { label: 'Matches', value: stats.matches },
                  { label: 'Innings', value: bat.innings },
                  { label: 'Runs', value: bat.runs },
                  { label: 'Highest', value: bat.innings ? `${bat.highest}${bat.highestNotOut ? '*' : ''}` : null },
                  { label: 'Average', value: fmt(battingAverage(bat)) },
                  { label: 'Strike rate', value: bat.balls ? fmt(strikeRate(bat.runs, bat.balls)) : null },
                  { label: '30s / 50s', value: `${bat.thirties} / ${bat.fifties}` },
                  { label: '100s', value: bat.hundreds },
                  { label: '4s', value: bat.fours },
                  { label: '6s', value: bat.sixes },
                  { label: 'Not outs', value: bat.notOuts },
                  { label: 'Ducks', value: bat.ducks },
                ]}
              />
            </Card>

            {bowl.innings > 0 ? (
              <Card style={styles.card}>
                <AppText variant="label">Bowling</AppText>
                <StatGrid
                  stats={[
                    { label: 'Innings', value: bowl.innings },
                    { label: 'Overs', value: formatOvers(bowl.legalBalls) },
                    { label: 'Wickets', value: bowl.wickets },
                    { label: 'Best', value: bowl.best ? `${bowl.best.wickets}/${bowl.best.runs}` : null },
                    { label: 'Economy', value: bowl.legalBalls ? fmt(economy(bowl.runs, bowl.legalBalls)) : null },
                    { label: 'Average', value: fmt(bowlingAverage(bowl)) },
                    { label: 'Strike rate', value: fmt(bowlingStrikeRate(bowl)) },
                    { label: '3w / 5w', value: `${bowl.threeWickets} / ${bowl.fiveWickets}` },
                    { label: 'Maidens', value: bowl.maidens },
                    { label: 'Dot balls', value: bowl.dots },
                    { label: 'Wides', value: bowl.wides },
                    { label: 'No balls', value: bowl.noBalls },
                  ]}
                />
              </Card>
            ) : null}

            <Card style={styles.card}>
              <AppText variant="label">Fielding</AppText>
              <StatGrid
                stats={[
                  { label: 'Catches', value: stats.fielding.catches },
                  { label: 'Stumpings', value: stats.fielding.stumpings },
                  { label: 'Run outs', value: stats.fielding.runOuts },
                ]}
              />
            </Card>

            {stats.shotsHit.length + stats.shotsConceded.length > 0 ? (
              <Card style={styles.card}>
                <AppText variant="label">Wagon wheel</AppText>
                <View style={styles.chipsRow}>
                  <Chip label="Shots hit" selected={wheel === 'hit'} onPress={() => setWheel('hit')} />
                  <Chip label="Runs conceded" selected={wheel === 'conceded'} onPress={() => setWheel('conceded')} />
                </View>
                {shots.length ? (
                  <>
                    <View style={styles.wheel}>
                      <WagonWheel
                        size={size}
                        shots={shots.map((s) => ({ shot: s.shot, hand: handOf(allPlayers, s.batterId), runs: s.runs, caught: s.caught }))}
                        zones={summary.zones}
                        zoneHand={wheel === 'hit' ? hand : null}
                      />
                    </View>
                    <AppText color="textSoft">
                      Off side {summary.off} · Leg side {summary.leg}
                      {summary.total ? ` (${Math.round((summary.off / summary.total) * 100)}% off side)` : ''}
                    </AppText>
                    {topZone(summary.zones) ? (
                      <AppText variant="caption" color="muted">
                        {wheel === 'hit' ? 'Favourite area' : 'Hit most through'}: {topZone(summary.zones)}
                      </AppText>
                    ) : null}
                  </>
                ) : (
                  <AppText color="muted">No shot directions recorded yet.</AppText>
                )}
              </Card>
            ) : null}

            {grounds.length > 0 && !groundId ? (
              <Card style={styles.card}>
                <AppText variant="label">By ground</AppText>
                {grounds.map(({ ground: g, stats: s }) => (
                  <Pressable key={g.id} onPress={() => setGroundId(g.id)} style={({ pressed }) => [styles.groundRow, pressed && { opacity: 0.6 }]}>
                    <View style={styles.flex}>
                      <AppText variant="label">{g.name}</AppText>
                      <AppText variant="caption" color="muted">
                        {s.matches} match{s.matches === 1 ? '' : 'es'} · {s.batting.runs} runs
                        {battingAverage(s.batting) != null ? ` @ ${fmt(battingAverage(s.batting))}` : ''} · {s.bowling.wickets} wkts
                      </AppText>
                    </View>
                    <AppText variant="caption" color="primary">
                      View
                    </AppText>
                  </Pressable>
                ))}
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>
    </>
  );
}

function topZone(zones: ReturnType<typeof summarise>['zones']) {
  const best = [...zones].sort((a, b) => b.runs - a.runs)[0];
  return best && best.runs > 0 ? `${best.name} (${Math.round(best.share * 100)}% of runs)` : null;
}

function roleText(p: SavedPlayer | null) {
  if (!p) return null;
  const bat = p.bats ? `${p.bats === 'left' ? 'Left' : 'Right'}-hand bat` : null;
  const bowl = p.bowls ? `${p.bowls === 'pace' ? 'Pace' : 'Spin'} bowler` : null;
  return [bat, bowl].filter(Boolean).join(', ') || null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { marginTop: space.xxl },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  head: { gap: space.xs },
  chips: { gap: space.sm },
  chipsRow: { flexDirection: 'row', gap: space.sm },
  card: { gap: space.md },
  wheel: { alignItems: 'center' },
  groundRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs },
});
