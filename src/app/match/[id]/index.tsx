import type { Extra, ScoringEvent } from '@crickrate/scoring-engine';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, EmptyState } from '@/components/ui';
import { NewBatterSheet, NewBowlerSheet, OpenersSheet } from '@/features/scoring/ui/decision-sheets';
import { ExtrasSheet, WicketSheet } from '@/features/scoring/ui/input-sheets';
import { Keypad } from '@/features/scoring/ui/keypad';
import { CreaseCard, ScorePanel, ThisOver } from '@/features/scoring/ui/scoreboard';
import { Sheet } from '@/features/scoring/ui/sheet';
import { ShotSheet } from '@/features/scoring/ui/shot-sheet';
import { shotPrompt, type Shot, type ShotBallEvent } from '@/features/scoring/shots';
import { useMatch } from '@/features/scoring/use-match';
import { radius, space, useColors } from '@/theme';

type BallEvent = Extract<ScoringEvent, { type: 'ball' }>;

export default function ScoringScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const ctl = useMatch(id);
  const { state, match } = ctl;

  const [extra, setExtra] = useState<Extra | null>(null);
  const [wicketBall, setWicketBall] = useState<Pick<BallEvent, 'extra' | 'runs' | 'runsType'> | null>(null);
  const [wicketOpen, setWicketOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // A ball waiting for its shot direction before it's saved.
  const [pending, setPending] = useState<{ event: BallEvent; kind: 'shot' | 'catch' } | null>(null);
  // Event count when "Start 2nd innings" was tapped; any later event or undo makes it stale.
  const [startSecondAt, setStartSecondAt] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const status = state?.status;
  const startSecond = status === 'innings_break' && startSecondAt === ctl.events.length;
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  function showToast(text: string, error = false) {
    clearTimeout(toastTimer.current);
    setToast({ text, error });
    toastTimer.current = setTimeout(() => setToast(null), error ? 4000 : 2000);
  }
  const showError = (msg: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    showToast(msg, true);
  };

  async function record(event: ScoringEvent) {
    const err = await ctl.record(event);
    if (err) return showError(err);
    if (event.type === 'ball' && event.wicket)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }

  /** Saves a ball, first asking where it went if shot tracking is on. */
  function submitBall(event: BallEvent) {
    const kind = match?.settings.trackShots ? shotPrompt(event) : null;
    if (kind) setPending({ event, kind });
    else record(event);
  }

  function finishPending(shot: Shot | null) {
    if (!pending) return;
    setPending(null);
    const event: ShotBallEvent = shot ? { ...pending.event, shot } : pending.event;
    record(event);
  }

  async function undo() {
    try {
      const what = await ctl.undo();
      if (what) showToast(`Undone: ${what}`);
    } catch (e) {
      showError(String(e));
    }
  }

  if (ctl.loadError) {
    return <EmptyState android="error" ios="exclamationmark.triangle" title="Can't open match" message={ctl.loadError} />;
  }
  if (!state || !match) return <ActivityIndicator color={c.primary} style={styles.loader} />;

  const inn = state.innings.at(-1);
  const title = `${ctl.teamName(state.config.teams[0].id)} vs ${ctl.teamName(state.config.teams[1].id)}`;
  const inputOpen = extra !== null || wicketOpen || moreOpen || pending !== null;

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Stack.Screen
        options={{
          title,
          headerRight: () =>
            state.innings.length > 0 ? (
              <Pressable onPress={() => router.push({ pathname: '/match/[id]/scorecard', params: { id } })} hitSlop={10}>
                <AppText variant="label" style={styles.headerLink}>
                  Scorecard
                </AppText>
              </Pressable>
            ) : null,
        }}
      />

      <ScrollView contentContainerStyle={styles.scroll}>
        <ScorePanel ctl={ctl} state={state} />
        <View style={styles.body}>
          {status === 'completed' ? (
            <ResultCard text={state.result?.text ?? 'Match complete'} onScorecard={() => router.push({ pathname: '/match/[id]/scorecard', params: { id } })} />
          ) : status === 'innings_break' ? (
            <InningsBreakCard ctl={ctl} onStart={() => setStartSecondAt(ctl.events.length)} onUndo={undo} />
          ) : inn ? (
            <>
              <CreaseCard ctl={ctl} state={state} onSwap={() => record({ type: 'swap_strike' })} />
              <ThisOver state={state} />
            </>
          ) : (
            <Card>
              <AppText color="muted">Pick the opening batters and bowler to start.</AppText>
            </Card>
          )}
        </View>
      </ScrollView>

      {toast ? (
        <View style={[styles.toast, { backgroundColor: toast.error ? c.live : c.text, bottom: insets.bottom + 300 }]}>
          <AppText variant="label" style={{ color: toast.error ? '#ffffff' : c.background }}>
            {toast.text}
          </AppText>
        </View>
      ) : null}

      {status !== 'completed' && status !== 'innings_break' && inn ? (
        <View style={[styles.keypad, { backgroundColor: c.background, borderColor: c.border, paddingBottom: insets.bottom + space.md }]}>
          <Keypad
            disabled={status !== 'live'}
            canUndo={ctl.events.length > 0}
            onRuns={(runs) => submitBall({ type: 'ball', runs })}
            onExtra={setExtra}
            onWicket={() => {
              setWicketBall(null);
              setWicketOpen(true);
            }}
            onUndo={undo}
            onMore={() => setMoreOpen(true)}
          />
        </View>
      ) : null}

      {/* Decisions the engine is waiting for. */}
      <OpenersSheet
        ctl={ctl}
        visible={!inputOpen && (status === 'awaiting_openers' || (status === 'innings_break' && startSecond))}
        onError={showError}
      />
      {status === 'awaiting_batter' ? <NewBatterSheet ctl={ctl} visible={!inputOpen} onError={showError} /> : null}
      {status === 'awaiting_bowler' ? <NewBowlerSheet ctl={ctl} visible={!inputOpen} onError={showError} /> : null}

      {/* Inputs the scorer opened. */}
      <ExtrasSheet
        ctl={ctl}
        extra={extra}
        onClose={() => setExtra(null)}
        onSubmit={(e) => {
          setExtra(null);
          submitBall(e);
        }}
        onWicket={(ball) => {
          setExtra(null);
          setWicketBall(ball);
          setWicketOpen(true);
        }}
      />
      {wicketOpen && inn ? (
        <WicketSheet
          ctl={ctl}
          ball={wicketBall}
          onClose={() => setWicketOpen(false)}
          onSubmit={(e) => {
            setWicketOpen(false);
            submitBall(e);
          }}
        />
      ) : null}
      <MoreSheet
        visible={moreOpen}
        ctl={ctl}
        onClose={() => setMoreOpen(false)}
        onEvent={(e) => {
          setMoreOpen(false);
          if (e.type === 'ball') submitBall(e);
          else record(e);
        }}
      />
      <ShotSheet
        ctl={ctl}
        kind={pending?.kind ?? null}
        label={pending ? ballLabel(pending.event) : ''}
        onShot={(shot) => finishPending(shot)}
        onSkip={() => finishPending(null)}
        onCancel={() => setPending(null)}
      />
    </View>
  );
}

