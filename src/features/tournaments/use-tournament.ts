import { replay, type StoredEvent } from '@crickrate/scoring-engine';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';

import { getMatch, getSuperOvers, listGrounds, type Ground, type LocalMatch } from '@/features/scoring/db';
import { superOverWinner } from '@/features/scoring/super-over';
import { playerStats } from '@/features/stats/compute';
import { teamNames } from '@/features/teams/db';

import { getTournament, type Fixture, type Tournament } from './db';
import { mvpPoints, pointsTable, resolveTeams, winnerOf, type Decided } from './logic';

type Loaded = {
  tournament: Tournament;
  teamIds: string[];
  fixtures: Fixture[];
  names: Map<string, string>;
  grounds: Map<string, Ground>;
  matches: Map<string, { match: LocalMatch; events: StoredEvent[]; state: Decided }>;
};

export type FixtureView = Fixture & {
  a: string | null;
  b: string | null;
  match: LocalMatch | null;
  state: Decided | null;
  ground: Ground | null;
};

export type Leader = { playerId: string; name: string; teamName: string; value: number; detail: string };

/** Loads a tournament with its matches and derives fixtures, table, champion and leaders. */
export function useTournament(id: string, reload = 0) {
  const db = useSQLiteContext();
  const [data, setData] = useState<Loaded | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const t = await getTournament(db, id);
        if (!t) return null;
        const matches = new Map<string, { match: LocalMatch; events: StoredEvent[]; state: Decided }>();
        for (const f of t.fixtures) {
          if (!f.matchId) continue;
          const m = await getMatch(db, f.matchId);
          if (!m) continue;
          try {
            const state: Decided = replay(m.match.config, m.events);
            if (state.result?.type === 'tie') {
              const sos = (await getSuperOvers(db, m.match.id)).map((s) => replay(s.match.config, s.events));
              state.superOverWinner = superOverWinner(sos);
            }
            matches.set(f.id, { ...m, state });
          } catch {
            // unreadable match: treat the fixture as not played
          }
        }
        const grounds = new Map((await listGrounds(db)).map((g) => [g.id, g]));
        return { ...t, names: await teamNames(db, t.teamIds), grounds, matches };
      })()
        .then((d) => !cancelled && setData(d))
        .catch(() => !cancelled && setData(null));
      return () => {
        cancelled = true;
      };
      // `reload` refetches after an edit on this screen.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db, id, reload]),
  );

  return useMemo(() => {
    if (!data) return data;
    const { tournament, teamIds, names, grounds, matches } = data;
    // League by date (unscheduled last, in match order); knockouts after, in bracket order.
    const fixtures = [...data.fixtures].sort((x, y) => {
      if ((x.stage === 'league') !== (y.stage === 'league')) return x.stage === 'league' ? -1 : 1;
      if (x.stage === 'league') return (x.scheduledAt ?? Infinity) - (y.scheduledAt ?? Infinity) || x.position - y.position;
      return x.round - y.round || x.position - y.position;
    });
    const league = fixtures.filter((f) => f.stage === 'league');
    const table = pointsTable(
      teamIds,
      league.map((f) => matches.get(f.id)?.state).filter((s): s is Decided => !!s?.result),
      tournament.rules,
    );
    const slots = resolveTeams(
      fixtures.map((f) => ({ ...f, state: matches.get(f.id)?.state ?? null })),
      table,
      tournament.rules,
    );
    const views: FixtureView[] = fixtures.map((f) => ({
      ...f,
      a: slots.get(f.id)?.a ?? null,
      b: slots.get(f.id)?.b ?? null,
      match: matches.get(f.id)?.match ?? null,
      state: matches.get(f.id)?.state ?? null,
      ground: grounds.get(f.groundId ?? tournament.groundId ?? '') ?? null,
    }));

    const final = views.find((f) => f.stage === 'final');
    const allDone = views.length > 0 && views.every((f) => f.state?.result);
    const champion = final ? winnerOf(final.state) : allDone && !tournament.rules.manualSchedule ? (table[0]?.teamId ?? null) : null;

    // Leaderboards over this tournament's matches.
    const played = [...matches.values()];
    const playerTeam = new Map<string, string>();
    for (const m of played) for (const p of m.match.players) if (!playerTeam.has(p.id)) playerTeam.set(p.id, p.teamId);
    const nameOf = (pid: string) => played.flatMap((m) => m.match.players).find((p) => p.id === pid)?.name ?? 'Unknown';
    const all = [...playerTeam.keys()].map((pid) => ({ pid, s: playerStats(played, pid) })).filter((x) => x.s.matches > 0);
    const leader = (pid: string, value: number, detail: string): Leader => ({
      playerId: pid,
      name: nameOf(pid),
      teamName: names.get(playerTeam.get(pid) ?? '') ?? '',
      value,
      detail,
    });
    const top = (items: Leader[]) => items.filter((l) => l.value > 0).sort((x, y) => y.value - x.value).slice(0, 5);
    const leaders = {
      mvp: top(all.map(({ pid, s }) => leader(pid, mvpPoints(s), `${s.batting.runs} runs · ${s.bowling.wickets} wkts`))),
      runs: top(all.map(({ pid, s }) => leader(pid, s.batting.runs, `${s.batting.innings} inns · HS ${s.batting.highest}${s.batting.highestNotOut ? '*' : ''}`))),
      wickets: top(all.map(({ pid, s }) => leader(pid, s.bowling.wickets, s.bowling.best ? `Best ${s.bowling.best.wickets}/${s.bowling.best.runs}` : ''))),
      sixes: top(all.map(({ pid, s }) => leader(pid, s.batting.sixes, `${s.batting.fours} fours`))),
    };

    return {
      tournament,
      teamIds,
      teamName: (tid: string | null) => (tid ? (names.get(tid) ?? 'Unknown team') : 'TBD'),
      fixtures: views,
      table,
      champion,
      leaders,
      played: views.filter((f) => f.state?.result).length,
    };
  }, [data]);
}
