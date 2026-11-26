import {
  applyEvent,
  formatOvers,
  replay,
  ScoringError,
  type MatchState,
  type ScoringEvent,
  type StoredEvent,
  type TeamId,
} from '@crickrate/scoring-engine';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { addPlayerToTeam, updatePlayer } from '@/features/teams/db';

import {
  appendEvent,
  deleteLastEvent,
  getMatch,
  getSuperOvers,
  newId,
  savePlayers,
  saveSettings,
  setResultText,
  type BatHand,
  type LocalMatch,
  type MatchSettings,
  type Player,
} from './db';
import { tiedResultText } from './super-over';

type Loaded = { match: LocalMatch; events: StoredEvent[]; state: MatchState };

export type MatchController = ReturnType<typeof useMatch>;

/**
 * Loads a match from SQLite and exposes scoring actions.
 * Every action is validated by the engine first, so an invalid tap never reaches storage.
 */
export function useMatch(matchId: string) {
  const db = useSQLiteContext();
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Latest data for actions fired in quick succession, before React re-renders.
  const ref = useRef<Loaded | null>(null);
  // Serializes writes so fast taps are stored in order.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const commit = useCallback((next: Loaded) => {
    ref.current = next;
    setData(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getMatch(db, matchId)
      .then((found) => {
        if (cancelled) return;
        if (!found) return setLoadError('Match not found on this phone.');
        commit({ ...found, state: replay(found.match.config, found.events) });
      })
      .catch((err) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)));
    return () => {
      cancelled = true;
    };
  }, [db, matchId, commit]);

  const enqueue = useCallback(<T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(task, task);
    queue.current = run.catch(() => {});
    return run;
  }, []);

  /** Records an event. Resolves to an error message if the engine rejects it, else null. */
  const record = useCallback(
    (event: ScoringEvent) =>
      enqueue(async (): Promise<string | null> => {
        const cur = ref.current;
        if (!cur) return 'Match is still loading.';
        let state: MatchState;
        try {
          state = applyEvent(cur.state, event);
        } catch (err) {
          return err instanceof ScoringError ? friendlyError(err) : String(err);
        }
        const stored: StoredEvent = { ...event, id: newId(), seq: (cur.events.at(-1)?.seq ?? 0) + 1 };
        const prev = cur;
        commit({ ...cur, events: [...cur.events, stored], state });
        try {
          await appendEvent(db, matchId, stored, matchUpdate(cur.match, state));
          // A finished super over decides the tied match: update its result in the match list.
          if (cur.match.superOverOf && state.result) await updateTiedMatch(db, cur.match.superOverOf, cur.match).catch(() => {});
          return null;
        } catch (err) {
          commit(prev);
          return `Couldn’t save: ${err instanceof Error ? err.message : String(err)}`;
        }
      }),
    [db, matchId, commit, enqueue],
  );

  /** Removes the last event. Returns a short label of what was undone, or null if nothing to undo. */
  const undo = useCallback(
    () =>
      enqueue(async (): Promise<string | null> => {
        const cur = ref.current;
        const last = cur?.events.at(-1);
        if (!cur || !last) return null;
        const events = cur.events.slice(0, -1);
        const state = replay(cur.match.config, events);
        const prev = cur;
        commit({ ...cur, events, state });
        try {
          await deleteLastEvent(db, matchId, last.seq, matchUpdate(cur.match, state));
          if (cur.match.superOverOf && cur.state.result) await updateTiedMatch(db, cur.match.superOverOf, cur.match).catch(() => {});
        } catch (err) {
          commit(prev);
          throw err;
        }
        return describeEvent(last, (id) => playerName(cur.match.players, id));
      }),
    [db, matchId, commit, enqueue],
  );

  /** Adds a player to the match (and to the saved team, for next time) and returns their id. */
  const addPlayer = useCallback(
    (teamId: TeamId, name: string) =>
      enqueue(async (): Promise<string> => {
        const cur = ref.current;
        if (!cur) throw new Error('Match is still loading.');
        const { player: saved } = await addPlayerToTeam(db, teamId, { name, id: newId() });
        const player: Player = { id: saved.id, name: saved.name, teamId };
        const players = [...cur.match.players, player];
        await savePlayers(db, matchId, players);
        commit({ ...cur, match: { ...cur.match, players } });
        return player.id;
      }),
    [db, matchId, commit, enqueue],
  );

  /** Saves whether a batter is right- or left-handed (used to draw their shots). */
  const setBatHand = useCallback(
    (playerId: string, bats: BatHand) =>
      enqueue(async () => {
        const cur = ref.current;
        if (!cur) return;
        const players = cur.match.players.map((p) => (p.id === playerId ? { ...p, bats } : p));
        await savePlayers(db, matchId, players);
        await updatePlayer(db, playerId, { bats });
        commit({ ...cur, match: { ...cur.match, players } });
      }),
    [db, matchId, commit, enqueue],
  );

  const updateSettings = useCallback(
    (patch: Partial<MatchSettings>) =>
      enqueue(async () => {
        const cur = ref.current;
        if (!cur) return;
        const settings = { ...cur.match.settings, ...patch };
        await saveSettings(db, matchId, settings);
        commit({ ...cur, match: { ...cur.match, settings } });
      }),
    [db, matchId, commit, enqueue],
  );

  const players = data?.match.players ?? [];
  return {
    match: data?.match ?? null,
    state: data?.state ?? null,
    events: data?.events ?? [],
    loadError,
    record,
    undo,
    addPlayer,
    setBatHand,
    updateSettings,
    nameOf: (id: string | null | undefined) => playerName(players, id),
    teamName: (teamId: TeamId) => teamNameOf(data?.match ?? null, teamId),
  };
}

