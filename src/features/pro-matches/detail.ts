import { useQuery } from '@tanstack/react-query';

import { apiGet } from '@/lib/api';

/** Pro match detail from the website's GET /api/v1/matches/:id (already parsed server-side). */
export type MatchDetailState = 'live' | 'completed' | 'upcoming';

export type DetailTeam = { name: string; short: string; logo: string | null; score: string | null; overs: string | null };

export type BattingRow = {
  name: string;
  dismissal: string | null;
  runs: number | null;
  balls: number | null;
  fours: number | null;
  sixes: number | null;
  strikeRate: string | null;
};

export type BowlingRow = {
  name: string;
  overs: string | null;
  maidens: number | null;
  runs: number | null;
  wickets: number | null;
  noBalls: number | null;
  wides: number | null;
  economy: string | null;
};

export type Innings = {
  label: string;
  team: string | null;
  total: { runs: number | null; wickets: number | null; overs: string | null; runRate: string | null } | null;
  batting: BattingRow[];
  bowling: BowlingRow[];
  extras: string | null;
  topBatter: { name: string; runs: number | null; balls: number | null } | null;
  topBowler: { name: string; wickets: number | null; runs: number | null; overs: string | null } | null;
};

export type MatchDetail = {
  match: {
    id: string;
    title: string | null;
    series: string;
    format: string;
    venue: string | null;
    startsAt: string | null;
    state: MatchDetailState;
    status: string | null;
    toss: string | null;
    teams: DetailTeam[];
    hasScorecard: boolean;
    hasSquad: boolean;
  };
  innings: Innings[];
  scorecardNote: string | null;
};

export type SquadPlayer = {
  id: string;
  name: string;
  role: string | null;
  battingStyle: string | null;
  bowlingStyle: string | null;
  country: string | null;
  image: string | null;
  isKeeper: boolean;
};

export type Squad = { team: string; short: string | null; logo: string | null; players: SquadPlayer[] };

export function useProMatch(id: string) {
  return useQuery({
    queryKey: ['pro-match', id],
    queryFn: ({ signal }) => apiGet<MatchDetail & { success: boolean }>(`/api/v1/matches/${id}`, signal),
    staleTime: 30_000,
    // Live scores move; the server caches each match for ~1 minute while live.
    refetchInterval: (query) => (query.state.data?.match.state === 'live' ? 60_000 : false),
  });
}

export function useSquads(id: string, enabled: boolean) {
  return useQuery({
    queryKey: ['pro-match', id, 'squads'],
    queryFn: ({ signal }) => apiGet<{ squads: Squad[] }>(`/api/v1/matches/${id}/squads`, signal).then((r) => r.squads),
    enabled,
    staleTime: 60 * 60_000,
  });
}
