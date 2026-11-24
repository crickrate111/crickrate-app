/**
 * Career and ground statistics, computed from scored matches (pure functions, no storage).
 * Works on whatever matches it is given: this phone's today, the account's after sync.
 */
import { replay, type MatchState, type StoredEvent } from '@crickrate/scoring-engine';

import type { Ground, LocalMatch } from '../scoring/db';
import { collectShots, type ShotRecord } from '../scoring/shots';

export type MatchData = { match: LocalMatch; events: StoredEvent[] };
export type StatsFilter = { groundId?: string | null; year?: number | null; matchIds?: Set<string> | null };

export type Batting = {
  innings: number;
  notOuts: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dots: number;
  highest: number;
  highestNotOut: boolean;
  thirties: number;
  fifties: number;
  hundreds: number;
  ducks: number;
};

export type Bowling = {
  innings: number;
  legalBalls: number;
  runs: number;
  wickets: number;
  maidens: number;
  dots: number;
  wides: number;
  noBalls: number;
  best: { wickets: number; runs: number } | null;
  threeWickets: number;
  fiveWickets: number;
};

export type Fielding = { catches: number; stumpings: number; runOuts: number };

export type PlayerStats = {
  matches: number;
  batting: Batting;
  bowling: Bowling;
  fielding: Fielding;
  /** Shots this player hit (as batter) and conceded (as bowler). */
  shotsHit: ShotRecord[];
  shotsConceded: ShotRecord[];
};

export type Played = { match: LocalMatch; state: MatchState };

/** Replays every match once. Matches that fail to replay (corrupt data) are skipped. */
export function replayAll(data: MatchData[]): (Played & { events: StoredEvent[] })[] {
  const out: (Played & { events: StoredEvent[] })[] = [];
  for (const d of data) {
    try {
      out.push({ match: d.match, events: d.events, state: replay(d.match.config, d.events) });
    } catch {
      // skip
    }
  }
  return out;
}

export function matchesFilter(m: LocalMatch, f: StatsFilter) {
  if (f.groundId && m.ground?.id !== f.groundId) return false;
  if (f.year && new Date(m.createdAt).getFullYear() !== f.year) return false;
  if (f.matchIds && !f.matchIds.has(m.id)) return false;
  return true;
}

const emptyBatting = (): Batting => ({
  innings: 0,
  notOuts: 0,
  runs: 0,
  balls: 0,
  fours: 0,
  sixes: 0,
  dots: 0,
  highest: 0,
  highestNotOut: false,
  thirties: 0,
  fifties: 0,
  hundreds: 0,
  ducks: 0,
});

const emptyBowling = (): Bowling => ({
  innings: 0,
  legalBalls: 0,
  runs: 0,
  wickets: 0,
  maidens: 0,
  dots: 0,
  wides: 0,
  noBalls: 0,
  best: null,
  threeWickets: 0,
  fiveWickets: 0,
});

export function playerStats(played: (Played & { events: StoredEvent[] })[], playerId: string, filter: StatsFilter = {}): PlayerStats {
  const batting = emptyBatting();
  const bowling = emptyBowling();
  const fielding: Fielding = { catches: 0, stumpings: 0, runOuts: 0 };
  const shotsHit: ShotRecord[] = [];
  const shotsConceded: ShotRecord[] = [];
  let matches = 0;

  for (const { match, state, events } of played) {
    if (!matchesFilter(match, filter)) continue;
    let appeared = false;

    for (const inn of state.innings) {
      const b = inn.batters[playerId];
      if (b && (b.balls > 0 || b.status === 'out' || b.status === 'not_out')) {
        appeared = true;
        batting.innings += 1;
        const out = b.status === 'out';
        if (!out) batting.notOuts += 1;
        batting.runs += b.runs;
        batting.balls += b.balls;
        batting.fours += b.fours;
        batting.sixes += b.sixes;
        batting.dots += b.dots;
        if (b.runs > batting.highest || (b.runs === batting.highest && !out)) {
          batting.highest = b.runs;
          batting.highestNotOut = !out;
        }
        if (b.runs >= 100) batting.hundreds += 1;
        else if (b.runs >= 50) batting.fifties += 1;
        else if (b.runs >= 30) batting.thirties += 1;
        if (out && b.runs === 0) batting.ducks += 1;
      }

      const w = inn.bowlers[playerId];
      if (w) {
        appeared = true;
        bowling.innings += 1;
        bowling.legalBalls += w.legalBalls;
        bowling.runs += w.runs;
        bowling.wickets += w.wickets;
        bowling.maidens += w.maidens;
        bowling.dots += w.dots;
        bowling.wides += w.wides;
        bowling.noBalls += w.noBalls;
        if (!bowling.best || w.wickets > bowling.best.wickets || (w.wickets === bowling.best.wickets && w.runs < bowling.best.runs)) {
          bowling.best = { wickets: w.wickets, runs: w.runs };
        }
        if (w.wickets >= 5) bowling.fiveWickets += 1;
        else if (w.wickets >= 3) bowling.threeWickets += 1;
      }

      for (const card of Object.values(inn.batters)) {
        const d = card.dismissal;
        if (!d || d.fielderId !== playerId) continue;
        appeared = true;
        if (d.kind === 'caught') fielding.catches += 1;
        else if (d.kind === 'stumped') fielding.stumpings += 1;
        else if (d.kind === 'run_out') fielding.runOuts += 1;
      }
    }

    if (appeared) matches += 1;
    for (const s of collectShots(match.config, events)) {
      if (s.batterId === playerId) shotsHit.push(s);
      if (s.bowlerId === playerId) shotsConceded.push(s);
    }
  }

  return { matches, batting, bowling, fielding, shotsHit, shotsConceded };
}

