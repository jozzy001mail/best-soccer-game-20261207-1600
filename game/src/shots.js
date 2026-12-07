// Ember Derby — deterministic screenshot scenes. No randomness, no clock:
// each scene is built by placing players directly on a fresh state, so the
// same seed always renders the same picture.

import { PITCH } from './config.js';
import { PHASE, addLog, createState, playerBy } from './world.js';

function place(state, team, idx, x, y, fx, fy) {
  const p = playerBy(state, team, idx);
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  if (fx !== undefined) {
    p.fx = fx;
    p.fy = fy;
  }
  return p;
}

function setScore(state, home, away, clockSeconds) {
  state.score.home = home;
  state.score.away = away;
  state.clock = clockSeconds;
}

export function buildShot(name, seed = 7) {
  const state = createState(seed);
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  const ball = state.ball;

  if (name === 'cover') {
    // 1-0, 01:12 left: the Foxes' striker has just shot, the ball rising
    // toward the top corner, the crowd on its feet.
    setScore(state, 1, 0, 72);
    state.phase = PHASE.PLAY;
    state.started = true;
    state.excitement = 0.9;
    const striker = place(state, 'home', 3, 1020, 330, 1, -0.25);
    striker.holdTime = 0.3;
    place(state, 'home', 4, 940, 470, 1, 0);
    place(state, 'home', 1, 620, 200, 1, 0);
    place(state, 'home', 2, 600, 520, 1, 0);
    place(state, 'home', 0, 130, 360, 1, 0);
    place(state, 'away', 0, 1160, 330, -1, 0);
    place(state, 'away', 1, 1080, 250, -1, 0);
    place(state, 'away', 2, 1090, 470, -1, 0);
    place(state, 'away', 3, 880, 300, -1, 0);
    place(state, 'away', 4, 760, 430, -1, 0);
    ball.owner = null;
    ball.x = 1120;
    ball.y = 306;
    ball.z = 34;
    ball.vx = 620;
    ball.vy = -90;
    ball.vz = 40;
    state.controlled = striker;
    addLog(state, 'GOAL! Ember Foxes — 1-0');
    return state;
  }

  if (name === 'play') {
    // 0-0, 00:47 gone: a Foxes winger carries the ball with a team-mate ahead.
    setScore(state, 0, 0, 47);
    state.phase = PHASE.PLAY;
    state.started = true;
    const winger = place(state, 'home', 4, 700, 470, 1, -0.3);
    place(state, 'home', 3, 900, 330, 1, 0);
    place(state, 'home', 1, 480, 220, 1, 0);
    place(state, 'home', 2, 460, 540, 1, 0);
    place(state, 'home', 0, 130, 360, 1, 0);
    place(state, 'away', 0, 1160, 380, -1, 0);
    place(state, 'away', 1, 830, 300, -1, 0);
    place(state, 'away', 2, 820, 520, -1, 0);
    place(state, 'away', 3, 560, 330, -1, 0);
    place(state, 'away', 4, 1020, 460, -1, 0);
    ball.owner = winger;
    ball.x = winger.x + 22;
    ball.y = winger.y - 7;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    // The winger carries, but the human's Fox is always home #9.
    state.controlled = playerBy(state, 'home', 3);
    return state;
  }

  if (name === 'goal') {
    // 2-1, 00:34 left: GOAL! phase, the ball in the net, crowd at full roar.
    setScore(state, 2, 1, 34);
    state.phase = PHASE.GOAL;
    state.started = true;
    state.goalTimer = 1.4;
    state.excitement = 1;
    state._lastGoalTeam = 'home';
    const striker = place(state, 'home', 3, 1060, 320, 1, -0.2);
    striker.holdTime = 0.4;
    place(state, 'home', 4, 960, 470, 1, 0);
    place(state, 'home', 1, 640, 210, 1, 0);
    place(state, 'home', 2, 620, 510, 1, 0);
    place(state, 'home', 0, 130, 360, 1, 0);
    place(state, 'away', 0, 1160, 300, -1, 0);
    place(state, 'away', 1, 1080, 250, -1, 0);
    place(state, 'away', 2, 1090, 480, -1, 0);
    place(state, 'away', 3, 900, 310, -1, 0);
    place(state, 'away', 4, 780, 430, -1, 0);
    ball.owner = null;
    ball.x = PITCH.x + PITCH.w + 12;
    ball.y = cy - 18;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    state.controlled = striker;
    addLog(state, 'GOAL! Ember Foxes — 1-0');
    addLog(state, 'GOAL! Azure Sharks — 1-1');
    addLog(state, 'GOAL! Ember Foxes — 2-1');
    return state;
  }

  if (name === 'fulltime') {
    // 3-2 at the whistle: five goals in the log, then the full-time line.
    setScore(state, 3, 2, 0);
    state.phase = PHASE.FULLTIME;
    state.started = true;
    const striker = place(state, 'home', 3, 700, 330, 1, 0);
    place(state, 'home', 4, 900, 470, 1, 0);
    place(state, 'home', 1, 480, 220, 1, 0);
    place(state, 'home', 2, 460, 540, 1, 0);
    place(state, 'home', 0, 130, 360, 1, 0);
    place(state, 'away', 0, 1160, 380, -1, 0);
    place(state, 'away', 1, 830, 300, -1, 0);
    place(state, 'away', 2, 820, 520, -1, 0);
    place(state, 'away', 3, 560, 330, -1, 0);
    place(state, 'away', 4, 1020, 460, -1, 0);
    ball.owner = null;
    ball.x = cx;
    ball.y = cy;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    state.controlled = striker;
    addLog(state, 'GOAL! Ember Foxes — 1-0');
    addLog(state, 'GOAL! Azure Sharks — 1-1');
    addLog(state, 'GOAL! Ember Foxes — 2-1');
    addLog(state, 'GOAL! Azure Sharks — 2-2');
    addLog(state, 'GOAL! Ember Foxes — 3-2');
    addLog(state, 'FULL TIME — Ember Foxes 3, Azure Sharks 2');
    return state;
  }

  throw new Error(`unknown shot: ${name}`);
}

export const SHOT_NAMES = ['cover', 'play', 'goal', 'fulltime'];
