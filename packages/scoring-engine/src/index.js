// CrickRate scoring engine.
//
// Event-sourced: a match is a config plus an ordered list of events, and every
// number on screen (score, overs, strike, scorecards, result) is derived by
// replaying those events. Undo is "drop the last event"; edit is "replace an
// event and replay". There is no mutable score to drift out of sync.
//
// Pure JS with no dependencies so the same file runs in the Expo app (offline
// scoring) and on the server (re-deriving state and player stats on finalise).
// State is plain JSON so it can be stored as a snapshot as-is.

export class ScoringError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.name = "ScoringError";
    this.code = code;
  }
}

export const DEFAULT_CONFIG = Object.freeze({
  oversPerInnings: 20,
  ballsPerOver: 6,
  playersPerSide: 11,
  // Penalty runs for a wide / no-ball. Gully cricket often sets these to 0.
  wideRuns: 1,
  noBallRuns: 1,
  freeHit: true,
  // null = no limit.
  maxOversPerBowler: null,
  // When true the last batter may bat alone, so the side is all out only
  // after every player is dismissed.
  lastManStands: false,
});

export const DISMISSALS = Object.freeze([
  "bowled",
  "caught",
  "lbw",
  "stumped",
  "hit_wicket",
  "run_out",
  "obstructing_field",
  "hit_ball_twice",
]);

const BOWLER_CREDITED = new Set(["bowled", "caught", "lbw", "stumped", "hit_wicket"]);
// Dismissals that can remove the non-striker.
const NON_STRIKER_DISMISSALS = new Set(["run_out", "obstructing_field"]);
const ALLOWED_ON = {
  none: new Set(DISMISSALS),
  wide: new Set(["stumped", "run_out", "hit_wicket", "obstructing_field"]),
  noball: new Set(["run_out", "obstructing_field", "hit_ball_twice"]),
  bye: new Set(["run_out", "obstructing_field"]),
  legbye: new Set(["run_out", "obstructing_field"]),
};
// On a free hit the batter can only be out the ways they could off a no-ball.
const FREE_HIT_ALLOWED = ALLOWED_ON.noball;
const EXTRAS = new Set(["wide", "noball", "bye", "legbye"]);

const fail = (code, message) => {
  throw new ScoringError(code, message);
};

const isNonNegInt = (n) => Number.isInteger(n) && n >= 0;

/**
 * @param {object} input
 * @returns {object} normalised config
 */
export function normaliseConfig(input) {
  const cfg = { ...DEFAULT_CONFIG, ...input };
  if (!Number.isInteger(cfg.oversPerInnings) || cfg.oversPerInnings < 1)
    fail("invalid_config", "oversPerInnings must be a positive integer");
  if (!Number.isInteger(cfg.ballsPerOver) || cfg.ballsPerOver < 1)
    fail("invalid_config", "ballsPerOver must be a positive integer");
  if (!Number.isInteger(cfg.playersPerSide) || cfg.playersPerSide < 2)
    fail("invalid_config", "playersPerSide must be at least 2");
  if (!isNonNegInt(cfg.wideRuns) || !isNonNegInt(cfg.noBallRuns))
    fail("invalid_config", "wideRuns and noBallRuns must be non-negative integers");
  if (cfg.maxOversPerBowler !== null && (!Number.isInteger(cfg.maxOversPerBowler) || cfg.maxOversPerBowler < 1))
    fail("invalid_config", "maxOversPerBowler must be null or a positive integer");
  if (!Array.isArray(cfg.teams) || cfg.teams.length !== 2 || !cfg.teams.every((t) => t && t.id))
    fail("invalid_config", "teams must be an array of two teams with ids");
  if (cfg.teams[0].id === cfg.teams[1].id) fail("invalid_config", "team ids must differ");
  if (!cfg.teams.some((t) => t.id === cfg.battingFirst))
    fail("invalid_config", "battingFirst must be one of the team ids");
  return cfg;
}

/** @param {object} config */
export function createInitialState(config) {
  return {
    config: normaliseConfig(config),
    innings: [],
    result: null,
    status: "awaiting_openers",
    eventCount: 0,
  };
}

/** Immutable: returns a new state. */
export function applyEvent(state, event) {
  const draft = JSON.parse(JSON.stringify(state));
  applyEventMut(draft, event);
  return draft;
}

/** Rebuilds state from scratch. Throws ScoringError naming the bad event index. */
export function replay(config, events) {
  const state = createInitialState(config);
  events.forEach((event, i) => {
    try {
      applyEventMut(state, event);
    } catch (e) {
      if (e instanceof ScoringError) {
        e.eventIndex = i;
        e.message = `event ${i} (${event && event.type}): ${e.message}`;
      }
      throw e;
    }
  });
  return state;
}

