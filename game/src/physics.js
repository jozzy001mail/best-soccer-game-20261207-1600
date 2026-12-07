// Ember Derby — ball physics: lift, gravity, friction, boards, posts, goals.
// The ball rides ahead of its carrier while owned; once loose it is pure
// physics until a player traps it or it crosses a goal line.

import { BALL, GOAL, PITCH, goalMouth } from './config.js';

const GRAVITY = 900;
// Lift velocity scale: a fully charged shot rises on a visible arc (peak
// ~30px) yet is back under the 60px crossbar limit by the time it reaches
// the line, so charged shots score instead of sailing over.
const LIFT_SCALE = 5;

export function makeBall() {
  return { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null };
}

// Kick the ball from (x, y) toward (tx, ty) at speed px/s, with lift 0..1
// (fraction of a full charge). Returns the ball.
export function kick(ball, x, y, tx, ty, speed, lift) {
  const dx = tx - x;
  const dy = ty - y;
  const len = Math.hypot(dx, dy) || 1;
  ball.x = x;
  ball.y = y;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = lift * BALL.shotLift * LIFT_SCALE;
  ball.owner = null;
  return ball;
}

function postBounce(ball, px, py) {
  const dx = ball.x - px;
  const dy = ball.y - py;
  const dist = Math.hypot(dx, dy);
  const min = BALL.radius + GOAL.post;
  if (dist >= min || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot >= 0) return false;
  ball.vx -= 2 * dot * nx;
  ball.vy -= 2 * dot * ny;
  ball.vx *= BALL.postBounce;
  ball.vy *= BALL.postBounce;
  ball.x = px + nx * min;
  ball.y = py + ny * min;
  return true;
}

// Step a loose ball one frame. Returns 'home' | 'away' when a goal is
// scored, 'bounce' when it hits a board or post, null otherwise.
export function stepBall(ball, dt) {
  if (ball.owner) return null;
  const mouth = goalMouth();
  const speed = Math.hypot(ball.vx, ball.vy);

  // Height: lift, then gravity pulls it back to the ground.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Ground friction only bites while the ball is on the ground; a ball in
  // the air keeps almost all of its pace.
  const drag = ball.z <= 0 ? BALL.friction : 0.995;
  const keep = Math.pow(drag, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (Math.hypot(ball.vx, ball.vy) < 6 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  let bounced = false;
  const left = PITCH.x;
  const right = PITCH.x + PITCH.w;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.h;
  const inMouth = ball.y > mouth.top && ball.y < mouth.bottom;

  // Goal-line test first: inside the mouth and under the bar, crossing the
  // line is a goal. Home attacks right, away attacks left.
  if (ball.x - BALL.radius < left && inMouth && ball.z < 60) return 'away';
  if (ball.x + BALL.radius > right && inMouth && ball.z < 60) return 'home';

  // Boards: the ball stays in play everywhere except the goal mouths.
  if (ball.x - BALL.radius < left && !(inMouth && ball.z < 60)) {
    ball.x = left + BALL.radius;
    ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
    bounced = true;
  }
  if (ball.x + BALL.radius > right && !(inMouth && ball.z < 60)) {
    ball.x = right - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
    bounced = true;
  }
  if (ball.y - BALL.radius < top) {
    ball.y = top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
    bounced = true;
  }
  if (ball.y + BALL.radius > bottom) {
    ball.y = bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
    bounced = true;
  }

  // Over the bar or into the net's back: stop it drifting past the goal.
  if (ball.x < left - GOAL.depth) {
    ball.x = left - GOAL.depth;
    ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
    bounced = true;
  }
  if (ball.x > right + GOAL.depth) {
    ball.x = right + GOAL.depth;
    ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
    bounced = true;
  }

  // Posts: the four mouth corners.
  for (const px of [left, right]) {
    for (const py of [mouth.top, mouth.bottom]) {
      if (postBounce(ball, px, py)) bounced = true;
    }
  }

  return bounced ? 'bounce' : null;
}

// Try to trap a loose ball: within reach, low enough, and not too hot for
// the player. A goalkeeper facing a ball over 700 px/s only saves it within
// 16 px — corner shots beat him, central ones are his. Returns true on a trap.
export function tryTrap(ball, player) {
  if (ball.owner) return false;
  // A player who has just kicked cannot trap their own pass or shot back:
  // the ball needs a beat to leave their feet.
  if (player.kickCooldown > 0.2) return false;
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ball.vx, ball.vy);
  if (ball.z > BALL.trapRadius) return false;
  if (player.role === 'GK') {
    if (speed > 700 && dist > 16) return false;
    if (dist > BALL.trapRadius) return false;
  } else {
    if (speed > 560) return false;
    if (dist > BALL.trapRadius) return false;
  }
  ball.owner = player;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  player.holdTime = 0;
  return true;
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}
