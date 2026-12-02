/**
 * On-device storage for matches being scored. Works fully offline.
 *
 * A match is its config (teams, overs, rules) plus an ordered list of events; the scoring
 * engine replays the events to get the score. Undo deletes the last event.
 * Step 6 (sync) will add upload state to these tables.
 */
import type { MatchConfigInput, ScoringEvent, StoredEvent, TeamId } from '@crickrate/scoring-engine';
import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

export type BatHand = 'right' | 'left';
export type Player = { id: string; name: string; teamId: TeamId; bats?: BatHand };
export type Toss = { winnerTeamId: TeamId; decision: 'bat' | 'bowl' };
export type MatchStatus = 'in_progress' | 'completed';
export type MatchSettings = { trackShots: boolean };
export const DEFAULT_SETTINGS: MatchSettings = { trackShots: true };

export type Ground = {
  id: string;
  name: string;
  city: string | null;
  lat: number | null;
  lng: number | null;
  lastUsedAt: number;
};

export type LocalMatch = {
  id: string;
  config: MatchConfigInput;
  players: Player[];
  toss: Toss;
  ground: Ground | null;
  settings: MatchSettings;
  status: MatchStatus;
  resultText: string | null;
  /** One-line score for lists, e.g. "Strikers 142/6 (20) · Titans 98/3 (12.4)". */
  summary: string | null;
  /** Set on a super over: the tied match it decides, and which super over (1, 2…). */
  superOverOf: string | null;
  superOverNumber: number | null;
  createdAt: number;
  updatedAt: number;
};

type MatchRow = {
  id: string;
  config: string;
  players: string;
  toss: string;
  ground_id: string | null;
  settings: string | null;
  status: MatchStatus;
  result_text: string | null;
  summary: string | null;
  super_over_of: string | null;
  super_over_number: number | null;
  created_at: number;
  updated_at: number;
};
type GroundRow = { id: string; name: string; city: string | null; lat: number | null; lng: number | null; last_used_at: number };
/** A match row joined with its ground (columns prefixed g_). */
type MatchJoinRow = MatchRow & {
  g_id: string | null;
  g_name: string | null;
  g_city: string | null;
  g_lat: number | null;
  g_lng: number | null;
  g_last_used_at: number | null;
};

type EventRow = { id: string; seq: number; event: string };

export const DATABASE_NAME = 'crickrate.db';
const SCHEMA_VERSION = 7;