// ---------------------------------------------------------------------------

function applyEventMut(state, event) {
  if (!event || typeof event.type !== "string") fail("invalid_event", "event must have a type");
  if (state.result) fail("match_completed", "match is already completed");

  switch (event.type) {
    case "start_innings":
      startInnings(state, event);
      break;
    case "ball":
      ball(state, event);
      break;
    case "new_batter":
      newBatter(state, event);
      break;
    case "new_bowler":
      newBowler(state, event);
      break;
    case "retire":
      retire(state, event);
      break;
    case "swap_strike":
      swapStrike(state);
      break;
    case "end_innings":
      endInnings(state, event);
      break;
    default:
      fail("invalid_event", `unknown event type "${event.type}"`);
  }
  state.eventCount += 1;
  state.status = deriveStatus(state);
}

const current = (state) => state.innings[state.innings.length - 1];
const maxWickets = (cfg) => cfg.playersPerSide - (cfg.lastManStands ? 0 : 1);
const isAlone = (cfg, inn) => cfg.lastManStands && inn.wickets === cfg.playersPerSide - 1;

function team(cfg, id) {
  return cfg.teams.find((t) => t.id === id);
}

function assertInTeam(cfg, teamId, playerId, role) {
  if (!playerId || typeof playerId !== "string") fail("invalid_player", `${role} id is required`);
  const t = team(cfg, teamId);
  if (Array.isArray(t.players) && !t.players.includes(playerId))
    fail("invalid_player", `${role} ${playerId} is not in team ${t.name || t.id}`);
}

function requireStatus(state, ...allowed) {
  if (!allowed.includes(state.status))
    fail("invalid_state", `not allowed while match is ${state.status}`);
}

function deriveStatus(state) {
  if (state.result) return "completed";
  const inn = current(state);
  if (!inn) return "awaiting_openers";
  if (inn.closed) return "innings_break";
  const alone = isAlone(state.config, inn);
  if (!inn.strikerId || (!inn.nonStrikerId && !alone)) return "awaiting_batter";
  if (!inn.bowlerId) return "awaiting_bowler";
  return "live";
}

function newBatterCard(id, order) {
  return { id, order, runs: 0, balls: 0, fours: 0, sixes: 0, dots: 0, status: "not_out", dismissal: null };
}

function newBowlerCard(id) {
  return { id, legalBalls: 0, runs: 0, wickets: 0, maidens: 0, dots: 0, wides: 0, noBalls: 0 };
}

function addBatter(inn, id) {
  if (!inn.batters[id]) {
    inn.batters[id] = newBatterCard(id, inn.battingOrder.length + 1);
    inn.battingOrder.push(id);
  }
  return inn.batters[id];
}

function addBowler(inn, id) {
  if (!inn.bowlers[id]) {
    inn.bowlers[id] = newBowlerCard(id);
    inn.bowlingOrder.push(id);
  }
  return inn.bowlers[id];
}

function emptyOver(number) {
  return { number, bowlerId: null, runs: 0, bowlerRuns: 0, wickets: 0, balls: [] };
}

function startInnings(state, ev) {
  if (state.innings.length >= 2) fail("invalid_state", "both innings already played");
  requireStatus(state, "awaiting_openers", "innings_break");
  const cfg = state.config;
  const [a, b] = cfg.teams.map((t) => t.id);
  const first = state.innings.length === 0;
  const battingTeamId = first ? cfg.battingFirst : state.innings[0].bowlingTeamId;
  const bowlingTeamId = battingTeamId === a ? b : a;

  assertInTeam(cfg, battingTeamId, ev.strikerId, "striker");
  assertInTeam(cfg, battingTeamId, ev.nonStrikerId, "non-striker");
  assertInTeam(cfg, bowlingTeamId, ev.bowlerId, "bowler");
  if (ev.strikerId === ev.nonStrikerId) fail("invalid_player", "openers must be different players");

  const inn = {
    battingTeamId,
    bowlingTeamId,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    target: first ? null : state.innings[0].runs + 1,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    batters: {},
    battingOrder: [],
    bowlers: {},
    bowlingOrder: [],
    strikerId: ev.strikerId,
    nonStrikerId: ev.nonStrikerId,
    bowlerId: ev.bowlerId,
    lastOverBowlerId: null,
    freeHit: false,
    currentOver: emptyOver(1),
    overs: [],
    fallOfWickets: [],
    partnership: { runs: 0, balls: 0 },
    closed: false,
    closeReason: null,
  };
  addBatter(inn, ev.strikerId);
  addBatter(inn, ev.nonStrikerId);
  addBowler(inn, ev.bowlerId);
  inn.currentOver.bowlerId = ev.bowlerId;
  state.innings.push(inn);
}

