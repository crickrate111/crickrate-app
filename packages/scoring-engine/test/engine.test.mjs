import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  createInitialState,
  applyEvent,
  replay,
  getScoreSummary,
  formatOvers,
  strikeRate,
  economy,
  ScoringError,
} from "../src/index.js";

const A = Array.from({ length: 11 }, (_, i) => `a${i + 1}`);
const B = Array.from({ length: 11 }, (_, i) => `b${i + 1}`);

const config = (over = {}) => ({
  oversPerInnings: 2,
  teams: [
    { id: "A", name: "Strikers", players: A },
    { id: "B", name: "Titans", players: B },
  ],
  battingFirst: "A",
  ...over,
});

const start = (striker = "a1", nonStriker = "a2", bowler = "b1") => ({
  type: "start_innings",
  strikerId: striker,
  nonStrikerId: nonStriker,
  bowlerId: bowler,
});
const b = (runs = 0, extra = null, more = {}) => ({ type: "ball", runs, extra, ...more });
const W = (kind = "bowled", more = {}) => ({ type: "ball", runs: 0, wicket: { kind, ...more } });
const bowler = (id) => ({ type: "new_bowler", bowlerId: id });
const batter = (id, onStrike) => ({ type: "new_batter", batterId: id, onStrike });

const inn = (s, i = s.innings.length - 1) => s.innings[i];
const throwsCode = (fn, code) =>
  assert.throws(fn, (e) => e instanceof ScoringError && e.code === code);

describe("config", () => {
  test("rejects bad config", () => {
    throwsCode(() => createInitialState({ teams: [] }), "invalid_config");
    throwsCode(() => createInitialState(config({ oversPerInnings: 0 })), "invalid_config");
    throwsCode(() => createInitialState(config({ battingFirst: "X" })), "invalid_config");
    throwsCode(() => createInitialState(config({ playersPerSide: 1 })), "invalid_config");
  });

  test("initial status awaits openers", () => {
    assert.equal(createInitialState(config()).status, "awaiting_openers");
  });
});

describe("basic scoring", () => {
  test("runs, strike rotation and overs", () => {
    const s = replay(config(), [start(), b(1), b(4), b(0), b(2), b(6), b(3)]);
    const i = inn(s);
    assert.equal(i.runs, 16);
    assert.equal(i.legalBalls, 6);
    assert.equal(i.batters.a1.runs, 1);
    assert.equal(i.batters.a2.runs, 15);
    assert.equal(i.batters.a2.fours, 1);
    assert.equal(i.batters.a2.sixes, 1);
    // a1 on strike after: 1 (swap->a2), 4,0,2,6 (a2), 3 (swap->a1), end of over swap->a2
    assert.equal(i.strikerId, "a2");
    assert.equal(i.nonStrikerId, "a1");
    assert.equal(s.status, "awaiting_bowler");
    assert.deepEqual(i.overs[0].balls, ["1", "4", "0", "2", "6", "3"]);
    assert.equal(i.bowlers.b1.runs, 16);
    assert.equal(i.bowlers.b1.dots, 1);
  });

  test("cannot bowl before openers or without bowler", () => {
    throwsCode(() => replay(config(), [b(1)]), "invalid_state");
    throwsCode(() => replay(config(), [start(), ...Array(6).fill(b(0)), b(0)]), "invalid_state");
  });

  test("same bowler cannot bowl consecutive overs", () => {
    throwsCode(() => replay(config(), [start(), ...Array(6).fill(b(0)), bowler("b1")]), "invalid_player");
  });

  test("maiden is recorded; byes do not spoil it", () => {
    const s = replay(config(), [start(), b(0), b(0), b(1, "bye"), b(0), b(0), b(4, "legbye")]);
    const bw = inn(s).bowlers.b1;
    assert.equal(bw.maidens, 1);
    assert.equal(bw.runs, 0);
    assert.equal(bw.dots, 6);
    assert.equal(inn(s).extras.byes, 1);
    assert.equal(inn(s).extras.legByes, 4);
    assert.equal(inn(s).runs, 5);
    assert.equal(inn(s).batters.a1.runs + inn(s).batters.a2.runs, 0);
  });

  test("player must be in team", () => {
    throwsCode(() => replay(config(), [start("b1", "a2", "b2")]), "invalid_player");
    throwsCode(() => replay(config(), [start("a1", "a2", "a3")]), "invalid_player");
    throwsCode(() => replay(config(), [start("a1", "a1", "b1")]), "invalid_player");
  });

  test("teams without player lists accept any ids (quick match)", () => {
    const s = replay(
      { oversPerInnings: 1, teams: [{ id: "A" }, { id: "B" }], battingFirst: "A" },
      [start("x", "y", "z"), b(1)]
    );
    assert.equal(inn(s).runs, 1);
  });
});

