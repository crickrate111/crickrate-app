import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, EmptyState, LivePill } from '@/components/ui';
import {
  useProMatch,
  useSquads,
  type DetailTeam,
  type Innings,
  type MatchDetail,
  type Squad,
} from '@/features/pro-matches/detail';
import { formatStart } from '@/features/pro-matches/match-card';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { fonts, radius, space, useColors } from '@/theme';

type Tab = 'summary' | 'scorecard' | 'squads' | 'info';

export default function ProMatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const detail = useProMatch(id);
  const [tab, setTab] = useState<Tab>('summary');
  const { refreshing, onRefresh } = usePullRefresh(detail.refetch);

  if (detail.isPending) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (detail.isError || !detail.data) {
    return (
      <EmptyState
        android="wifi_off"
        ios="wifi.slash"
        title="Couldn’t load this match"
        message={detail.error?.message}
        action={<Button title="Try again" variant="secondary" onPress={() => detail.refetch()} />}
      />
    );
  }

  const { match } = detail.data;
  const tabs: { key: Tab; label: string }[] = [
    { key: 'summary', label: 'Summary' },
    ...(match.hasScorecard ? [{ key: 'scorecard' as const, label: 'Scorecard' }] : []),
    ...(match.hasSquad ? [{ key: 'squads' as const, label: 'Squads' }] : []),
    { key: 'info', label: 'Info' },
  ];
  const active = tabs.some((t) => t.key === tab) ? tab : 'summary';

  return (
    <>
      <Stack.Screen options={{ title: match.teams.map((t) => t.short).join(' vs ') || 'Match' }} />
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />}>
        <Hero detail={detail.data} />

        <View style={styles.tabs}>
          {tabs.map((t) => (
            <Chip key={t.key} label={t.label} selected={active === t.key} onPress={() => setTab(t.key)} />
          ))}
        </View>

        {active === 'summary' ? (
          <Summary detail={detail.data} onOpenScorecard={() => setTab('scorecard')} />
        ) : active === 'scorecard' ? (
          <Scorecard innings={detail.data.innings} />
        ) : active === 'squads' ? (
          <Squads id={id} />
        ) : (
          <Info detail={detail.data} />
        )}
      </ScrollView>
    </>
  );
}

// ---------- Hero ----------

function Hero({ detail }: { detail: MatchDetail }) {
  const c = useColors();
  const { match } = detail;
  const statusColor = match.state === 'live' ? 'live' : match.state === 'completed' ? 'primary' : 'muted';
  return (
    <Card style={[styles.hero, match.state === 'live' && { borderColor: c.borderPrimary }]}>
      <View style={styles.heroTop}>
        <AppText variant="eyebrow" color="primary" numberOfLines={1} style={styles.flex}>
          {[match.format, match.series].filter(Boolean).join(' · ')}
        </AppText>
        {match.state === 'live' ? <LivePill /> : null}
      </View>
      {match.title ? (
        <AppText variant="caption" color="muted">
          {match.title}
        </AppText>
      ) : null}
      {match.teams.map((t) => (
        <TeamLine key={t.name} team={t} />
      ))}
      <View style={[styles.divider, { backgroundColor: c.border }]} />
      <AppText variant="label" color={statusColor}>
        {match.state === 'upcoming' && match.startsAt ? `Starts ${formatStart(new Date(match.startsAt))}` : (match.status ?? '')}
      </AppText>
    </Card>
  );
}

