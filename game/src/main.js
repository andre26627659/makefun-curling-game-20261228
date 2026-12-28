import { DIFFICULTIES, SHEET, SHOT_CALLS, TEAMS, clamp } from './config.js';
import { anyStoneMoving, cloneStones, createStone, isGuard, launchStone, predictShot, stepPhysics, stoneSpeed } from './physics.js';
import { matchWinner, nextHammer, scoreEnd, shotQuality } from './scoring.js';
import { chooseAiShot, describeAiIntent } from './ai.js';
import { SoundBank } from './audio.js';
import { attachInput, pointInRect } from './input.js';
import { UI, cameraForMode, drawGame, easeCamera, menuButtons, screenToWorld } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();
const params = new URLSearchParams(window.location.search);

const state = {
  mode: 'menu',
  opponent: 'ai',
  difficulty: 'club',
  totalEnds: 8,
  end: 1,
  scores: [0, 0],
  endScores: [],
  hammer: 0,
  currentTeam: 1,
  shotNumber: 0,
  thrown: [0, 0],
  stones: [],
  activeStoneId: null,
  aimL: -2,
  turn: 1,
  shotCall: 'draw',
  charge: 0.46,
  chargeDirection: 1,
  predictedPath: [],
  predictionKey: '',
  message: 'Welcome to the Aurora Sheet',
  submessage: 'Choose a match and take the hammer.',
  camera: { s: 104, l: 0, scale: 12.4 },
  tactical: false,
  sweep: { active: false, power: 0, stoneId: null },
  particles: [],
  hoverId: null,
  helpOpen: false,
  soundOn: true,
  flash: 0,
  aiTimer: 0,
  aiShot: null,
  beforeShot: [],
  guardSnapshot: [],
  lastEndResult: null,
  demoSweep: false,
  demoFreeze: false,
  trailTimer: 0,
};

function addStone(team, s, l, angle = 0) {
  const stone = createStone(team, s, l);
  stone.delivered = true;
  stone.crossedHog = true;
  stone.angle = angle;
  state.stones.push(stone);
  return stone;
}

function setupMenuScene() {
  state.stones = [];
  addStone(0, 126.4, -0.8, .4);
  addStone(1, 124.2, 1.7, 2.1);
  addStone(0, 121.8, -2.7, 1.2);
  addStone(1, 128.8, 2.8, -.6);
  addStone(0, 116.5, -1.1, .9);
  addStone(1, 118.9, 2.2, 2.8);
  const incoming = addStone(0, 109, -2.4, .2);
  incoming.moving = true;
  incoming.vs = 12;
  incoming.vl = 1.2;
  incoming.brushTrail = Array.from({ length: 18 }, (_, i) => ({
    s: 91 + i * 1.05,
    l: -3.4 + i * .06 + Math.sin(i * .8) * .28,
  }));
  state.activeStoneId = incoming.id;
  state.demoSweep = true;
  state.sweep = { active: true, power: .82, stoneId: incoming.id };
  state.scores = [4, 3];
  state.endScores = [[2, 0], [0, 1], [1, 0], [0, 2], [1, 0]];
  state.end = 6;
  state.hammer = 0;
  state.currentTeam = 0;
  state.thrown = [5, 6];
  state.shotNumber = 10;
}

function isHumanTurn() {
  return state.opponent === 'human' || state.currentTeam === 0;
}

function speedFromCharge(charge) {
  return 27 + 20 * Math.pow(clamp(charge, 0, 1), 1.08);
}

function chargeFromSpeed(speed) {
  return Math.pow(clamp((speed - 27) / 20, 0, 1), 1 / 1.08);
}

