export type TeamId = string;
export type PlayerId = string;

export type Extra = "wide" | "noball" | "bye" | "legbye";
export type Dismissal =
  | "bowled"
  | "caught"
  | "lbw"
  | "stumped"
  | "hit_wicket"
  | "run_out"
  | "obstructing_field"
  | "hit_ball_twice";

export interface TeamConfig {
  id: TeamId;
  name?: string;
  /** Playing XI. When present, every player id in events is validated against it. */
  players?: PlayerId[];
}

export interface MatchConfigInput {
  teams: [TeamConfig, TeamConfig];
  battingFirst: TeamId;
  oversPerInnings?: number;
  ballsPerOver?: number;
  playersPerSide?: number;
  wideRuns?: number;
  noBallRuns?: number;
  freeHit?: boolean;
  maxOversPerBowler?: number | null;
  lastManStands?: boolean;
}

export type MatchConfig = Required<MatchConfigInput>;

export type ScoringEvent =
  | { type: "start_innings"; strikerId: PlayerId; nonStrikerId: PlayerId; bowlerId: PlayerId }
  | {
      type: "ball";
      /** Runs run or hit (excluding the wide/no-ball penalty). */
      runs?: number;
      extra?: Extra | null;
      /** For no-balls only: who the runs are credited to. Default "bat". */
      runsType?: "bat" | "bye" | "legbye";
      /** Set false for an all-run 4 or 6 so it isn't counted as a boundary. */
      boundary?: boolean;
      wicket?: { kind: Dismissal; playerOutId?: PlayerId; fielderId?: PlayerId | null };
    }
  | { type: "new_batter"; batterId: PlayerId; onStrike?: boolean }
  | { type: "new_bowler"; bowlerId: PlayerId }
  | { type: "retire"; batterId: PlayerId; kind: "hurt" | "out" }
  | { type: "swap_strike" }
  | { type: "end_innings" };

/** Engine events plus the metadata the app/server attach for sync. */
export type StoredEvent = ScoringEvent & { id: string; seq: number };

export type MatchStatus =
  | "awaiting_openers"
  | "awaiting_batter"
  | "awaiting_bowler"
  | "live"
  | "innings_break"
  | "completed";

export interface BatterCard {
  id: PlayerId;
  order: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dots: number;
  status: "not_out" | "out" | "retired_hurt";
  dismissal: { kind: Dismissal | "retired_out"; bowlerId: PlayerId | null; fielderId: PlayerId | null } | null;
}

export interface BowlerCard {
  id: PlayerId;
  legalBalls: number;
  runs: number;
  wickets: number;
  maidens: number;
  dots: number;
  wides: number;
  noBalls: number;
}

export interface Over {
  number: number;
  bowlerId: PlayerId | null;
  runs: number;
  bowlerRuns: number;
  wickets: number;
  /** Display labels: "0", "4", "W", "1wd", "2nb", "1b", "1lb", "1+W". */
  balls: string[];
}

export interface Innings {
  battingTeamId: TeamId;
  bowlingTeamId: TeamId;
  runs: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  extras: { wides: number; noBalls: number; byes: number; legByes: number; total: number };
  batters: Record<PlayerId, BatterCard>;
  battingOrder: PlayerId[];
  bowlers: Record<PlayerId, BowlerCard>;
  bowlingOrder: PlayerId[];
  strikerId: PlayerId | null;
  nonStrikerId: PlayerId | null;
  bowlerId: PlayerId | null;
  lastOverBowlerId: PlayerId | null;
  freeHit: boolean;
  currentOver: Over | null;
  overs: Over[];
  fallOfWickets: { wicket: number; runs: number; legalBalls: number; playerId: PlayerId }[];
  partnership: { runs: number; balls: number };
  closed: boolean;
  closeReason: "all_out" | "overs" | "target" | "declared" | null;
}

export type MatchResult =
  | { type: "win"; winnerTeamId: TeamId; by: "wickets"; margin: number; ballsLeft: number; text: string }
  | { type: "win"; winnerTeamId: TeamId; by: "runs"; margin: number; text: string }
  | { type: "tie"; winnerTeamId: null; text: string };

export interface MatchState {
  config: MatchConfig;
  innings: Innings[];
  result: MatchResult | null;
  status: MatchStatus;
  eventCount: number;
}

export interface ScoreSummary {
  battingTeamId: TeamId;
  score: string;
  overs: string;
  runRate: number;
  target: number | null;
  freeHit: boolean;
  thisOver: string[];
  partnership: { runs: number; balls: number };
  runsNeeded?: number;
  ballsLeft?: number;
  requiredRate?: number | null;
  equation?: string;
}

export class ScoringError extends Error {
  code: string;
  eventIndex?: number;
  constructor(code: string, message: string);
}

export const DEFAULT_CONFIG: Readonly<Omit<MatchConfig, "teams" | "battingFirst">>;
export const DISMISSALS: readonly Dismissal[];

export function normaliseConfig(input: MatchConfigInput): MatchConfig;
export function createInitialState(config: MatchConfigInput): MatchState;
export function applyEvent(state: MatchState, event: ScoringEvent): MatchState;
export function replay(config: MatchConfigInput, events: ScoringEvent[]): MatchState;
export function getScoreSummary(state: MatchState): ScoreSummary | null;
export function formatOvers(legalBalls: number, ballsPerOver?: number): string;
export function strikeRate(runs: number, balls: number): number;
export function economy(runs: number, legalBalls: number, ballsPerOver?: number): number;
