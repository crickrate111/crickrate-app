import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groundStats, playerGrounds, playerStats, replayAll, battingAverage } from '../src/features/stats/compute.ts';

const G1 = { id: 'g1', name: 'Shivaji Park', city: 'Mumbai', lat: null, lng: null, lastUsedAt: 0 };
const G2 = { id: 'g2', name: 'Oval Maidan', city: 'Mumbai', lat: null, lng: null, lastUsedAt: 0 };
const players = [
  { id: 'a1', name: 'Asha', teamId: 'A' }, { id: 'a2', name: 'Ravi', teamId: 'A' }, { id: 'a3', name: 'Kiran', teamId: 'A' },
  { id: 'b1', name: 'Bilal', teamId: 'B' }, { id: 'b2', name: 'Dev', teamId: 'B' }, { id: 'b3', name: 'Esha', teamId: 'B' },
];
const config = { teams: [{ id: 'A', name: 'Strikers' }, { id: 'B', name: 'Titans' }], battingFirst: 'A', oversPerInnings: 1, playersPerSide: 3 };
let seq = 0;
const ev = (e) => ({ ...e, id: String(++seq), seq });

// Match 1 at g1: A make 11/1 off 1 over; B chase 12 and fall short.
function match1() {
  return [
    ev({ type: 'start_innings', strikerId: 'a1', nonStrikerId: 'a2', bowlerId: 'b1' }),
    ev({ type: 'ball', runs: 4, shot: { x: 0.7, y: 0.7 } }),
    ev({ type: 'ball', runs: 6, shot: { x: -0.6, y: 0.8 } }),
    ev({ type: 'ball', runs: 0, wicket: { kind: 'caught', fielderId: 'b2' }, shot: { x: 0.1, y: 0.9 } }),
    ev({ type: 'new_batter', batterId: 'a3' }),
    ev({ type: 'ball', runs: 1 }),
    ev({ type: 'ball', runs: 0 }),
    ev({ type: 'ball', runs: 0 }),
    ev({ type: 'start_innings', strikerId: 'b1', nonStrikerId: 'b2', bowlerId: 'a1' }),
    ev({ type: 'ball', runs: 0, wicket: { kind: 'bowled' } }),
    ev({ type: 'new_batter', batterId: 'b3' }),
    ev({ type: 'ball', runs: 2 }), ev({ type: 'ball', runs: 0 }), ev({ type: 'ball', runs: 0 }), ev({ type: 'ball', runs: 0 }), ev({ type: 'ball', runs: 1 }),
  ];
}
// Match 2 at g2: a1 scores 3 not out.
function match2() {
  return [
    ev({ type: 'start_innings', strikerId: 'a1', nonStrikerId: 'a2', bowlerId: 'b2' }),
    ev({ type: 'ball', runs: 3 }), ev({ type: 'ball', runs: 0 }), ev({ type: 'ball', runs: 0 }),
  ];
}
const mk = (id, ground, createdAt, events) => ({
  match: { id, config, players, toss: { winnerTeamId: 'A', decision: 'bat' }, ground, settings: { trackShots: true }, status: 'completed', resultText: null, summary: null, createdAt, updatedAt: createdAt },
  events,
});
const played = replayAll([mk('m1', G1, Date.UTC(2026, 10, 1), match1()), mk('m2', G2, Date.UTC(2025, 5, 1), match2())]);

test('career batting adds up across matches', () => {
  const s = playerStats(played, 'a1');
  assert.equal(s.matches, 2);
  assert.equal(s.batting.innings, 2);
  assert.equal(s.batting.runs, 13);
  assert.equal(s.batting.notOuts, 1);
  assert.equal(battingAverage(s.batting), 13);
  assert.equal(s.batting.highest, 10);
  assert.equal(s.batting.sixes, 1);
  assert.equal(s.bowling.wickets, 1);
  assert.equal(s.shotsHit.length, 3);
});

test('ground and year filters', () => {
  assert.equal(playerStats(played, 'a1', { groundId: 'g1' }).batting.runs, 10);
  assert.equal(playerStats(played, 'a1', { groundId: 'g2' }).batting.runs, 3);
  assert.equal(playerStats(played, 'a1', { year: 2025 }).batting.runs, 3);
  const grounds = playerGrounds(played, 'a1', null).map((g) => g.ground.id).sort();
  assert.deepEqual(grounds, ['g1', 'g2']);
});

test('fielding and bowling', () => {
  assert.equal(playerStats(played, 'b2').fielding.catches, 1);
  const b1 = playerStats(played, 'b1');
  assert.equal(b1.bowling.wickets, 1);
  assert.deepEqual(b1.bowling.best, { wickets: 1, runs: 11 });
  assert.equal(b1.shotsConceded.length, 3);
});

test('ground records', () => {
  const g = groundStats(played, 'g1');
  assert.equal(g.matches, 1);
  assert.equal(g.completed, 1);
  assert.equal(g.batFirstWins, 1);
  assert.equal(g.avgFirstInnings, 11);
  assert.equal(g.highestTotal.runs, 11);
  assert.equal(g.topBatters[0].playerId, 'a1');
  assert.equal(g.topBowlers[0].playerId, 'a1'); // 1/3 beats b1's 1/11
});