function applyShotCall(callId) {
  const call = SHOT_CALLS.find((item) => item.id === callId) ?? SHOT_CALLS[1];
  state.shotCall = call.id;
  let targetL = call.targetL;
  const ranked = scoreEnd(state.stones).ranked;
  const opponentBest = ranked.find((entry) => entry.stone.team !== state.currentTeam)?.stone;
  if ((call.id === 'takeout' || call.id === 'freeze') && opponentBest) targetL = opponentBest.l;
  if (call.id === 'guard') {
    const ownInHouse = ranked.find((entry) => entry.stone.team === state.currentTeam)?.stone;
    targetL = ownInHouse ? clamp(ownInHouse.l, -3.4, 3.4) : (state.turn > 0 ? -1.4 : 1.4);
  }
  state.aimL = clamp(targetL - state.turn * (call.id === 'takeout' ? .55 : 2.05), -7.4, 7.4);
  state.charge = chargeFromSpeed(call.speed);
  state.message = `${TEAMS[state.currentTeam].name} calls ${call.label}`;
  state.submessage = call.id === 'guard' ? 'Hide the house behind a guard.'
    : call.id === 'freeze' ? 'Touch shot stone and stay glued to it.'
      : call.id === 'takeout' ? 'Hit it hard, roll to cover if you can.'
        : 'Draw to the button and let the curl work.';
  state.predictionKey = '';
}

function prepareShot() {
  const shooter = createStone(state.currentTeam);
  shooter.angle = state.turn > 0 ? .35 : -2.8;
  state.stones.push(shooter);
  state.activeStoneId = shooter.id;
  state.sweep = { active: false, power: 0, stoneId: shooter.id };
  state.beforeShot = cloneStones(state.stones.filter((stone) => stone.id !== shooter.id));
  state.guardSnapshot = cloneStones(state.stones);
  state.tactical = false;
  if (isHumanTurn()) {
    state.mode = 'aim';
    applyShotCall(state.shotNumber < 2 ? 'guard' : 'draw');
  } else {
    state.mode = 'aiAim';
    state.aiTimer = 1.15;
    state.aiShot = null;
    state.message = `${TEAMS[state.currentTeam].name} is reading the ice…`;
    state.submessage = `${DIFFICULTIES[state.difficulty].label} skip studies guards, angles and hammer.`;
  }
}

function startEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.shotNumber = 0;
  state.currentTeam = state.hammer === 0 ? 1 : 0;
  state.lastEndResult = null;
  state.demoSweep = false;
  state.demoFreeze = false;
  prepareShot();
  state.message = `End ${state.end} — ${TEAMS[state.currentTeam].name} throws first`;
  state.submessage = `${TEAMS[state.hammer].name} has hammer and throws last.`;
}

function startMatch() {
  state.scores = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = 0;
  state.helpOpen = false;
  sound.ensureStarted();
  sound.startMusic();
  startEnd();
}

function launchCurrentShot(aimL, speed, turn, label) {
  const shooter = state.stones.find((stone) => stone.id === state.activeStoneId);
  if (!shooter) return;
  state.beforeShot = cloneStones(state.stones.filter((stone) => stone.id !== shooter.id));
  state.guardSnapshot = cloneStones(state.stones);
  launchStone(shooter, aimL, speed, turn);
  state.thrown[state.currentTeam]++;
  state.mode = 'sliding';
  state.sweep = { active: false, power: 0, stoneId: shooter.id };
  state.message = label;
  state.submessage = isHumanTurn()
    ? 'Sweep to carry it farther and straighten the curl.'
    : 'The sweepers are on it — watch the line bend.';
  sound.release();
}

function beginCharge() {
  if (state.mode !== 'aim' || !isHumanTurn()) return;
  state.mode = 'charging';
  state.chargeDirection = 1;
  sound.ensureStarted();
}

function releaseCharge() {
  if (state.mode !== 'charging') return;
  const speed = speedFromCharge(state.charge);
  const call = SHOT_CALLS.find((item) => item.id === state.shotCall);
  launchCurrentShot(state.aimL, speed, state.turn, `${TEAMS[state.currentTeam].name} throws ${call.label.toLowerCase()} weight`);
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.lastEndResult = result;
  const endScore = [0, 0];
  if (result.team !== null) {
    state.scores[result.team] += result.points;
    endScore[result.team] = result.points;
  }
  state.endScores[state.end - 1] = endScore;
  state.hammer = nextHammer(state.hammer, result);
  state.activeStoneId = null;
  state.sweep.active = false;
  sound.stopSlide();
  if (result.points > 0) sound.score(result.points);
  const winner = matchWinner(state.scores, state.end, state.totalEnds);
  if (winner === 0 || winner === 1) {
    state.mode = 'matchEnd';
    state.message = `${TEAMS[winner].name} wins the match`;
    state.submessage = 'Final score on the board. Press ENTER to play again.';
  } else {
    state.mode = 'endScore';
    state.message = result.team === null ? 'Blank end' : `${TEAMS[result.team].name} scores ${result.points}`;
    state.submessage = winner === 'extra' ? 'Tied — one extra end decides it.' : 'Measure complete. Click for the next end.';
  }
}

