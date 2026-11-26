/**
 * Tournament rules as pure functions: fixture generation, points table with NRR, knockout
 * slots, and player-of-the-tournament points. No storage here.
 */
import type { MatchState } from '@crickrate/scoring-engine';

export type Format = 'league' | 'league_knockout' | 'knockout';
export type Stage = 'league' | 'quarter' | 'semi' | 'final';

export type Rules = {
  pointsWin: number;
  pointsTie: number;
  doubleRoundRobin: boolean;
  /** Teams going from the league to knockouts (league_knockout only): 2 = final, 4 = semis. */
  qualifiers: 2 | 4;
  playersPerSide: number;
  /** League matches are added by hand, so "all matches played" doesn't mean the league is over. */
  manualSchedule?: boolean;
  /** Manual schedules only: the organiser has declared the league stage finished. */
  leagueClosed?: boolean;
};

export const DEFAULT_RULES: Rules = { pointsWin: 2, pointsTie: 1, doubleRoundRobin: false, qualifiers: 4, playersPerSide: 11 };

export type FixtureSpec = {
  stage: Stage;
  round: number;
  position: number;
  label: string;
  teamA: string | null;
  teamB: string | null;
  /** "rank:N" (league position) or "winner:<key>" (key of another spec / fixture id). */
  sourceA: string | null;
  sourceB: string | null;
  /** Local key so knockout specs can reference each other before ids exist. */
  key: string;
};

/** Round robin by the circle method: every team plays every other once (or twice). */
export function roundRobin(teamIds: string[], double: boolean): FixtureSpec[] {
  const teams = [...teamIds];
  if (teams.length % 2) teams.push('__bye__');
  const n = teams.length;
  const rounds: [string, string][][] = [];
  const rot = teams.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const order = [teams[0], ...rot];
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = order[i];
      const b = order[n - 1 - i];
      if (a !== '__bye__' && b !== '__bye__') pairs.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(pairs);
    rot.unshift(rot.pop()!);
  }
  const all = double ? [...rounds, ...rounds.map((p) => p.map(([a, b]) => [b, a] as [string, string]))] : rounds;
  let position = 0;
  return all.flatMap((pairs, r) =>
    pairs.map(([a, b]) => {
      position += 1;
      return {
        stage: 'league' as const,
        round: r + 1,
        position,
        label: `Match ${position}`,
        teamA: a,
        teamB: b,
        sourceA: null,
        sourceB: null,
        key: `L${position}`,
      };
    }),
  );
}

const ko = (stage: Stage, position: number, label: string, a: string, b: string, key: string, direct: boolean): FixtureSpec => ({
  stage,
  round: 100 + ['quarter', 'semi', 'final'].indexOf(stage),
  position,
  label,
  teamA: direct ? a : null,
  teamB: direct ? b : null,
  sourceA: direct ? null : a,
  sourceB: direct ? null : b,
  key,
});

/** Knockout fixtures fed by league positions (league_knockout). */
export function playoffs(qualifiers: 2 | 4): FixtureSpec[] {
  if (qualifiers === 2) return [ko('final', 1, 'Final', 'rank:1', 'rank:2', 'F', false)];
  return [
    ko('semi', 1, 'Semi-final 1', 'rank:1', 'rank:4', 'SF1', false),
    ko('semi', 2, 'Semi-final 2', 'rank:2', 'rank:3', 'SF2', false),
    ko('final', 3, 'Final', 'winner:SF1', 'winner:SF2', 'F', false),
  ];
}

