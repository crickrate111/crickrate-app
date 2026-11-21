import { useQuery } from '@tanstack/react-query';

import { fetchProMatches, type MatchState, type ProMatch } from './api';

/**
 * Each request to the website currently costs one CricketData API hit (2,000/day shared
 * with the site), so poll slowly and only while something is actually live.
 */
const LIVE_POLL_MS = 2 * 60_000;

export function useProMatches() {
  return useQuery({
    queryKey: ['pro-matches'],
    queryFn: ({ signal }) => fetchProMatches(signal),
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.data?.some((m) => m.state === 'live') ? LIVE_POLL_MS : false),
    select: sortMatches,
  });
}

const ORDER: Record<MatchState, number> = { live: 0, upcoming: 1, result: 2 };

function sortMatches(matches: ProMatch[]): ProMatch[] {
  return [...matches].sort((a, b) => {
    if (a.state !== b.state) return ORDER[a.state] - ORDER[b.state];
    const ta = a.startsAt?.getTime() ?? 0;
    const tb = b.startsAt?.getTime() ?? 0;
    // Upcoming: soonest first. Live/results: most recent first.
    return a.state === 'upcoming' ? ta - tb : tb - ta;
  });
}
