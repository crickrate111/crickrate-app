import assert from 'node:assert/strict';
import * as S from '../src/features/scoring/shots.ts';

// Right-hander: tap right of centre (keeper view) = off side; left-hander mirrored.
const rOff = S.shotFromScreen(0.8, 0.1, 'right');
assert.ok(rOff.x > 0); assert.equal(S.zoneIndex(rOff) < 4, true);
const lOff = S.shotFromScreen(-0.8, 0.1, 'left');
assert.deepEqual(lOff, rOff);
assert.deepEqual(S.shotToScreen(lOff, 'left'), { sx: -0.8, sy: 0.1 });
// Clamped to boundary
const far = S.shotFromScreen(3, 4, 'right'); assert.ok(Math.abs(Math.hypot(far.x, far.y) - 1) < 0.01);
// Names
const cases = [[0.05,0.9,'Straight'],[0.3,0.8,'Long off'],[0.15,0.4,'Mid off'],[0.9,0.1,'Deep point'],[-0.9,0.1,'Deep square leg'],[-0.6,0.6,'Deep midwicket'],[0.4,-0.8,'Third man'],[-0.3,-0.9,'Fine leg'],[0.85,0.45,'Deep cover'],[-0.2,0.3,'Mid on']];
for (const [x,y,name] of cases) assert.equal(S.positionName({x,y}), name, `${x},${y}`);
assert.deepEqual([[0.3,0.8],[0.9,0.5],[0.9,-0.2],[0.3,-0.9],[-0.3,-0.9],[-0.9,-0.2],[-0.9,0.5],[-0.3,0.8]].map(([x,y])=>S.zoneIndex({x,y})), [0,1,2,3,4,5,6,7]);
// batRuns / prompts
assert.equal(S.batRuns({type:'ball',runs:4,extra:'noball'}), 4);
assert.equal(S.batRuns({type:'ball',runs:2,extra:'noball',runsType:'bye'}), 0);
assert.equal(S.shotPrompt({type:'ball',runs:0}), null);
assert.equal(S.shotPrompt({type:'ball',runs:1,extra:'wide'}), null);
assert.equal(S.shotPrompt({type:'ball',runs:0,wicket:{kind:'caught'}}), 'catch');
assert.equal(S.shotPrompt({type:'ball',runs:3}), 'shot');

// collectShots against the engine
const config = { teams:[{id:'A',name:'A'},{id:'B',name:'B'}], battingFirst:'A', oversPerInnings:2, playersPerSide:3 };
let seq=0; const ev = (e)=>({...e,id:String(++seq),seq});
const events = [
  ev({type:'start_innings',strikerId:'a1',nonStrikerId:'a2',bowlerId:'b1'}),
  ev({type:'ball',runs:4,shot:{x:0.7,y:0.7}}),
  ev({type:'ball',runs:1,shot:{x:-0.3,y:0.5}}),       // a1 -> strike to a2
  ev({type:'ball',runs:6,shot:{x:-0.6,y:0.8}}),       // a2 faces
  ev({type:'ball',runs:0}),
  ev({type:'ball',runs:0,wicket:{kind:'caught',fielderId:'b2'},shot:{x:0.2,y:0.95}}), // a2 caught
];
const shots = S.collectShots(config, events);
assert.equal(shots.length, 4);
assert.deepEqual(shots.map(s=>[s.batterId,s.bowlerId,s.runs,s.caught]), [['a1','b1',4,false],['a1','b1',1,false],['a2','b1',6,false],['a2','b1',0,true]]);
const sum = S.summarise(shots);
assert.equal(sum.total, 11); assert.equal(sum.off, 4); assert.equal(sum.leg, 7); assert.equal(sum.fours,1); assert.equal(sum.sixes,1);

