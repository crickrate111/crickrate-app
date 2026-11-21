import { applyEvent, DISMISSALS, type Dismissal, type Extra, type ScoringEvent } from '@crickrate/scoring-engine';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Chip } from '@/components/ui';
import { fonts, radius, space, useColors } from '@/theme';

import type { MatchController } from '../use-match';
import { PlayerPicker } from './player-picker';
import { Sheet } from './sheet';

type BallEvent = Extract<ScoringEvent, { type: 'ball' }>;
type RunsType = 'bat' | 'bye' | 'legbye';

export const EXTRA_LABEL: Record<Extra, string> = { wide: 'Wide', noball: 'No ball', bye: 'Byes', legbye: 'Leg byes' };

export const DISMISSAL_LABEL: Record<Dismissal, string> = {
  bowled: 'Bowled',
  caught: 'Caught',
  lbw: 'LBW',
  stumped: 'Stumped',
  hit_wicket: 'Hit wicket',
  run_out: 'Run out',
  obstructing_field: 'Obstructing the field',
  hit_ball_twice: 'Hit the ball twice',
};

const NEEDS_FIELDER = new Set<Dismissal>(['caught', 'run_out', 'stumped']);
const EITHER_BATTER = new Set<Dismissal>(['run_out', 'obstructing_field']);

function RunGrid({ values, label, onPick }: { values: number[]; label: (n: number) => string; onPick: (n: number) => void }) {
  const c = useColors();
  return (
    <View style={styles.grid}>
      {values.map((n) => (
        <Pressable
          key={n}
          onPress={() => onPick(n)}
          style={({ pressed }) => [styles.cell, { backgroundColor: pressed ? c.primarySoft : c.surface2, borderColor: c.border }]}>
          <AppText style={styles.cellText}>{label(n)}</AppText>
        </Pressable>
      ))}
    </View>
  );
}

/** Wide / no-ball / byes / leg byes: how many runs, and optionally a wicket on the same ball. */
export function ExtrasSheet({
  ctl,
  extra,
  onClose,
  onSubmit,
  onWicket,
}: {
  ctl: MatchController;
  extra: Extra | null;
  onClose: () => void;
  onSubmit: (event: BallEvent) => void;
  onWicket: (ball: Pick<BallEvent, 'extra' | 'runs' | 'runsType'>) => void;
}) {
  const cfg = ctl.state!.config;
  const [runsType, setRunsType] = useState<RunsType>('bat');
  const [wicketMode, setWicketMode] = useState(false);
  if (!extra) return null;

  const penalty = extra === 'wide' ? cfg.wideRuns : extra === 'noball' ? cfg.noBallRuns : 0;
  const values = extra === 'bye' || extra === 'legbye' ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6];
  const short = { wide: 'Wd', noball: 'Nb', bye: 'B', legbye: 'Lb' }[extra];

  function pick(runs: number) {
    const ball = { extra, runs, runsType: extra === 'noball' ? runsType : undefined };
    setWicketMode(false);
    setRunsType('bat');
    if (wicketMode) onWicket(ball);
    else onSubmit({ type: 'ball', ...ball });
  }

  return (
    <Sheet
      visible
      title={EXTRA_LABEL[extra]}
      subtitle={
        extra === 'wide' || extra === 'noball'
          ? `${penalty} penalty run${penalty === 1 ? '' : 's'} added automatically. Pick runs taken on top.`
          : 'Runs taken'
      }
      onClose={() => {
        setWicketMode(false);
        setRunsType('bat');
        onClose();
      }}>
      {extra === 'noball' ? (
        <View style={styles.row}>
          <Chip label="Off the bat" selected={runsType === 'bat'} onPress={() => setRunsType('bat')} />
          <Chip label="Byes" selected={runsType === 'bye'} onPress={() => setRunsType('bye')} />
          <Chip label="Leg byes" selected={runsType === 'legbye'} onPress={() => setRunsType('legbye')} />
        </View>
      ) : null}
      <RunGrid
        values={values}
        label={(n) => (extra === 'bye' || extra === 'legbye' ? `${n} ${short}` : n === 0 ? short : `${short}+${n}`)}
        onPick={pick}
      />
      <Pressable onPress={() => setWicketMode((w) => !w)} style={styles.wicketToggle} hitSlop={8}>
        <AppText variant="label" color={wicketMode ? 'live' : 'primary'}>
          {wicketMode ? '✓ Wicket on this ball: now pick the runs above' : '+ Wicket on this ball (run out, stumped…)'}
        </AppText>
      </Pressable>
    </Sheet>
  );
}

