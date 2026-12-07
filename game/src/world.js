// Ember Derby — the match: state, kick-offs, passes, shots, tackles, the
// clock, goals and full time. One fixed step (1/60s) advances everything;
// main.js calls it once per frame's worth of steps, the test calls it direct.

import { BALL, FORMATION, GOAL, MATCH_SECONDS, NUMBERS, PITCH, PLAYER, STEP, TEAMS, goalMouth } from './config.js';
import { aiMove, bestPassTarget, goalTarget, pickControlled } from './ai.js';
import { ballSpeed, kick, makeBall, stepBall, tryTrap } from './physics.js';
import { createRandom } from './random.js';

export const PHASE = {
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  FULLTIME: 'fulltime',
};

function makePlayer(team, idx) {
  const f = FORMATION[idx];
  return {
    team,
    idx,
    num: NUMBERS[idx],
    role: f.role,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    fx: team === 'home' ? 1 : -1,
    fy: 0,
    stamina: PLAYER.staminaMax,
    kickCooldown: 0,
    holdTime: 0,
    immune: 0,
  };
}

export function createState(seed = 7) {
  const state = {
    seed,
    rng: createRandom(seed),
    players: [],
    ball: makeBall(),
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: PHASE.KICKOFF,
    started: false,
    kickoffTeam: 'home',
    goalTimer: 0,
    excitement: 0,
    time: 0,
    log: [],
    events: [],
    humanPresent: false,
    controlled: null,
    _kicked: false,
  };
  for (const team of ['home', 'away']) {
    for (let i = 0; i < 5; i++) state.players.push(makePlayer(team, i));
  }
  setupKickoff(state, 'home');
  return state;
}

export function playerBy(state, team, idx) {
  return state.players.find((p) => p.team === team && p.idx === idx);
}

export function addLog(state, text) {
  state.log.push(`${clockText(state)} ${text}`);
}

// Reset everyone to formation for a kick-off; the kicking team's striker
// takes the ball at the centre spot.
export function setupKickoff(state, team) {
  state.kickoffTeam = team;
  state.phase = PHASE.KICKOFF;
  state.started = false;
  state.goalTimer = 0;
  state._kicked = false;
  for (const p of state.players) {
    const f = FORMATION[p.idx];
    const fx = p.team === 'home' ? f.fx : 1 - f.fx;
    p.x = PITCH.x + fx * PITCH.w;
    p.y = PITCH.y + f.fy * PITCH.h;
    p.vx = 0;
    p.vy = 0;
    p.fx = p.team === 'home' ? 1 : -1;
    p.fy = 0;
    p.kickCooldown = 0;
    p.holdTime = 0;
    p.immune = 0;
  }
  const taker = playerBy(state, team, 3);
  taker.x = PITCH.x + PITCH.w / 2;
  taker.y = PITCH.y + PITCH.h / 2;
  const ball = state.ball;
  ball.x = taker.x;
  ball.y = taker.y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = taker;
  taker.holdTime = 0;
  state.controlled = team === 'home' ? taker : pickControlled(state);
  state.events.push({ type: 'kickoff', team });
}

function refreshControlled(state) {
  const owner = state.ball.owner;
  if (owner && owner.team === 'home' && owner.role !== 'GK') {
    state.controlled = owner;
    return;
  }
  state.controlled = pickControlled(state);
}

export function doPass(state, passer, target) {
  if (!target || passer.kickCooldown > 0) return false;
  // Guard: only the ball's owner can pass it. Callers check this too, but a
  // tackle landing in the same step must never let a pass fly from a player
  // who has just lost the ball.
  if (state.ball.owner !== passer) return false;
  const leadX = target.x + target.vx * 0.25;
  const leadY = target.y + target.vy * 0.25;
  const d = Math.hypot(leadX - passer.x, leadY - passer.y);
  const speed = Math.min(BALL.passSpeed, 380 + d * 0.9);
  kick(state.ball, passer.x, passer.y, leadX, leadY, speed, 0);
  passer.kickCooldown = PLAYER.kickCooldown;
  passer.holdTime = 0;
  state._kicked = true;
  state.events.push({ type: 'pass', from: passer });
  return true;
}

