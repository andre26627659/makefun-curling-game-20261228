import { DIFFICULTIES, SHEET, clamp } from './config.js';
import { isGuard, isInHouse, predictShot } from './physics.js';
import { countingStones, scoreEnd, stoneDistanceToButton } from './scoring.js';

function boardValue(stones, team, context) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === team) value += 18 + result.points * 13;
  if (result.team !== null && result.team !== team) value -= 18 + result.points * 13;

  for (const stone of stones) {
    if (!stone.active) continue;
    const distance = stoneDistanceToButton(stone);
    const sign = stone.team === team ? 1 : -1;
    if (isInHouse(stone)) value += sign * clamp(9 - distance * 1.15, 1.5, 9);
    if (isGuard(stone)) value += sign * (context.shotNumber < 6 ? 4.2 : 2.1);
    if (stone.s > SHEET.backLine) value -= sign * 2;
  }

  const ranked = countingStones(stones);
  if (ranked.length > 0) {
    const closest = ranked[0];
    value += (closest.stone.team === team ? 1 : -1) * clamp(7 - closest.distance, 0, 7);
  }
  if (context.hasHammer && context.shotNumber >= 13) value += result.team === team ? 5 : -2;
  if (!context.hasHammer && context.shotNumber >= 13 && result.team === team) value += 4;
  return value;
}

function candidateShots(stones, team, context, difficulty) {
  const candidates = [];
  const ranked = countingStones(stones);
  const opponentBest = ranked.find((entry) => entry.stone.team !== team)?.stone;
  const ownBest = ranked.find((entry) => entry.stone.team === team)?.stone;
  const guards = stones.filter((stone) => stone.active && stone.team !== team && isGuard(stone));

  const add = (label, aim, speed, turn) => candidates.push({ label, aim, speed, turn });
  for (const turn of [-1, 1]) {
    for (const aim of [-4.6, -3.2, -1.8, -0.7, 0, 0.7, 1.8, 3.2, 4.6]) {
      add('Draw to the button', aim, 37.9, turn);
      add('Guard the house', aim * 0.82, 36.1, turn);
    }
    for (const aim of [-2.4, -1.2, 0, 1.2, 2.4]) add('Draw behind cover', aim, 36.9, turn);
  }
  if (opponentBest) {
    for (const turn of [-1, 1]) {
      for (const offset of [-1.1, -0.45, 0, 0.45, 1.1]) {
        add('Takeout', opponentBest.l + offset, 44.2, turn);
        add('Hit and roll', opponentBest.l + offset * 1.7, 41.5, turn);
      }
    }
  }
  if (ownBest && context.shotNumber > 8) {
    for (const turn of [-1, 1]) add('Freeze to shot stone', ownBest.l, 37.5, turn);
  }
  for (const guard of guards) {
    for (const turn of [-1, 1]) add('Peel the guard', guard.l, 43.5, turn);
  }

  // Higher difficulties search a denser grid around the same curling ideas:
  // draws, guards, freezes, peels and takeouts, never random throws.
  const extra = Math.max(0, difficulty.candidates - candidates.length);
  for (let i = 0; i < extra; i++) {
    const turn = i % 2 === 0 ? 1 : -1;
    const aim = -5 + (10 * ((i * 37) % 101)) / 100;
    const speed = 34.5 + ((i * 29) % 100) / 100 * 11.5;
    add(speed > 41 ? 'Takeout' : speed < 36.6 ? 'Guard the house' : 'Draw to the button', aim, speed, turn);
  }
  return candidates;
}

export function chooseAiShot(stones, team, context, difficultyName, random = Math.random) {
  const difficulty = DIFFICULTIES[difficultyName] ?? DIFFICULTIES.club;
  let best = null;
  for (const candidate of candidateShots(stones, team, context, difficulty)) {
    const predicted = predictShot(stones, team, candidate.aim, candidate.speed, candidate.turn, 12);
    let value = boardValue(predicted.stones, team, context);
    if (!predicted.shooter.active) value -= candidate.speed > 39 ? 1.2 : 7;
    if (predicted.shooter.s < SHEET.farHog) value -= 12;
    if (!best || value > best.value) best = { ...candidate, value };
  }
  const aimNoise = (random() * 2 - 1) * difficulty.aimError;
  const weightNoise = (random() * 2 - 1) * difficulty.weightError;
  return {
    label: best.label,
    aim: clamp(best.aim + aimNoise, -7.5, 7.5),
    speed: clamp(best.speed + weightNoise, 27, 47),
    turn: best.turn,
    value: best.value,
  };
}

export function describeAiIntent(shot, teamName) {
  return `${teamName} calls ${shot.label.toLowerCase()} — ${shot.turn > 0 ? 'in-turn' : 'out-turn'}.`;
}
