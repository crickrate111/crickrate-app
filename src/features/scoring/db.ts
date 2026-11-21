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

export type Player = { id: string; name: string; teamId: TeamId };
export type Toss = { winnerTeamId: TeamId; decision: 'bat' | 'bowl' };
export type MatchStatus = 'in_progress' | 'completed';

export type LocalMatch = {
  id: string;
  config: MatchConfigInput;
  players: Player[];
  toss: Toss;
  status: MatchStatus;
  resultText: string | null;
  /** One-line score for lists, e.g. "Strikers 142/6 (20) · Titans 98/3 (12.4)". */
  summary: string | null;
  createdAt: number;
  updatedAt: number;
};

type MatchRow = {
  id: string;
  config: string;
  players: string;
  toss: string;
  status: MatchStatus;
  result_text: string | null;
  summary: string | null;
  created_at: number;
  updated_at: number;
};

type EventRow = { id: string; seq: number; event: string };

export const DATABASE_NAME = 'crickrate.db';
const SCHEMA_VERSION = 1;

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
  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

function toMatch(r: MatchRow): LocalMatch {
  return {
    id: r.id,
    config: JSON.parse(r.config),
    players: JSON.parse(r.players),
    toss: JSON.parse(r.toss),
    status: r.status,
    resultText: r.result_text,
    summary: r.summary,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export const newId = () => randomUUID();

export async function createMatch(
  db: SQLiteDatabase,
  input: { config: MatchConfigInput; toss: Toss; players?: Player[] },
): Promise<string> {
  const id = newId();
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO matches (id, config, players, toss, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'in_progress', ?, ?)`,
    id,
    JSON.stringify(input.config),
    JSON.stringify(input.players ?? []),
    JSON.stringify(input.toss),
    now,
    now,
  );
  return id;
}

export async function listMatches(db: SQLiteDatabase): Promise<LocalMatch[]> {
  const rows = await db.getAllAsync<MatchRow>(
    `SELECT * FROM matches ORDER BY (status = 'in_progress') DESC, updated_at DESC`,
  );
  return rows.map(toMatch);
}

export async function getMatch(
  db: SQLiteDatabase,
  id: string,
): Promise<{ match: LocalMatch; events: StoredEvent[] } | null> {
  const row = await db.getFirstAsync<MatchRow>('SELECT * FROM matches WHERE id = ?', id);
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
  });
}

export async function deleteLastEvent(db: SQLiteDatabase, matchId: string, seq: number, update: MatchUpdate) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM match_events WHERE match_id = ? AND seq = ?', matchId, seq);
    await updateMatch(db, matchId, update);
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
}

export async function deleteMatch(db: SQLiteDatabase, matchId: string) {
  // match_events rows go with it (ON DELETE CASCADE).
  await db.runAsync('DELETE FROM matches WHERE id = ?', matchId);
}