export function doShoot(state, shooter, charge, aimPoint) {
  if (shooter.kickCooldown > 0) return false;
  // Guard: only the ball's owner can shoot it (see doPass).
  if (state.ball.owner !== shooter) return false;
  const mouth = goalMouth();
  const gx = shooter.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  let aimX = gx;
  let aimY = mouth.cy;
  const distGoal = Math.hypot(gx - shooter.x, mouth.cy - shooter.y);
  if (aimPoint) {
    aimX = aimPoint.x;
    aimY = aimPoint.y;
  } else {
    const target = goalTarget(state, shooter);
    aimX = target.x;
    aimY = target.y;
    // Long shots sometimes miss: the further out, the more likely the ball
    // flies outside a post.
    const missChance = Math.max(0, (distGoal - 420) / 2400);
    if (state.rng.next() < missChance) {
      aimY = mouth.cy + (state.rng.next() < 0.5 ? -1 : 1) * (GOAL.mouth / 2 + 15);
    }
  }
  const power = 0.55 + charge * 0.75 + distGoal / 900;
  const speed = Math.min(BALL.shotSpeed * 1.15, BALL.shotSpeed * power);
  kick(state.ball, shooter.x, shooter.y, aimX, aimY, speed, charge / 0.6);
  shooter.kickCooldown = PLAYER.kickCooldown;
  shooter.holdTime = 0;
  state._kicked = true;
  state.events.push({ type: 'shot', from: shooter });
  return true;
}

function doClear(state, gk) {
  // Guard: only the ball's owner can clear it (see doPass).
  if (state.ball.owner !== gk) return;
  const targetX = gk.team === 'home'
    ? PITCH.x + PITCH.w * (0.7 + state.rng.next() * 0.2)
    : PITCH.x + PITCH.w * (0.1 + state.rng.next() * 0.2);
  const targetY = PITCH.y + PITCH.h * (0.2 + state.rng.next() * 0.6);
  kick(state.ball, gk.x, gk.y, targetX, targetY, 700, 0.3);
  gk.kickCooldown = PLAYER.kickCooldown;
  gk.holdTime = 0;
  state._kicked = true;
  state.events.push({ type: 'clear', from: gk });
}

// Soft-push players apart so nobody stands inside a team-mate.
function separate(state) {
  const min = PLAYER.radius * 2;
  const players = state.players;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= min || d === 0) continue;
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
    }
  }
}

function clampPlayers(state) {
  for (const p of state.players) {
    p.x = Math.max(PITCH.x + PLAYER.radius, Math.min(PITCH.x + PITCH.w - PLAYER.radius, p.x));
    p.y = Math.max(PITCH.y + PLAYER.radius, Math.min(PITCH.y + PITCH.h - PLAYER.radius, p.y));
  }
}

function onGoal(state, team) {
  state.score[team]++;
  state.phase = PHASE.GOAL;
  state.goalTimer = 2.6;
  state.excitement = 1;
  const scorer = TEAMS[team].name;
  addLog(state, `GOAL! ${scorer} — ${state.score.home}-${state.score.away}`);
  state.events.push({ type: 'goal', team });
  // Park the ball in the net.
  const mouth = goalMouth();
  state.ball.x = team === 'home' ? PITCH.x + PITCH.w + 12 : PITCH.x - 12;
  state.ball.y = mouth.cy;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
}