function finishShot() {
  const shooter = state.stones.find((stone) => stone.id === state.activeStoneId);
  let note = '';
  if (shooter?.active && !shooter.crossedHog) {
    shooter.active = false;
    note = 'Hog-line violation — stone removed.';
  }

  // Free guard zone: during the first five stones an opponent guard may be
  // moved inside the zone, but removing it restores the position and the
  // delivered stone is taken out.
  if (state.shotNumber < 5 && shooter) {
    const protectedGuards = state.guardSnapshot.filter((stone) =>
      stone.team !== state.currentTeam && isGuard(stone));
    const removed = protectedGuards.some((guard) => {
      const now = state.stones.find((stone) => stone.id === guard.id);
      return !now || !now.active || !isGuard(now);
    });
    if (removed) {
      state.stones = cloneStones(state.guardSnapshot).filter((stone) => stone.id !== shooter.id);
      note = 'Free guard zone — guard restored, shooter removed.';
    }
  }

  state.shotNumber++;
  state.sweep.active = false;
  sound.stopSlide();
  if (state.shotNumber >= 16) {
    finishEnd();
    return;
  }
  const quality = shotQuality(state.stones, state.currentTeam, state.beforeShot);
  state.currentTeam = state.currentTeam === 0 ? 1 : 0;
  prepareShot();
  if (note) {
    state.message = note;
    state.submessage = quality;
  }
}

function updatePrediction() {
  if (!['aim', 'charging', 'aiAim'].includes(state.mode)) return;
  const speed = state.mode === 'aiAim' && state.aiShot ? state.aiShot.speed : speedFromCharge(state.charge);
  const aim = state.mode === 'aiAim' && state.aiShot ? state.aiShot.aim : state.aimL;
  const turn = state.mode === 'aiAim' && state.aiShot ? state.aiShot.turn : state.turn;
  const key = `${aim.toFixed(2)}|${speed.toFixed(2)}|${turn}|${state.stones.length}|${state.shotNumber}`;
  if (key === state.predictionKey) return;
  state.predictionKey = key;
  const predicted = predictShot(
    state.stones.filter((stone) => stone.id !== state.activeStoneId),
    state.currentTeam, aim, speed, turn, 11,
  );
  state.predictedPath = predicted.path;
}

function spawnParticles(s, l, count, color, spread = 3) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      s, l,
      vs: (Math.random() - .5) * spread,
      vl: (Math.random() - .5) * spread,
      life: .45 + Math.random() * .55,
      size: 1.4 + Math.random() * 2.6,
      color,
    });
  }
}