async function updateTiedMatch(db: ReturnType<typeof useSQLiteContext>, parentId: string, so: LocalMatch) {
  const rows = await getSuperOvers(db, parentId);
  const states = rows.map((r) => replay(r.match.config, r.events));
  await setResultText(db, parentId, tiedResultText(states, (id) => teamNameOf(so, id)));
}

export function playerName(players: Player[], id: string | null | undefined) {
  if (!id) return '—';
  return players.find((p) => p.id === id)?.name ?? 'Unknown';
}

export function teamNameOf(match: LocalMatch | null, teamId: TeamId) {
  return match?.config.teams.find((t) => t.id === teamId)?.name ?? teamId;
}

/** Status, result and list summary to store alongside each change. */
function matchUpdate(match: LocalMatch, state: MatchState) {
  const bpo = state.config.ballsPerOver;
  const summary =
    state.innings
      .map((inn) => `${teamNameOf(match, inn.battingTeamId)} ${inn.runs}/${inn.wickets} (${formatOvers(inn.legalBalls, bpo)})`)
      .join(' · ') || null;
  return {
    status: state.result ? ('completed' as const) : ('in_progress' as const),
    resultText: state.result?.text ?? null,
    summary,
  };
}

function describeEvent(e: ScoringEvent, name: (id: string) => string): string {
  switch (e.type) {
    case 'ball': {
      const extra = e.extra ? { wide: 'wide', noball: 'no-ball', bye: 'bye', legbye: 'leg bye' }[e.extra] : '';
      const runs = e.runs ?? 0;
      const base = extra ? `${runs ? `${runs} ` : ''}${extra}` : `${runs} run${runs === 1 ? '' : 's'}`;
      return e.wicket ? `${base} + wicket` : base;
    }
    case 'new_batter':
      return `${name(e.batterId)} coming in`;
    case 'new_bowler':
      return `${name(e.bowlerId)} to bowl`;
    case 'start_innings':
      return 'start of innings';
    case 'retire':
      return `${name(e.batterId)} retired`;
    case 'swap_strike':
      return 'strike change';
    case 'end_innings':
      return 'end of innings';
  }
}

function friendlyError(err: ScoringError): string {
  // Engine messages are written for developers; trim the event-index prefix and capitalise.
  const msg = err.message.replace(/^event \d+ \([^)]*\): /, '');
  return msg.charAt(0).toUpperCase() + msg.slice(1) + '.';
}
