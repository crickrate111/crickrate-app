import type { SQLiteDatabase } from 'expo-sqlite';

import { newId } from '@/features/scoring/db';

import { DEFAULT_RULES, generateFixtures, type Format, type Rules, type Stage } from './logic';

export type Tournament = {
  id: string;
  name: string;
  format: Format;
  overs: number;
  rules: Rules;
  groundId: string | null;
  createdAt: number;
};

export type Fixture = {
  id: string;
  tournamentId: string;
  stage: Stage;
  round: number;
  position: number;
  label: string;
  teamA: string | null;
  teamB: string | null;
  sourceA: string | null;
  sourceB: string | null;
  matchId: string | null;
  /** Epoch ms, or null if not scheduled. */
  scheduledAt: number | null;
  groundId: string | null;
};

type TournamentRow = {
  id: string;
  name: string;
  format: Format;
  overs: number;
  rules: string;
  ground_id: string | null;
  created_at: number;
};
type FixtureRow = {
  id: string;
  tournament_id: string;
  stage: Stage;
  round: number;
  position: number;
  label: string | null;
  team_a: string | null;
  team_b: string | null;
  source_a: string | null;
  source_b: string | null;
  match_id: string | null;
  scheduled_at: number | null;
  ground_id: string | null;
};

const toTournament = (r: TournamentRow): Tournament => ({
  id: r.id,
  name: r.name,
  format: r.format,
  overs: r.overs,
  rules: { ...DEFAULT_RULES, ...JSON.parse(r.rules) },
  groundId: r.ground_id,
  createdAt: r.created_at,
});

const toFixture = (r: FixtureRow): Fixture => ({
  id: r.id,
  tournamentId: r.tournament_id,
  stage: r.stage,
  round: r.round,
  position: r.position,
  label: r.label ?? '',
  teamA: r.team_a,
  teamB: r.team_b,
  sourceA: r.source_a,
  sourceB: r.source_b,
  matchId: r.match_id,
  scheduledAt: r.scheduled_at,
  groundId: r.ground_id,
});