/** Grounds this player has played at, with a one-line summary each. */
export function playerGrounds(played: (Played & { events: StoredEvent[] })[], playerId: string, year: number | null) {
  const grounds = new Map<string, Ground>();
  for (const { match } of played) if (match.ground && matchesFilter(match, { year })) grounds.set(match.ground.id, match.ground);
  return [...grounds.values()]
    .map((g) => ({ ground: g, stats: playerStats(played, playerId, { groundId: g.id, year }) }))
    .filter((x) => x.stats.matches > 0)
    .sort((a, b) => b.stats.matches - a.stats.matches);
}

export function battingAverage(b: Batting): number | null {
  const outs = b.innings - b.notOuts;
  return outs > 0 ? b.runs / outs : null;
}

export function bowlingAverage(b: Bowling): number | null {
  return b.wickets > 0 ? b.runs / b.wickets : null;
}

export function bowlingStrikeRate(b: Bowling): number | null {
  return b.wickets > 0 ? b.legalBalls / b.wickets : null;
}

// --- Ground records ------------------------------------------------------

export type GroundStats = {
  matches: number;
  completed: number;
  batFirstWins: number;
  chaseWins: number;
  ties: number;
  /** Average first-innings total in completed matches ("par score"). */
  avgFirstInnings: number | null;
  highestTotal: { runs: number; wickets: number; team: string; matchId: string } | null;
  lowestTotal: { runs: number; wickets: number; team: string; matchId: string } | null;
  topBatters: { playerId: string; name: string; runs: number; innings: number }[];
  topBowlers: { playerId: string; name: string; wickets: number; runs: number }[];
};

export function groundStats(played: Played[], groundId: string): GroundStats {
  const atGround = played.filter((p) => p.match.ground?.id === groundId);
  const stats: GroundStats = {
    matches: atGround.length,
    completed: 0,
    batFirstWins: 0,
    chaseWins: 0,
    ties: 0,
    avgFirstInnings: null,
    highestTotal: null,
    lowestTotal: null,
    topBatters: [],
    topBowlers: [],
  };
  const firstTotals: number[] = [];
  const batters = new Map<string, { name: string; runs: number; innings: number }>();
  const bowlers = new Map<string, { name: string; wickets: number; runs: number }>();
  const nameIn = (m: LocalMatch, id: string) => m.players.find((p) => p.id === id)?.name ?? 'Unknown';
  const teamIn = (m: LocalMatch, id: string) => m.config.teams.find((t) => t.id === id)?.name ?? '';

  for (const { match, state } of atGround) {
    const done = !!state.result;
    if (done) {
      stats.completed += 1;
      const first = state.innings[0];
      if (first) firstTotals.push(first.runs);
      const r = state.result!;
      if (r.type === 'tie') stats.ties += 1;
      else if (first && r.winnerTeamId === first.battingTeamId) stats.batFirstWins += 1;
      else stats.chaseWins += 1;
    }
    state.innings.forEach((inn, i) => {
      // Only count all-out or full innings for lowest totals; a chase that wins early isn't "low".
      const total = { runs: inn.runs, wickets: inn.wickets, team: teamIn(match, inn.battingTeamId), matchId: match.id };
      if (inn.closed && (!stats.highestTotal || inn.runs > stats.highestTotal.runs)) stats.highestTotal = total;
      if (inn.closed && inn.closeReason !== 'target' && (i === 0 || inn.closeReason === 'all_out')) {
        if (!stats.lowestTotal || inn.runs < stats.lowestTotal.runs) stats.lowestTotal = total;
      }
      for (const [id, b] of Object.entries(inn.batters)) {
        const cur = batters.get(id) ?? { name: nameIn(match, id), runs: 0, innings: 0 };
        cur.runs += b.runs;
        cur.innings += 1;
        batters.set(id, cur);
      }
      for (const [id, w] of Object.entries(inn.bowlers)) {
        const cur = bowlers.get(id) ?? { name: nameIn(match, id), wickets: 0, runs: 0 };
        cur.wickets += w.wickets;
        cur.runs += w.runs;
        bowlers.set(id, cur);
      }
    });
  }
  stats.avgFirstInnings = firstTotals.length ? firstTotals.reduce((a, b) => a + b, 0) / firstTotals.length : null;
  stats.topBatters = [...batters.entries()]
    .map(([playerId, v]) => ({ playerId, ...v }))
    .filter((b) => b.runs > 0)
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 5);
  stats.topBowlers = [...bowlers.entries()]
    .map(([playerId, v]) => ({ playerId, ...v }))
    .filter((b) => b.wickets > 0)
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .slice(0, 5);
  return stats;
}
