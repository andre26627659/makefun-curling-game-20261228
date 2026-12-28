import { SHEET, clamp } from './config.js';

let nextStoneId = 1;

export function createStone(team, s = SHEET.hack, l = 0) {
  return {
    id: nextStoneId++,
    team,
    s,
    l,
    vs: 0,
    vl: 0,
    turn: 1,
    angle: 0,
    active: true,
    moving: false,
    delivered: false,
    crossedHog: false,
    touchedStone: false,
    trail: [],
    brushTrail: [],
    sweepGlow: 0,
  };
}

export function cloneStones(stones) {
  return stones.map((stone) => ({
    ...stone,
    trail: stone.trail.map((point) => ({ ...point })),
    brushTrail: stone.brushTrail.map((point) => ({ ...point })),
  }));
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vs, stone.vl);
}

export function isInHouse(stone) {
  return Math.hypot(stone.s - SHEET.tee, stone.l) <= SHEET.houseRadius + SHEET.stoneRadius;
}

export function isGuard(stone) {
  return stone.active && stone.s > SHEET.farHog && stone.s < SHEET.tee - SHEET.houseRadius && Math.abs(stone.l) < 5.8;
}

export function launchStone(stone, aimLateral, speed, turn) {
  const travel = SHEET.tee - SHEET.hack;
  const angle = Math.atan2(aimLateral, travel);
  stone.vs = Math.cos(angle) * speed;
  stone.vl = Math.sin(angle) * speed;
  stone.turn = turn;
  stone.moving = true;
  stone.delivered = true;
  stone.crossedHog = false;
  stone.touchedStone = false;
  stone.trail = [{ s: stone.s, l: stone.l }];
  stone.brushTrail = [];
}

function applyIceFriction(stone, dt, sweeping) {
  const speed = stoneSpeed(stone);
  if (speed <= 0) return;
  const baseDecel = sweeping ? 5.0 : 5.45;
  const pebbleDrag = 0.0015 * speed * speed;
  const decel = baseDecel + pebbleDrag;
  const nextSpeed = Math.max(0, speed - decel * dt);
  if (nextSpeed === 0) {
    stone.vs = 0;
    stone.vl = 0;
    stone.moving = false;
    return;
  }
  const scale = nextSpeed / speed;
  stone.vs *= scale;
  stone.vl *= scale;

  // Curl grows as the stone slows: the running band grips and the handle
  // rotation walks the stone sideways late in the shot. Sweeping warms the
  // pebble, so the stone runs straighter and farther.
  const lateGrip = clamp(1.25 - speed / 34, 0.18, 1.05);
  const curl = stone.turn * 0.42 * lateGrip * (sweeping ? 0.34 : 1);
  const heading = Math.atan2(stone.vl, stone.vs);
  stone.vs += -Math.sin(heading) * curl * dt;
  stone.vl += Math.cos(heading) * curl * dt;
  stone.angle += stone.turn * dt * (0.55 + speed * 0.035);
}