function ballLabel(e: BallEvent): string {
  if (e.wicket?.kind === 'caught') return 'Caught';
  const runs = e.runs ?? 0;
  const base = `${runs} run${runs === 1 ? '' : 's'}`;
  return e.extra === 'noball' ? `No ball + ${base}` : base;
}

function ResultCard({ text, onScorecard }: { text: string; onScorecard: () => void }) {
  return (
    <Card style={styles.centerCard}>
      <AppText variant="eyebrow" color="primary">
        Result
      </AppText>
      <AppText variant="display" style={styles.center}>
        {text}
      </AppText>
      <View style={styles.actions}>
        <Button title="Full scorecard" onPress={onScorecard} />
        <Button title="Back to matches" variant="secondary" onPress={() => router.back()} />
      </View>
    </Card>
  );
}

function InningsBreakCard({
  ctl,
  onStart,
  onUndo,
}: {
  ctl: ReturnType<typeof useMatch>;
  onStart: () => void;
  onUndo: () => void;
}) {
  const state = ctl.state!;
  const first = state.innings[0];
  const target = first.runs + 1;
  const balls = state.config.oversPerInnings * state.config.ballsPerOver;
  const reason = { all_out: 'All out', overs: 'Overs complete', target: '', declared: 'Innings ended' }[first.closeReason ?? 'overs'];
  return (
    <Card style={styles.centerCard}>
      <AppText variant="eyebrow" color="primary">
        Innings break · {reason}
      </AppText>
      <AppText variant="display" style={styles.center}>
        {ctl.teamName(first.battingTeamId)} {first.runs}/{first.wickets}
      </AppText>
      <AppText color="muted" style={styles.center}>
        {ctl.teamName(first.bowlingTeamId)} need {target} run{target === 1 ? '' : 's'} from {balls} balls
      </AppText>
      <View style={styles.actions}>
        <Button title="Start 2nd innings" onPress={onStart} />
        <Button title="Undo last ball" variant="secondary" onPress={onUndo} />
      </View>
    </Card>
  );
}

function MoreSheet({
  visible,
  ctl,
  onClose,
  onEvent,
}: {
  visible: boolean;
  ctl: ReturnType<typeof useMatch>;
  onClose: () => void;
  onEvent: (e: ScoringEvent) => void;
}) {
  const inn = ctl.state?.innings.at(-1);
  if (!inn) return null;
  const atCrease = [inn.strikerId, inn.nonStrikerId].filter(Boolean) as string[];

  function retire(batterId: string) {
    Alert.alert(`Retire ${ctl.nameOf(batterId)}?`, 'Retired hurt can bat again later. Retired out counts as a wicket.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Retired hurt', onPress: () => onEvent({ type: 'retire', batterId, kind: 'hurt' }) },
      { text: 'Retired out', style: 'destructive', onPress: () => onEvent({ type: 'retire', batterId, kind: 'out' }) },
    ]);
  }

  function endInnings() {
    Alert.alert('End this innings now?', 'Use this for a declaration or when the batting side can’t continue.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'End innings', style: 'destructive', onPress: () => onEvent({ type: 'end_innings' }) },
    ]);
  }

  return (
    <Sheet visible={visible} title="More" onClose={onClose}>
      <Button title="7 runs" variant="secondary" onPress={() => onEvent({ type: 'ball', runs: 7 })} />
      {atCrease.length === 2 ? <Button title="Swap strike" variant="secondary" onPress={() => onEvent({ type: 'swap_strike' })} /> : null}
      {atCrease.map((id) => (
        <Button key={id} title={`Retire ${ctl.nameOf(id)}`} variant="secondary" onPress={() => retire(id)} />
      ))}
      <Button title="End innings" variant="secondary" onPress={endInnings} />
      <Button
        title={ctl.match?.settings.trackShots ? 'Stop asking shot direction' : 'Ask shot direction (wagon wheel)'}
        variant="secondary"
        onPress={() => {
          ctl.updateSettings({ trackShots: !ctl.match?.settings.trackShots });
          onClose();
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { marginTop: space.xxl },
  scroll: { paddingBottom: space.xl },
  body: { padding: space.lg, gap: space.lg },
  headerLink: { color: '#fb923c' },
  keypad: { paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    maxWidth: '90%',
  },
  centerCard: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  center: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: space.sm, marginTop: space.md },
});
