import { DIFFICULTIES, SHEET, SHOT_CALLS, TEAMS, VIEW, clamp, lerp } from './config.js';
import { countingStones, stoneDistanceToButton } from './scoring.js';

export const UI = Object.freeze({
  shotButtons: SHOT_CALLS.map((shot, index) => ({ id: `shot:${shot.id}`, x: 338 + index * 126, y: 650, w: 112, h: 42, label: `${shot.key} ${shot.label}` })),
  turnButton: { id: 'turn', x: 852, y: 650, w: 150, h: 42, label: 'TURN' },
  throwButton: { id: 'throw', x: 1016, y: 650, w: 220, h: 42, label: 'HOLD TO THROW' },
  soundButton: { id: 'sound', x: 1058, y: 18, w: 58, h: 38, label: 'SOUND' },
  helpButton: { id: 'help', x: 1126, y: 18, w: 58, h: 38, label: 'HELP' },
  menuButton: { id: 'menu', x: 1194, y: 18, w: 68, h: 38, label: 'MENU' },
});

export function menuButtons(state) {
  const buttons = [];
  buttons.push({ id: 'opponent:ai', x: 176, y: 292, w: 190, h: 48, label: 'VS EMBER AI', selected: state.opponent === 'ai' });
  buttons.push({ id: 'opponent:human', x: 382, y: 292, w: 190, h: 48, label: '2P HOTSEAT', selected: state.opponent === 'human' });
  Object.keys(DIFFICULTIES).forEach((key, index) => {
    buttons.push({ id: `difficulty:${key}`, x: 176 + index * 134, y: 382, w: 120, h: 44, label: DIFFICULTIES[key].label.toUpperCase(), selected: state.difficulty === key });
  });
  [4, 8].forEach((ends, index) => {
    buttons.push({ id: `ends:${ends}`, x: 176 + index * 134, y: 468, w: 120, h: 44, label: `${ends} ENDS`, selected: state.totalEnds === ends });
  });
  buttons.push({ id: 'start', x: 176, y: 548, w: 396, h: 62, label: '▶  START MATCH', primary: true });
  return buttons;
}

export function worldToScreen(state, s, l) {
  return {
    x: VIEW.width / 2 + (s - state.camera.s) * state.camera.scale,
    y: 392 + (l - state.camera.l) * state.camera.scale,
  };
}