function resolveStoneCollision(a, b, events) {
  const ds = b.s - a.s;
  const dl = b.l - a.l;
  const minDistance = SHEET.stoneRadius * 2;
  const distSq = ds * ds + dl * dl;
  if (distSq >= minDistance * minDistance || distSq === 0) return;
  const dist = Math.sqrt(distSq);
  const ns = ds / dist;
  const nl = dl / dist;
  const overlap = minDistance - dist;
  const aMoving = stoneSpeed(a) > 0.01;
  const bMoving = stoneSpeed(b) > 0.01;
  const totalPush = (aMoving ? 0.5 : 0) + (bMoving ? 0.5 : 0) || 1;
  if (aMoving) {
    a.s -= ns * overlap * (0.5 / totalPush);
    a.l -= nl * overlap * (0.5 / totalPush);
  }
  if (bMoving) {
    b.s += ns * overlap * (0.5 / totalPush);
    b.l += nl * overlap * (0.5 / totalPush);
  }

  const relativeNormalSpeed = (b.vs - a.vs) * ns + (b.vl - a.vl) * nl;
  if (relativeNormalSpeed >= 0) return;
  const restitution = 0.93;
  const impulse = -(1 + restitution) * relativeNormalSpeed / 2;
  a.vs -= impulse * ns;
  a.vl -= impulse * nl;
  b.vs += impulse * ns;
  b.vl += impulse * nl;

  // A glancing hit transfers a little handle rotation, which is why a
  // well-struck stone can roll behind cover instead of dying on contact.
  const tangentSpeed = (b.vs - a.vs) * -nl + (b.vl - a.vl) * ns;
  a.turn = clamp(a.turn + tangentSpeed * 0.018, -1.4, 1.4);
  b.turn = clamp(b.turn - tangentSpeed * 0.014, -1.4, 1.4);
  a.moving = stoneSpeed(a) > 0.03;
  b.moving = stoneSpeed(b) > 0.03;
  a.touchedStone = true;
  b.touchedStone = true;
  events.push({ type: 'collision', s: (a.s + b.s) / 2, l: (a.l + b.l) / 2, power: Math.abs(relativeNormalSpeed) });
}

export function stepPhysics(stones, dt, sweep = { active: false, stoneId: null }) {
  const events = [];
  const substeps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / substeps;
  for (let step = 0; step < substeps; step++) {
    for (const stone of stones) {
      if (!stone.active || !stone.moving) continue;
      const sweeping = sweep.active && sweep.stoneId === stone.id;
      applyIceFriction(stone, h, sweeping);
      stone.s += stone.vs * h;
      stone.l += stone.vl * h;
      if (stone.s - SHEET.stoneRadius > SHEET.farHog) stone.crossedHog = true;
      if (Math.abs(stone.l) > SHEET.halfWidth + SHEET.stoneRadius || stone.s > SHEET.boards) {
        stone.active = false;
        stone.moving = false;
        stone.vs = 0;
        stone.vl = 0;
        events.push({ type: 'out', stoneId: stone.id, s: stone.s, l: stone.l });
      }
    }
    for (let i = 0; i < stones.length; i++) {
      if (!stones[i].active) continue;
      for (let j = i + 1; j < stones.length; j++) {
        if (stones[j].active) resolveStoneCollision(stones[i], stones[j], events);
      }
    }
  }
  for (const stone of stones) {
    if (stone.moving && stoneSpeed(stone) < 0.035) {
      stone.vs = 0;
      stone.vl = 0;
      stone.moving = false;
    }
  }
  return events;
}

export function anyStoneMoving(stones) {
  return stones.some((stone) => stone.active && stone.moving);
}

export function predictShot(stones, team, aimLateral, speed, turn, seconds = 14) {
  const sim = cloneStones(stones);
  const shooter = createStone(team);
  shooter.id = -999;
  launchStone(shooter, aimLateral, speed, turn);
  sim.push(shooter);
  const path = [{ s: shooter.s, l: shooter.l }];
  let elapsed = 0;
  while (elapsed < seconds && anyStoneMoving(sim)) {
    stepPhysics(sim, 1 / 120);
    elapsed += 1 / 120;
    if (path.length === 0 || Math.hypot(shooter.s - path[path.length - 1].s, shooter.l - path[path.length - 1].l) > 1.6) {
      path.push({ s: shooter.s, l: shooter.l });
    }
  }
  return { path, stones: sim, shooter };
}

export function stoppingDistance(speed, sweeping = false) {
  let distanceTravelled = 0;
  let v = speed;
  const dt = 1 / 240;
  while (v > 0) {
    distanceTravelled += v * dt;
    v = Math.max(0, v - ((sweeping ? 5.0 : 5.45) + 0.0015 * v * v) * dt);
  }
  return distanceTravelled;
}
