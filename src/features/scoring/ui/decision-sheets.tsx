import { formatOvers, type Innings, type MatchState } from '@crickrate/scoring-engine';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { space } from '@/theme';

import type { MatchController } from '../use-match';
import { PlayerPicker, type PickerOption } from './player-picker';
import { Sheet } from './sheet';

type Props = { ctl: MatchController; visible: boolean; onError: (msg: string) => void };

function UndoButton({ ctl, onError }: { ctl: MatchController; onError: (msg: string) => void }) {
  if (ctl.events.length === 0) return null;
  return (
    <Button
      title="Undo last action"
      variant="secondary"
      onPress={() => ctl.undo().catch((e) => onError(String(e)))}
    />
  );
}

/** Which team bats in the innings about to start. */
function nextBattingTeam(state: MatchState) {
  return state.innings.length === 0 ? state.config.battingFirst : state.innings[0].bowlingTeamId;
}

function otherTeam(state: MatchState, teamId: string) {
  return state.config.teams.find((t) => t.id !== teamId)!.id;
}

function batterOptions(ctl: MatchController, teamId: string, inn: Innings | null, exclude: (string | null)[]) {
  return (ctl.match?.players ?? [])
    .filter((p) => p.teamId === teamId && !exclude.includes(p.id))
    .map<PickerOption>((p) => {
      const card = inn?.batters[p.id];
      return {
        id: p.id,
        name: p.name,
        detail: card ? `${card.runs} (${card.balls})` : undefined,
        disabledReason:
          card?.status === 'out' ? 'Out' : undefined,
      };
    })
    .sort((a, b) => Number(!!a.disabledReason) - Number(!!b.disabledReason));
}

function bowlerOptions(ctl: MatchController, state: MatchState, teamId: string, inn: Innings | null) {
  const cfg = state.config;
  return (ctl.match?.players ?? [])
    .filter((p) => p.teamId === teamId)
    .map<PickerOption>((p) => {
      const card = inn?.bowlers[p.id];
      const oversBowled = card ? Math.floor(card.legalBalls / cfg.ballsPerOver) : 0;
      let disabledReason: string | undefined;
      if (inn && p.id === inn.lastOverBowlerId) disabledReason = 'Bowled the last over';
      else if (cfg.maxOversPerBowler !== null && oversBowled >= cfg.maxOversPerBowler)
        disabledReason = `Has bowled all ${cfg.maxOversPerBowler} overs`;
      return {
        id: p.id,
        name: p.name,
        detail: card
          ? `${formatOvers(card.legalBalls, cfg.ballsPerOver)}-${card.maidens}-${card.runs}-${card.wickets}`
          : undefined,
        disabledReason,
      };
    })
    .sort((a, b) => Number(!!a.disabledReason) - Number(!!b.disabledReason));
}