/** Creates the tournament, its teams (in seed order) and all fixtures. */
export async function createTournament(
  db: SQLiteDatabase,
  input: {
    name: string;
    format: Format;
    overs: number;
    rules: Rules;
    teamIds: string[];
    groundId: string | null;
    /** Skip the generated league fixtures; the organiser adds them by hand. */
    manualLeague?: boolean;
  },
): Promise<string> {
  const id = newId();
  const now = Date.now();
  const specs = generateFixtures(input.format, input.teamIds, input.rules).filter((s) => !(input.manualLeague && s.stage === 'league'));
  const ids = new Map(specs.map((s) => [s.key, newId()]));
  // Sources refer to other fixtures by key; store them by fixture id.
  const src = (s: string | null) => {
    if (!s?.startsWith('winner:')) return s;
    return `winner:${ids.get(s.slice(7)) ?? s.slice(7)}`;
  };
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO tournaments (id, name, format, overs, rules, ground_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      input.name.trim().replace(/\s+/g, ' '),
      input.format,
      input.overs,
      JSON.stringify(input.rules),
      input.groundId,
      now,
      now,
    );
    for (const [seed, teamId] of input.teamIds.entries()) {
      await db.runAsync('INSERT INTO tournament_teams (tournament_id, team_id, seed) VALUES (?, ?, ?)', id, teamId, seed + 1);
    }
    for (const s of specs) {
      await db.runAsync(
        `INSERT INTO fixtures (id, tournament_id, stage, round, position, label, team_a, team_b, source_a, source_b)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ids.get(s.key)!,
        id,
        s.stage,
        s.round,
        s.position,
        s.label,
        s.teamA,
        s.teamB,
        src(s.sourceA),
        src(s.sourceB),
      );
    }
  });
  return id;
}

export async function listTournaments(db: SQLiteDatabase): Promise<(Tournament & { teamCount: number; played: number; total: number })[]> {
  const rows = await db.getAllAsync<TournamentRow & { team_count: number; played: number; total: number }>(
    `SELECT t.*,
       (SELECT COUNT(*) FROM tournament_teams tt WHERE tt.tournament_id = t.id) AS team_count,
       (SELECT COUNT(*) FROM fixtures f JOIN matches m ON m.id = f.match_id
          WHERE f.tournament_id = t.id AND m.status = 'completed') AS played,
       (SELECT COUNT(*) FROM fixtures f WHERE f.tournament_id = t.id) AS total
     FROM tournaments t ORDER BY t.updated_at DESC`,
  );
  return rows.map((r) => ({ ...toTournament(r), teamCount: r.team_count, played: r.played, total: r.total }));
}

export async function getTournament(
  db: SQLiteDatabase,
  id: string,
): Promise<{ tournament: Tournament; teamIds: string[]; fixtures: Fixture[] } | null> {
  const t = await db.getFirstAsync<TournamentRow>('SELECT * FROM tournaments WHERE id = ?', id);
  if (!t) return null;
  const teams = await db.getAllAsync<{ team_id: string }>(
    'SELECT team_id FROM tournament_teams WHERE tournament_id = ? ORDER BY seed',
    id,
  );
  const fixtures = await db.getAllAsync<FixtureRow>(
    'SELECT * FROM fixtures WHERE tournament_id = ? ORDER BY round, position',
    id,
  );
  return { tournament: toTournament(t), teamIds: teams.map((r) => r.team_id), fixtures: fixtures.map(toFixture) };
}

export async function getFixture(db: SQLiteDatabase, fixtureId: string): Promise<Fixture | null> {
  const r = await db.getFirstAsync<FixtureRow>('SELECT * FROM fixtures WHERE id = ?', fixtureId);
  return r ? toFixture(r) : null;
}

/** Links a scored match to its fixture (and the teams it was played between). */
export async function linkFixtureMatch(db: SQLiteDatabase, fixtureId: string, matchId: string, teamA: string, teamB: string) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE fixtures SET match_id = ?, team_a = ?, team_b = ? WHERE id = ?', matchId, teamA, teamB, fixtureId);
    await db.runAsync(
      'UPDATE tournaments SET updated_at = ? WHERE id = (SELECT tournament_id FROM fixtures WHERE id = ?)',
      Date.now(),
      fixtureId,
    );
  });
}

/** Adds a league match between two tournament teams, numbered after the existing ones. */
export async function addLeagueFixture(
  db: SQLiteDatabase,
  tournamentId: string,
  input: { teamA: string; teamB: string; scheduledAt: number | null; groundId: string | null },
): Promise<string> {
  const id = newId();
  const max = await db.getFirstAsync<{ n: number | null }>(
    "SELECT MAX(position) AS n FROM fixtures WHERE tournament_id = ? AND stage = 'league'",
    tournamentId,
  );
  const position = (max?.n ?? 0) + 1;
  await db.runAsync(
    `INSERT INTO fixtures (id, tournament_id, stage, round, position, label, team_a, team_b, scheduled_at, ground_id)
     VALUES (?, ?, 'league', 1, ?, ?, ?, ?, ?, ?)`,
    id,
    tournamentId,
    position,
    `Match ${position}`,
    input.teamA,
    input.teamB,
    input.scheduledAt,
    input.groundId,
  );
  await touchTournament(db, tournamentId);
  return id;
}

/** Edits a fixture that hasn't been played. Knockout teams come from results, so only league teams change. */
export async function updateFixture(
  db: SQLiteDatabase,
  fixtureId: string,
  patch: { teamA?: string; teamB?: string; scheduledAt?: number | null; groundId?: string | null },
) {
  const f = await getFixture(db, fixtureId);
  if (!f) throw new Error('This match no longer exists.');
  if (f.matchId) throw new Error('This match has already been started, so it can’t be edited.');
  const teams = f.stage === 'league' && patch.teamA && patch.teamB;
  await db.runAsync(
    `UPDATE fixtures SET team_a = ?, team_b = ?, scheduled_at = ?, ground_id = ? WHERE id = ?`,
    teams ? patch.teamA! : f.teamA,
    teams ? patch.teamB! : f.teamB,
    'scheduledAt' in patch ? (patch.scheduledAt ?? null) : f.scheduledAt,
    'groundId' in patch ? (patch.groundId ?? null) : f.groundId,
    fixtureId,
  );
  await touchTournament(db, f.tournamentId);
}

/** Deletes an unplayed league match. */
export async function deleteFixture(db: SQLiteDatabase, fixtureId: string) {
  const f = await getFixture(db, fixtureId);
  if (!f) return;
  if (f.matchId) throw new Error('This match has been started. Delete the match from your match list first.');
  if (f.stage !== 'league') throw new Error('Knockout matches can’t be deleted.');
  await db.runAsync('DELETE FROM fixtures WHERE id = ?', fixtureId);
  await touchTournament(db, f.tournamentId);
}

/** Manual schedules: mark the league stage finished (fills the knockouts) or reopen it. */
export async function setLeagueClosed(db: SQLiteDatabase, tournamentId: string, closed: boolean) {
  const t = await db.getFirstAsync<{ rules: string }>('SELECT rules FROM tournaments WHERE id = ?', tournamentId);
  if (!t) return;
  const rules = { ...JSON.parse(t.rules), leagueClosed: closed };
  await db.runAsync('UPDATE tournaments SET rules = ?, updated_at = ? WHERE id = ?', JSON.stringify(rules), Date.now(), tournamentId);
}

async function touchTournament(db: SQLiteDatabase, tournamentId: string) {
  await db.runAsync('UPDATE tournaments SET updated_at = ? WHERE id = ?', Date.now(), tournamentId);
}

export async function deleteTournament(db: SQLiteDatabase, id: string) {
  // Fixtures and team links go with it; scored matches stay in the match list.
  await db.runAsync('DELETE FROM tournaments WHERE id = ?', id);
}

/** Names of tournaments a team is in (a team can't be deleted while it's in one). */
export async function tournamentsOfTeam(db: SQLiteDatabase, teamId: string): Promise<string[]> {
  const rows = await db.getAllAsync<{ name: string }>(
    'SELECT t.name FROM tournaments t JOIN tournament_teams tt ON tt.tournament_id = t.id WHERE tt.team_id = ?',
    teamId,
  );
  return rows.map((r) => r.name);
}
