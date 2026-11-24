import type { MatchConfigInput } from '@crickrate/scoring-engine';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, Chip, TextField } from '@/components/ui';
import { GroundField } from '@/features/grounds/ground-picker';
import { createMatch, newId, type Ground } from '@/features/scoring/db';
import { fonts, radius, space, useColors } from '@/theme';

const OVER_PRESETS = [5, 6, 8, 10, 12, 15, 20];

export default function NewMatchScreen() {
  const c = useColors();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();

  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [overs, setOvers] = useState(10);
  const [playersPerSide, setPlayersPerSide] = useState(11);
  const [tossWinner, setTossWinner] = useState<0 | 1 | null>(null);
  const [decision, setDecision] = useState<'bat' | 'bowl' | null>(null);
  const [ground, setGround] = useState<Ground | null>(null);
  const [trackShots, setTrackShots] = useState(true);

  const [showRules, setShowRules] = useState(false);
  const [wideRuns, setWideRuns] = useState(1);
  const [noBallRuns, setNoBallRuns] = useState(1);
  const [freeHit, setFreeHit] = useState(true);
  const [lastManStands, setLastManStands] = useState(false);
  const [bowlerLimit, setBowlerLimit] = useState<number | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const names = [teamA.trim() || 'Team A', teamB.trim() || 'Team B'];
  // Common default: overs split evenly over 5 bowlers (e.g. 20 overs -> 4 each).
  const suggestedLimit = Math.max(1, Math.ceil(overs / 5));

  async function start() {
    if (!teamA.trim() || !teamB.trim()) return setError('Enter both team names.');
    if (teamA.trim().toLowerCase() === teamB.trim().toLowerCase()) return setError('Team names must be different.');
    if (tossWinner === null || decision === null) return setError('Who won the toss, and what did they choose?');
    setError(null);
    setSaving(true);

    const ids = [newId(), newId()];
    const winner = ids[tossWinner];
    const loser = ids[1 - tossWinner];
    const config: MatchConfigInput = {
      teams: [
        { id: ids[0], name: teamA.trim() },
        { id: ids[1], name: teamB.trim() },
      ],
      battingFirst: decision === 'bat' ? winner : loser,
      oversPerInnings: overs,
      ballsPerOver: 6,
      playersPerSide,
      wideRuns,
      noBallRuns,
      freeHit,
      lastManStands,
      maxOversPerBowler: bowlerLimit,
    };
    try {
      const id = await createMatch(db, {
        config,
        toss: { winnerTeamId: winner, decision },
        groundId: ground?.id ?? null,
        settings: { trackShots },
      });
      router.replace({ pathname: '/match/[id]', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: c.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]} keyboardShouldPersistTaps="handled">
        <Section title="Teams">
          <TextField label="Team 1" value={teamA} onChangeText={setTeamA} placeholder="e.g. Sunday Strikers" autoCapitalize="words" maxLength={30} />
          <TextField label="Team 2" value={teamB} onChangeText={setTeamB} placeholder="e.g. Office XI" autoCapitalize="words" maxLength={30} />
        </Section>

        <Section title="Ground (optional)">
          <GroundField value={ground} onChange={setGround} />
        </Section>

        <Section title="Overs per innings">
          <View style={styles.chips}>
            {OVER_PRESETS.map((n) => (
              <Chip key={n} label={String(n)} selected={overs === n} onPress={() => setOvers(n)} />
            ))}
          </View>
          <Stepper label="Custom" value={overs} min={1} max={50} onChange={setOvers} />
        </Section>

        <Section title="Players per side">
          <Stepper label="Including the last batter" value={playersPerSide} min={2} max={16} onChange={setPlayersPerSide} />
          <AppText variant="caption" color="muted">
            You’ll add player names as they come in to bat or bowl.
          </AppText>
        </Section>

        <Section title="Toss">
          <AppText variant="label" color="textSoft">
            Who won the toss?
          </AppText>
          <View style={styles.chips}>
            {names.map((n, i) => (
              <Chip key={i} label={n} selected={tossWinner === i} onPress={() => setTossWinner(i as 0 | 1)} />
            ))}
          </View>
          <AppText variant="label" color="textSoft">
            They chose to
          </AppText>
          <View style={styles.chips}>
            <Chip label="Bat" selected={decision === 'bat'} onPress={() => setDecision('bat')} />
            <Chip label="Bowl" selected={decision === 'bowl'} onPress={() => setDecision('bowl')} />
          </View>
        </Section>

        <Pressable onPress={() => setShowRules((s) => !s)} hitSlop={8}>
          <AppText variant="label" color="primary">
            {showRules ? '− Hide rules' : '+ More rules (wides, no-balls, free hit…)'}
          </AppText>
        </Pressable>

        {showRules ? (
          <Card style={styles.rules}>
            <Stepper label="Runs for a wide" value={wideRuns} min={0} max={2} onChange={setWideRuns} />
            <Stepper label="Runs for a no-ball" value={noBallRuns} min={0} max={2} onChange={setNoBallRuns} />
            <Toggle label="Free hit after a no-ball" value={freeHit} onChange={setFreeHit} />
            <Toggle
              label="Ask shot direction"
              hint="One tap per scoring shot, for wagon wheels"
              value={trackShots}
              onChange={setTrackShots}
            />
            <Toggle
              label="Last man stands"
              hint="The last batter can bat alone"
              value={lastManStands}
              onChange={setLastManStands}
            />
            <Toggle
              label="Limit overs per bowler"
              hint={bowlerLimit ? `Max ${bowlerLimit} overs each` : 'No limit'}
              value={bowlerLimit !== null}
              onChange={(on) => setBowlerLimit(on ? suggestedLimit : null)}
            />
            {bowlerLimit !== null ? (
              <Stepper label="Overs per bowler" value={bowlerLimit} min={1} max={overs} onChange={setBowlerLimit} />
            ) : null}
          </Card>
        ) : null}

        {error ? (
          <AppText color="live" variant="label">
            {error}
          </AppText>
        ) : null}
        <Button title="Start match" onPress={start} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="eyebrow" color="primary">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const c = useColors();
  const btn = (delta: number, text: string) => {
    const next = value + delta;
    const disabled = next < min || next > max;
    return (
      <Pressable
        onPress={() => onChange(next)}
        disabled={disabled}
        hitSlop={6}
        style={[styles.stepBtn, { backgroundColor: c.surface2, borderColor: c.border, opacity: disabled ? 0.4 : 1 }]}>
        <AppText style={styles.stepText}>{text}</AppText>
      </Pressable>
    );
  };
  return (
    <View style={styles.stepper}>
      <AppText color="textSoft" style={styles.flex}>
        {label}
      </AppText>
      {btn(-1, '−')}
      <AppText style={styles.stepValue}>{value}</AppText>
      {btn(1, '+')}
    </View>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useColors();
  return (
    <View style={styles.stepper}>
      <View style={styles.flex}>
        <AppText color="textSoft">{label}</AppText>
        {hint ? (
          <AppText variant="caption" color="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.surface3 }} thumbColor="#ffffff" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.xl },
  section: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  rules: { gap: space.lg },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepBtn: { width: 40, height: 40, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: fonts.bold, fontSize: 20 },
  stepValue: { fontFamily: fonts.black, fontSize: 18, minWidth: 28, textAlign: 'center' },
});