function TeamLine({ team }: { team: DetailTeam }) {
  const c = useColors();
  return (
    <View style={styles.teamLine}>
      <View style={[styles.logo, { backgroundColor: c.surface2 }]}>
        {team.logo ? (
          <Image source={team.logo} style={styles.logoImg} contentFit="contain" transition={150} />
        ) : (
          <AppText variant="caption" color="muted">
            {team.short.slice(0, 3)}
          </AppText>
        )}
      </View>
      <AppText variant="heading" numberOfLines={1} style={styles.flex}>
        {team.name}
      </AppText>
      {team.score ? (
        <View style={styles.scoreBox}>
          <AppText variant="heading">{team.score}</AppText>
          {team.overs ? (
            <AppText variant="caption" color="muted">
              {team.overs}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

// ---------- Summary ----------

function Summary({ detail, onOpenScorecard }: { detail: MatchDetail; onOpenScorecard: () => void }) {
  const { match, innings, scorecardNote } = detail;
  return (
    <View style={styles.stack}>
      {match.toss ? (
        <Card>
          <AppText variant="label">Toss</AppText>
          <AppText color="textSoft">{match.toss}</AppText>
        </Card>
      ) : null}

      {innings.length ? (
        innings.map((inn) => (
          <Card key={inn.label} style={styles.stackSm}>
            <View style={styles.rowBetween}>
              <AppText variant="label" style={styles.flex}>
                {inn.label}
              </AppText>
              <AppText variant="heading">{totalText(inn)}</AppText>
            </View>
            {inn.topBatter ? (
              <AppText color="textSoft">
                🏏 {inn.topBatter.name} {inn.topBatter.runs ?? '-'}
                {inn.topBatter.balls != null ? ` (${inn.topBatter.balls})` : ''}
              </AppText>
            ) : null}
            {inn.topBowler ? (
              <AppText color="textSoft">
                🎯 {inn.topBowler.name} {inn.topBowler.wickets ?? 0}/{inn.topBowler.runs ?? 0}
                {inn.topBowler.overs ? ` (${inn.topBowler.overs} ov)` : ''}
              </AppText>
            ) : null}
          </Card>
        ))
      ) : (
        <Card>
          <AppText color="muted">{scorecardNote ?? 'No scorecard yet.'}</AppText>
        </Card>
      )}

      {match.hasScorecard ? <Button title="Full scorecard" variant="secondary" onPress={onOpenScorecard} /> : null}
    </View>
  );
}

function totalText(inn: Innings) {
  const t = inn.total;
  if (!t || t.runs == null) return '';
  return `${t.runs}${t.wickets != null && t.wickets < 10 ? `/${t.wickets}` : ''}${t.overs ? ` (${t.overs})` : ''}`;
}

// ---------- Scorecard ----------

function Scorecard({ innings }: { innings: Innings[] }) {
  const c = useColors();
  // Latest innings first is what people check during play.
  const [index, setIndex] = useState(innings.length - 1);
  const inn = innings[Math.min(index, innings.length - 1)];
  if (!inn) return null;

  return (
    <View style={styles.stack}>
      {innings.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.inningsPicker}>
          {innings.map((x, i) => (
            <Chip key={x.label + i} label={x.label} selected={i === index} onPress={() => setIndex(i)} />
          ))}
        </ScrollView>
      ) : null}

      <Card style={styles.tableCard}>
        <View style={[styles.tableHead, { backgroundColor: c.surface2 }]}>
          <AppText variant="label" style={styles.flex}>
            {inn.label}
          </AppText>
          <AppText variant="label">{totalText(inn)}</AppText>
        </View>

        <Row header cells={['Batter', 'R', 'B', '4s', '6s', 'SR']} />
        {inn.batting.map((b, i) => (
          <View key={b.name + i} style={[styles.tableRow, { borderColor: c.border }]}>
            <View style={styles.nameCell}>
              <AppText variant="label" numberOfLines={1}>
                {b.name}
              </AppText>
              {b.dismissal ? (
                <AppText variant="caption" color="muted" numberOfLines={2}>
                  {b.dismissal}
                </AppText>
              ) : null}
            </View>
            <Cell strong>{b.runs}</Cell>
            <Cell>{b.balls}</Cell>
            <Cell>{b.fours}</Cell>
            <Cell>{b.sixes}</Cell>
            <Cell wide>{b.strikeRate}</Cell>
          </View>
        ))}
        {inn.extras ? (
          <View style={[styles.tableRow, { borderColor: c.border }]}>
            <AppText variant="label" style={styles.nameCell}>
              Extras
            </AppText>
            <AppText variant="label">{inn.extras}</AppText>
          </View>
        ) : null}
        {inn.total?.runRate ? (
          <View style={[styles.tableRow, { borderColor: c.border }]}>
            <AppText variant="caption" color="muted">
              Run rate {inn.total.runRate}
            </AppText>
          </View>
        ) : null}

        <Row header cells={['Bowler', 'O', 'M', 'R', 'W', 'Econ']} />
        {inn.bowling.map((b, i) => (
          <View key={b.name + i} style={[styles.tableRow, { borderColor: c.border }]}>
            <View style={styles.nameCell}>
              <AppText variant="label" numberOfLines={1}>
                {b.name}
              </AppText>
              {b.wides || b.noBalls ? (
                <AppText variant="caption" color="muted">
                  {[b.wides ? `${b.wides} wd` : null, b.noBalls ? `${b.noBalls} nb` : null].filter(Boolean).join(', ')}
                </AppText>
              ) : null}
            </View>
            <Cell>{b.overs}</Cell>
            <Cell>{b.maidens}</Cell>
            <Cell>{b.runs}</Cell>
            <Cell strong>{b.wickets}</Cell>
            <Cell wide>{b.economy}</Cell>
          </View>
        ))}
      </Card>
    </View>
  );
}

function Row({ cells, header }: { cells: string[]; header?: boolean }) {
  const c = useColors();
  const [first, ...rest] = cells;
  return (
    <View style={[styles.tableRow, { borderColor: c.border, backgroundColor: header ? c.surface : undefined }]}>
      <AppText variant="caption" color="muted" style={styles.nameCell}>
        {first}
      </AppText>
      {rest.map((t, i) => (
        <AppText key={t} variant="caption" color="muted" style={[styles.cell, i === rest.length - 1 && styles.cellWide]}>
          {t}
        </AppText>
      ))}
    </View>
  );
}

function Cell({ children, strong, wide }: { children: number | string | null; strong?: boolean; wide?: boolean }) {
  return (
    <AppText variant={strong ? 'label' : 'body'} style={[styles.cell, wide && styles.cellWide, strong && { fontFamily: fonts.bold }]}>
      {children ?? '-'}
    </AppText>
  );
}

// ---------- Squads ----------

function Squads({ id }: { id: string }) {
  const c = useColors();
  const squads = useSquads(id, true);
  const [teamIndex, setTeamIndex] = useState(0);
  if (squads.isPending) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (squads.isError || !squads.data?.length) {
    return (
      <Card>
        <AppText color="muted">{squads.error?.message ?? 'Squads haven’t been announced yet.'}</AppText>
      </Card>
    );
  }
  const team: Squad = squads.data[Math.min(teamIndex, squads.data.length - 1)];
  return (
    <View style={styles.stack}>
      <View style={styles.tabs}>
        {squads.data.map((s, i) => (
          <Chip key={s.team} label={s.short ?? s.team} selected={i === teamIndex} onPress={() => setTeamIndex(i)} />
        ))}
      </View>
      <Card style={styles.tableCard}>
        <View style={[styles.tableHead, { backgroundColor: c.surface2 }]}>
          <AppText variant="label" style={styles.flex}>
            {team.team}
          </AppText>
          <AppText variant="caption" color="muted">
            {team.players.length} players
          </AppText>
        </View>
        {team.players.map((p) => (
          <View key={p.id} style={[styles.tableRow, { borderColor: c.border }]}>
            <View style={[styles.avatar, { backgroundColor: c.primarySoft }]}>
              {p.image ? (
                <Image source={p.image} style={styles.avatarImg} contentFit="cover" />
              ) : (
                <AppText variant="caption" color="primary">
                  {initials(p.name)}
                </AppText>
              )}
            </View>
            <View style={styles.flex}>
              <AppText variant="label">{p.name}</AppText>
              <AppText variant="caption" color="muted" numberOfLines={1}>
                {[p.role, p.battingStyle, p.bowlingStyle].filter(Boolean).join(' · ')}
              </AppText>
            </View>
            {p.isKeeper ? (
              <AppText variant="caption" color="primary">
                WK
              </AppText>
            ) : null}
          </View>
        ))}
      </Card>
    </View>
  );
}

function initials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

// ---------- Info ----------

function Info({ detail }: { detail: MatchDetail }) {
  const { match } = detail;
  const rows: [string, string | null][] = [
    ['Series', match.series || null],
    ['Match', match.title],
    ['Format', match.format || null],
    ['Venue', match.venue],
    ['Start', match.startsAt ? formatStart(new Date(match.startsAt)) : null],
    ['Toss', match.toss],
    ['Status', match.status],
  ];
  return (
    <Card style={styles.stackSm}>
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <View key={k} style={styles.infoRow}>
            <AppText variant="caption" color="muted" style={styles.infoKey}>
              {k}
            </AppText>
            <AppText style={styles.flex}>{v}</AppText>
          </View>
        ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { paddingVertical: space.xxl },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  hero: { gap: space.sm },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: space.xs },
  teamLine: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: 28, height: 28 },
  scoreBox: { alignItems: 'flex-end' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stack: { gap: space.md },
  stackSm: { gap: space.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  inningsPicker: { gap: space.sm },
  tableCard: { padding: 0, overflow: 'hidden' },
  tableHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  nameCell: { flex: 1 },
  cell: { width: 28, textAlign: 'right' },
  cellWide: { width: 48 },
  avatar: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: 36, height: 36 },
  infoRow: { flexDirection: 'row', gap: space.md },
  infoKey: { width: 64, paddingTop: 3 },
});
