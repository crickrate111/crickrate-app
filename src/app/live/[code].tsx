import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, EmptyState, LivePill } from '@/components/ui';
import { API_URL, apiGet } from '@/lib/api';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { fonts, radius, space, useColors } from '@/theme';

// Someone else's live match, opened from a shared crickrate.com/live/<code>
// link (or typed). Same data as the website's live page.

type Batter = { name: string; runs: number; balls: number; fours: number; sixes: number; strikeRate: number | null; dismissal: string; atCrease: boolean; onStrike: boolean };
type Bowler = { name: string; overs: string; maidens: number; runs: number; wickets: number; economy: number | null; bowling: boolean };
type Innings = { number: number; battingTeam: string; runs: number; wickets: number; overs: string; target: number | null; batting: Batter[]; bowling: Bowler[]; extras: { total: number } };
type Live = {
  code: string;
  title: string;
  ground: { name: string } | null;
  scorer: string | null;
  teams: { id: string; name: string }[];
  oversPerInnings: number;
  completed: boolean;
  result: string | null;
  toss: string | null;
  innings: Innings[];
  now: { battingTeam: string; equation: string | null; runRate: number; requiredRate: number | null; thisOver: string[]; striker: string | null; nonStriker: string | null; bowler: string | null; freeHit: boolean } | null;
};

export default function LiveMatchScreen() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const code = String(raw ?? '').toUpperCase();
  const c = useColors();
  const [tab, setTab] = useState<number | null>(null);
  const live = useQuery({
    queryKey: ['live', code],
    queryFn: ({ signal }) => apiGet<{ live: Live }>(`/api/v1/live/${code}`, signal).then((r) => r.live),
    refetchInterval: (q) => (q.state.data?.completed ? false : 10_000),
  });
  const { refreshing, onRefresh } = usePullRefresh(live.refetch);

  if (live.isPending) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (live.isError || !live.data) {
    return (
      <EmptyState
        android="link_off"
        ios="link"
        title="Match link not active"
        message="The scorer may have stopped sharing it, or the link is mistyped."
        action={<Button title="Go home" variant="secondary" onPress={() => router.replace('/')} />}
      />
    );
  }
  const m = live.data;
  const index = Math.min(tab ?? m.innings.length - 1, m.innings.length - 1);
  const inn = m.innings[index];
  const url = `${API_URL}/live/${m.code}`;

  return (
    <>
      <Stack.Screen options={{ title: m.title }} />
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />}>
        <Card style={[styles.hero, !m.completed && { borderColor: c.borderPrimary }]}>
          <View style={styles.rowBetween}>
            <AppText variant="eyebrow" color="primary">
              {m.oversPerInnings} overs{m.ground ? ` · ${m.ground.name}` : ''}
            </AppText>
            {m.completed ? null : <LivePill />}
          </View>
          {m.teams.map((t) => {
            const own = m.innings.filter((i) => i.battingTeam === t.name);
            const batting = m.now?.battingTeam === t.name;
            return (
              <View key={t.id} style={styles.rowBetween}>
                <AppText variant={batting ? 'heading' : 'body'} color={batting ? 'text' : 'textSoft'} style={styles.flex} numberOfLines={1}>
                  {t.name}
                </AppText>
                <AppText variant={batting ? 'heading' : 'body'} color={batting ? 'text' : 'textSoft'}>
                  {own.length ? `${own.map((i) => `${i.runs}/${i.wickets}`).join(' & ')} (${own.at(-1)!.overs})` : 'Yet to bat'}
                </AppText>
              </View>
            );
          })}
          <AppText variant="label" color={m.completed ? 'success' : 'primary'}>
            {m.completed ? (m.result ?? 'Match finished') : m.now ? (m.now.equation ?? `Run rate ${m.now.runRate.toFixed(2)}`) : (m.toss ?? 'About to start')}
          </AppText>
          {m.now ? (
            <>
              <AppText variant="caption" color="textSoft">
                {m.now.striker ? `${m.now.striker}*` : ''}
                {m.now.nonStriker ? `, ${m.now.nonStriker}` : ''}
                {m.now.bowler ? ` · ${m.now.bowler} bowling` : ''}
                {m.now.freeHit ? ' · FREE HIT' : ''}
              </AppText>
              <View style={styles.balls}>
                {m.now.thisOver.map((b, i) => (
                  <View
                    key={i}
                    style={[styles.ball, { backgroundColor: /W/.test(b) ? c.live : /^[46]$/.test(b) ? c.primary : c.surface2 }]}>
                    <AppText variant="caption" style={{ fontFamily: fonts.bold, color: /W|^[46]$/.test(b) ? '#ffffff' : c.text }}>
                      {b}
                    </AppText>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </Card>

        {m.innings.length > 1 ? (
          <View style={styles.tabs}>
            {m.innings.map((i, n) => (
              <Chip key={i.number} label={i.battingTeam} selected={n === index} onPress={() => setTab(n)} />
            ))}
          </View>
        ) : null}

        {inn ? (
          <Card style={styles.table}>
            <Row head cells={['Batter', 'R', 'B', '4s', '6s']} />
            {inn.batting.map((b) => (
              <View key={b.name} style={[styles.line, b.atCrease && { backgroundColor: c.primarySoft }]}>
                <View style={styles.flex}>
                  <AppText variant="label">
                    {b.name}
                    {b.onStrike ? ' *' : ''}
                  </AppText>
                  <AppText variant="caption" color="muted">
                    {b.dismissal}
                  </AppText>
                </View>
                {[b.runs, b.balls, b.fours, b.sixes].map((v, i) => (
                  <AppText key={i} style={styles.cell}>
                    {v}
                  </AppText>
                ))}
              </View>
            ))}
            <AppText variant="caption" color="muted" style={styles.extras}>
              Extras {inn.extras.total}
            </AppText>
            <Row head cells={['Bowler', 'O', 'M', 'R', 'W']} />
            {inn.bowling.map((b) => (
              <View key={b.name} style={[styles.line, b.bowling && { backgroundColor: c.primarySoft }]}>
                <AppText variant="label" style={styles.flex}>
                  {b.name}
                </AppText>
                {[b.overs, b.maidens, b.runs, b.wickets].map((v, i) => (
                  <AppText key={i} style={styles.cell}>
                    {v}
                  </AppText>
                ))}
              </View>
            ))}
          </Card>
        ) : null}

        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button title="Share" variant="secondary" onPress={() => Share.share({ message: `🏏 ${m.title}: live score on CrickRate\n${url}` })} />
          </View>
          <View style={styles.flex}>
            <Button title="Open in browser" variant="secondary" onPress={() => Linking.openURL(url)} />
          </View>
        </View>
        <AppText variant="caption" color="muted" style={styles.center}>
          Scored live{m.scorer ? ` by ${m.scorer}` : ''} with CrickRate.
        </AppText>
      </ScrollView>
    </>
  );
}

function Row({ cells, head }: { cells: string[]; head?: boolean }) {
  const [first, ...rest] = cells;
  return (
    <View style={styles.line}>
      <AppText variant="caption" color={head ? 'muted' : 'text'} style={styles.flex}>
        {first}
      </AppText>
      {rest.map((t) => (
        <AppText key={t} variant="caption" color="muted" style={styles.cell}>
          {t}
        </AppText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { paddingVertical: space.xxl },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  hero: { gap: space.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  balls: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ball: { minWidth: 28, height: 28, paddingHorizontal: 6, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  table: { padding: 0, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
  cell: { width: 32, textAlign: 'right' },
  extras: { paddingHorizontal: space.md, paddingBottom: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
  center: { textAlign: 'center' },
});
