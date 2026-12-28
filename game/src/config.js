// Aurora Sheet world geometry. Distances are sheet units: one unit is roughly
// a third of a metre, stretched just enough that stones stay readable.
export const SHEET = Object.freeze({
  length: 150,
  halfWidth: 8,
  hack: 12,
  nearHog: 34,
  farHog: 104,
  tee: 126,
  backLine: 133.4,
  boards: 140,
  houseRadius: 6,
  stoneRadius: 0.72,
  stonesPerTeam: 8,
});

export const TEAMS = Object.freeze([
  Object.freeze({
    id: 'aurora',
    name: 'AURORA',
    short: 'AUR',
    handle: '#19c8c2',
    handleDark: '#087f83',
    glow: 'rgba(45, 212, 191, .55)',
    text: '#99f6e4',
  }),
  Object.freeze({
    id: 'ember',
    name: 'EMBER',
    short: 'EMB',
    handle: '#fb7185',
    handleDark: '#be123c',
    glow: 'rgba(251, 113, 133, .55)',
    text: '#fecdd3',
  }),
]);

export const DIFFICULTIES = Object.freeze({
  rookie: Object.freeze({ label: 'Rookie', aimError: 0.85, weightError: 1.55, candidates: 54 }),
  club: Object.freeze({ label: 'Club', aimError: 0.42, weightError: 0.82, candidates: 120 }),
  pro: Object.freeze({ label: 'Pro', aimError: 0.16, weightError: 0.34, candidates: 220 }),
});

export const SHOT_CALLS = Object.freeze([
  Object.freeze({ id: 'guard', label: 'GUARD', key: '1', targetS: 116.5, targetL: 0, speed: 36.6 }),
  Object.freeze({ id: 'draw', label: 'DRAW', key: '2', targetS: 126, targetL: 0, speed: 38.4 }),
  Object.freeze({ id: 'freeze', label: 'FREEZE', key: '3', targetS: 124.4, targetL: 0, speed: 38.0 }),
  Object.freeze({ id: 'takeout', label: 'TAKEOUT', key: '4', targetS: 126, targetL: 0, speed: 44.5 }),
]);

export const VIEW = Object.freeze({ width: 1280, height: 720 });
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const distance = (a, b) => Math.hypot(a.s - b.s, a.l - b.l);
export const formatSigned = (value) => `${value > 0 ? '+' : ''}${value.toFixed(1)}`;