function update(dt) {
  state.flash = Math.max(0, state.flash - dt * 1.8);
  state.particles = state.particles.filter((particle) => {
    particle.life -= dt;
    particle.s += particle.vs * dt;
    particle.l += particle.vl * dt;
    return particle.life > 0;
  });
  if (state.helpOpen || state.demoFreeze) return;

  if (state.mode === 'charging') {
    state.charge += state.chargeDirection * dt * .62;
    if (state.charge >= 1) { state.charge = 1; state.chargeDirection = -1; }
    if (state.charge <= 0) { state.charge = 0; state.chargeDirection = 1; }
  }

  if (state.mode === 'aiAim') {
    state.aiTimer -= dt;
    if (!state.aiShot && state.aiTimer < .82) {
      state.aiShot = chooseAiShot(state.stones.filter((stone) => stone.id !== state.activeStoneId),
        state.currentTeam,
        { shotNumber: state.shotNumber, hasHammer: state.hammer === state.currentTeam },
        state.difficulty);
      state.aimL = state.aiShot.aim;
      state.turn = state.aiShot.turn;
      state.charge = chargeFromSpeed(state.aiShot.speed);
      state.message = describeAiIntent(state.aiShot, TEAMS[state.currentTeam].name);
      state.submessage = 'Weight called. Sweepers ready.';
      state.predictionKey = '';
    }
    if (state.aiTimer <= 0 && state.aiShot) {
      launchCurrentShot(state.aiShot.aim, state.aiShot.speed, state.aiShot.turn,
        `${TEAMS[state.currentTeam].name}: ${state.aiShot.label}`);
    }
  }

  if (state.mode === 'sliding') {
    const shooter = state.stones.find((stone) => stone.id === state.activeStoneId);
    state.sweep.power = clamp(state.sweep.power - dt * 1.15, 0, 1);
    state.sweep.active = state.sweep.power > .24 && shooter?.active && shooter.s < SHEET.backLine;
    const events = stepPhysics(state.stones, dt, state.sweep);
    for (const event of events) {
      if (event.type === 'collision') {
        sound.collision(event.power);
        spawnParticles(event.s, event.l, Math.min(18, 5 + event.power), '#ffffff', 4.5);
        state.flash = Math.min(.16, event.power * .012);
      }
    }
    state.trailTimer -= dt;
    if (shooter && state.trailTimer <= 0) {
      state.trailTimer = .055;
      shooter.trail.push({ s: shooter.s, l: shooter.l });
      if (shooter.trail.length > 90) shooter.trail.shift();
      if (state.sweep.active) {
        shooter.brushTrail.push({
          s: shooter.s + 1.7,
          l: shooter.l + Math.sin(performance.now() * .03) * .55,
        });
        if (shooter.brushTrail.length > 110) shooter.brushTrail.shift();
        spawnParticles(shooter.s + 1.4, shooter.l, 2, 'rgba(255,255,255,.9)', 2);
      }
    }
    sound.setSlide(shooter ? stoneSpeed(shooter) : 0, state.sweep.active);
    if (!anyStoneMoving(state.stones)) finishShot();
  }

  updatePrediction();
  const active = state.stones.find((stone) => stone.id === state.activeStoneId);
  const target = state.tactical ? { s: 76, l: 0, scale: 8.15 } : cameraForMode(state.mode, active);
  easeCamera(state.camera, target, dt);
}

function allButtons() {
  if (state.mode === 'menu') return [...menuButtons(state), UI.soundButton, UI.helpButton, UI.menuButton];
  return [...UI.shotButtons, UI.turnButton, UI.throwButton, UI.soundButton, UI.helpButton, UI.menuButton];
}

function handleButton(id) {
  sound.ensureStarted();
  sound.click();
  if (id === 'sound') {
    state.soundOn = sound.toggle();
    if (state.soundOn) sound.startMusic();
    return true;
  }
  if (id === 'help') { state.helpOpen = !state.helpOpen; return true; }
  if (id === 'menu') {
    state.mode = 'menu';
    state.helpOpen = false;
    setupMenuScene();
    state.message = 'Welcome to the Aurora Sheet';
    state.submessage = 'Choose a match and take the hammer.';
    return true;
  }
  if (state.mode === 'menu') {
    if (id.startsWith('opponent:')) state.opponent = id.split(':')[1];
    else if (id.startsWith('difficulty:')) state.difficulty = id.split(':')[1];
    else if (id.startsWith('ends:')) state.totalEnds = Number(id.split(':')[1]);
    else if (id === 'start') startMatch();
    return true;
  }
  if (id.startsWith('shot:') && state.mode === 'aim' && isHumanTurn()) {
    applyShotCall(id.split(':')[1]);
    return true;
  }
  if (id === 'turn' && state.mode === 'aim' && isHumanTurn()) {
    state.turn *= -1;
    applyShotCall(state.shotCall);
    return true;
  }
  if (id === 'throw') return true;
  return false;
}

