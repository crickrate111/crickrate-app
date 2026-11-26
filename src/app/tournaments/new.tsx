import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Section, Stepper, Toggle } from '@/components/form';
import { AppText, Button, Chip, TextField } from '@/components/ui';
import { GroundField } from '@/features/grounds/ground-picker';
import type { Ground } from '@/features/scoring/db';
import { createTeam, findTeamByName, listTeams, type Team } from '@/features/teams/db';
import { createTournament } from '@/features/tournaments/db';
import { FORMAT_LABEL } from '@/features/tournaments/labels';
import { DEFAULT_RULES, generateFixtures, validateSetup, type Format, type Rules } from '@/features/tournaments/logic';
import { radius, space, useColors } from '@/theme';

const OVER_PRESETS = [5, 6, 8, 10, 12, 15, 20];
const FORMATS: Format[] = ['league', 'league_knockout', 'knockout'];

export default function NewTournamentScreen() {
  const c = useColors();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [format, setFormat] = useState<Format>('league_knockout');
  const [qualifiers, setQualifiers] = useState<2 | 4>(4);
  const [double, setDouble] = useState(false);
  const [manual, setManual] = useState(false);
  const [overs, setOvers] = useState(10);
  const [playersPerSide, setPlayersPerSide] = useState(11);
  const [ground, setGround] = useState<Ground | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  // Selected team ids, in seed order.
  const [selected, setSelected] = useState<string[]>([]);
  const [newTeam, setNewTeam] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listTeams(db).then(setTeams).catch(() => {});
  }, [db]);

  const rules = { ...DEFAULT_RULES, qualifiers, doubleRoundRobin: double, playersPerSide };
  const problem = validateSetup(format, selected.length, rules);
  const isManual = manual && format !== 'knockout';
  const preview = problem ? null : fixtureSummary(format, selected, rules, isManual);

  function toggle(id: string) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  async function addTeam() {
    const n = newTeam.trim();
    if (n.length < 2) return;
    const existing = await findTeamByName(db, n);
    const team = existing ?? (await createTeam(db, n));
    if (!existing) setTeams((cur) => [team, ...cur]);
    setSelected((cur) => (cur.includes(team.id) ? cur : [...cur, team.id]));
    setNewTeam('');
  }

  async function create() {
    if (name.trim().length < 3) return setError('Give the tournament a name.');
    if (problem) return setError(problem);
    setError(null);
    setSaving(true);
    try {
      const id = await createTournament(db, {
        name,
        format,
        overs,
        rules: { ...rules, manualSchedule: isManual },
        teamIds: selected,
        groundId: ground?.id ?? null,
        manualLeague: isManual,
      });
      router.replace({ pathname: '/tournaments/[id]', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: c.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]} keyboardShouldPersistTaps="handled">
        <TextField label="Tournament name" value={name} onChangeText={setName} placeholder="e.g. Sunday Premier League 2026" maxLength={50} />

        <Section title="Format">
          <View style={styles.chips}>
            {FORMATS.map((f) => (
              <Chip key={f} label={FORMAT_LABEL[f]} selected={format === f} onPress={() => setFormat(f)} />
            ))}
          </View>
          {format === 'league_knockout' ? (
            <View style={styles.chips}>
              <Chip label="Top 2 → Final" selected={qualifiers === 2} onPress={() => setQualifiers(2)} />
              <Chip label="Top 4 → Semis → Final" selected={qualifiers === 4} onPress={() => setQualifiers(4)} />
            </View>
          ) : null}
          {format !== 'knockout' ? (
            <>
              <Toggle
                label="I’ll make the schedule myself"
                hint={manual ? 'Start with no league matches and add them one by one' : 'League matches are generated for you (you can still edit them)'}
                value={manual}
                onChange={setManual}
              />
              {!manual ? <Toggle label="Play each team twice" hint="Double round robin" value={double} onChange={setDouble} /> : null}
            </>
          ) : (
            <AppText variant="caption" color="muted">
              4 or 8 teams. They’re seeded in the order you pick them (1st plays last).
            </AppText>
          )}
        </Section>

        <Section title="Teams">
          {teams.length ? (
            <View style={styles.chips}>
              {teams.map((t) => {
                const seed = selected.indexOf(t.id);
                return <Chip key={t.id} label={seed >= 0 ? `${seed + 1}. ${t.name}` : t.name} selected={seed >= 0} onPress={() => toggle(t.id)} />;
              })}
            </View>
          ) : null}
          <View style={styles.addRow}>
            <View style={styles.flex}>
              <TextField label="Add a team" value={newTeam} onChangeText={setNewTeam} onSubmitEditing={addTeam} placeholder="Team name" autoCapitalize="words" maxLength={30} />
            </View>
            <Pressable onPress={addTeam} style={[styles.addBtn, { backgroundColor: c.primary }]} hitSlop={6}>
              <AppText variant="label" style={{ color: c.onPrimary }}>
                Add
              </AppText>
            </Pressable>
          </View>
          <AppText variant="caption" color={problem ? 'muted' : 'primary'}>
            {selected.length} selected{preview ? ` · ${preview}` : problem ? ` · ${problem}` : ''}
          </AppText>
        </Section>

        <Section title="Overs per innings">
          <View style={styles.chips}>
            {OVER_PRESETS.map((n) => (
              <Chip key={n} label={String(n)} selected={overs === n} onPress={() => setOvers(n)} />
            ))}
          </View>
          <Stepper label="Custom" value={overs} min={1} max={50} onChange={setOvers} />
          <Stepper label="Players per side" value={playersPerSide} min={2} max={16} onChange={setPlayersPerSide} />
        </Section>

        <Section title="Main ground (optional)">
          <GroundField value={ground} onChange={setGround} />
        </Section>

        {error ? (
          <AppText color="live" variant="label">
            {error}
          </AppText>
        ) : null}
        <Button title="Create tournament" onPress={create} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function fixtureSummary(format: Format, teamIds: string[], rules: Rules, manual: boolean) {
  const specs = generateFixtures(format, teamIds, rules);
  const league = specs.filter((s) => s.stage === 'league').length;
  const ko = specs.length - league;
  return [
    manual ? 'league matches added by you' : league ? `${league} league matches` : null,
    ko ? `${ko} knockout match${ko === 1 ? '' : 'es'}` : null,
  ]
    .filter(Boolean)
    .join(' + ');
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  addBtn: { height: 48, paddingHorizontal: space.lg, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