export function screenToWorld(state, point) {
  return {
    s: state.camera.s + (point.x - VIEW.width / 2) / state.camera.scale,
    l: state.camera.l + (point.y - 392) / state.camera.scale,
  };
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(6, 24, 43, .88)', stroke = 'rgba(186, 230, 253, .28)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.38)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundedRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, value, x, y, size = 16, color = '#e0f2fe', align = 'left', weight = 700, maxWidth = undefined) {
  ctx.save();
  ctx.font = `${weight} ${size}px Inter, ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, maxWidth);
  ctx.restore();
}

function seeded(index) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function drawArena(ctx, state, time) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, '#07182c');
  gradient.addColorStop(0.48, '#0d2a44');
  gradient.addColorStop(1, '#061322');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Aurora ribbons over the arena roof.
  for (let band = 0; band < 3; band++) {
    ctx.save();
    ctx.globalAlpha = 0.16 - band * 0.035;
    ctx.strokeStyle = band === 1 ? '#fb7185' : '#2dd4bf';
    ctx.lineWidth = 34 - band * 7;
    ctx.beginPath();
    for (let x = -40; x <= VIEW.width + 40; x += 32) {
      const y = 72 + band * 34 + Math.sin(x * 0.008 + time * 0.00035 + band) * 24;
      if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Crowd banks above and below the sheet.
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 92; i++) {
      const x = 18 + i * 13.7 + seeded(i * 7 + row) * 5;
      const bob = Math.sin(time * 0.004 + i * 0.7 + row) * 1.3;
      ctx.fillStyle = ['#164e63', '#155e75', '#334155', '#7f1d3a', '#134e4a'][Math.floor(seeded(i + row * 91) * 5)];
      ctx.beginPath();
      ctx.arc(x, 132 + row * 13 + bob, 4.2, 0, Math.PI * 2);
      ctx.arc(x, 606 - row * 12 + bob, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  text(ctx, 'AURORA SHEET', 34, 38, 30, '#f0fdff', 'left', 900);
  text(ctx, 'CHAMPIONSHIP CURLING', 36, 68, 13, '#7dd3fc', 'left', 800);
}

function drawSheet(ctx, state) {
  const leftTop = worldToScreen(state, 0, -SHEET.halfWidth);
  const rightBottom = worldToScreen(state, SHEET.length, SHEET.halfWidth);
  const x = leftTop.x;
  const y = leftTop.y;
  const w = rightBottom.x - leftTop.x;
  const h = rightBottom.y - leftTop.y;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.5)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  roundedRect(ctx, x - 12, y - 12, w + 24, h + 24, 22);
  ctx.fillStyle = '#12344f';
  ctx.fill();
  ctx.restore();

  const ice = ctx.createLinearGradient(x, y, x, y + h);
  ice.addColorStop(0, '#e8f7ff');
  ice.addColorStop(0.5, '#cdeffb');
  ice.addColorStop(1, '#eefaff');
  roundedRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = ice;
  ctx.fill();

  ctx.save();
  roundedRect(ctx, x, y, w, h, 14);
  ctx.clip();
  // Pebbled ice and skate scratches, fixed in world space.
  for (let i = 0; i < 520; i++) {
    const s = seeded(i * 3) * SHEET.length;
    const l = -SHEET.halfWidth + seeded(i * 3 + 1) * SHEET.halfWidth * 2;
    const p = worldToScreen(state, s, l);
    if (p.x < -5 || p.x > VIEW.width + 5) continue;
    ctx.fillStyle = i % 3 ? 'rgba(255,255,255,.55)' : 'rgba(125,211,252,.28)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 0.8 + seeded(i) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(71, 139, 180, .13)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 54; i++) {
    const s = seeded(i * 11) * 145;
    const l = -7.4 + seeded(i * 11 + 2) * 14.8;
    const a = worldToScreen(state, s, l);
    const b = worldToScreen(state, s + 4 + seeded(i) * 9, l + (seeded(i + 4) - .5) * 1.4);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  const line = (s, color, width = 2, dash = []) => {
    const a = worldToScreen(state, s, -SHEET.halfWidth);
    const b = worldToScreen(state, s, SHEET.halfWidth);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.restore();
  };
  const centerA = worldToScreen(state, 0, 0);
  const centerB = worldToScreen(state, SHEET.length, 0);
  ctx.strokeStyle = 'rgba(37, 99, 235, .34)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(centerA.x, centerA.y); ctx.lineTo(centerB.x, centerB.y); ctx.stroke();
  line(SHEET.nearHog, 'rgba(220,38,38,.72)', 4);
  line(SHEET.farHog, 'rgba(220,38,38,.88)', 5);
  line(SHEET.tee, 'rgba(37,99,235,.55)', 2);
  line(SHEET.backLine, 'rgba(15,23,42,.55)', 3);

  // House rings: blue twelve-foot, white eight-foot, red four-foot, button.
  const house = worldToScreen(state, SHEET.tee, 0);
  const rings = [
    [SHEET.houseRadius, '#2563eb'],
    [SHEET.houseRadius * 0.67, '#f8fafc'],
    [SHEET.houseRadius * 0.34, '#dc2626'],
    [SHEET.houseRadius * 0.12, '#f8fafc'],
  ];
  for (const [radius, color] of rings) {
    ctx.beginPath();
    ctx.arc(house.x, house.y, radius * state.camera.scale, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.globalAlpha = color === '#f8fafc' ? 0.96 : 0.88;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(15,23,42,.18)';
    ctx.stroke();
  }
  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.arc(house.x, house.y, 3.2, 0, Math.PI * 2); ctx.fill();

  // Hack and free-guard-zone tint.
  const hack = worldToScreen(state, SHEET.hack, 0);
  ctx.fillStyle = '#0f172a';
  roundedRect(ctx, hack.x - 5, hack.y - 18, 10, 36, 4); ctx.fill();
  const fgzA = worldToScreen(state, SHEET.farHog, -SHEET.halfWidth);
  const fgzB = worldToScreen(state, SHEET.tee - SHEET.houseRadius, SHEET.halfWidth);
  ctx.fillStyle = 'rgba(250, 204, 21, .10)';
  ctx.fillRect(fgzA.x, fgzA.y, fgzB.x - fgzA.x, fgzB.y - fgzA.y);
  ctx.restore();

  const labels = [
    [SHEET.nearHog, 'HOG'], [SHEET.farHog, 'HOG'], [SHEET.tee, 'TEE'], [SHEET.backLine, 'BACK'],
  ];
  for (const [s, label] of labels) {
    const p = worldToScreen(state, s, -SHEET.halfWidth);
    if (p.x > 20 && p.x < VIEW.width - 20) text(ctx, label, p.x, p.y - 22, 11, 'rgba(224,242,254,.82)', 'center', 900);
  }
  const fgz = worldToScreen(state, (SHEET.farHog + SHEET.tee - SHEET.houseRadius) / 2, SHEET.halfWidth);
  if (fgz.x > 80 && fgz.x < VIEW.width - 80) text(ctx, 'FREE GUARD ZONE', fgz.x, fgz.y + 24, 11, 'rgba(253,224,71,.9)', 'center', 900);
}

function drawTrails(ctx, state) {
  for (const stone of state.stones) {
    if (stone.brushTrail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let pass = 0; pass < 3; pass++) {
        ctx.beginPath();
        stone.brushTrail.forEach((point, index) => {
          const p = worldToScreen(state, point.s, point.l);
          if (index === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        });
        ctx.strokeStyle = pass === 0 ? 'rgba(255,255,255,.34)' : pass === 1 ? 'rgba(186,230,253,.30)' : 'rgba(255,255,255,.58)';
        ctx.lineWidth = (pass === 0 ? 34 : pass === 1 ? 22 : 8) * clamp(state.camera.scale / 14, .65, 1.3);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (stone.trail.length > 1 && stone.moving) {
      ctx.save();
      ctx.beginPath();
      stone.trail.forEach((point, index) => {
        const p = worldToScreen(state, point.s, point.l);
        if (index === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = TEAMS[stone.team].glow;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawStone(ctx, state, stone, time) {
  if (!stone.active) return;
  const p = worldToScreen(state, stone.s, stone.l);
  const r = SHEET.stoneRadius * state.camera.scale;
  ctx.save();
  ctx.fillStyle = 'rgba(15,23,42,.28)';
  ctx.beginPath(); ctx.ellipse(p.x + r * .22, p.y + r * .34, r * 1.02, r * .72, 0, 0, Math.PI * 2); ctx.fill();
  const granite = ctx.createRadialGradient(p.x - r * .35, p.y - r * .4, r * .1, p.x, p.y, r);
  granite.addColorStop(0, '#f8fafc');
  granite.addColorStop(0.45, '#cbd5e1');
  granite.addColorStop(0.82, '#64748b');
  granite.addColorStop(1, '#334155');
  ctx.fillStyle = granite;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(15,23,42,.55)';
  ctx.lineWidth = Math.max(1.4, r * .08);
  ctx.stroke();
  for (let i = 0; i < 14; i++) {
    const angle = seeded(stone.id * 31 + i) * Math.PI * 2;
    const radius = r * (0.25 + seeded(stone.id * 17 + i) * .62);
    ctx.fillStyle = i % 2 ? 'rgba(15,23,42,.24)' : 'rgba(255,255,255,.5)';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(angle) * radius, p.y + Math.sin(angle) * radius, Math.max(1, r * .045), 0, Math.PI * 2);
    ctx.fill();
  }
  const team = TEAMS[stone.team];
  ctx.translate(p.x, p.y);
  ctx.rotate(stone.angle);
  ctx.strokeStyle = team.handleDark;
  ctx.lineWidth = r * .34;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, r * .58, -0.25, Math.PI + 0.25); ctx.stroke();
  ctx.strokeStyle = team.handle;
  ctx.lineWidth = r * .24;
  ctx.beginPath(); ctx.arc(0, 0, r * .58, -0.25, Math.PI + 0.25); ctx.stroke();
  ctx.fillStyle = team.handle;
  roundedRect(ctx, -r * .58, -r * .16, r * 1.16, r * .32, r * .16); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.88)';
  ctx.beginPath(); ctx.arc(0, 0, r * .15, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (state.activeStoneId === stone.id && stone.moving) {
    ctx.save();
    ctx.strokeStyle = team.handle;
    ctx.globalAlpha = .55 + Math.sin(time * .012) * .2;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

function drawSweepers(ctx, state, time) {
  const stone = state.stones.find((item) => item.id === state.activeStoneId);
  if (!stone || !stone.active || (!stone.moving && !state.demoSweep)) return;
  const team = TEAMS[stone.team];
  for (const side of [-1, 1]) {
    const ahead = 2.15;
    const lateral = side * 1.55;
    const p = worldToScreen(state, stone.s + ahead, stone.l + lateral);
    const bob = Math.sin(time * .018 + side * 2) * 3;
    const sweepSwing = Math.sin(time * .035 + side) * 13;
    ctx.save();
    ctx.translate(p.x, p.y + bob * .25);
    ctx.fillStyle = 'rgba(15,23,42,.25)';
    ctx.beginPath(); ctx.ellipse(3, 24, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
    // Legs and torso, seen from above at a broadcast angle.
    ctx.strokeStyle = '#172554';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3, 8); ctx.lineTo(-11, 23); ctx.moveTo(4, 8); ctx.lineTo(12, 22); ctx.stroke();
    ctx.fillStyle = team.handleDark;
    roundedRect(ctx, -13, -13, 26, 27, 10); ctx.fill();
    ctx.fillStyle = team.handle;
    roundedRect(ctx, -13, -13, 26, 10, 8); ctx.fill();
    ctx.fillStyle = '#f2c9a4';
    ctx.beginPath(); ctx.arc(0, -18, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(0, -21, 8.5, Math.PI, Math.PI * 2); ctx.fill();
    // Broom reaching toward the ice in front of the stone.
    const brushX = -24 + sweepSwing;
    const brushY = 20 + side * 4;
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(brushX, brushY); ctx.stroke();
    ctx.fillStyle = state.sweep.active ? '#facc15' : '#e2e8f0';
    roundedRect(ctx, brushX - 13, brushY - 4, 26, 8, 4); ctx.fill();
    ctx.restore();
  }
}

function drawAim(ctx, state, time) {
  if (!['aim', 'charging', 'aiAim'].includes(state.mode)) return;
  const stone = state.stones.find((item) => item.id === state.activeStoneId);
  if (!stone) return;
  const start = worldToScreen(state, stone.s, stone.l);
  const target = worldToScreen(state, SHEET.tee, state.aimL);
  ctx.save();
  ctx.strokeStyle = 'rgba(15,23,42,.22)';
  ctx.lineWidth = 7;
  ctx.setLineDash([3, 12]);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(target.x, target.y); ctx.stroke();
  ctx.strokeStyle = TEAMS[state.currentTeam].handle;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(target.x, target.y); ctx.stroke();
  ctx.setLineDash([]);
  // Broom target.
  ctx.translate(target.x, target.y + Math.sin(time * .006) * 2);
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(18, -34); ctx.lineTo(0, 0); ctx.stroke();
  ctx.fillStyle = '#facc15';
  roundedRect(ctx, -17, -5, 34, 10, 5); ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 24 + Math.sin(time * .008) * 3, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  if (state.predictedPath?.length > 1) {
    ctx.save();
    state.predictedPath.forEach((point, index) => {
      if (index % 2) return;
      const p = worldToScreen(state, point.s, point.l);
      ctx.fillStyle = index > state.predictedPath.length - 4 ? '#facc15' : 'rgba(255,255,255,.82)';
      ctx.beginPath(); ctx.arc(p.x, p.y, index > state.predictedPath.length - 4 ? 5 : 3.2, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const p = worldToScreen(state, particle.s, particle.l);
    ctx.save();
    ctx.globalAlpha = clamp(particle.life, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, particle.size, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawButton(ctx, button, state, options = {}) {
  const hover = state.hoverId === button.id;
  const selected = button.selected || options.selected;
  ctx.save();
  roundedRect(ctx, button.x, button.y, button.w, button.h, 12);
  const gradient = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.h);
  if (button.primary) {
    gradient.addColorStop(0, hover ? '#2dd4bf' : '#14b8a6');
    gradient.addColorStop(1, hover ? '#0f766e' : '#115e59');
  } else if (selected) {
    gradient.addColorStop(0, '#facc15');
    gradient.addColorStop(1, '#d97706');
  } else {
    gradient.addColorStop(0, hover ? 'rgba(30,64,95,.96)' : 'rgba(15,42,67,.92)');
    gradient.addColorStop(1, 'rgba(8,25,43,.94)');
  }
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = selected ? '#fef3c7' : 'rgba(186,230,253,.34)';
  ctx.lineWidth = selected ? 2.2 : 1.2;
  ctx.stroke();
  text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + 1, button.primary ? 21 : 14,
    selected ? '#451a03' : '#f0f9ff', 'center', 900, button.w - 14);
  ctx.restore();
}

function drawScoreboard(ctx, state) {
  panel(ctx, 318, 16, 716, 92, 'rgba(5, 22, 40, .90)');
  for (let team = 0; team < 2; team++) {
    const x = team === 0 ? 344 : 742;
    const info = TEAMS[team];
    ctx.fillStyle = info.handle;
    ctx.beginPath(); ctx.arc(x + 18, 47, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    roundedRect(ctx, x + 6, 43, 24, 8, 4); ctx.fill();
    text(ctx, info.name, x + 44, 42, 21, '#fff', 'left', 900);
    text(ctx, state.hammer === team ? '🔨 HAMMER' : team === state.currentTeam ? '● TO THROW' : 'WAITING',
      x + 44, 70, 12, state.hammer === team ? '#fde68a' : info.text, 'left', 900);
    text(ctx, String(state.scores[team]), x + 176, 55, 46, '#fff', 'center', 900);
    // Stones remaining in this end.
    for (let i = 0; i < SHEET.stonesPerTeam; i++) {
      ctx.fillStyle = i < SHEET.stonesPerTeam - state.thrown[team] ? info.handle : 'rgba(148,163,184,.28)';
      ctx.beginPath(); ctx.arc(x + 48 + i * 17, 91, 5.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  text(ctx, `END ${Math.min(state.end, state.totalEnds)} / ${state.totalEnds}`, 676, 39, 17, '#fde68a', 'center', 900);
  text(ctx, state.end > state.totalEnds ? 'EXTRA END' : `SHOT ${Math.min(16, state.shotNumber + 1)} OF 16`, 676, 66, 12, '#bae6fd', 'center', 800);
  ctx.strokeStyle = 'rgba(186,230,253,.22)';
  ctx.beginPath(); ctx.moveTo(676, 25); ctx.lineTo(676, 99); ctx.stroke();

  // Per-end score strip.
  panel(ctx, 318, 116, 716, 34, 'rgba(5,22,40,.72)');
  text(ctx, 'ENDS', 342, 133, 11, '#7dd3fc', 'left', 900);
  for (let end = 1; end <= Math.max(state.totalEnds, state.endScores.length); end++) {
    const x = 402 + (end - 1) * 58;
    const result = state.endScores[end - 1];
    text(ctx, String(end), x, 126, 10, '#93c5fd', 'center', 800);
    text(ctx, result ? `${result[0]}–${result[1]}` : '·', x, 141, 13, end === state.end ? '#fde68a' : '#e0f2fe', 'center', 900);
  }
}

function drawBottomControls(ctx, state) {
  panel(ctx, 24, 632, 1232, 72, 'rgba(5,22,40,.90)');
  text(ctx, state.message, 42, 653, 16, '#fff', 'left', 900, 282);
  text(ctx, state.submessage, 42, 681, 12.5, '#bae6fd', 'left', 650, 282);

  for (const button of UI.shotButtons) {
    const shot = SHOT_CALLS.find((item) => `shot:${item.id}` === button.id);
    drawButton(ctx, button, state, { selected: state.shotCall === shot.id });
  }
  drawButton(ctx, { ...UI.turnButton, label: state.turn > 0 ? '↻ IN-TURN  Q/E' : '↺ OUT-TURN  Q/E' }, state);
  const throwLabel = state.mode === 'charging' ? `WEIGHT ${Math.round(state.charge * 100)}%` : state.mode === 'sliding' ? 'SWEEP! SHIFT / WIGGLE' : UI.throwButton.label;
  drawButton(ctx, { ...UI.throwButton, label: throwLabel, primary: state.mode === 'charging' || state.mode === 'sliding' }, state);

  // Weight meter with curling weight zones.
  const meterX = 338;
  const meterY = 700;
  const meterW = 504;
  const zones = [[0, .34, '#38bdf8', 'GUARD'], [.34, .62, '#2dd4bf', 'DRAW'], [.62, .8, '#facc15', 'HIT'], [.8, 1, '#fb7185', 'PEEL']];
  for (const [from, to, color, label] of zones) {
    ctx.fillStyle = color;
    ctx.globalAlpha = .82;
    roundedRect(ctx, meterX + from * meterW, meterY - 5, (to - from) * meterW - 2, 10, 5);
    ctx.fill();
    ctx.globalAlpha = 1;
    text(ctx, label, meterX + (from + to) / 2 * meterW, meterY, 8, '#082f49', 'center', 900);
  }
  const markerX = meterX + clamp(state.charge, 0, 1) * meterW;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(markerX, meterY - 13);
  ctx.lineTo(markerX - 7, meterY - 23);
  ctx.lineTo(markerX + 7, meterY - 23);
  ctx.closePath(); ctx.fill();

  // Sweep power.
  text(ctx, 'SWEEP', 868, 700, 10, '#bae6fd', 'left', 900);
  roundedRect(ctx, 922, 694, 118, 11, 6);
  ctx.fillStyle = 'rgba(148,163,184,.35)'; ctx.fill();
  roundedRect(ctx, 922, 694, 118 * clamp(state.sweep.power, 0, 1), 11, 6);
  ctx.fillStyle = state.sweep.active ? '#facc15' : '#38bdf8'; ctx.fill();
}

function drawMeasure(ctx, state) {
  if (state.mode !== 'endScore') return;
  const ranked = countingStones(state.stones);
  const house = worldToScreen(state, SHEET.tee, 0);
  ranked.slice(0, 6).forEach((entry, index) => {
    const p = worldToScreen(state, entry.stone.s, entry.stone.l);
    ctx.save();
    ctx.strokeStyle = index === 0 ? '#facc15' : TEAMS[entry.stone.team].handle;
    ctx.lineWidth = index === 0 ? 4 : 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(house.x, house.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(p.x + 18, p.y - 18, 13, 0, Math.PI * 2); ctx.fill();
    text(ctx, String(index + 1), p.x + 18, p.y - 17, 13, '#fff', 'center', 900);
    ctx.restore();
  });
}

function drawMenu(ctx, state) {
  if (state.mode !== 'menu') return;
  panel(ctx, 132, 150, 484, 500, 'rgba(4, 20, 38, .93)');
  text(ctx, 'AURORA SHEET', 176, 196, 39, '#fff', 'left', 900);
  text(ctx, 'Championship curling under the northern lights', 178, 228, 16, '#bae6fd', 'left', 650);
  text(ctx, 'Draw. Guard. Take out. Sweep the line home.', 178, 254, 15, '#99f6e4', 'left', 800);
  text(ctx, 'OPPONENT', 176, 278, 12, '#7dd3fc', 'left', 900);
  text(ctx, 'AI DIFFICULTY', 176, 368, 12, '#7dd3fc', 'left', 900);
  text(ctx, 'MATCH LENGTH', 176, 454, 12, '#7dd3fc', 'left', 900);
  for (const button of menuButtons(state)) drawButton(ctx, button, state);
  panel(ctx, 664, 438, 520, 176, 'rgba(4,20,38,.86)');
  text(ctx, 'HOW TO PLAY', 692, 466, 17, '#fde68a', 'left', 900);
  const lines = [
    'Mouse sets the broom target · Q/E chooses turn',
    'Hold mouse or SPACE to set weight, release to throw',
    'While sliding: wiggle mouse or hold SHIFT to sweep',
    '1–4 calls guard, draw, freeze or takeout',
    'Closest stone scores; hammer throws last',
  ];
  lines.forEach((line, index) => text(ctx, line, 692, 496 + index * 23, 15, '#e0f2fe', 'left', 650));
}

function drawEndPanel(ctx, state) {
  if (!['endScore', 'matchEnd'].includes(state.mode)) return;
  const result = state.lastEndResult;
  panel(ctx, 382, 470, 516, 138, 'rgba(4,20,38,.93)');
  if (state.mode === 'matchEnd') {
    const winner = state.scores[0] > state.scores[1] ? 0 : 1;
    text(ctx, `${TEAMS[winner].name} WINS ${state.scores[winner]}–${state.scores[1 - winner]}`, 640, 512, 32, '#fff', 'center', 900);
    text(ctx, 'Champions of the Aurora Sheet', 640, 548, 17, TEAMS[winner].text, 'center', 800);
    text(ctx, 'Press ENTER or click START MATCH in the menu', 640, 580, 14, '#bae6fd', 'center', 650);
  } else if (result) {
    const title = result.team === null ? 'BLANK END' : `${TEAMS[result.team].name} SCORES ${result.points}`;
    text(ctx, title, 640, 508, 31, '#fff', 'center', 900);
    text(ctx, `Score ${state.scores[0]}–${state.scores[1]} · ${TEAMS[state.hammer].name} has hammer next`, 640, 544, 17, '#bae6fd', 'center', 750);
    text(ctx, 'Click or press ENTER for the next end', 640, 578, 14, '#fde68a', 'center', 800);
  }
}

function drawHelp(ctx, state) {
  if (!state.helpOpen) return;
  panel(ctx, 300, 128, 680, 452, 'rgba(4,20,38,.96)');
  text(ctx, 'CURLING, THE AURORA WAY', 640, 166, 29, '#fff', 'center', 900);
  const lines = [
    ['Aim', 'Move the mouse. The broom is where the stone is headed before curl.'],
    ['Turn', 'Q/E or A/D. In-turn curls one way, out-turn the other; curl grows late.'],
    ['Weight', 'Hold mouse / SPACE, release in the guard, draw, hit or peel zone.'],
    ['Sweep', 'Wiggle the mouse or hold SHIFT. Sweeping adds distance and straightens curl.'],
    ['Shot calls', '1 Guard · 2 Draw · 3 Freeze · 4 Takeout. Free aim always overrides.'],
    ['Scoring', 'Only the team with shot stone scores, one per stone closer than the rival best.'],
    ['Hammer', 'Last stone is an advantage. Score and hammer passes; blank and it stays.'],
    ['Free guards', 'For five stones, an opponent guard cannot be removed from the zone.'],
    ['Camera', 'TAB toggles tactical full-sheet view. M sound · H help · ESC menu.'],
  ];
  lines.forEach(([label, body], index) => {
    const y = 212 + index * 39;
    text(ctx, label, 344, y, 16, '#fde68a', 'left', 900);
    text(ctx, body, 474, y, 15, '#e0f2fe', 'left', 600);
  });
  text(ctx, 'Click HELP or press H to close', 640, 552, 14, '#7dd3fc', 'center', 800);
}

export function drawGame(ctx, state, time) {
  drawArena(ctx, state, time);
  drawSheet(ctx, state);
  drawTrails(ctx, state);
  drawAim(ctx, state, time);
  const sorted = [...state.stones].sort((a, b) => a.l - b.l);
  for (const stone of sorted) drawStone(ctx, state, stone, time);
  drawSweepers(ctx, state, time);
  drawParticles(ctx, state);
  drawMeasure(ctx, state);
  drawScoreboard(ctx, state);
  drawButton(ctx, { ...UI.soundButton, label: state.soundOn ? '♪ ON' : '♪ OFF' }, state);
  drawButton(ctx, UI.helpButton, state);
  drawButton(ctx, UI.menuButton, state);
  drawBottomControls(ctx, state);
  drawMenu(ctx, state);
  drawEndPanel(ctx, state);
  drawHelp(ctx, state);
  if (state.flash > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(state.flash, 0, .35);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.restore();
  }
}

export function cameraForMode(mode, activeStone) {
  if (mode === 'menu') return { s: 104, l: 0, scale: 12.4 };
  if (mode === 'endScore' || mode === 'matchEnd') return { s: 116, l: 0, scale: 16.2 };
  if (mode === 'sliding' && activeStone) {
    return {
      s: clamp(activeStone.s + 18, 76, 116),
      l: clamp(activeStone.l * .45, -2.4, 2.4),
      scale: activeStone.s > 96 ? 16.4 : 13.4,
    };
  }
  return { s: 72, l: 0, scale: 9.8 };
}

export function easeCamera(camera, target, dt) {
  const t = 1 - Math.exp(-dt * 3.4);
  camera.s = lerp(camera.s, target.s, t);
  camera.l = lerp(camera.l, target.l, t);
  camera.scale = lerp(camera.scale, target.scale, t);
}