/** Runs on app start (SQLiteProvider onInit). Bump SCHEMA_VERSION and add a step for each change. */
export async function migrate(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version >= SCHEMA_VERSION) return;

  if (version < 1) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY NOT NULL,
        config TEXT NOT NULL,
        players TEXT NOT NULL,
        toss TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'in_progress',
        result_text TEXT,
        summary TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS match_events (
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        seq INTEGER NOT NULL,
        id TEXT NOT NULL,
        event TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (match_id, seq)
      );
    `);
  }
  if (version < 2) {
    // Grounds (for ground-wise stats) and per-match settings (e.g. shot tracking).
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS grounds (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        city TEXT,
        lat REAL,
        lng REAL,
        created_at INTEGER NOT NULL,
        last_used_at INTEGER NOT NULL
      );
      ALTER TABLE matches ADD COLUMN ground_id TEXT REFERENCES grounds(id) ON DELETE SET NULL;
      ALTER TABLE matches ADD COLUMN settings TEXT;
    `);
  }
  if (version < 3) {
    // Saved teams and players. A player is one person across teams (unique by phone);
    // match player ids are these ids, so stats can be added up across matches.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        last_used_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        phone TEXT UNIQUE,
        bats TEXT,
        bowls TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS team_players (
        team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        added_at INTEGER NOT NULL,
        PRIMARY KEY (team_id, player_id)
      );
      CREATE INDEX IF NOT EXISTS team_players_player ON team_players(player_id);
    `);
  }
  if (version < 4) {
    // Tournaments: teams, and fixtures that point at the match once it's scored.
    // Knockout fixtures can hold a source ("rank:1", "winner:<fixtureId>") until teams are known.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS tournaments (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        format TEXT NOT NULL,
        overs INTEGER NOT NULL,
        rules TEXT NOT NULL,
        ground_id TEXT REFERENCES grounds(id) ON DELETE SET NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tournament_teams (
        tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
        team_id TEXT NOT NULL,
        seed INTEGER NOT NULL,
        PRIMARY KEY (tournament_id, team_id)
      );
      CREATE TABLE IF NOT EXISTS fixtures (
        id TEXT PRIMARY KEY NOT NULL,
        tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
        stage TEXT NOT NULL,
        round INTEGER NOT NULL,
        position INTEGER NOT NULL,
        label TEXT,
        team_a TEXT,
        team_b TEXT,
        source_a TEXT,
        source_b TEXT,
        match_id TEXT REFERENCES matches(id) ON DELETE SET NULL
      );
      CREATE INDEX IF NOT EXISTS fixtures_tournament ON fixtures(tournament_id);
    `);
  }
  if (version < 5) {
    // Per-fixture schedule and ground (organisers can edit fixtures by hand).
    await db.execAsync(`
      ALTER TABLE fixtures ADD COLUMN scheduled_at INTEGER;
      ALTER TABLE fixtures ADD COLUMN ground_id TEXT REFERENCES grounds(id) ON DELETE SET NULL;
    `);
  }
  if (version < 6) {
    // Super overs are 1-over matches linked to the tied match they decide.
    await db.execAsync(`
      ALTER TABLE matches ADD COLUMN super_over_of TEXT REFERENCES matches(id) ON DELETE CASCADE;
      ALTER TABLE matches ADD COLUMN super_over_number INTEGER;
      CREATE INDEX IF NOT EXISTS matches_super_over ON matches(super_over_of);
    `);
  }
  if (version < 7) {
    // Live link: share code, and what still needs uploading (first ball not yet
    // synced, plus a counter bumped on every change so a finished upload only
    // clears the flag if nothing changed meanwhile).
    await db.execAsync(`
      ALTER TABLE matches ADD COLUMN live_code TEXT;
      ALTER TABLE matches ADD COLUMN live_dirty_from INTEGER;
      ALTER TABLE matches ADD COLUMN live_version INTEGER NOT NULL DEFAULT 0;
    `);
  }
  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

const MATCH_SELECT = `
  SELECT m.*, g.id AS g_id, g.name AS g_name, g.city AS g_city, g.lat AS g_lat, g.lng AS g_lng,
         g.last_used_at AS g_last_used_at
  FROM matches m LEFT JOIN grounds g ON g.id = m.ground_id`;

function toGround(r: GroundRow): Ground {
  return { id: r.id, name: r.name, city: r.city, lat: r.lat, lng: r.lng, lastUsedAt: r.last_used_at };
}

