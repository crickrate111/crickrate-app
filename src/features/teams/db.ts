/**
 * Saved teams and players (on this phone; synced to the account in a later step).
 *
 * A player is one person: the same phone number in two teams is the same player, so their
 * stats add up across every team they play for. Players without a phone are just names.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { newId, type BatHand } from '@/features/scoring/db';

export type BowlType = 'pace' | 'spin';

export type SavedPlayer = {
  id: string;
  name: string;
  phone: string | null;
  bats: BatHand | null;
  bowls: BowlType | null;
};

export type Team = { id: string; name: string; playerCount: number; lastUsedAt: number };

type PlayerRow = { id: string; name: string; phone: string | null; bats: BatHand | null; bowls: BowlType | null };

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Saved teams, most recently used first. */
export async function listTeams(db: SQLiteDatabase): Promise<Team[]> {
  const rows = await db.getAllAsync<{ id: string; name: string; player_count: number; last_used_at: number }>(
    `SELECT t.id, t.name, t.last_used_at, COUNT(tp.player_id) AS player_count
     FROM teams t LEFT JOIN team_players tp ON tp.team_id = t.id
     GROUP BY t.id ORDER BY t.last_used_at DESC, t.name`,
  );
  return rows.map((r) => ({ id: r.id, name: r.name, playerCount: r.player_count, lastUsedAt: r.last_used_at }));
}

export async function getTeam(db: SQLiteDatabase, teamId: string): Promise<{ team: Team; players: SavedPlayer[] } | null> {
  const t = await db.getFirstAsync<{ id: string; name: string; last_used_at: number }>(
    'SELECT id, name, last_used_at FROM teams WHERE id = ?',
    teamId,
  );
  if (!t) return null;
  const players = await db.getAllAsync<PlayerRow>(
    `SELECT p.id, p.name, p.phone, p.bats, p.bowls FROM players p
     JOIN team_players tp ON tp.player_id = p.id
     WHERE tp.team_id = ? ORDER BY tp.added_at, p.name`,
    teamId,
  );
  return { team: { id: t.id, name: t.name, playerCount: players.length, lastUsedAt: t.last_used_at }, players };
}

export async function findTeamByName(db: SQLiteDatabase, name: string): Promise<Team | null> {
  const r = await db.getFirstAsync<{ id: string; name: string; last_used_at: number }>(
    'SELECT id, name, last_used_at FROM teams WHERE name = ? COLLATE NOCASE',
    clean(name),
  );
  return r ? { id: r.id, name: r.name, playerCount: 0, lastUsedAt: r.last_used_at } : null;
}

export async function createTeam(db: SQLiteDatabase, name: string): Promise<Team> {
  const now = Date.now();
  const team: Team = { id: newId(), name: clean(name), playerCount: 0, lastUsedAt: now };
  await db.runAsync(
    'INSERT INTO teams (id, name, created_at, updated_at, last_used_at) VALUES (?, ?, ?, ?, ?)',
    team.id,
    team.name,
    now,
    now,
    now,
  );
  return team;
}

export async function renameTeam(db: SQLiteDatabase, teamId: string, name: string) {
  await db.runAsync('UPDATE teams SET name = ?, updated_at = ? WHERE id = ?', clean(name), Date.now(), teamId);
}

export async function touchTeam(db: SQLiteDatabase, teamId: string) {
  await db.runAsync('UPDATE teams SET last_used_at = ? WHERE id = ?', Date.now(), teamId);
}

/** Deletes the team. Its players stay (they may play for other teams, and have match history). */
export async function deleteTeam(db: SQLiteDatabase, teamId: string) {
  await db.runAsync('DELETE FROM teams WHERE id = ?', teamId);
}

export async function findPlayerByPhone(db: SQLiteDatabase, phone: string): Promise<SavedPlayer | null> {
  return db.getFirstAsync<PlayerRow>('SELECT id, name, phone, bats, bowls FROM players WHERE phone = ?', phone);
}

/** Teams a player is in, by name. */
export async function teamsOfPlayer(db: SQLiteDatabase, playerId: string): Promise<string[]> {
  const rows = await db.getAllAsync<{ name: string }>(
    'SELECT t.name FROM teams t JOIN team_players tp ON tp.team_id = t.id WHERE tp.player_id = ? ORDER BY t.name',
    playerId,
  );
  return rows.map((r) => r.name);
}

/**
 * Adds a player to a team. If the phone number already belongs to a saved player, that same
 * player is added (`reused: true`) instead of creating a duplicate.
 * Pass a teamId that isn't a saved team (older matches) to just create the player.
 */
export async function addPlayerToTeam(
  db: SQLiteDatabase,
  teamId: string,
  input: { name: string; phone?: string | null; bats?: BatHand | null; bowls?: BowlType | null; id?: string },
): Promise<{ player: SavedPlayer; reused: boolean }> {
  const now = Date.now();
  let reused = false;
  let player: SavedPlayer | null = input.phone ? await findPlayerByPhone(db, input.phone) : null;
  await db.withTransactionAsync(async () => {
    if (player) {
      reused = true;
    } else {
      player = {
        id: input.id ?? newId(),
        name: clean(input.name),
        phone: input.phone ?? null,
        bats: input.bats ?? null,
        bowls: input.bowls ?? null,
      };
      await db.runAsync(
        'INSERT INTO players (id, name, phone, bats, bowls, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        player.id,
        player.name,
        player.phone,
        player.bats,
        player.bowls,
        now,
        now,
      );
    }
    // Link only if the team is saved.
    await db.runAsync(
      `INSERT OR IGNORE INTO team_players (team_id, player_id, added_at)
       SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM teams WHERE id = ?)`,
      teamId,
      player.id,
      now,
      teamId,
    );
  });
  return { player: player!, reused };
}

/** Throws a readable error if the new phone belongs to someone else. */
export async function updatePlayer(
  db: SQLiteDatabase,
  playerId: string,
  patch: Partial<Pick<SavedPlayer, 'name' | 'phone' | 'bats' | 'bowls'>>,
) {
  if (patch.phone) {
    const owner = await findPlayerByPhone(db, patch.phone);
    if (owner && owner.id !== playerId) throw new Error(`That number is already saved for ${owner.name}.`);
  }
  const sets: string[] = [];
  const args: (string | number | null)[] = [];
  for (const key of ['name', 'phone', 'bats', 'bowls'] as const) {
    if (key in patch) {
      sets.push(`${key} = ?`);
      const v = patch[key];
      args.push(key === 'name' && typeof v === 'string' ? clean(v) : (v ?? null));
    }
  }
  if (!sets.length) return;
  await db.runAsync(`UPDATE players SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, ...args, Date.now(), playerId);
}

export async function removePlayerFromTeam(db: SQLiteDatabase, teamId: string, playerId: string) {
  await db.runAsync('DELETE FROM team_players WHERE team_id = ? AND player_id = ?', teamId, playerId);
}

export async function getPlayer(db: SQLiteDatabase, playerId: string): Promise<SavedPlayer | null> {
  return db.getFirstAsync<PlayerRow>('SELECT id, name, phone, bats, bowls FROM players WHERE id = ?', playerId);
}

/** id -> name for the given teams. */
export async function teamNames(db: SQLiteDatabase, ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = await db.getAllAsync<{ id: string; name: string }>(
    `SELECT id, name FROM teams WHERE id IN (${ids.map(() => '?').join(',')})`,
    ...ids,
  );
  return new Map(rows.map((r) => [r.id, r.name]));
}