describe("extras", () => {
  test("wide: penalty + runs, not a legal ball, not faced", () => {
    const s = replay(config(), [start(), b(0, "wide"), b(1, "wide")]);
    const i = inn(s);
    assert.equal(i.runs, 3);
    assert.equal(i.extras.wides, 3);
    assert.equal(i.legalBalls, 0);
    assert.equal(i.batters.a1.balls, 0);
    assert.equal(i.bowlers.b1.runs, 3);
    assert.equal(i.bowlers.b1.wides, 2);
    // ran 1 on the second wide -> crossed
    assert.equal(i.strikerId, "a2");
    assert.deepEqual(i.currentOver.balls, ["1wd", "2wd"]);
  });

  test("no-ball: runs off bat go to batter, ball faced, not legal", () => {
    const s = replay(config(), [start(), b(4, "noball")]);
    const i = inn(s);
    assert.equal(i.runs, 5);
    assert.equal(i.batters.a1.runs, 4);
    assert.equal(i.batters.a1.fours, 1);
    assert.equal(i.batters.a1.balls, 1);
    assert.equal(i.extras.noBalls, 1);
    assert.equal(i.extras.total, 1);
    assert.equal(i.bowlers.b1.runs, 5);
    assert.equal(i.legalBalls, 0);
  });

  test("no-ball byes are extras, not charged to the bowler", () => {
    const s = replay(config(), [start(), b(2, "noball", { runsType: "bye" })]);
    const i = inn(s);
    assert.equal(i.runs, 3);
    assert.equal(i.batters.a1.runs, 0);
    assert.equal(i.extras.byes, 2);
    assert.equal(i.bowlers.b1.runs, 1);
  });

  test("gully settings: wides worth 0 runs", () => {
    const s = replay(config({ wideRuns: 0, noBallRuns: 0 }), [start(), b(0, "wide"), b(0, "noball")]);
    assert.equal(inn(s).runs, 0);
    assert.equal(inn(s).legalBalls, 0);
  });

  test("over needs six legal balls", () => {
    const s = replay(config(), [start(), b(0), b(0, "wide"), b(0), b(0, "noball"), b(0), b(0), b(0)]);
    assert.equal(inn(s).legalBalls, 5);
    assert.equal(s.status, "live");
  });
});

describe("free hit", () => {
  test("no-ball gives free hit; bowled on free hit is rejected", () => {
    const s = replay(config(), [start(), b(0, "noball")]);
    assert.equal(getScoreSummary(s).freeHit, true);
    throwsCode(() => applyEvent(s, W("bowled")), "invalid_wicket");
    const s2 = applyEvent(s, W("run_out"));
    assert.equal(inn(s2).wickets, 1);
  });

  test("free hit survives a wide, cleared by legal ball", () => {
    const s = replay(config(), [start(), b(0, "noball"), b(0, "wide")]);
    assert.equal(inn(s).freeHit, true);
    assert.equal(inn(applyEvent(s, b(1))).freeHit, false);
  });

  test("free hit can be disabled", () => {
    const s = replay(config({ freeHit: false }), [start(), b(0, "noball"), W("bowled")]);
    assert.equal(inn(s).wickets, 1);
  });
});

