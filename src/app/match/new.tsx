import type { MatchConfigInput } from '@crickrate/scoring-engine';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Section, Stepper, Toggle } from '@/components/form';
import { AppText, Button, Card, Chip } from '@/components/ui';
import { GroundField } from '@/features/grounds/ground-picker';
import { createGround, createMatch, listGrounds, type Ground, type Player } from '@/features/scoring/db';
import { createTeam, findTeamByName, getTeam, listTeams, touchTeam, type Team } from '@/features/teams/db';
import { TeamInput } from '@/features/teams/team-input';
import { getFixture, getTournament, linkFixtureMatch } from '@/features/tournaments/db';
import { space, useColors } from '@/theme';

const OVER_PRESETS = [5, 6, 8, 10, 12, 15, 20];

export default function NewMatchScreen() {
  const c = useColors();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  // Set when scoring a tournament fixture: teams, overs and ground come from the tournament.
  // Set when starting from a confirmed ground booking: the venue becomes the ground.
  const params = useLocalSearchParams<{
    fixtureId?: string;
    teamA?: string;
    teamB?: string;
    groundName?: string;
    groundCity?: string;
    groundLat?: string;
    groundLng?: string;
    bookingTeam?: string;
  }>();
  const [fixture, setFixture] = useState<{ id: string; label: string; tournament: string } | null>(null);

  const [teamA, setTeamA] = useState(() => params.bookingTeam ?? '');
  const [teamB, setTeamB] = useState('');
  const [savedA, setSavedA] = useState<Team | null>(null);
  const [savedB, setSavedB] = useState<Team | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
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

  useEffect(() => {
    listTeams(db).then(setTeams).catch(() => {});
  }, [db]);

  const { fixtureId, teamA: fixtureA, teamB: fixtureB } = params;
  useEffect(() => {
    if (!fixtureId || !fixtureA || !fixtureB) return;
    (async () => {
      const f = await getFixture(db, fixtureId);
      const t = f ? await getTournament(db, f.tournamentId) : null;
      const [a, b] = await Promise.all([getTeam(db, fixtureA), getTeam(db, fixtureB)]);
      if (!f || !t || !a || !b) throw new Error('This fixture is no longer available.');
      // The fixture's own ground, else the tournament's main ground.
      const groundId = f.groundId ?? t.tournament.groundId;
      const grounds = groundId ? await listGrounds(db) : [];
      return { f, t, a, b, ground: grounds.find((g) => g.id === groundId) ?? null };
    })()
      .then(({ f, t, a, b, ground: g }) => {
        setFixture({ id: f.id, label: f.label, tournament: t.tournament.name });
        setTeamA(a.team.name);
        setTeamB(b.team.name);
        setSavedA(a.team);
        setSavedB(b.team);
        setOvers(t.tournament.overs);
        setPlayersPerSide(t.tournament.rules.playersPerSide);
        if (g) setGround(g);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [db, fixtureId, fixtureA, fixtureB]);

  const { groundName, groundCity, groundLat, groundLng } = params;
  useEffect(() => {
    if (!groundName) return;
    (async () => {
      // Reuse a saved ground with the same name, so stats stay together.
      const existing = (await listGrounds(db)).find((g) => g.name.toLowerCase() === groundName.trim().toLowerCase());
      if (existing) return existing;
      const lat = groundLat ? Number(groundLat) : null;
      const lng = groundLng ? Number(groundLng) : null;
      return createGround(db, { name: groundName, city: groundCity || null, lat, lng });
    })()
      .then(setGround)
      .catch(() => {});
  }, [db, groundName, groundCity, groundLat, groundLng]);

  const names = [teamA.trim() || 'Team A', teamB.trim() || 'Team B'];

  /** The saved team for a side: the one picked, one with the same name, or a new one. */
  async function resolveTeam(name: string, picked: Team | null) {
    const team = picked ?? (await findTeamByName(db, name)) ?? (await createTeam(db, name));
    await touchTeam(db, team.id);
    const full = await getTeam(db, team.id);
    return { id: team.id, name: full?.team.name ?? team.name, roster: full?.players ?? [] };
  }
  // Common default: overs split evenly over 5 bowlers (e.g. 20 overs -> 4 each).
  const suggestedLimit = Math.max(1, Math.ceil(overs / 5));

  async function start() {
    if (!teamA.trim() || !teamB.trim()) return setError('Enter both team names.');
    if (teamA.trim().toLowerCase() === teamB.trim().toLowerCase()) return setError('Team names must be different.');
    if (tossWinner === null || decision === null) return setError('Who won the toss, and what did they choose?');
    setError(null);
    setSaving(true);

    let sides: Awaited<ReturnType<typeof resolveTeam>>[];
    try {
      sides = [await resolveTeam(teamA, savedA), await resolveTeam(teamB, savedB)];
    } catch (e) {
      setSaving(false);
      return setError(e instanceof Error ? e.message : String(e));
    }
    if (sides[0].id === sides[1].id) {
      setSaving(false);
      return setError('Pick two different teams.');
    }
    const ids = sides.map((t) => t.id);
    // Saved players are ready in the pickers. Someone saved in both teams plays for the first.
    const seen = new Set<string>();
    const players: Player[] = sides.flatMap((t) =>
      t.roster
        .filter((p) => !seen.has(p.id) && seen.add(p.id))
        .map((p) => ({ id: p.id, name: p.name, teamId: t.id, ...(p.bats ? { bats: p.bats } : {}) })),
    );
    const winner = ids[tossWinner];
    const loser = ids[1 - tossWinner];
    const config: MatchConfigInput = {
      teams: [
        { id: ids[0], name: sides[0].name },
        { id: ids[1], name: sides[1].name },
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
        players,
        groundId: ground?.id ?? null,
        settings: { trackShots },
      });
      if (fixture) await linkFixtureMatch(db, fixture.id, id, ids[0], ids[1]);
      router.replace({ pathname: '/match/[id]', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: c.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]} keyboardShouldPersistTaps="handled">
        {fixture ? <Stack.Screen options={{ title: fixture.label }} /> : null}
        <Section title={fixture ? fixture.tournament : 'Teams'}>
          {fixture ? (
            <Card>
              <AppText variant="heading">
                {teamA} vs {teamB}
              </AppText>
              <AppText variant="caption" color="muted">
                {fixture.label} · {overs} overs · {playersPerSide} a side
              </AppText>
            </Card>
          ) : (
            <>
              <TeamInput label="Team 1" value={teamA} onChange={setTeamA} selectedId={savedA?.id ?? null} onSelect={setSavedA} teams={teams} excludeId={savedB?.id ?? null} />
              <TeamInput label="Team 2" value={teamB} onChange={setTeamB} selectedId={savedB?.id ?? null} onSelect={setSavedB} teams={teams} excludeId={savedA?.id ?? null} />
              <Pressable onPress={() => router.push('/teams')} hitSlop={6}>
                <AppText variant="caption" color="primary">
                  Manage teams and players
                </AppText>
              </Pressable>
            </>
          )}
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  rules: { gap: space.lg },
});
