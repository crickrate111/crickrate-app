/**
 * Shot direction (wagon wheel) data.
 *
 * A shot is stored on its ball event as `shot: { x, y }`, in the batter's frame on a unit circle:
 * the batter is at (0, 0), +y is straight down the ground (towards the bowler), +x is the batter's
 * OFF side, and the boundary is at distance 1. Storing it relative to the batter (not the screen)
 * means off-side/leg-side stats are correct for left- and right-handers alike.
 *
 * On screen the field is drawn from the keeper's view (bowler at the top), where a right-hander's
 * off side is on the right and a left-hander's is on the left.
 */
import { applyEvent, replay, type MatchConfigInput, type ScoringEvent, type StoredEvent } from '@crickrate/scoring-engine';

import type { BatHand, Player } from './db';

export type Shot = { x: number; y: number };
export type BallEvent = Extract<ScoringEvent, { type: 'ball' }>;
/** A ball event as the app stores it: the engine ignores the extra `shot` field. */
export type ShotBallEvent = BallEvent & { shot?: Shot };

/** The 8 scoring areas, in batter frame. 0–3 are off side, 4–7 leg side. */
export const ZONES = ['Long off', 'Cover', 'Point', 'Third man', 'Fine leg', 'Square leg', 'Midwicket', 'Long on'] as const;
/** Centre angle of each zone in degrees (0 = straight, +90 = square on the off side). */
export const ZONE_ANGLES = [22.5, 67.5, 112.5, 157.5, -157.5, -112.5, -67.5, -22.5];

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Converts a tap on the field drawing (screen frame, y up, unit circle) to a stored shot. */
export function shotFromScreen(sx: number, sy: number, hand: BatHand): Shot {
  const r = Math.hypot(sx, sy);
  const k = r > 1 ? 1 / r : 1;
  return { x: round((hand === 'left' ? -sx : sx) * k), y: round(sy * k) };
}

/** Screen position (y up, unit circle) of a stored shot for a batter of the given hand. */
export function shotToScreen(shot: Shot, hand: BatHand): { sx: number; sy: number } {
  return { sx: hand === 'left' ? -shot.x : shot.x, sy: shot.y };
}

/** Angle in degrees: 0 straight, +90 square off side, ±180 behind the wicket. */
function angleOf(shot: Shot) {
  return (Math.atan2(shot.x, shot.y) * 180) / Math.PI;
}

export function zoneIndex(shot: Shot): number {
  const a = angleOf(shot);
  if (a >= 0) return Math.min(3, Math.floor(a / 45));
  return 7 - Math.min(3, Math.floor(-a / 45));
}

/** Fielding position name for a shot, e.g. "Deep midwicket". */
export function positionName(shot: Shot): string {
  const a = angleOf(shot);
  const off = a >= 0;
  const abs = Math.abs(a);
  const deep = Math.hypot(shot.x, shot.y) >= 0.55;
  const pick = (inner: string, outer: string) => (deep ? outer : inner);
  if (abs < 10) return Math.hypot(shot.x, shot.y) < 0.3 ? 'Bowler' : 'Straight';
  if (off) {
    if (abs < 35) return pick('Mid off', 'Long off');
    if (abs < 60) return pick('Extra cover', 'Deep extra cover');
    if (abs < 80) return pick('Cover', 'Deep cover');
    if (abs < 110) return pick('Point', 'Deep point');
    if (abs < 140) return pick('Gully', 'Third man');
    return pick('Slip', 'Third man');
  }
  if (abs < 35) return pick('Mid on', 'Long on');
  if (abs < 65) return pick('Midwicket', 'Deep midwicket');
  if (abs < 110) return pick('Square leg', 'Deep square leg');
  if (abs < 150) return pick('Short fine leg', 'Fine leg');
  return pick('Leg slip', 'Fine leg');
}

/** Runs credited to the batter on this ball. */
export function batRuns(e: BallEvent): number {
  if (!e.extra) return e.runs ?? 0;
  if (e.extra === 'noball' && (e.runsType ?? 'bat') === 'bat') return e.runs ?? 0;
  return 0;
}

/** Whether to ask where this ball went: scoring shots off the bat, and catches. */
export function shotPrompt(e: BallEvent): 'shot' | 'catch' | null {
  if (e.wicket?.kind === 'caught') return 'catch';
  if (e.wicket) return null;
  return batRuns(e) > 0 ? 'shot' : null;
}

export type ShotRecord = {
  innings: number;
  batterId: string;
  bowlerId: string;
  runs: number;
  caught: boolean;
  shot: Shot;
};

/** Every ball with a recorded direction, with who faced and bowled it. */
export function collectShots(config: MatchConfigInput, events: StoredEvent[]): ShotRecord[] {
  const out: ShotRecord[] = [];
  let state = replay(config, []);
  for (const e of events) {
    const inn = state.innings.at(-1);
    const shot = e.type === 'ball' ? (e as ShotBallEvent).shot : undefined;
    if (shot && inn?.strikerId && inn.bowlerId && e.type === 'ball') {
      out.push({
        innings: state.innings.length - 1,
        batterId: inn.strikerId,
        bowlerId: inn.bowlerId,
        runs: batRuns(e),
        caught: e.wicket?.kind === 'caught',
        shot,
      });
    }
    try {
      state = applyEvent(state, e);
    } catch {
      break;
    }
  }
  return out;
}

export type ZoneStat = { zone: number; name: string; runs: number; shots: number; share: number };

/** Runs per scoring area, plus off/leg split and boundary counts. */
export function summarise(shots: ShotRecord[]) {
  const zones: ZoneStat[] = ZONES.map((name, zone) => ({ zone, name, runs: 0, shots: 0, share: 0 }));
  let off = 0;
  let leg = 0;
  let fours = 0;
  let sixes = 0;
  for (const s of shots) {
    if (s.caught) continue;
    const z = zones[zoneIndex(s.shot)];
    z.runs += s.runs;
    z.shots += 1;
    if (zoneIndex(s.shot) < 4) off += s.runs;
    else leg += s.runs;
    if (s.runs === 4) fours += 1;
    if (s.runs === 6) sixes += 1;
  }
  const total = off + leg;
  for (const z of zones) z.share = total ? z.runs / total : 0;
  return { zones, total, off, leg, fours, sixes };
}

export function handOf(players: Player[], id: string): BatHand {
  return players.find((p) => p.id === id)?.bats ?? 'right';
}
