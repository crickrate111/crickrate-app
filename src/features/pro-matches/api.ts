import { absoluteUrl, apiGet } from '@/lib/api';

/** Raw shape returned by the website's GET /api/matches (lib/providers/cricketdata.js). */
type RawMatch = {
  id: string;
  t1: string;
  t2: string;
  t1img?: string;
  t2img?: string;
  t1s?: string;
  t2s?: string;
  matchType?: string;
  series?: string;
  dateTimeGMT?: string;
  /** Human status text, e.g. "India won by 5 wkts" or "Match starts at ...". */
  ms?: string;
  /** Provider state: "live" | "fixture" | "result". Missing on the sample fallback. */
  state?: string;
  score?: string;
  status?: string;
};

export type MatchState = 'live' | 'upcoming' | 'result';

export type ProTeam = { name: string; short: string; logo?: string; score?: string };

export type ProMatch = {
  id: string;
  state: MatchState;
  format: string;
  series: string;
  startsAt?: Date;
  status: string;
  home: ProTeam;
  away: ProTeam;
};

// TODO(step 2+): move to /api/v1/matches once the versioned routes exist on the website.
const MATCHES_PATH = '/api/matches';

export async function fetchProMatches(signal?: AbortSignal): Promise<ProMatch[]> {
  const body = await apiGet<{ success: boolean; matches?: RawMatch[]; error?: string }>(MATCHES_PATH, signal);
  if (!body.success || !Array.isArray(body.matches)) throw new Error(body.error ?? 'Could not load matches');
  return body.matches.map(normalize);
}

function normalize(m: RawMatch): ProMatch {
  return {
    id: m.id,
    state: toState(m),
    format: (m.matchType ?? '').toUpperCase(),
    series: m.series ?? '',
    startsAt: parseGmt(m.dateTimeGMT),
    status: m.ms ?? m.status ?? '',
    home: toTeam(m.t1, m.t1img, m.t1s ?? m.score),
    away: toTeam(m.t2, m.t2img, m.t2s),
  };
}

function toState(m: RawMatch): MatchState {
  if (m.state === 'live') return 'live';
  if (m.state === 'result') return 'result';
  if (m.state === 'fixture') return 'upcoming';
  const s = (m.ms ?? '').toLowerCase();
  if (s.includes('progress') || s === 'live') return 'live';
  if (s.includes('won') || s.includes('drawn') || s.includes('tied') || s.includes('no result')) return 'result';
  return 'upcoming';
}

/** "Dubai Capitals [DC]" -> { name: "Dubai Capitals", short: "DC" } */
function toTeam(raw: string, img?: string, score?: string): ProTeam {
  const match = /^(.*?)\s*\[([^\]]+)\]\s*$/.exec(raw ?? '');
  const name = (match ? match[1] : raw) || 'TBA';
  const short = match ? match[2] : name.slice(0, 3).toUpperCase();
  return { name, short, logo: absoluteUrl(img), score: score?.trim() || undefined };
}

/** The provider sends GMT timestamps without a zone suffix ("2026-11-28T14:30:00"). */
function parseGmt(value?: string): Date | undefined {
  if (!value) return undefined;
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}
