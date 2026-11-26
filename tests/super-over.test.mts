import assert from 'node:assert/strict';
import { test } from 'node:test';

import { replay } from '@crickrate/scoring-engine';

import { needsSuperOver, superOverConfig, superOverWinner, tiedResultText } from '../src/features/scoring/super-over.ts';
import { DEFAULT_RULES, pointsTable, winnerOf } from '../src/features/tournaments/logic.ts';

const balls = (runs: number[]) => runs.map((r) => ({ type: 'ball', runs: r }));

// A 1-over tie: A make 6, B make 6.
const config = { teams: [{ id: 'A', name: 'Ants' }, { id: 'B', name: 'Bees' }], battingFirst: 'A', oversPerInnings: 1, playersPerSide: 11 };
const tied = replay(config as any, [
  { type: 'start_innings', strikerId: 'a1', nonStrikerId: 'a2', bowlerId: 'b1' },
  ...balls([6, 0, 0, 0, 0, 0]),
  { type: 'start_innings', strikerId: 'b1', nonStrikerId: 'b2', bowlerId: 'a1' },
  ...balls([0, 0, 0, 0, 0, 6]),
] as any);

test('the team that batted second bats first in the super over', () => {
  assert.equal(tied.result?.type, 'tie');
  const so = superOverConfig(tied, []);
  assert.equal(so.battingFirst, 'B');
  assert.equal(so.oversPerInnings, 1);
  assert.equal(so.playersPerSide, 3);
  assert.equal(so.lastManStands, false);
  assert.equal(needsSuperOver(tied, []), true);
});

test('super over: all out at 2 wickets, a tie, then a repeat decides it', () => {
  const so1cfg = superOverConfig(tied, []);
  // B bat first: 4 then two wickets = all out for 4 in 3 balls.
  const so1 = replay(so1cfg, [
    { type: 'start_innings', strikerId: 'b1', nonStrikerId: 'b2', bowlerId: 'a1' },
    { type: 'ball', runs: 4 },
    { type: 'ball', runs: 0, wicket: { kind: 'bowled' } },
    { type: 'new_batter', batterId: 'b3' },
    { type: 'ball', runs: 0, wicket: { kind: 'bowled' } },
    { type: 'start_innings', strikerId: 'a1', nonStrikerId: 'a2', bowlerId: 'b1' },
    ...balls([1, 1, 1, 1, 0, 0]),
  ] as any);
  assert.equal(so1.innings[0].closeReason, 'all_out');
  assert.equal(so1.result?.type, 'tie');
  assert.equal(needsSuperOver(tied, [so1]), true);
  assert.equal(superOverWinner([so1]), null);

  // Repeat: the team that batted second in super over 1 (A) bats first.
  const so2cfg = superOverConfig(tied, [so1]);
  assert.equal(so2cfg.battingFirst, 'A');
  const so2 = replay(so2cfg, [
    { type: 'start_innings', strikerId: 'a1', nonStrikerId: 'a2', bowlerId: 'b2' },
    ...balls([6, 1, 0, 0, 0, 0]),
    { type: 'start_innings', strikerId: 'b1', nonStrikerId: 'b2', bowlerId: 'a2' },
    ...balls([1, 1, 1, 0, 0, 0]),
  ] as any);
  assert.equal(superOverWinner([so1, so2]), 'A');
  assert.equal(needsSuperOver(tied, [so1, so2]), false);
  assert.equal(tiedResultText([so1, so2], (id) => (id === 'A' ? 'Ants' : 'Bees')), 'Match tied · Ants won the 2nd Super Over');
});

test('tournaments: super over winner gets the win, NRR uses only the match', () => {
  const decided = Object.assign(structuredClone(tied), { superOverWinner: 'B' });
  assert.equal(winnerOf(decided), 'B');
  const [first, second] = pointsTable(['A', 'B'], [decided], DEFAULT_RULES);
  assert.deepEqual([first.teamId, first.won, first.points, first.tied], ['B', 1, 2, 0]);
  assert.deepEqual([second.teamId, second.lost, second.points], ['A', 1, 0]);
  assert.equal(first.nrr, 0); // 6 runs each in 1 over
  // Undecided tie: points shared.
  const shared = pointsTable(['A', 'B'], [tied], DEFAULT_RULES);
  assert.deepEqual(shared.map((r) => r.points), [1, 1]);
});