/** How the batter got out, who, and the fielder involved. */
export function WicketSheet({
  ctl,
  ball,
  onClose,
  onSubmit,
}: {
  ctl: MatchController;
  /** Set when the wicket fell on an extra (e.g. stumped off a wide). */
  ball: Pick<BallEvent, 'extra' | 'runs' | 'runsType'> | null;
  onClose: () => void;
  onSubmit: (event: BallEvent) => void;
}) {
  const state = ctl.state!;
  const inn = state.innings.at(-1)!;
  const [kind, setKind] = useState<Dismissal | null>(null);
  const [outId, setOutId] = useState<string | null>(null);
  const [runs, setRuns] = useState(0);
  const [fielderId, setFielderId] = useState<string | null>(null);

  const base = useMemo(() => ball ?? { extra: null, runs: 0 }, [ball]);

  // Ask the engine which dismissals are possible on this delivery (respects extras and free hits).
  const allowed = useMemo(
    () =>
      DISMISSALS.filter((k) => {
        try {
          applyEvent(state, { type: 'ball', ...base, wicket: { kind: k } });
          return true;
        } catch {
          return false;
        }
      }),
    [state, base],
  );

  const eitherBatter = kind !== null && EITHER_BATTER.has(kind) && !!inn.nonStrikerId;
  const playerOut = eitherBatter ? outId : inn.strikerId;
  const askRuns = kind === 'run_out' && !ball;
  const askFielder = kind !== null && NEEDS_FIELDER.has(kind);
  const ready = kind !== null && !!playerOut;

  function reset() {
    setKind(null);
    setOutId(null);
    setRuns(0);
    setFielderId(null);
  }

  function submit() {
    if (!kind || !playerOut) return;
    onSubmit({
      type: 'ball',
      ...base,
      runs: askRuns ? runs : (base.runs ?? 0),
      wicket: { kind, playerOutId: playerOut, fielderId: askFielder ? fielderId : null },
    });
    reset();
  }

  const extraNote = ball?.extra ? ` (${EXTRA_LABEL[ball.extra].toLowerCase()}${ball.runs ? ` +${ball.runs}` : ''})` : '';

  return (
    <Sheet
      visible
      title="Wicket"
      subtitle={`${ctl.nameOf(inn.strikerId)} facing ${ctl.nameOf(inn.bowlerId)}${extraNote}${inn.freeHit ? ' · FREE HIT' : ''}`}
      onClose={() => {
        reset();
        onClose();
      }}
      footer={<Button title="Confirm wicket" onPress={submit} disabled={!ready} />}>
      <AppText variant="eyebrow" color="muted">
        How out
      </AppText>
      <View style={styles.row}>
        {allowed.map((k) => (
          <Chip key={k} label={DISMISSAL_LABEL[k]} selected={kind === k} onPress={() => setKind(k)} />
        ))}
      </View>

      {eitherBatter ? (
        <>
          <AppText variant="eyebrow" color="muted" style={styles.section}>
            Who’s out
          </AppText>
          <View style={styles.row}>
            {[inn.strikerId!, inn.nonStrikerId!].map((id) => (
              <Chip key={id} label={ctl.nameOf(id)} selected={outId === id} onPress={() => setOutId(id)} />
            ))}
          </View>
        </>
      ) : null}

      {askRuns ? (
        <>
          <AppText variant="eyebrow" color="muted" style={styles.section}>
            Runs completed before the run out
          </AppText>
          <View style={styles.row}>
            {[0, 1, 2, 3].map((n) => (
              <Chip key={n} label={String(n)} selected={runs === n} onPress={() => setRuns(n)} />
            ))}
          </View>
        </>
      ) : null}

      {askFielder ? (
        <>
          <AppText variant="eyebrow" color="muted" style={styles.section}>
            {kind === 'caught' ? 'Caught by' : kind === 'stumped' ? 'Wicketkeeper' : 'Fielder'} (optional)
          </AppText>
          <PlayerPicker
            options={(ctl.match?.players ?? [])
              .filter((p) => p.teamId === inn.bowlingTeamId)
              .map((p) => ({ id: p.id, name: p.name, detail: p.id === inn.bowlerId ? 'Bowler' : undefined }))}
            selectedId={fielderId}
            onPick={(id) => setFielderId((cur) => (cur === id ? null : id))}
            onAdd={(name) => ctl.addPlayer(inn.bowlingTeamId, name)}
            addLabel="Add fielder"
          />
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  section: { marginTop: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  cell: {
    width: '23%',
    flexGrow: 1,
    height: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: { fontFamily: fonts.bold, fontSize: 18 },
  wicketToggle: { marginTop: space.md, paddingVertical: space.sm },
});
