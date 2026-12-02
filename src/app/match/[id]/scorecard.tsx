import { economy, formatOvers, strikeRate, type BatterCard, type Innings } from '@crickrate/scoring-engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Card, Chip, EmptyState } from '@/components/ui';
import { LiveShareButton } from '@/features/live/share-button';
import { useLiveShare } from '@/features/live/use-live-share';
import { useMatch, type MatchController } from '@/features/scoring/use-match';
import { WagonWheelCard } from '@/features/scoring/ui/wagon-wheel-card';
import { space, useColors } from '@/theme';

export default function ScorecardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const ctl = useMatch(id);
  const [tab, setTab] = useState<number | null>(null);
  const live = useLiveShare(ctl.match, `${ctl.events.length}:${ctl.events.at(-1)?.id ?? ''}`);

  if (ctl.loadError) return <EmptyState android="error" ios="exclamationmark.triangle" title="Can't open match" message={ctl.loadError} />;
  const state = ctl.state;
  if (!state) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (state.innings.length === 0)
    return <EmptyState android="scoreboard" ios="list.number" title="No balls bowled yet" />;

  const index = tab ?? state.innings.length - 1;
  const inn = state.innings[index];
  const bpo = state.config.ballsPerOver;

  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={styles.content}>
      {ctl.match && !ctl.match.superOverOf ? <Stack.Screen options={{ headerRight: () => <LiveShareButton live={live} /> }} /> : null}
      {ctl.match?.ground ? (
        <Pressable onPress={() => router.push({ pathname: '/grounds/[id]', params: { id: ctl.match!.ground!.id } })} hitSlop={6}>
          <AppText variant="caption" color="primary">
            {[ctl.match.ground.name, ctl.match.ground.city].filter(Boolean).join(', ')} · ground records →
          </AppText>
        </Pressable>
      ) : null}
      {state.result ? (
        <AppText variant="heading" color="primary">
          {state.result.text}
        </AppText>
      ) : null}

      <View style={styles.tabs}>
        {state.innings.map((i, n) => (
          <Chip
            key={n}
            label={`${ctl.teamName(i.battingTeamId)} ${i.runs}/${i.wickets}`}
            selected={n === index}
            onPress={() => setTab(n)}
          />
        ))}
      </View>

      <Card style={styles.card}>
        <Row head cells={['Batter', 'R', 'B', '4s', '6s', 'SR']} />
        {inn.battingOrder.map((pid) => {
          const b = inn.batters[pid];
          return (
            <Pressable key={pid} style={styles.batter} onPress={() => openPlayer(pid)}>
              <Row
                cells={[
                  ctl.nameOf(pid) + (isAtCrease(inn, pid) && b.status === 'not_out' ? ' *' : ''),
                  String(b.runs),
                  String(b.balls),
                  String(b.fours),
                  String(b.sixes),
                  strikeRate(b.runs, b.balls).toFixed(1),
                ]}
                bold
              />
              <AppText variant="caption" color="muted">
                {dismissalText(b, ctl)}
              </AppText>
            </Pressable>
          );
        })}
        <View style={[styles.divider, { backgroundColor: c.border }]} />
        <AppText color="textSoft">
          Extras {inn.extras.total}{' '}
          <AppText variant="caption" color="muted">
            (wd {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
          </AppText>
        </AppText>
        <AppText variant="heading">
          Total {inn.runs}/{inn.wickets}{' '}
          <AppText color="muted">
            ({formatOvers(inn.legalBalls, bpo)} ov, RR {economy(inn.runs, inn.legalBalls, bpo).toFixed(2)})
          </AppText>
        </AppText>
      </Card>

      {inn.fallOfWickets.length > 0 ? (
        <Card style={styles.card}>
          <AppText variant="label">Fall of wickets</AppText>
          <AppText color="muted">
            {inn.fallOfWickets
              .map((f) => `${f.runs}-${f.wicket} (${ctl.nameOf(f.playerId)}, ${formatOvers(f.legalBalls, bpo)} ov)`)
              .join(', ')}
          </AppText>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Row head cells={['Bowler', 'O', 'M', 'R', 'W', 'Econ']} />
        {inn.bowlingOrder.map((pid) => {
          const b = inn.bowlers[pid];
          const extras = [b.wides ? `${b.wides}wd` : '', b.noBalls ? `${b.noBalls}nb` : ''].filter(Boolean).join(' ');
          return (
            <Pressable key={pid} style={styles.batter} onPress={() => openPlayer(pid)}>
              <Row
                bold
                cells={[
                  ctl.nameOf(pid),
                  formatOvers(b.legalBalls, bpo),
                  String(b.maidens),
                  String(b.runs),
                  String(b.wickets),
                  economy(b.runs, b.legalBalls, bpo).toFixed(1),
                ]}
              />
              {extras ? (
                <AppText variant="caption" color="muted">
                  {extras}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </Card>

      <WagonWheelCard key={index} ctl={ctl} innings={index} />
    </ScrollView>
  );
}

function openPlayer(id: string) {
  router.push({ pathname: '/players/[id]', params: { id } });
}

function isAtCrease(inn: Innings, id: string) {
  return !inn.closed && (inn.strikerId === id || inn.nonStrikerId === id);
}

function dismissalText(b: BatterCard, ctl: MatchController): string {
  if (b.status === 'retired_hurt') return 'retired hurt';
  if (!b.dismissal) return 'not out';
  const bowler = ctl.nameOf(b.dismissal.bowlerId);
  const fielder = b.dismissal.fielderId ? ctl.nameOf(b.dismissal.fielderId) : null;
  switch (b.dismissal.kind) {
    case 'bowled':
      return `b ${bowler}`;
    case 'caught':
      return fielder && b.dismissal.fielderId === b.dismissal.bowlerId ? `c & b ${bowler}` : `c ${fielder ?? '?'} b ${bowler}`;
    case 'lbw':
      return `lbw b ${bowler}`;
    case 'stumped':
      return `st ${fielder ?? '?'} b ${bowler}`;
    case 'hit_wicket':
      return `hit wicket b ${bowler}`;
    case 'run_out':
      return fielder ? `run out (${fielder})` : 'run out';
    case 'obstructing_field':
      return 'obstructing the field';
    case 'hit_ball_twice':
      return 'hit the ball twice';
    case 'retired_out':
      return 'retired out';
  }
}

function Row({ cells, head, bold }: { cells: string[]; head?: boolean; bold?: boolean }) {
  return (
    <View style={styles.row}>
      {cells.map((cell, i) => (
        <AppText
          key={i}
          variant={head ? 'caption' : i === 0 || (i === 1 && bold) ? 'label' : 'body'}
          color={head ? 'muted' : i === cells.length - 1 ? 'muted' : 'text'}
          numberOfLines={1}
          style={i === 0 ? styles.first : i === cells.length - 1 ? styles.last : styles.num}>
          {cell}
        </AppText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: space.xxl },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  card: { gap: space.sm },
  batter: { gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center' },
  first: { flex: 1, paddingRight: space.sm },
  num: { width: 34, textAlign: 'right', fontVariant: ['tabular-nums'] },
  last: { width: 52, textAlign: 'right', fontVariant: ['tabular-nums'] },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: space.xs },
});
