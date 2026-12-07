// Ember Derby — constants: pitch, ball, players, teams, palette.
// One clear job: every number the game tunes lives here, nowhere else.

export const FIELD = { w: 1280, h: 720 };

export const PITCH = { x: 80, y: 96, w: 1120, h: 528 };

export const GOAL = { mouth: 150, depth: 26, post: 7 };

export const STEP = 1 / 60;

export const MATCH_SECONDS = 120;

export const GOAL_PAUSE = 2.6;

export const BALL = {
  radius: 9,
  friction: 0.62,
  wallBounce: 0.55,
  postBounce: 0.7,
  passSpeed: 640,
  shotSpeed: 920,
  shotLift: 46,
  trapRadius: 26,
  tackleRadius: 30,
};

export const PLAYER = {
  radius: 15,
  speed: 235,
  sprint: 1.42,
  dribble: 0.86,
  staminaMax: 100,
  drain: 34,
  regen: 22,
  kickCooldown: 0.35,
  dribbleGap: 22,
};

export const TEAMS = {
  home: {
    name: 'Ember Foxes',
    short: 'EMBER',
    shirt: '#e8492f',
    trim: '#7a1d0e',
    gkShirt: '#ffd21f',
    skin: '#f2c89b',
  },
  away: {
    name: 'Azure Sharks',
    short: 'AZURE',
    shirt: '#2f7fe8',
    trim: '#123a6e',
    gkShirt: '#b678e8',
    skin: '#8a5a3b',
  },
};

export const NUMBERS = [1, 4, 5, 9, 11];

// Formation fractions, attacking right. Away mirrors them.
export const FORMATION = [
  { fx: 0.06, fy: 0.5, role: 'GK' },
  { fx: 0.28, fy: 0.26, role: 'DF' },
  { fx: 0.28, fy: 0.74, role: 'DF' },
  { fx: 0.58, fy: 0.32, role: 'FW' },
  { fx: 0.58, fy: 0.68, role: 'FW' },
];

export const PALETTE = {
  stripes: ['#2f9e4f', '#2a8f47'],
  backdrop: '#0d1a12',
  line: 'rgba(255,255,255,0.85)',
  board: '#123324',
};

export function goalCenterY() {
  return PITCH.y + PITCH.h / 2;
}

export function goalMouth() {
  const cy = goalCenterY();
  return { top: cy - GOAL.mouth / 2, bottom: cy + GOAL.mouth / 2, cy };
}