function swapSlots(cfg, inn) {
  if (isAlone(cfg, inn)) {
    // A lone batter always faces.
    inn.strikerId = inn.strikerId || inn.nonStrikerId;
    inn.nonStrikerId = null;
    return;
  }
  [inn.strikerId, inn.nonStrikerId] = [inn.nonStrikerId, inn.strikerId];
}

function ballLabel(extra, runs, total, wicket) {
  let label;
  if (extra === "wide") label = `${total}wd`;
  else if (extra === "noball") label = `${total}nb`;
  else if (extra === "bye") label = `${runs}b`;
  else if (extra === "legbye") label = `${runs}lb`;
  else label = `${runs}`;
  if (!wicket) return label;
  return label === "0" ? "W" : `${label}+W`;
}

function ball(state, ev) {
  requireStatus(state, "live");
  const cfg = state.config;
  const inn = current(state);

  const runs = ev.runs ?? 0;
  const extra = ev.extra ?? null;
  if (!Number.isInteger(runs) || runs < 0 || runs > 10) fail("invalid_ball", "runs must be an integer 0-10");
  if (extra !== null && !EXTRAS.has(extra)) fail("invalid_ball", `unknown extra "${extra}"`);
  // Runs taken off a no-ball can be off the bat (default), byes or leg byes.
  const runsType = extra === "noball" ? ev.runsType ?? "bat" : null;
  if (runsType !== null && !["bat", "bye", "legbye"].includes(runsType))
    fail("invalid_ball", `unknown runsType "${runsType}"`);

  const wasFreeHit = inn.freeHit;
  const legal = extra !== "wide" && extra !== "noball";
  const penalty = extra === "wide" ? cfg.wideRuns : extra === "noball" ? cfg.noBallRuns : 0;
  const total = penalty + runs;
  const batRuns = extra === null || (extra === "noball" && runsType === "bat") ? runs : 0;
  const bowlerConceded =
    extra === "wide" ? total : extra === "noball" ? penalty + (runsType === "bat" ? runs : 0) : extra ? 0 : runs;

  // Validate the wicket before mutating anything.
  let wicket = null;
  if (ev.wicket) {
    const kind = ev.wicket.kind;
    if (!DISMISSALS.includes(kind)) fail("invalid_wicket", `unknown dismissal "${kind}"`);
    if (!ALLOWED_ON[extra ?? "none"].has(kind))
      fail("invalid_wicket", `${kind} is not possible on a ${extra ?? "legal ball"}`);
    if (wasFreeHit && !FREE_HIT_ALLOWED.has(kind))
      fail("invalid_wicket", `${kind} is not possible on a free hit`);
    const playerOutId = ev.wicket.playerOutId ?? inn.strikerId;
    if (playerOutId !== inn.strikerId && playerOutId !== inn.nonStrikerId)
      fail("invalid_wicket", "player out must be one of the batters at the crease");
    if (playerOutId !== inn.strikerId && !NON_STRIKER_DISMISSALS.has(kind))
      fail("invalid_wicket", `the non-striker cannot be out ${kind}`);
    wicket = { kind, playerOutId, fielderId: ev.wicket.fielderId ?? null };
  }

  const striker = inn.batters[inn.strikerId];
  const bowler = inn.bowlers[inn.bowlerId];

  // Team & extras
  inn.runs += total;
  if (extra === "wide") inn.extras.wides += total;
  if (extra === "noball") {
    inn.extras.noBalls += penalty;
    if (runsType === "bye") inn.extras.byes += runs;
    if (runsType === "legbye") inn.extras.legByes += runs;
  }
  if (extra === "bye") inn.extras.byes += runs;
  if (extra === "legbye") inn.extras.legByes += runs;
  inn.extras.total += total - batRuns;

  // Batter (a no-ball counts as a ball faced, a wide does not)
  if (extra !== "wide") {
    striker.balls += 1;
    if (batRuns === 0) striker.dots += 1;
  }
  striker.runs += batRuns;
  if (ev.boundary !== false) {
    if (batRuns === 4) striker.fours += 1;
    if (batRuns === 6) striker.sixes += 1;
  }

  // Bowler
  bowler.runs += bowlerConceded;
  if (extra === "wide") bowler.wides += 1;
  if (extra === "noball") bowler.noBalls += 1;
  if (legal) {
    bowler.legalBalls += 1;
    inn.legalBalls += 1;
    if (bowlerConceded === 0) bowler.dots += 1;
  }

  inn.partnership.runs += total;
  if (extra !== "wide") inn.partnership.balls += 1;

  const over = inn.currentOver;
  over.runs += total;
  over.bowlerRuns += bowlerConceded;
  over.balls.push(ballLabel(extra, runs, total, wicket));

  // Free hit: set by a no-ball, survives a wide, cleared by a legal ball.
  if (extra === "noball" && cfg.freeHit) inn.freeHit = true;
  else if (legal) inn.freeHit = false;

  // Batters cross on odd runs.
  if (runs % 2 === 1) swapSlots(cfg, inn);

  if (wicket) {
    const out = inn.batters[wicket.playerOutId];
    out.status = "out";
    out.dismissal = {
      kind: wicket.kind,
      bowlerId: BOWLER_CREDITED.has(wicket.kind) ? bowler.id : null,
      fielderId: wicket.fielderId,
    };
    if (BOWLER_CREDITED.has(wicket.kind)) bowler.wickets += 1;
    inn.wickets += 1;
    over.wickets += 1;
    inn.fallOfWickets.push({ wicket: inn.wickets, runs: inn.runs, legalBalls: inn.legalBalls, playerId: out.id });
    if (inn.strikerId === out.id) inn.strikerId = null;
    else inn.nonStrikerId = null;
    if (isAlone(cfg, inn)) swapSlots(cfg, inn);
  }

  if (legal && inn.legalBalls % cfg.ballsPerOver === 0) completeOver(state, inn);
  checkInningsEnd(state);
}