/** Straight knockout for 4 or 8 teams, seeded in the order given. */
export function knockout(teamIds: string[]): FixtureSpec[] {
  const t = teamIds;
  if (t.length === 4) {
    return [
      ko('semi', 1, 'Semi-final 1', t[0], t[3], 'SF1', true),
      ko('semi', 2, 'Semi-final 2', t[1], t[2], 'SF2', true),
      ko('final', 3, 'Final', 'winner:SF1', 'winner:SF2', 'F', false),
    ];
  }
  if (t.length === 8) {
    return [
      ko('quarter', 1, 'Quarter-final 1', t[0], t[7], 'QF1', true),
      ko('quarter', 2, 'Quarter-final 2', t[3], t[4], 'QF2', true),
      ko('quarter', 3, 'Quarter-final 3', t[1], t[6], 'QF3', true),
      ko('quarter', 4, 'Quarter-final 4', t[2], t[5], 'QF4', true),
      ko('semi', 5, 'Semi-final 1', 'winner:QF1', 'winner:QF2', 'SF1', false),
      ko('semi', 6, 'Semi-final 2', 'winner:QF3', 'winner:QF4', 'SF2', false),
      ko('final', 7, 'Final', 'winner:SF1', 'winner:SF2', 'F', false),
    ];
  }
  throw new Error('A knockout needs 4 or 8 teams.');
}

export function generateFixtures(format: Format, teamIds: string[], rules: Rules): FixtureSpec[] {
  if (format === 'knockout') return knockout(teamIds);
  const league = roundRobin(teamIds, rules.doubleRoundRobin);
  return format === 'league_knockout' ? [...league, ...playoffs(rules.qualifiers)] : league;
}

/** What's wrong with this setup, or null if it can be created. */
export function validateSetup(format: Format, teamCount: number, rules: Rules): string | null {
  if (format === 'knockout') return teamCount === 4 || teamCount === 8 ? null : 'A knockout needs exactly 4 or 8 teams.';
  if (teamCount < 2) return 'Add at least 2 teams.';
  if (teamCount > 16) return 'Up to 16 teams for now.';
  if (format === 'league_knockout' && teamCount <= rules.qualifiers) {
    return `With ${rules.qualifiers} qualifying, you need at least ${rules.qualifiers + 1} teams.`;
  }
  return null;
}

// --- Points table --------------------------------------------------------

/** A finished match, plus the winner of its super over(s) if it was tied and decided that way. */
export type Decided = MatchState & { superOverWinner?: string | null };

export type TableRow = {
  teamId: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  runsFor: number;
  ballsFaced: number;
  runsAgainst: number;
  ballsBowled: number;
  nrr: number;
};

/**
 * League table from completed matches. NRR = runs scored per over − runs conceded per over;
 * a side bowled out counts as having faced its full quota of overs (standard rule).
 */
export function pointsTable(teamIds: string[], results: Decided[], rules: Rules): TableRow[] {
  const rows = new Map<string, TableRow>(
    teamIds.map((id) => [
      id,
      { teamId: id, played: 0, won: 0, lost: 0, tied: 0, points: 0, runsFor: 0, ballsFaced: 0, runsAgainst: 0, ballsBowled: 0, nrr: 0 },
    ]),
  );
  for (const state of results) {
    if (!state.result) continue;
    const quota = state.config.oversPerInnings * state.config.ballsPerOver;
    for (const inn of state.innings) {
      const bat = rows.get(inn.battingTeamId);
      const bowl = rows.get(inn.bowlingTeamId);
      const balls = inn.closeReason === 'all_out' ? quota : inn.legalBalls;
      if (bat) {
        bat.runsFor += inn.runs;
        bat.ballsFaced += balls;
      }
      if (bowl) {
        bowl.runsAgainst += inn.runs;
        bowl.ballsBowled += balls;
      }
    }
    const ids = state.config.teams.map((t) => t.id);
    for (const id of ids) {
      const row = rows.get(id);
      if (!row) continue;
      row.played += 1;
      // A tie decided by a super over is a win for the super over winner (NRR above uses only the match itself).
      const winner = winnerOf(state);
      if (!winner) {
        row.tied += 1;
        row.points += rules.pointsTie;
      } else if (winner === id) {
        row.won += 1;
        row.points += rules.pointsWin;
      } else row.lost += 1;
    }
  }
  const bpo = 6;
  for (const r of rows.values()) {
    const forRate = r.ballsFaced ? r.runsFor / (r.ballsFaced / bpo) : 0;
    const againstRate = r.ballsBowled ? r.runsAgainst / (r.ballsBowled / bpo) : 0;
    r.nrr = r.ballsFaced || r.ballsBowled ? forRate - againstRate : 0;
  }
  return [...rows.values()].sort((a, b) => b.points - a.points || b.nrr - a.nrr || b.won - a.won);
}

