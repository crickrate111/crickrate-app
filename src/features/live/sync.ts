/**
 * Live match links. The phone stays the source of truth; when the scorer
 * shares a match it's created on the website, then every change is uploaded
 * in the background. Scoring never waits for the network: balls are saved
 * locally first and uploads catch up when there's signal.
 *
 * Each upload sends every ball from the first one that changed since the
 * last successful upload ("dirty from"), so an undo is simply re-sending
 * from the undone ball. A counter makes sure an upload that raced with new
 * taps doesn't mark those taps as uploaded.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getLiveSyncState,
  getMatch,
  markLiveSynced,
  setLiveCode,
  setLiveDirtyFrom,
  type LocalMatch,
} from '@/features/scoring/db';
import { ApiError, apiRequest } from '@/lib/api';

export type ShareResult = { code: string; url: string };

/** Creates (or reuses) the match's live link and uploads what's missing. */
export async function shareMatch(db: SQLiteDatabase, match: LocalMatch): Promise<ShareResult> {
  const res = await apiRequest<{ code: string; url: string; lastSeq: number; created: boolean }>('/api/v1/live-matches', {
    method: 'POST',
    auth: true,
    body: {
      localId: match.id,
      config: match.config,
      players: match.players.map((p) => ({ id: p.id, name: p.name, teamId: p.teamId })),
      toss: match.toss,
      ground: match.ground ? { name: match.ground.name, city: match.ground.city } : null,
    },
  });
  const state = await getLiveSyncState(db, match.id);
  // A new link needs everything; an existing one only what it's missing.
  const from = res.created ? 1 : Math.min(state.dirtyFrom ?? Infinity, res.lastSeq + 1);
  await setLiveCode(db, match.id, res.code, from);
  await syncMatch(db, match.id).catch(() => {});
  return { code: res.code, url: res.url };
}

export async function stopSharing(db: SQLiteDatabase, matchId: string) {
  const { code } = await getLiveSyncState(db, matchId);
  if (!code) return;
  await apiRequest(`/api/v1/live-matches/${code}`, { method: 'DELETE', auth: true }).catch((err) => {
    // Already gone on the server is fine.
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  });
  await setLiveCode(db, matchId, null, null);
}

export type SyncOutcome = 'not_shared' | 'up_to_date' | 'synced';

const running = new Map<string, Promise<SyncOutcome>>();

/** Uploads pending changes for one match. Calls for the same match run one at a time. */
export function syncMatch(db: SQLiteDatabase, matchId: string): Promise<SyncOutcome> {
  const prev = running.get(matchId) ?? Promise.resolve<SyncOutcome>('up_to_date');
  const next = prev.catch(() => null).then(() => doSync(db, matchId));
  running.set(matchId, next);
  next.finally(() => {
    if (running.get(matchId) === next) running.delete(matchId);
  }).catch(() => {});
  return next;
}

async function doSync(db: SQLiteDatabase, matchId: string): Promise<SyncOutcome> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const st = await getLiveSyncState(db, matchId);
    if (!st.code) return 'not_shared';
    if (st.dirtyFrom == null) return 'up_to_date';

    const found = await getMatch(db, matchId);
    if (!found) return 'not_shared';
    const fromSeq = Math.max(1, st.dirtyFrom);
    const events = found.events.filter((e) => e.seq >= fromSeq);
    try {
      await apiRequest(`/api/v1/live-matches/${st.code}`, {
        method: 'PUT',
        auth: true,
        body: {
          fromSeq,
          events,
          players: found.match.players.map((p) => ({ id: p.id, name: p.name, teamId: p.teamId })),
          resultText: found.match.resultText,
        },
      });
      await markLiveSynced(db, matchId, st.version);
      return 'synced';
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && typeof err.data?.needFrom === 'number') {
        // The server is missing earlier balls: resend from there.
        await setLiveDirtyFrom(db, matchId, err.data.needFrom);
        continue;
      }
      if (err instanceof ApiError && err.status === 404) {
        // Sharing was stopped elsewhere (or the link was removed).
        await setLiveCode(db, matchId, null, null);
        return 'not_shared';
      }
      throw err;
    }
  }
  throw new Error('Couldn’t sync the live score');
}