/** Striker, non-striker and opening bowler for a new innings. */
export function OpenersSheet({ ctl, visible, onError }: Props) {
  const state = ctl.state!;
  const batting = nextBattingTeam(state);
  const bowling = otherTeam(state, batting);
  const [striker, setStriker] = useState<string | null>(null);
  const [nonStriker, setNonStriker] = useState<string | null>(null);
  const [bowler, setBowler] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const step = !striker ? 'striker' : !nonStriker ? 'nonStriker' : !bowler ? 'bowler' : 'ready';
  const innLabel = state.innings.length === 0 ? '1st innings' : '2nd innings';

  async function start() {
    if (!striker || !nonStriker || !bowler) return;
    setSaving(true);
    const err = await ctl.record({ type: 'start_innings', strikerId: striker, nonStrikerId: nonStriker, bowlerId: bowler });
    setSaving(false);
    if (err) onError(err);
    else {
      setStriker(null);
      setNonStriker(null);
      setBowler(null);
    }
  }

  const titles = {
    striker: `Who's on strike?`,
    nonStriker: 'Non-striker',
    bowler: 'Opening bowler',
    ready: 'Ready to start',
  } as const;

  return (
    <Sheet
      visible={visible}
      title={titles[step]}
      subtitle={`${innLabel} · ${step === 'bowler' ? ctl.teamName(bowling) : ctl.teamName(batting)}`}
      footer={
        <>
          {step === 'ready' ? <Button title={`Start ${innLabel}`} onPress={start} loading={saving} /> : null}
          {striker ? (
            <Button
              title="Back"
              variant="secondary"
              onPress={() => (bowler ? setBowler(null) : nonStriker ? setNonStriker(null) : setStriker(null))}
            />
          ) : (
            <UndoButton ctl={ctl} onError={onError} />
          )}
        </>
      }>
      {step === 'ready' ? (
        <View style={styles.summary}>
          <AppText>
            <AppText variant="label">{ctl.nameOf(striker)}</AppText> (on strike) and{' '}
            <AppText variant="label">{ctl.nameOf(nonStriker)}</AppText>
          </AppText>
          <AppText>
            <AppText variant="label">{ctl.nameOf(bowler)}</AppText> to bowl
          </AppText>
        </View>
      ) : step === 'bowler' ? (
        <PlayerPicker
          key="bowler"
          options={bowlerOptions(ctl, state, bowling, null)}
          onPick={setBowler}
          onAdd={(name) => ctl.addPlayer(bowling, name)}
          addLabel={`Add ${ctl.teamName(bowling)} player`}
        />
      ) : (
        <PlayerPicker
          key={step}
          options={batterOptions(ctl, batting, null, [striker])}
          onPick={step === 'striker' ? setStriker : setNonStriker}
          onAdd={(name) => ctl.addPlayer(batting, name)}
          addLabel={`Add ${ctl.teamName(batting)} player`}
        />
      )}
    </Sheet>
  );
}

/** After a wicket (or retirement): who comes in. */
export function NewBatterSheet({ ctl, visible, onError }: Props) {
  const state = ctl.state!;
  const inn = state.innings.at(-1)!;
  const [saving, setSaving] = useState(false);

  async function pick(id: string) {
    if (saving) return;
    setSaving(true);
    const err = await ctl.record({ type: 'new_batter', batterId: id });
    setSaving(false);
    if (err) onError(err);
  }

  const lastFow = inn.fallOfWickets.at(-1);
  return (
    <Sheet
      visible={visible}
      title="New batter"
      subtitle={
        lastFow
          ? `${ctl.nameOf(lastFow.playerId)} out · ${inn.runs}/${inn.wickets}`
          : `${ctl.teamName(inn.battingTeamId)} · ${inn.runs}/${inn.wickets}`
      }
      footer={<UndoButton ctl={ctl} onError={onError} />}>
      <PlayerPicker
        options={batterOptions(ctl, inn.battingTeamId, inn, [inn.strikerId, inn.nonStrikerId])}
        onPick={pick}
        onAdd={(name) => ctl.addPlayer(inn.battingTeamId, name)}
        addLabel={`Add ${ctl.teamName(inn.battingTeamId)} player`}
      />
    </Sheet>
  );
}

/** At the end of each over: who bowls next. */
export function NewBowlerSheet({ ctl, visible, onError }: Props) {
  const state = ctl.state!;
  const inn = state.innings.at(-1)!;
  const [saving, setSaving] = useState(false);
  const lastOver = inn.overs.at(-1);

  async function pick(id: string) {
    if (saving) return;
    setSaving(true);
    const err = await ctl.record({ type: 'new_bowler', bowlerId: id });
    setSaving(false);
    if (err) onError(err);
  }

  return (
    <Sheet
      visible={visible}
      title={`Over ${inn.overs.length + 1}: who's bowling?`}
      subtitle={
        lastOver
          ? `Last over: ${lastOver.runs} run${lastOver.runs === 1 ? '' : 's'}${lastOver.wickets ? `, ${lastOver.wickets} wkt` : ''} · ${inn.runs}/${inn.wickets}`
          : undefined
      }
      footer={<UndoButton ctl={ctl} onError={onError} />}>
      <PlayerPicker
        options={bowlerOptions(ctl, state, inn.bowlingTeamId, inn)}
        onPick={pick}
        onAdd={(name) => ctl.addPlayer(inn.bowlingTeamId, name)}
        addLabel={`Add ${ctl.teamName(inn.bowlingTeamId)} player`}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  summary: { gap: space.sm, paddingVertical: space.sm },
});
