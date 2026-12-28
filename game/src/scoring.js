import { SHEET } from './config.js';
import { isInHouse } from './physics.js';

export function stoneDistanceToButton(stone) {
  return Math.hypot(stone.s - SHEET.tee, stone.l);
}

export function countingStones(stones) {
  return stones
    .filter((stone) => stone.active && isInHouse(stone))
    .map((stone) => ({ stone, distance: stoneDistanceToButton(stone) }))
    .sort((a, b) => a.distance - b.distance);
}

export function scoreEnd(stones) {
  const ranked = countingStones(stones);
  if (ranked.length === 0) {
    return { team: null, points: 0, ranked, summary: 'Blank end — no stone in the house.' };
  }
  const winner = ranked[0].stone.team;
  let points = 0;
  for (const entry of ranked) {
    if (entry.stone.team !== winner) break;
    points++;
  }
  return {
    team: winner,
    points,
    ranked,
    summary: `${points} point${points === 1 ? '' : 's'} scored.`,
  };
}

export function nextHammer(currentHammer, endResult) {
  if (endResult.team === null) return currentHammer;
  return endResult.team === 0 ? 1 : 0;
}

export function matchWinner(scores, end, totalEnds) {
  if (end < totalEnds) return null;
  if (scores[0] === scores[1]) return 'extra';
  return scores[0] > scores[1] ? 0 : 1;
}

export function shotQuality(stones, team, before) {
  const now = scoreEnd(stones);
  const was = scoreEnd(before);
  const nowValue = now.team === team ? now.points : now.team === null ? 0 : -now.points;
  const wasValue = was.team === team ? was.points : was.team === null ? 0 : -was.points;
  const delta = nowValue - wasValue;
  if (delta >= 2) return 'Brilliant — the end swings your way.';
  if (delta === 1) return 'That shot counts.';
  if (delta === 0) return 'Stone in play. The end is still alive.';
  return 'The house still belongs to your opponent.';
}