function completeOver(state, inn) {
  const over = inn.currentOver;
  const bowler = inn.bowlers[over.bowlerId];
  if (over.bowlerRuns === 0) bowler.maidens += 1;
  inn.overs.push(over);
  inn.lastOverBowlerId = over.bowlerId;
  inn.bowlerId = null;
  inn.currentOver = emptyOver(over.number + 1);
  swapSlots(state.config, inn);
}

function closeInnings(state, reason) {
  const inn = current(state);
  inn.closed = true;
  inn.closeReason = reason;
  inn.freeHit = false;
  if (inn.currentOver.balls.length > 0) inn.overs.push(inn.currentOver);
  inn.currentOver = null;
  if (state.innings.length === 2) state.result = computeResult(state);
}

function checkInningsEnd(state) {
  const cfg = state.config;
  const inn = current(state);
  if (inn.target !== null && inn.runs >= inn.target) closeInnings(state, "target");
  else if (inn.wickets >= maxWickets(cfg)) closeInnings(state, "all_out");
  else if (inn.legalBalls >= cfg.oversPerInnings * cfg.ballsPerOver) closeInnings(state, "overs");
}

function computeResult(state) {
  const cfg = state.config;
  const [first, second] = state.innings;
  const name = (id) => team(cfg, id).name || id;
  if (second.runs >= second.target) {
    const margin = maxWickets(cfg) - second.wickets;
    const ballsLeft = cfg.oversPerInnings * cfg.ballsPerOver - second.legalBalls;
    return {
      type: "win",
      winnerTeamId: second.battingTeamId,
      by: "wickets",
      margin,
      ballsLeft,
      text: `${name(second.battingTeamId)} won by ${margin} wicket${margin === 1 ? "" : "s"}`,
    };
  }
  if (second.runs === first.runs) return { type: "tie", winnerTeamId: null, text: "Match tied" };
  const margin = first.runs - second.runs;
  return {
    type: "win",
    winnerTeamId: first.battingTeamId,
    by: "runs",
    margin,
    text: `${name(first.battingTeamId)} won by ${margin} run${margin === 1 ? "" : "s"}`,
  };
}

function newBatter(state, ev) {
  requireStatus(state, "awaiting_batter");
  const cfg = state.config;
  const inn = current(state);
  const id = ev.batterId;
  assertInTeam(cfg, inn.battingTeamId, id, "batter");
  if (id === inn.strikerId || id === inn.nonStrikerId) fail("invalid_player", "batter is already at the crease");
  const existing = inn.batters[id];
  if (existing && existing.status === "out") fail("invalid_player", "batter is already out");

  const card = addBatter(inn, id);
  card.status = "not_out";

  if (!inn.strikerId && !inn.nonStrikerId) {
    // Both slots empty (e.g. both retired): first one in takes strike unless told otherwise.
    if (ev.onStrike === false) inn.nonStrikerId = id;
    else inn.strikerId = id;
  } else if (!inn.strikerId) {
    if (ev.onStrike === false) {
      inn.strikerId = inn.nonStrikerId;
      inn.nonStrikerId = id;
    } else inn.strikerId = id;
  } else {
    if (ev.onStrike === true) {
      inn.nonStrikerId = inn.strikerId;
      inn.strikerId = id;
    } else inn.nonStrikerId = id;
  }
  inn.partnership = { runs: 0, balls: 0 };
}