describe("wickets", () => {
  test("bowled: credited to bowler, new batter on strike", () => {
    let s = replay(config(), [start(), W("bowled")]);
    assert.equal(s.status, "awaiting_batter");
    assert.equal(inn(s).bowlers.b1.wickets, 1);
    assert.deepEqual(inn(s).fallOfWickets, [{ wicket: 1, runs: 0, legalBalls: 1, playerId: "a1" }]);
    s = applyEvent(s, batter("a3"));
    assert.equal(inn(s).strikerId, "a3");
    assert.equal(inn(s).nonStrikerId, "a2");
    assert.equal(s.status, "live");
    assert.equal(inn(s).batters.a1.dismissal.kind, "bowled");
  });

  test("caught records fielder", () => {
    const s = replay(config(), [start(), W("caught", { fielderId: "b5" })]);
    assert.deepEqual(inn(s).batters.a1.dismissal, { kind: "caught", bowlerId: "b1", fielderId: "b5" });
  });

  test("run out is not credited to bowler; runs before it count", () => {
    const s = replay(config(), [start(), { type: "ball", runs: 1, wicket: { kind: "run_out", playerOutId: "a2" } }]);
    const i = inn(s);
    assert.equal(i.runs, 1);
    assert.equal(i.batters.a1.runs, 1);
    assert.equal(i.bowlers.b1.wickets, 0);
    assert.equal(i.wickets, 1);
    // a1 crossed to the non-striker end; a2 (now at striker end) is out
    assert.equal(i.strikerId, null);
    assert.equal(i.nonStrikerId, "a1");
  });

  test("non-striker can only be out run out / obstructing", () => {
    throwsCode(() => replay(config(), [start(), W("bowled", { playerOutId: "a2" })]), "invalid_wicket");
  });

  test("stumped on a wide is allowed, lbw is not", () => {
    const s = replay(config(), [start(), { type: "ball", runs: 0, extra: "wide", wicket: { kind: "stumped" } }]);
    assert.equal(inn(s).runs, 1);
    assert.equal(inn(s).bowlers.b1.wickets, 1);
    throwsCode(() => replay(config(), [start(), { type: "ball", extra: "wide", wicket: { kind: "lbw" } }]), "invalid_wicket");
  });

  test("dismissed batter cannot return", () => {
    throwsCode(() => replay(config(), [start(), W(), batter("a1")]), "invalid_player");
    throwsCode(() => replay(config(), [start(), W(), batter("a2")]), "invalid_player");
  });

  test("wicket on last ball of over needs batter then bowler", () => {
    let s = replay(config(), [start(), b(0), b(0), b(0), b(0), b(0), W()]);
    assert.equal(s.status, "awaiting_batter");
    s = applyEvent(s, batter("a3"));
    assert.equal(s.status, "awaiting_bowler");
    // over ended: a2 faces, new batter at the non-striker end
    assert.equal(inn(s).strikerId, "a2");
    assert.equal(inn(s).nonStrikerId, "a3");
  });

  test("all out at playersPerSide - 1 wickets (with bowler change mid-collapse)", () => {
    const events = [start()];
    let legal = 0;
    let bw = 1;
    for (let k = 3; k <= 12; k++) {
      events.push(W());
      legal++;
      if (k <= 11) events.push(batter(`a${k}`));
      if (legal % 6 === 0 && k <= 11) events.push(bowler(`b${++bw}`));
    }
    const s = replay(config({ oversPerInnings: 5 }), events);
    assert.equal(inn(s).wickets, 10);
    assert.equal(inn(s).closed, true);
    assert.equal(inn(s).closeReason, "all_out");
    assert.equal(s.status, "innings_break");
  });
});

describe("last man stands", () => {
  test("lone batter keeps strike and side is out after every player", () => {
    const cfg = config({ playersPerSide: 3, lastManStands: true, teams: [
      { id: "A", name: "A", players: ["a1", "a2", "a3"] },
      { id: "B", name: "B", players: ["b1", "b2", "b3"] },
    ] });
    let s = replay(cfg, [start(), W(), batter("a3"), W()]);
    // a2 alone
    assert.equal(s.status, "live");
    assert.equal(inn(s).strikerId, "a2");
    assert.equal(inn(s).nonStrikerId, null);
    s = applyEvent(s, b(1));
    assert.equal(inn(s).strikerId, "a2");
    s = applyEvent(s, W());
    assert.equal(inn(s).closeReason, "all_out");
  });
});

describe("retire, swap, declare", () => {
  test("retired hurt is not a wicket and can come back", () => {
    let s = replay(config(), [start(), b(2), { type: "retire", batterId: "a1", kind: "hurt" }]);
    assert.equal(inn(s).wickets, 0);
    assert.equal(s.status, "awaiting_batter");
    s = applyEvent(s, batter("a3"));
    s = applyEvent(s, W());
    s = applyEvent(s, batter("a1"));
    assert.equal(inn(s).batters.a1.status, "not_out");
    assert.equal(inn(s).batters.a1.runs, 2);
  });

  test("retired out counts as a wicket", () => {
    const s = replay(config(), [start(), { type: "retire", batterId: "a2", kind: "out" }]);
    assert.equal(inn(s).wickets, 1);
    assert.equal(inn(s).batters.a2.dismissal.kind, "retired_out");
  });

  test("swap strike", () => {
    const s = replay(config(), [start(), { type: "swap_strike" }]);
    assert.equal(inn(s).strikerId, "a2");
  });

  test("new batter can be placed at non-striker end", () => {
    const s = replay(config(), [start(), W(), batter("a3", false)]);
    assert.equal(inn(s).strikerId, "a2");
    assert.equal(inn(s).nonStrikerId, "a3");
  });

  test("max overs per bowler", () => {
    const six = Array(6).fill(b(0));
    throwsCode(
      () => replay(config({ oversPerInnings: 4, maxOversPerBowler: 1 }), [start(), ...six, bowler("b2"), ...six, bowler("b1")]),
      "invalid_player"
    );
  });
});