function toMatch(r: MatchJoinRow): LocalMatch {
  return {
    id: r.id,
    config: JSON.parse(r.config),
    players: JSON.parse(r.players),
    toss: JSON.parse(r.toss),
    ground: r.g_id
      ? toGround({ id: r.g_id, name: r.g_name ?? '', city: r.g_city, lat: r.g_lat, lng: r.g_lng, last_used_at: r.g_last_used_at ?? 0 })
      : null,
    settings: { ...DEFAULT_SETTINGS, ...(r.settings ? JSON.parse(r.settings) : {}) },
    status: r.status,
    resultText: r.result_text,
    summary: r.summary,
    superOverOf: r.super_over_of,
    superOverNumber: r.super_over_number,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export const newId = () => randomUUID();

export async function createMatch(
  db: SQLiteDatabase,
  input: {
    config: MatchConfigInput;
    toss: Toss;
    players?: Player[];
    groundId?: string | null;
    settings?: MatchSettings;
    superOver?: { of: string; number: number };
  },
): Promise<string> {
  const id = newId();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO matches (id, config, players, toss, ground_id, settings, status, super_over_of, super_over_number, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'in_progress', ?, ?, ?, ?)`,
      id,
      JSON.stringify(input.config),
      JSON.stringify(input.players ?? []),
      JSON.stringify(input.toss),
      input.groundId ?? null,
      JSON.stringify(input.settings ?? DEFAULT_SETTINGS),
      input.superOver?.of ?? null,
      input.superOver?.number ?? null,
      now,
      now,
    );
    if (input.groundId) await db.runAsync('UPDATE grounds SET last_used_at = ? WHERE id = ?', now, input.groundId);
  });
  return id;
}

export async function listMatches(db: SQLiteDatabase): Promise<LocalMatch[]> {
  const rows = await db.getAllAsync<MatchJoinRow>(
    `${MATCH_SELECT} WHERE m.super_over_of IS NULL ORDER BY (m.status = 'in_progress') DESC, m.updated_at DESC`,
  );
  return rows.map(toMatch);
}

/** Super overs played to decide a tied match, in order, with their events. */
export async function getSuperOvers(db: SQLiteDatabase, matchId: string): Promise<{ match: LocalMatch; events: StoredEvent[] }[]> {
  const rows = await db.getAllAsync<{ id: string }>(
    'SELECT id FROM matches WHERE super_over_of = ? ORDER BY super_over_number',
    matchId,
  );
  const out: { match: LocalMatch; events: StoredEvent[] }[] = [];
  for (const r of rows) {
    const m = await getMatch(db, r.id);
    if (m) out.push(m);
  }
  return out;
}

/** Updates the list result of a tied match once a super over decides it. */
export async function setResultText(db: SQLiteDatabase, matchId: string, resultText: string) {
  await db.runAsync('UPDATE matches SET result_text = ?, updated_at = ? WHERE id = ?', resultText, Date.now(), matchId);
  await markLiveDirty(db, matchId, null);
}

export async function getMatch(
  db: SQLiteDatabase,
  id: string,
): Promise<{ match: LocalMatch; events: StoredEvent[] } | null> {
  const row = await db.getFirstAsync<MatchJoinRow>(`${MATCH_SELECT} WHERE m.id = ?`, id);
  if (!row) return null;
  const eventRows = await db.getAllAsync<EventRow>(
    'SELECT id, seq, event FROM match_events WHERE match_id = ? ORDER BY seq',
    id,
  );
  const events = eventRows.map((e) => ({ ...(JSON.parse(e.event) as ScoringEvent), id: e.id, seq: e.seq }));
  return { match: toMatch(row), events };
}

type MatchUpdate = { status: MatchStatus; resultText: string | null; summary: string | null };

export async function appendEvent(db: SQLiteDatabase, matchId: string, event: StoredEvent, update: MatchUpdate) {
  const { id, seq, ...payload } = event;
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO match_events (match_id, seq, id, event, created_at) VALUES (?, ?, ?, ?, ?)',
      matchId,
      seq,
      id,
      JSON.stringify(payload),
      Date.now(),
    );
    await updateMatch(db, matchId, update);
    await markLiveDirty(db, matchId, seq);
  });
}

export async function deleteLastEvent(db: SQLiteDatabase, matchId: string, seq: number, update: MatchUpdate) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM match_events WHERE match_id = ? AND seq = ?', matchId, seq);
    await updateMatch(db, matchId, update);
    await markLiveDirty(db, matchId, seq);
  });
}

async function updateMatch(db: SQLiteDatabase, matchId: string, u: MatchUpdate) {
  await db.runAsync(
    'UPDATE matches SET status = ?, result_text = ?, summary = ?, updated_at = ? WHERE id = ?',
    u.status,
    u.resultText,
    u.summary,
    Date.now(),
    matchId,
  );
}

export async function savePlayers(db: SQLiteDatabase, matchId: string, players: Player[]) {
  await db.runAsync(
    'UPDATE matches SET players = ?, updated_at = ? WHERE id = ?',
    JSON.stringify(players),
    Date.now(),
    matchId,
  );
  await markLiveDirty(db, matchId, null);
}

// --- Live link sync state ----------------------------------------------------

/**
 * Notes that the shared copy needs an upload from ball `fromSeq` (null = only
 * players/result changed, i.e. from after the last ball). Harmless for
 * matches that aren't shared.
 */
async function markLiveDirty(db: SQLiteDatabase, matchId: string, fromSeq: number | null) {
  await db.runAsync(
    `UPDATE matches SET
       live_dirty_from = MIN(COALESCE(live_dirty_from, 1000000000),
                             COALESCE(?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM match_events WHERE match_id = ?))),
       live_version = live_version + 1
     WHERE id = ?`,
    fromSeq,
    matchId,
    matchId,
  );
}

export type LiveSyncState = { code: string | null; dirtyFrom: number | null; version: number };

export async function getLiveSyncState(db: SQLiteDatabase, matchId: string): Promise<LiveSyncState> {
  const row = await db.getFirstAsync<{ live_code: string | null; live_dirty_from: number | null; live_version: number }>(
    'SELECT live_code, live_dirty_from, live_version FROM matches WHERE id = ?',
    matchId,
  );
  return { code: row?.live_code ?? null, dirtyFrom: row?.live_dirty_from ?? null, version: row?.live_version ?? 0 };
}

export async function setLiveCode(db: SQLiteDatabase, matchId: string, code: string | null, dirtyFrom: number | null) {
  await db.runAsync(
    'UPDATE matches SET live_code = ?, live_dirty_from = ?, live_version = live_version + 1 WHERE id = ?',
    code,
    dirtyFrom,
    matchId,
  );
}

/** After an upload: clear the flag only if nothing changed since it started. */
export async function markLiveSynced(db: SQLiteDatabase, matchId: string, version: number) {
  await db.runAsync('UPDATE matches SET live_dirty_from = NULL WHERE id = ? AND live_version = ?', matchId, version);
}

/** The server is missing balls: upload again from `fromSeq`. */
export async function setLiveDirtyFrom(db: SQLiteDatabase, matchId: string, fromSeq: number) {
  await db.runAsync(
    'UPDATE matches SET live_dirty_from = MIN(COALESCE(live_dirty_from, 1000000000), ?), live_version = live_version + 1 WHERE id = ?',
    fromSeq,
    matchId,
  );
}

export async function saveSettings(db: SQLiteDatabase, matchId: string, settings: MatchSettings) {
  await db.runAsync('UPDATE matches SET settings = ? WHERE id = ?', JSON.stringify(settings), matchId);
}

// --- Grounds ---------------------------------------------------------------

/** Saved grounds, most recently used first. */
export async function listGrounds(db: SQLiteDatabase): Promise<Ground[]> {
  const rows = await db.getAllAsync<GroundRow>('SELECT * FROM grounds ORDER BY last_used_at DESC, name');
  return rows.map(toGround);
}

export async function createGround(
  db: SQLiteDatabase,
  input: { name: string; city?: string | null; lat?: number | null; lng?: number | null },
): Promise<Ground> {
  const ground: Ground = {
    id: newId(),
    name: input.name.trim().replace(/\s+/g, ' '),
    city: input.city?.trim().replace(/\s+/g, ' ') || null,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    lastUsedAt: Date.now(),
  };
  await db.runAsync(
    'INSERT INTO grounds (id, name, city, lat, lng, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ground.id,
    ground.name,
    ground.city,
    ground.lat,
    ground.lng,
    ground.lastUsedAt,
    ground.lastUsedAt,
  );
  return ground;
}

export async function deleteMatch(db: SQLiteDatabase, matchId: string) {
  // match_events rows go with it (ON DELETE CASCADE).
  await db.runAsync('DELETE FROM matches WHERE id = ?', matchId);
}

/** Every match on this phone with its events (for stats). */
export async function loadAllMatches(db: SQLiteDatabase): Promise<{ match: LocalMatch; events: StoredEvent[] }[]> {
  // Super overs don't count towards career stats (as in official cricket).
  const rows = await db.getAllAsync<MatchJoinRow>(`${MATCH_SELECT} WHERE m.super_over_of IS NULL ORDER BY m.created_at`);
  const eventRows = await db.getAllAsync<EventRow & { match_id: string }>(
    'SELECT match_id, id, seq, event FROM match_events ORDER BY match_id, seq',
  );
  const byMatch = new Map<string, StoredEvent[]>();
  for (const e of eventRows) {
    const list = byMatch.get(e.match_id) ?? [];
    list.push({ ...(JSON.parse(e.event) as ScoringEvent), id: e.id, seq: e.seq });
    byMatch.set(e.match_id, list);
  }
  return rows.map((r) => ({ match: toMatch(r), events: byMatch.get(r.id) ?? [] }));
}