// One fixed step. `human` is null for a full-AI match, otherwise
// { move: {x,y}, sprint, pass, shoot, charge, shootTarget } — the actions
// in it are spent by this step only; main.js passes them to the first step
// of a frame and an empty set to the rest.
export function stepWorld(state, human, dt = STEP) {
  state.events = [];
  state.time += dt;
  state.humanPresent = human !== null && human !== undefined;

  if (state.phase === PHASE.GOAL) {
    state.goalTimer -= dt;
    if (state.goalTimer <= 0) {
      // The team that conceded kicks off again.
      const conceding = state._lastGoalTeam === 'home' ? 'away' : 'home';
      setupKickoff(state, conceding);
    }
    return;
  }
  if (state.phase === PHASE.FULLTIME) return;

  const ball = state.ball;
  const owner = ball.owner;
  if (owner) owner.holdTime += dt;
  for (const p of state.players) {
    if (p.kickCooldown > 0) p.kickCooldown -= dt;
    if (p.immune > 0) p.immune -= dt;
  }

  // Movement + kicks.
  for (const p of state.players) {
    const controlledByHuman = state.humanPresent && state.controlled === p;
    if (controlledByHuman) {
      const move = (human && human.move) || { x: 0, y: 0 };
      const wantsSprint = Boolean(human && human.sprint) && p.stamina > 0;
      const speed = PLAYER.speed * (wantsSprint ? PLAYER.sprint : 1) * (ball.owner === p ? PLAYER.dribble : 1);
      p.vx = move.x * speed;
      p.vy = move.y * speed;
      if (move.x !== 0 || move.y !== 0) {
        const len = Math.hypot(move.x, move.y);
        p.fx = move.x / len;
        p.fy = move.y / len;
      }
      if (wantsSprint && (move.x !== 0 || move.y !== 0)) {
        p.stamina = Math.max(0, p.stamina - PLAYER.drain * dt);
      } else {
        p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.regen * dt);
      }
      if (human && ball.owner === p) {
        if (human.pass) doPass(state, p, bestPassTarget(state, p));
        else if (human.shoot) doShoot(state, p, human.charge || 0, human.shootTarget || null);
      }
    } else {
      const action = aiMove(state, p, dt);
      if (action && ball.owner === p) {
        if (action.type === 'pass') doPass(state, p, bestPassTarget(state, p));
        else if (action.type === 'shoot') doShoot(state, p, action.charge || 0, null);
        else if (action.type === 'clear') doClear(state, p);
      }
    }
    // Stamina recovers for AI players when they are not sprinting hard.
    if (!controlledByHuman && Math.hypot(p.vx, p.vy) < PLAYER.speed * 1.2) {
      p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.regen * dt);
    }
  }

  // Integrate players, then push them apart.
  for (const p of state.players) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  separate(state);
  clampPlayers(state);

  // The ball: ride ahead of its carrier, or run the physics.
  if (ball.owner) {
    const carrier = ball.owner;
    ball.x = carrier.x + carrier.fx * PLAYER.dribbleGap;
    ball.y = carrier.y + carrier.fy * PLAYER.dribbleGap;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
  } else {
    const result = stepBall(ball, dt);
    if (result === 'home' || result === 'away') {
      state._lastGoalTeam = result;
      onGoal(state, result);
      return;
    }
    if (result === 'bounce') state.events.push({ type: 'bounce' });
  }

  // Trapping: nearest player first, so a crowd can't both claim it.
  if (!ball.owner) {
    const chasers = [...state.players].sort(
      (a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y),
    );
    for (const p of chasers) {
      if (tryTrap(ball, p)) {
        state.events.push({ type: 'trap', player: p });
        if (state.phase === PHASE.KICKOFF) startPlay(state);
        refreshControlled(state);
        break;
      }
    }
  }

  // Tackle: an opponent within 30 px of the ball wins it off the carrier.
  if (ball.owner) {
    const carrier = ball.owner;
    if (carrier.immune <= 0) {
      let tackler = null;
      let tacklerDist = Infinity;
      for (const p of state.players) {
        if (p.team === carrier.team || p === carrier) continue;
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < BALL.tackleRadius && d < tacklerDist) {
          tacklerDist = d;
          tackler = p;
        }
      }
      if (tackler) {
        ball.owner = tackler;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
        tackler.holdTime = 0;
        tackler.immune = 0.5;
        carrier.kickCooldown = Math.max(carrier.kickCooldown, 0.35);
        state.events.push({ type: 'tackle', from: carrier, to: tackler });
        refreshControlled(state);
      }
    }
  }

  // Kick-off ends on the first touch or kick: a pass, a shot, a trap, or the
  // ball carried 40 px from the centre spot.
  if (state.phase === PHASE.KICKOFF) {
    const moved = Math.hypot(ball.x - (PITCH.x + PITCH.w / 2), ball.y - (PITCH.y + PITCH.h / 2));
    if (state._kicked || moved > 40) startPlay(state);
  }

  // The clock runs only in play, and only once the kick-off has been taken.
  if (state.phase === PHASE.PLAY && state.started) {
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = PHASE.FULLTIME;
      addLog(state, `FULL TIME — ${TEAMS.home.name} ${state.score.home}, ${TEAMS.away.name} ${state.score.away}`);
      state.events.push({ type: 'fulltime' });
    }
  }

  if (state.phase !== PHASE.GOAL) {
    state.excitement = Math.max(0, state.excitement - dt * 0.2);
  }
}

function startPlay(state) {
  state.phase = PHASE.PLAY;
  state.started = true;
  state._kicked = false;
  addLog(state, `KICK-OFF — ${TEAMS[state.kickoffTeam].name}`);
}

export function clockText(state) {
  const total = Math.max(0, Math.ceil(state.clock));
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function resultText(state) {
  if (state.score.home > state.score.away) return 'EMBER FOXES WIN THE DERBY!';
  if (state.score.away > state.score.home) return 'AZURE SHARKS TAKE IT.';
  return "IT'S A DRAW — HONOURS EVEN.";
}

export { ballSpeed };