attachInput(canvas, {
  pointerMove(point, velocity) {
    const button = allButtons().find((item) => pointInRect(point, item));
    state.hoverId = button?.id ?? null;
    if (state.mode === 'aim' && isHumanTurn() && point.y > 150 && point.y < 632) {
      const world = screenToWorld(state, point);
      state.aimL = clamp(world.l, -7.4, 7.4);
      state.predictionKey = '';
    }
    if (state.mode === 'sliding' && isHumanTurn()) {
      state.sweep.power = clamp(Math.max(state.sweep.power, velocity / 1450), 0, 1);
    }
  },
  pointerDown(point) {
    sound.ensureStarted();
    if (state.helpOpen) { state.helpOpen = false; return; }
    const button = allButtons().find((item) => pointInRect(point, item));
    if (button?.id === 'throw') { beginCharge(); return; }
    if (button && handleButton(button.id)) return;
    if (state.mode === 'endScore') {
      state.end++;
      startEnd();
      return;
    }
    if (state.mode === 'matchEnd') { startMatch(); return; }
    if (state.mode === 'aim' && point.y > 150 && point.y < 632) beginCharge();
    if (state.mode === 'sliding' && isHumanTurn()) state.sweep.power = Math.max(state.sweep.power, .72);
  },
  pointerUp() {
    releaseCharge();
  },
  keyDown(event) {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(key)) event.preventDefault();
    sound.ensureStarted();
    if (key === 'h') { state.helpOpen = !state.helpOpen; return; }
    if (key === 'm') { handleButton('sound'); return; }
    if (key === 'escape') { handleButton('menu'); return; }
    if (key === 'tab') { state.tactical = !state.tactical; return; }
    if (key === 'enter') {
      if (state.mode === 'menu' || state.mode === 'matchEnd') startMatch();
      else if (state.mode === 'endScore') { state.end++; startEnd(); }
      return;
    }
    if (state.mode === 'sliding' && (key === 'shift' || key === 's')) {
      state.sweep.power = Math.max(state.sweep.power, .9);
      return;
    }
    if (state.mode !== 'aim' || !isHumanTurn()) return;
    if (key === ' ') beginCharge();
    if (key === 'q' || key === 'a') { state.turn = -1; applyShotCall(state.shotCall); }
    if (key === 'e' || key === 'd') { state.turn = 1; applyShotCall(state.shotCall); }
    if (key === 'arrowleft') { state.aimL = clamp(state.aimL - .25, -7.4, 7.4); state.predictionKey = ''; }
    if (key === 'arrowright') { state.aimL = clamp(state.aimL + .25, -7.4, 7.4); state.predictionKey = ''; }
    const call = SHOT_CALLS.find((item) => item.key === key);
    if (call) applyShotCall(call.id);
  },
  keyUp(event) {
    if (event.key === ' ') releaseCharge();
  },
});

function setupScreenshotScene(kind) {
  setupMenuScene();
  state.demoFreeze = true;
  state.helpOpen = false;
  if (kind === 'aim') {
    state.mode = 'aim';
    state.demoSweep = false;
    state.stones = state.stones.filter((stone) => stone.id !== state.activeStoneId);
    const shooter = createStone(0);
    state.stones.push(shooter);
    state.activeStoneId = shooter.id;
    state.currentTeam = 0;
    state.turn = 1;
    state.aimL = -2.1;
    state.charge = chargeFromSpeed(38.0);
    state.shotCall = 'draw';
    state.camera = { s: 72, l: 0, scale: 9.8 };
    state.message = 'AURORA calls DRAW — hammer in hand';
    state.submessage = 'Mouse aims the broom · hold to set weight · Q/E turn';
    state.sweep = { active: false, power: 0, stoneId: shooter.id };
    state.predictionKey = '';
    updatePrediction();
  } else if (kind === 'measure') {
    state.mode = 'endScore';
    state.demoSweep = false;
    state.stones = state.stones.filter((stone) => stone.id !== state.activeStoneId);
    state.activeStoneId = null;
    state.lastEndResult = scoreEnd(state.stones);
    state.scores = [5, 3];
    state.endScores[5] = [1, 0];
    state.hammer = 1;
    state.camera = { s: 116, l: 0, scale: 16.2 };
    state.message = 'AURORA scores 1 — measure complete';
    state.submessage = 'Score 5–3 · EMBER takes hammer into end 7';
    state.sweep = { active: false, power: 0, stoneId: null };
  } else {
    state.mode = 'sliding';
    state.camera = kind === 'sweep' ? { s: 117, l: -0.4, scale: 18.4 } : { s: 108, l: 0, scale: 14.1 };
    state.message = kind === 'sweep' ? 'SWEEP! Carry it past the guard' : 'End 6 — draw against two, hammer to come';
    state.submessage = 'Brush trail straightens the curl · AURORA 4–3 EMBER';
    state.sweep = { active: true, power: .92, stoneId: state.activeStoneId };
  }
}

setupMenuScene();
const shot = params.get('shot');
if (shot) setupScreenshotScene(shot);

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(.033, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  update(dt);
  drawGame(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