describe("full match and result", () => {
  const six = (r = 1) => Array(6).fill(b(r));
  // Innings 1: 6 + 6 = 12 runs in 2 overs.
  const firstInnings = [start(), ...six(1), bowler("b2"), ...six(1)];

  test("target and innings break", () => {
    const s = replay(config(), firstInnings);
    assert.equal(s.status, "innings_break");
    assert.equal(inn(s).closeReason, "overs");
    const s2 = applyEvent(s, start("b1", "b2", "a1"));
    assert.equal(inn(s2).target, 13);
    assert.equal(inn(s2).battingTeamId, "B");
    assert.equal(getScoreSummary(s2).equation, "Need 13 runs from 12 balls");
  });

  test("chasing team wins by wickets", () => {
    const s = replay(config(), [...firstInnings, start("b1", "b2", "a1"), b(6), b(6), W(), batter("b3"), b(1)]);
    assert.equal(s.status, "completed");
    assert.equal(inn(s).closeReason, "target");
    assert.deepEqual(
      { ...s.result },
      { type: "win", winnerTeamId: "B", by: "wickets", margin: 9, ballsLeft: 8, text: "Titans won by 9 wickets" }
    );
  });

  test("defending team wins by runs", () => {
    const s = replay(config(), [...firstInnings, start("b1", "b2", "a1"), ...six(0), bowler("a2"), ...six(0)]);
    assert.equal(s.result.text, "Strikers won by 12 runs");
  });

  test("tie", () => {
    const s = replay(config(), [...firstInnings, start("b1", "b2", "a1"), ...six(1), bowler("a2"), ...six(1)]);
    assert.equal(s.result.type, "tie");
  });

  test("no events accepted after result", () => {
    const s = replay(config(), [...firstInnings, start("b1", "b2", "a1"), b(6), b(6), b(1)]);
    throwsCode(() => applyEvent(s, b(1)), "match_completed");
  });

  test("declare ends innings", () => {
    const s = replay(config(), [start(), b(4), { type: "end_innings" }]);
    assert.equal(inn(s).closeReason, "declared");
    assert.equal(s.status, "innings_break");
  });
});

describe("event sourcing", () => {
  test("applyEvent is immutable and equals replay", () => {
    const events = [start(), b(1), b(0, "wide"), W(), batter("a3"), b(4)];
    let s = createInitialState(config());
    const snapshots = [];
    for (const e of events) {
      const next = applyEvent(s, e);
      snapshots.push(JSON.stringify(s));
      s = next;
    }
    assert.deepEqual(s, replay(config(), events));
    assert.equal(snapshots[0], JSON.stringify(createInitialState(config())));
  });

  test("undo = replay without the last event", () => {
    const events = [start(), b(4), b(6)];
    const undone = replay(config(), events.slice(0, -1));
    assert.equal(inn(undone).runs, 4);
  });

  test("replay error names the bad event", () => {
    assert.throws(
      () => replay(config(), [start(), b(1), { type: "ball", runs: -1 }]),
      (e) => e.eventIndex === 2 && /event 2/.test(e.message)
    );
  });

  test("state survives JSON round trip", () => {
    const s = replay(config(), [start(), b(1), W()]);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  });
});

describe("helpers", () => {
  test("formatting", () => {
    assert.equal(formatOvers(27), "4.3");
    assert.equal(formatOvers(0), "0.0");
    assert.equal(strikeRate(50, 40), 125);
    assert.equal(strikeRate(0, 0), 0);
    assert.equal(economy(30, 24), 7.5);
  });

  test("summary shows this over and run rate", () => {
    const s = replay(config(), [start(), b(1), b(0, "wide"), b(4)]);
    const sum = getScoreSummary(s);
    assert.equal(sum.score, "6/0");
    assert.equal(sum.overs, "0.2");
    assert.equal(sum.runRate, 18);
    assert.deepEqual(sum.thisOver, ["1", "1wd", "4"]);
  });
});
