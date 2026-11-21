import { economy, formatOvers, getScoreSummary, strikeRate, type MatchState } from '@crickrate/scoring-engine';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText, Card, Icon } from '@/components/ui';
import { brandBar, fonts, radius, space, useColors } from '@/theme';

import type { MatchController } from '../use-match';

/** Big score on the dark brand bar. */
export function ScorePanel({ ctl, state }: { ctl: MatchController; state: MatchState }) {
  const s = getScoreSummary(state);
  const inn = state.innings.at(-1);
  if (!s || !inn) return null;
  const cfg = state.config;
  return (
    <View style={styles.panel}>
      <View style={styles.panelTop}>
        <Text style={styles.team} numberOfLines={1}>
          {ctl.teamName(s.battingTeamId)}
        </Text>
        {s.freeHit ? (
          <View style={styles.freeHit}>
            <Text style={styles.freeHitText}>FREE HIT</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.scoreRow}>
        <Text style={styles.score}>{s.score}</Text>
        <Text style={styles.overs}>
          {s.overs} <Text style={styles.oversOf}>/ {cfg.oversPerInnings} ov</Text>
        </Text>
      </View>
      <Text style={styles.meta}>
        CRR {s.runRate.toFixed(2)}
        {s.target !== null ? `  ·  Target ${s.target}` : ''}
        {s.requiredRate != null ? `  ·  RRR ${s.requiredRate.toFixed(2)}` : ''}
      </Text>
      {s.equation ? <Text style={styles.equation}>{s.equation}</Text> : null}
    </View>
  );
}

/** Striker, non-striker and the current bowler. */
export function CreaseCard({ ctl, state, onSwap }: { ctl: MatchController; state: MatchState; onSwap: () => void }) {
  const c = useColors();
  const inn = state.innings.at(-1);
  if (!inn) return null;
  const bpo = state.config.ballsPerOver;
  const batters = [inn.strikerId, inn.nonStrikerId].filter(Boolean) as string[];
  const bowler = inn.bowlerId ? inn.bowlers[inn.bowlerId] : null;

  return (
    <Card style={styles.crease}>
      <View style={styles.tableHead}>
        <AppText variant="caption" color="muted" style={styles.nameCol}>
          Batter
        </AppText>
        {['R', 'B', '4s', '6s', 'SR'].map((h) => (
          <AppText key={h} variant="caption" color="muted" style={h === 'SR' ? styles.wideCol : styles.numCol}>
            {h}
          </AppText>
        ))}
      </View>
      {batters.map((id) => {
        const b = inn.batters[id];
        const onStrike = id === inn.strikerId;
        return (
          <View key={id} style={styles.tableRow}>
            <AppText variant="label" numberOfLines={1} style={styles.nameCol} color={onStrike ? 'text' : 'textSoft'}>
              {ctl.nameOf(id)}
              {onStrike ? <AppText color="primary"> *</AppText> : null}
            </AppText>
            <AppText variant="label" style={styles.numCol}>
              {b.runs}
            </AppText>
            <AppText style={styles.numCol}>{b.balls}</AppText>
            <AppText style={styles.numCol}>{b.fours}</AppText>
            <AppText style={styles.numCol}>{b.sixes}</AppText>
            <AppText color="muted" style={styles.wideCol}>
              {strikeRate(b.runs, b.balls).toFixed(1)}
            </AppText>
          </View>
        );
      })}
      {batters.length === 2 ? (
        <Pressable onPress={onSwap} style={styles.swap} hitSlop={8}>
          <Icon android="swap_vert" ios="arrow.up.arrow.down" size={16} color="primary" />
          <AppText variant="caption" color="primary">
            Swap strike
          </AppText>
        </Pressable>
      ) : null}

      <View style={[styles.divider, { backgroundColor: c.border }]} />

      <View style={styles.tableHead}>
        <AppText variant="caption" color="muted" style={styles.nameCol}>
          Bowler
        </AppText>
        {['O', 'M', 'R', 'W', 'Econ'].map((h) => (
          <AppText key={h} variant="caption" color="muted" style={h === 'Econ' ? styles.wideCol : styles.numCol}>
            {h}
          </AppText>
        ))}
      </View>
      {bowler ? (
        <View style={styles.tableRow}>
          <AppText variant="label" numberOfLines={1} style={styles.nameCol}>
            {ctl.nameOf(bowler.id)}
          </AppText>
          <AppText style={styles.numCol}>{formatOvers(bowler.legalBalls, bpo)}</AppText>
          <AppText style={styles.numCol}>{bowler.maidens}</AppText>
          <AppText style={styles.numCol}>{bowler.runs}</AppText>
          <AppText variant="label" style={styles.numCol}>
            {bowler.wickets}
          </AppText>
          <AppText color="muted" style={styles.wideCol}>
            {economy(bowler.runs, bowler.legalBalls, bpo).toFixed(1)}
          </AppText>
        </View>
      ) : (
        <AppText color="muted">Waiting for the next bowler</AppText>
      )}

      <AppText variant="caption" color="muted" style={styles.partnership}>
        Partnership {inn.partnership.runs} ({inn.partnership.balls})
      </AppText>
    </Card>
  );
}

/** Balls of the current over, e.g. 1 · 4 · W · 1wd. */
export function ThisOver({ state }: { state: MatchState }) {
  const c = useColors();
  const inn = state.innings.at(-1);
  const balls = inn?.currentOver?.balls ?? [];
  return (
    <View style={styles.overRow}>
      <AppText variant="caption" color="muted">
        This over
      </AppText>
      <View style={styles.balls}>
        {balls.length === 0 ? (
          <AppText variant="caption" color="muted2">
            —
          </AppText>
        ) : (
          balls.map((b, i) => {
            const wicket = b.includes('W');
            const boundary = b === '4' || b === '6';
            const extra = /wd|nb|b|lb/.test(b) && !wicket;
            const bg = wicket ? c.live : boundary ? c.primary : extra ? c.surface : c.surface2;
            const fg = wicket || boundary ? '#ffffff' : c.text;
            return (
              <View
                key={i}
                style={[styles.ball, { backgroundColor: bg, borderColor: extra ? c.borderPrimary : 'transparent' }]}>
                <Text style={[styles.ballText, { color: fg }]}>{b}</Text>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: brandBar, paddingHorizontal: space.lg, paddingBottom: space.lg, paddingTop: space.sm },
  panelTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  team: { fontFamily: fonts.bold, fontSize: 15, color: '#d9dee7', flexShrink: 1 },
  freeHit: { backgroundColor: '#f97316', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  freeHitText: { fontFamily: fonts.black, fontSize: 10, color: '#ffffff', letterSpacing: 0.8 },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  score: { fontFamily: fonts.black, fontSize: 44, color: '#ffffff', fontVariant: ['tabular-nums'] },
  overs: { fontFamily: fonts.bold, fontSize: 18, color: '#fb923c', fontVariant: ['tabular-nums'] },
  oversOf: { fontFamily: fonts.medium, fontSize: 14, color: '#9aa4b2' },
  meta: { fontFamily: fonts.medium, fontSize: 13, color: '#9aa4b2' },
  equation: { fontFamily: fonts.bold, fontSize: 14, color: '#fb923c', marginTop: space.xs },
  crease: { gap: space.xs, padding: space.md },
  tableHead: { flexDirection: 'row', alignItems: 'center' },
  tableRow: { flexDirection: 'row', alignItems: 'center', minHeight: 28 },
  nameCol: { flex: 1, paddingRight: space.sm },
  numCol: { width: 34, textAlign: 'right', fontVariant: ['tabular-nums'] },
  wideCol: { width: 52, textAlign: 'right', fontVariant: ['tabular-nums'] },
  swap: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 2 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: space.xs },
  partnership: { marginTop: space.xs },
  overRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  balls: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
  ball: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 6,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  ballText: { fontFamily: fonts.bold, fontSize: 12 },
});
