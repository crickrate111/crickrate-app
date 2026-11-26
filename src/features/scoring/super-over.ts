/**
 * Super overs, played as separate 1-over matches linked to the tied match (the engine
 * is unchanged). ICC playing conditions:
 * - 1 over per side, 2 wickets (3 batters).
 * - The team that batted second in the match bats first in the super over; in a repeat
 *   super over, the team that batted second in the previous one bats first.
 * - If the super over is tied, another is played until there's a winner.
 * - Super overs are left out of NRR and players' career records.
 */
import type { MatchConfigInput, MatchState } from '@crickrate/scoring-engine';

export const SUPER_OVER_RULES = { oversPerInnings: 1, playersPerSide: 3 } as const;

/** Config for the next super over, given the tied match and any tied super overs already played. */
export function superOverConfig(match: MatchState, previous: MatchState[]): MatchConfigInput {
  const decider = previous.at(-1) ?? match;
  const battedSecond = decider.innings[1]?.battingTeamId ?? decider.config.teams[1].id;
  const c = match.config;
  return {
    teams: c.teams,
    battingFirst: battedSecond,
    oversPerInnings: SUPER_OVER_RULES.oversPerInnings,
    ballsPerOver: c.ballsPerOver,
    playersPerSide: SUPER_OVER_RULES.playersPerSide,
    wideRuns: c.wideRuns,
    noBallRuns: c.noBallRuns,
    freeHit: c.freeHit,
    lastManStands: false,
    maxOversPerBowler: null,
  };
}

/** Whether the match is tied and still needs a super over (none, or all so far tied, none in progress). */
export function needsSuperOver(match: MatchState, superOvers: MatchState[]): boolean {
  if (match.result?.type !== 'tie') return false;
  return superOvers.every((s) => s.result?.type === 'tie');
}

/** Team that won the match through super overs, if decided. */
export function superOverWinner(superOvers: MatchState[]): string | null {
  const last = superOvers.at(-1);
  return last?.result?.type === 'win' ? last.result.winnerTeamId : null;
}

/** Result line for a tied match decided (or not yet) by super overs. */
export function tiedResultText(superOvers: MatchState[], teamName: (id: string) => string): string {
  const winner = superOverWinner(superOvers);
  if (!winner) return 'Match tied';
  const n = superOvers.length;
  return `Match tied · ${teamName(winner)} won the ${n > 1 ? `${ordinal(n)} ` : ''}Super Over`;
}

function ordinal(n: number) {
  return `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
}
