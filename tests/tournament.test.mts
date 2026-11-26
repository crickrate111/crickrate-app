import assert from 'node:assert/strict';
import { test } from 'node:test';

import { replay } from '@crickrate/scoring-engine';

import { DEFAULT_RULES, generateFixtures, pointsTable, resolveTeams, roundRobin, validateSetup } from '../src/features/tournaments/logic.ts';

test('round robin: every pair once, nobody plays twice in a round', () => {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) {
    const teams = Array.from({ length: n }, (_, i) => `T${i + 1}`);
    const fx = roundRobin(teams, false);
    assert.equal(fx.length, (n * (n - 1)) / 2, `n=${n}`);
    const pairs = new Set(fx.map((f) => [f.teamA, f.teamB].sort().join('-')));
    assert.equal(pairs.size, fx.length, `unique pairs n=${n}`);
    const byRound = Map.groupBy(fx, (f) => f.round);
    for (const games of byRound.values()) {
      const seen = games.flatMap((g) => [g.teamA, g.teamB]);
      assert.equal(new Set(seen).size, seen.length);
    }
  }
  assert.equal(roundRobin(['A', 'B', 'C', 'D'], true).length, 12);
});

test('setup validation', () => {
  assert.equal(validateSetup('knockout', 6, DEFAULT_RULES), 'A knockout needs exactly 4 or 8 teams.');
  assert.equal(validateSetup('knockout', 8, DEFAULT_RULES), null);
  assert.match(validateSetup('league_knockout', 4, { ...DEFAULT_RULES, qualifiers: 4 }) ?? '', /at least 5/);
  assert.equal(validateSetup('league', 3, DEFAULT_RULES), null);
});

// Builds a finished 1-over match where `first` bats first and makes `r1`, second makes `r2`.
function played(first: string, second: string, r1: number, r2: number, allOutSecond = false) {
  const config = { teams: [{ id: first }, { id: second }], battingFirst: first, oversPerInnings: 1, playersPerSide: allOutSecond ? 2 : 11 };
  const ev = [{ type: 'start_innings', strikerId: `${first}1`, nonStrikerId: `${first}2`, bowlerId: `${second}1` }] as any[];
  const balls = (runs: number) => Array.from({ length: 6 }, (_, i) => ({ type: 'ball', runs: i === 0 ? runs : 0 }));
  ev.push(...balls(r1));
  ev.push({ type: 'start_innings', strikerId: `${second}1`, nonStrikerId: `${second}2`, bowlerId: `${first}1` });
  if (allOutSecond) ev.push({ type: 'ball', runs: r2 }, { type: 'ball', runs: 0, wicket: { kind: 'bowled' } });
  else if (r2 > r1) ev.push({ type: 'ball', runs: r2 }); // chase completed on the first ball
  else ev.push(...balls(r2));
  return replay(config as any, ev);
}

test('points table with NRR, all-out side charged full overs', () => {
  const results = [played('A', 'B', 6, 4), played('B', 'C', 5, 2, true), played('C', 'A', 3, 3)];
  const t = pointsTable(['A', 'B', 'C'], results, DEFAULT_RULES);
  const row = Object.fromEntries(t.map((r) => [r.teamId, r]));
  assert.deepEqual([row.A.won, row.A.tied, row.A.points], [1, 1, 3]);
  assert.deepEqual([row.B.won, row.B.lost, row.B.points], [1, 1, 2]);
  assert.deepEqual([row.C.lost, row.C.tied, row.C.points], [1, 1, 1]);
  // C bowled out after 2 balls in match 2 but is charged 6 balls faced.
  assert.equal(row.C.ballsFaced, 12);
  // A: scored 9 in 2 overs, conceded 7 in 2 overs => +1.000
  assert.equal(row.A.nrr.toFixed(3), '1.000');
  assert.deepEqual(t.map((r) => r.teamId), ['A', 'B', 'C']);
});

test('knockout slots fill from the table and winners', () => {
  const specs = generateFixtures('league_knockout', ['A', 'B', 'C', 'D', 'E'], { ...DEFAULT_RULES, qualifiers: 4 });
  const fx = specs.map((s) => ({ id: s.key, key: s.key, stage: s.stage, teamA: s.teamA, teamB: s.teamB, sourceA: s.sourceA, sourceB: s.sourceB, state: null as any }));
  const table = ['A', 'B', 'C', 'D', 'E'].map((teamId) => ({ teamId })) as any;
  // League not finished: semis unknown.
  assert.deepEqual(resolveTeams(fx, table).get('SF1'), { a: null, b: null });
  for (const f of fx) if (f.stage === 'league') f.state = played(f.teamA, f.teamB, 4, 1);
  assert.deepEqual(resolveTeams(fx, table).get('SF1'), { a: 'A', b: 'D' });
  assert.deepEqual(resolveTeams(fx, table).get('SF2'), { a: 'B', b: 'C' });
  fx.find((f) => f.key === 'SF1')!.state = played('D', 'A', 10, 2); // D wins
  fx.find((f) => f.key === 'SF2')!.state = played('B', 'C', 1, 5); // C wins chasing
  assert.deepEqual(resolveTeams(fx, table).get('F'), { a: 'D', b: 'C' });
});

test('manual schedule: knockouts wait until the organiser closes the league', () => {
  const specs = generateFixtures('league_knockout', ['A', 'B', 'C'], { ...DEFAULT_RULES, qualifiers: 2 });
  const finalSpec = specs.find((s) => s.stage === 'final')!;
  // Only one hand-added league match so far, and it's been played.
  const fx = [
    { id: 'M1', stage: 'league' as const, teamA: 'A', teamB: 'B', sourceA: null, sourceB: null, state: played('A', 'B', 6, 1) },
    { id: 'F', stage: 'final' as const, teamA: null, teamB: null, sourceA: finalSpec.sourceA, sourceB: finalSpec.sourceB, state: null },
  ];
  const table = [{ teamId: 'A' }, { teamId: 'B' }, { teamId: 'C' }] as any;
  assert.deepEqual(resolveTeams(fx, table, { manualSchedule: true }).get('F'), { a: null, b: null });
  assert.deepEqual(resolveTeams(fx, table, { manualSchedule: true, leagueClosed: true }).get('F'), { a: 'A', b: 'B' });
  // Generated schedules don't need closing.
  assert.deepEqual(resolveTeams(fx, table).get('F'), { a: 'A', b: 'B' });
});