export function formatNrr(n: number) {
  return `${n >= 0 ? '+' : ''}${n.toFixed(3)}`;
}

// --- Knockout slots ------------------------------------------------------

export type FixtureLike = {
  id: string;
  key?: string;
  stage: Stage;
  teamA: string | null;
  teamB: string | null;
  sourceA: string | null;
  sourceB: string | null;
  state: Decided | null;
};

export function winnerOf(state: Decided | null): string | null {
  if (!state?.result) return null;
  if (state.result.type === 'win') return state.result.winnerTeamId;
  return state.superOverWinner ?? null;
}

/** Fills knockout slots once the league is complete / the feeder match has a winner. */
export function resolveTeams(
  fixtures: FixtureLike[],
  table: TableRow[],
  rules?: Pick<Rules, 'manualSchedule' | 'leagueClosed'>,
): Map<string, { a: string | null; b: string | null }> {
  const league = fixtures.filter((f) => f.stage === 'league');
  const allPlayed = league.length > 0 && league.every((f) => f.state?.result);
  // With a hand-made schedule, more matches may still be added, so the organiser closes the league.
  const leagueDone = rules?.manualSchedule ? !!rules.leagueClosed && allPlayed : allPlayed;
  const out = new Map<string, { a: string | null; b: string | null }>();
  const byRef = new Map<string, FixtureLike>();
  for (const f of fixtures) {
    byRef.set(f.id, f);
    if (f.key) byRef.set(f.key, f);
  }
  const resolve = (fixed: string | null, source: string | null): string | null => {
    if (fixed) return fixed;
    if (!source) return null;
    const [kind, ref] = source.split(':');
    if (kind === 'rank') return leagueDone ? (table[Number(ref) - 1]?.teamId ?? null) : null;
    if (kind === 'winner') return winnerOf(byRef.get(ref)?.state ?? null);
    return null;
  };
  for (const f of fixtures) out.set(f.id, { a: resolve(f.teamA, f.sourceA), b: resolve(f.teamB, f.sourceB) });
  return out;
}

/** Human label for an unresolved slot, e.g. "1st in table", "Winner of Semi-final 1". */
export function sourceLabel(source: string | null, labelOf: (ref: string) => string): string {
  if (!source) return 'TBD';
  const [kind, ref] = source.split(':');
  if (kind === 'rank') return `${ordinal(Number(ref))} in table`;
  if (kind === 'winner') return `Winner of ${labelOf(ref)}`;
  return 'TBD';
}

function ordinal(n: number) {
  return `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
}

// --- Player of the tournament -------------------------------------------

/** Transparent points: 1 per run, 25 per wicket, 10 per catch/stumping/run out, bonuses for milestones. */
export const MVP_FORMULA = '1 per run · 25 per wicket · 10 per catch, stumping or run out · +10 for 30s, +20 for 50s, +15 for 3-wicket hauls';

export function mvpPoints(s: {
  batting: { runs: number; thirties: number; fifties: number; hundreds: number };
  bowling: { wickets: number; threeWickets: number; fiveWickets: number };
  fielding: { catches: number; stumpings: number; runOuts: number };
}): number {
  return (
    s.batting.runs +
    s.bowling.wickets * 25 +
    (s.fielding.catches + s.fielding.stumpings + s.fielding.runOuts) * 10 +
    s.batting.thirties * 10 +
    (s.batting.fifties + s.batting.hundreds) * 20 +
    (s.bowling.threeWickets + s.bowling.fiveWickets) * 15
  );
}
