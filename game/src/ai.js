// Ember Derby — the brains: where each player wants to be, and what the
// ball carrier does with it. Every choice is deterministic from the state
// and the seeded RNG, so a match replays exactly.

import { BALL, FORMATION, GOAL, PITCH, PLAYER, goalCenterY, goalMouth } from './config.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function nearestOpponent(state, player) {
  let best = null;
  let bestDist = Infinity;
  for (const other of state.players) {
    if (other.team === player.team) continue;
    const d = dist(player, other);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return { player: best, dist: bestDist };
}

// The spot a player holds in the team's shape, leaning toward the ball.
// Away mirrors the formation: they attack left.
export function formationSpot(state, player) {
  const f = FORMATION[player.idx];
  const attackingRight = player.team === 'home';
  const fx = attackingRight ? f.fx : 1 - f.fx;
  const lean = clamp((state.ball.x - (PITCH.x + PITCH.w / 2)) / (PITCH.w / 2), -1, 1);
  const leanX = attackingRight ? lean * 70 : -lean * 70;
  return {
    x: PITCH.x + fx * PITCH.w + leanX,
    y: PITCH.y + f.fy * PITCH.h,
  };
}

// The keeper's spot: on the line, tracking the ball's height at 55%, and
// edging out of the goal when the ball is far away.
export function keeperSpot(state, player) {
  const cy = goalCenterY();
  const ownGoalX = player.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const dir = player.team === 'home' ? 1 : -1;
  const ballDist = Math.abs(state.ball.x - ownGoalX);
  const edgeOut = ballDist > 450 ? Math.min(46, (ballDist - 450) * 0.15) : 0;
  return {
    x: ownGoalX + dir * (18 + edgeOut),
    y: cy + (state.ball.y - cy) * 0.55,
  };
}

// Steer a player toward a point at speed, slowing as it arrives. Sets the
// player's velocity and facing; world integrates the position.
export function steer(player, tx, ty, speed) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  const scale = Math.min(1, d / 48);
  player.vx = (dx / d) * speed * scale;
  player.vy = (dy / d) * speed * scale;
  player.fx = dx / d;
  player.fy = dy / d;
}

// Where this player aims a shot: the far mouth, with per-player jitter
// inside the posts so shots test the keeper's corners.
export function goalTarget(state, player) {
  const mouth = goalMouth();
  const gx = player.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const jitter = (state.rng.next() * 2 - 1) * (GOAL.mouth / 2 - 22);
  return { x: gx, y: mouth.cy + jitter };
}

// The most open team-mate ahead of the carrier: openness counts most,
// progress up the pitch next, distance last.
export function bestPassTarget(state, player) {
  let best = null;
  let bestScore = -Infinity;
  const attackingRight = player.team === 'home';
  for (const mate of state.players) {
    if (mate.team !== player.team || mate === player) continue;
    let foeDist = Infinity;
    for (const foe of state.players) {
      if (foe.team === player.team) continue;
      foeDist = Math.min(foeDist, dist(mate, foe));
    }
    const ahead = attackingRight ? mate.x - player.x : player.x - mate.x;
    const d = dist(player, mate);
    // Openness counts most, but a pass has to move the attack forward:
    // without the ahead weight the ball ping-pongs sideways forever.
    const score = foeDist * 1.0 + ahead * 0.6 - d * 0.1 + (mate.role === 'GK' ? -200 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Nearest home outfield player to the ball: the human's next controlled Fox.
export function pickControlled(state) {
  let best = null;
  let bestDist = Infinity;
  for (const p of state.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = dist(p, state.ball);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function isControlled(state, player) {
  return state.humanPresent && state.controlled === player;
}

// Nearest outfield team-mate to the ball, skipping the human-controlled
// player when a human is present — the AI never moves the human's Fox, or a
// kick-off stalls waiting on a player the AI never moves.
function nearestOutfield(state, team) {
  let best = null;
  let bestDist = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'GK') continue;
    if (isControlled(state, p)) continue;
    const d = dist(p, state.ball);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

// Decide one AI player's movement and, if it has the ball, its kick.
// Returns { type: 'pass' | 'shoot' | 'clear', charge } or null.
export function aiMove(state, player, dt) {
  const ball = state.ball;
  const owner = ball.owner;
  const myBall = owner === player;
  const ourBall = owner && owner.team === player.team;
  const loose = !owner;
  const speed = PLAYER.speed;

  // Kick-off: the team without the ball holds its shape.
  if (state.phase === 'kickoff' && state.kickoffTeam !== player.team) {
    const spot = formationSpot(state, player);
    steer(player, spot.x, spot.y, speed);
    return null;
  }

  // Goalkeeper: claim a slow loose ball in the box, else hold the line.
  if (player.role === 'GK') {
    if (myBall) {
      if (player.holdTime > 0.9) return { type: 'clear', charge: 0.3 };
      steer(player, keeperSpot(state, player).x, keeperSpot(state, player).y, speed * 0.7);
      return null;
    }
    if (loose && Math.hypot(ball.vx, ball.vy) < 300) {
      const ownGoalX = player.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
      const inBox = Math.abs(ball.x - ownGoalX) < 170;
      if (inBox) {
        steer(player, ball.x, ball.y, speed * 1.05);
        return null;
      }
    }
    const spot = keeperSpot(state, player);
    steer(player, spot.x, spot.y, speed * 0.8);
    return null;
  }

  // The carrier shapes the move.
  if (myBall) {
    const target = goalTarget(state, player);
    const goalDist = dist(player, target);
    const foe = nearestOpponent(state, player);
    // At kick-off, tap it back after a beat so the clock starts.
    if (state.phase === 'kickoff' && player.holdTime > 0.2) {
      return { type: 'pass', charge: 0 };
    }
    if (goalDist < 260 && player.holdTime > 0.25) {
      return { type: 'shoot', charge: 0.3 };
    }
    if (foe.dist < 52 && player.holdTime > 0.2) {
      return { type: 'pass', charge: 0 };
    }
    // Dribble at the goal, steering around the nearest defender.
    let tx = target.x;
    let ty = target.y;
    if (foe.player && foe.dist < 110) {
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const len = Math.hypot(dx, dy) || 1;
      const px = -dy / len;
      const py = dx / len;
      const side = (foe.player.x - player.x) * px + (foe.player.y - player.y) * py > 0 ? -1 : 1;
      tx += px * 70 * side;
      ty += py * 70 * side;
    }
    steer(player, tx, ty, speed * PLAYER.dribble);
    return null;
  }

  // A team-mate has it: hold shape, pushing up in support — forwards
  // furthest, so a pass can find a man in shooting range.
  if (ourBall) {
    const spot = formationSpot(state, player);
    const push = (player.role === 'FW' ? 90 : 40) * (player.team === 'home' ? 1 : -1);
    steer(player, spot.x + push, spot.y, speed * 0.9);
    return null;
  }

  // Defending: the nearest outfield player presses (or chases a loose ball);
  // the rest mark goal-side of the ball.
  const presser = nearestOutfield(state, player.team);
  if (presser === player) {
    steer(player, ball.x, ball.y, speed * 1.06);
    return null;
  }
  const spot = formationSpot(state, player);
  const ownGoalX = player.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const dir = player.team === 'home' ? 1 : -1;
  steer(player, spot.x + dir * -30 + (ownGoalX - spot.x) * 0.08, spot.y, speed * 0.9);
  return null;
}