function newBowler(state, ev) {
  requireStatus(state, "awaiting_bowler");
  const cfg = state.config;
  const inn = current(state);
  const id = ev.bowlerId;
  assertInTeam(cfg, inn.bowlingTeamId, id, "bowler");
  if (id === inn.lastOverBowlerId) fail("invalid_player", "a bowler cannot bowl consecutive overs");
  const card = addBowler(inn, id);
  if (cfg.maxOversPerBowler !== null && Math.floor(card.legalBalls / cfg.ballsPerOver) >= cfg.maxOversPerBowler)
    fail("invalid_player", `bowler has used all ${cfg.maxOversPerBowler} overs`);
  inn.bowlerId = id;
  inn.currentOver.bowlerId = id;
}

function retire(state, ev) {
  requireStatus(state, "live", "awaiting_bowler", "awaiting_batter");
  const cfg = state.config;
  const inn = current(state);
  const id = ev.batterId;
  if (id !== inn.strikerId && id !== inn.nonStrikerId) fail("invalid_player", "only a batter at the crease can retire");
  if (ev.kind !== "hurt" && ev.kind !== "out") fail("invalid_event", 'retire kind must be "hurt" or "out"');
  const card = inn.batters[id];
  if (ev.kind === "hurt") {
    card.status = "retired_hurt";
  } else {
    card.status = "out";
    card.dismissal = { kind: "retired_out", bowlerId: null, fielderId: null };
    inn.wickets += 1;
    inn.fallOfWickets.push({ wicket: inn.wickets, runs: inn.runs, legalBalls: inn.legalBalls, playerId: id });
  }
  if (inn.strikerId === id) inn.strikerId = null;
  else inn.nonStrikerId = null;
  if (isAlone(cfg, inn)) swapSlots(cfg, inn);
  checkInningsEnd(state);
}

function swapStrike(state) {
  requireStatus(state, "live", "awaiting_bowler");
  const inn = current(state);
  if (!inn.strikerId || !inn.nonStrikerId) fail("invalid_state", "need two batters to swap strike");
  [inn.strikerId, inn.nonStrikerId] = [inn.nonStrikerId, inn.strikerId];
}

function endInnings(state) {
  requireStatus(state, "live", "awaiting_bowler", "awaiting_batter");
  closeInnings(state, "declared");
}

// ---------------------------------------------------------------------------
// Display helpers

/** 27 balls, 6 per over -> "4.3" */
export function formatOvers(legalBalls, ballsPerOver = 6) {
  return `${Math.floor(legalBalls / ballsPerOver)}.${legalBalls % ballsPerOver}`;
}

const round2 = (n) => Math.round(n * 100) / 100;

export function strikeRate(runs, balls) {
  return balls === 0 ? 0 : round2((runs * 100) / balls);
}

export function economy(runs, legalBalls, ballsPerOver = 6) {
  return legalBalls === 0 ? 0 : round2((runs * ballsPerOver) / legalBalls);
}

/** Headline numbers for the innings currently in play (or the last one). */
export function getScoreSummary(state) {
  const cfg = state.config;
  const inn = current(state);
  if (!inn) return null;
  const bpo = cfg.ballsPerOver;
  const totalBalls = cfg.oversPerInnings * bpo;
  const summary = {
    battingTeamId: inn.battingTeamId,
    score: `${inn.runs}/${inn.wickets}`,
    overs: formatOvers(inn.legalBalls, bpo),
    runRate: economy(inn.runs, inn.legalBalls, bpo),
    target: inn.target,
    freeHit: inn.freeHit,
    thisOver: inn.currentOver ? inn.currentOver.balls : [],
    partnership: inn.partnership,
  };
  if (inn.target !== null) {
    const runsNeeded = Math.max(0, inn.target - inn.runs);
    const ballsLeft = Math.max(0, totalBalls - inn.legalBalls);
    summary.runsNeeded = runsNeeded;
    summary.ballsLeft = ballsLeft;
    summary.requiredRate = ballsLeft === 0 ? null : round2((runsNeeded * bpo) / ballsLeft);
    if (!inn.closed) summary.equation = `Need ${runsNeeded} run${runsNeeded === 1 ? "" : "s"} from ${ballsLeft} ball${ballsLeft === 1 ? "" : "s"}`;
  }
  return summary;
}
