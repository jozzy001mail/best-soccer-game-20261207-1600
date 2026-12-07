// Ember Derby — everything on screen: striped pitch and markings, goals with
// nets, the crowd ring, players, the ball, the scoreboard, and the title /
// paused / full-time screens. Draws in logical 1280x720 space; main.js
// scales the canvas to the window.

import { FIELD, GOAL, PALETTE, PITCH, TEAMS, goalCenterY, goalMouth } from './config.js';
import { clockText, resultText } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx, state) {
  // Stripes.
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = PALETTE.stripes[i % 2];
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Boards.
  ctx.strokeStyle = PALETTE.board;
  ctx.lineWidth = 10;
  ctx.strokeRect(PITCH.x - 5, PITCH.y - 5, PITCH.w + 10, PITCH.h + 10);

  // Markings.
  ctx.strokeStyle = PALETTE.line;
  ctx.fillStyle = PALETTE.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty + six-yard boxes, spots and arcs, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 110), PITCH.y + PITCH.h / 2 - 150, 110, 300);
    ctx.strokeRect(Math.min(x0, x0 + dir * 55), PITCH.y + PITCH.h / 2 - 90, 55, 180);
    ctx.beginPath();
    ctx.arc(x0 + dir * 150, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0 + dir * 150, PITCH.y + PITCH.h / 2, 90, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const mouth = goalMouth();
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    const gx = x0 + dir * GOAL.depth;
    // Net: pale mesh.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(x0, gx), mouth.top, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.min(x0, gx) + (GOAL.depth / 4) * i, mouth.top);
      ctx.lineTo(Math.min(x0, gx) + (GOAL.depth / 4) * i, mouth.bottom);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.min(x0, gx), mouth.top + (GOAL.mouth / 6) * i);
      ctx.lineTo(Math.max(x0, gx), mouth.top + (GOAL.mouth / 6) * i);
      ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    for (const py of [mouth.top, mouth.bottom]) {
      ctx.beginPath();
      ctx.arc(x0, py, GOAL.post, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, mouth.top);
    ctx.lineTo(x0, mouth.bottom);
    ctx.stroke();
  }
}

function drawCrowd(ctx, state) {
  // A ring of dots around the boards that jumps when the crowd erupts.
  const t = state.time;
  const jump = state.excitement;
  let i = 0;
  const dot = (x, y, colour) => {
    const lift = jump > 0 ? Math.abs(Math.sin(t * 7 + i * 1.7)) * jump * 9 : 0;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y - lift, 4.5, 0, Math.PI * 2);
    ctx.fill();
    i++;
  };
  const colours = ['#ffd21f', '#ff7a59', '#7ab8ff', '#ffffff', '#ff9ff3', '#7dff9e'];
  for (let x = PITCH.x - 34; x <= PITCH.x + PITCH.w + 34; x += 26) {
    dot(x, PITCH.y - 34, colours[i % colours.length]);
    dot(x, PITCH.y + PITCH.h + 34, colours[(i + 3) % colours.length]);
  }
  for (let y = PITCH.y - 8; y <= PITCH.y + PITCH.h + 8; y += 26) {
    dot(PITCH.x - 34, y, colours[(i + 1) % colours.length]);
    dot(PITCH.x + PITCH.w + 34, y, colours[(i + 4) % colours.length]);
  }
}

function drawPlayers(ctx, state) {
  const carrier = state.ball.owner;
  for (const p of state.players) {
    const team = TEAMS[p.team];
    const isGk = p.role === 'GK';
    const shirt = isGk ? team.gkShirt : team.shirt;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 12, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled player: gold ring + stamina bar.
    if (state.controlled === p) {
      ctx.strokeStyle = '#ffd21f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
      ctx.stroke();
      const w = 36;
      const frac = p.stamina / 100;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y + 22, w, 5);
      ctx.fillStyle = frac > 0.4 ? '#7dff9e' : '#ffb020';
      ctx.fillRect(p.x - w / 2, p.y + 22, w * frac, 5);
    }
    // Carrier: gold triangle above.
    if (carrier === p) {
      ctx.fillStyle = '#ffd21f';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30);
      ctx.lineTo(p.x - 7, p.y - 40);
      ctx.lineTo(p.x + 7, p.y - 40);
      ctx.closePath();
      ctx.fill();
    }
    // Shirt + head + number.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = team.skin;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 6, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 6);
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  const lift = Math.min(ball.z, 120);
  // Trail when it travels fast.
  if (speed > 400 && !ball.owner) {
    const steps = 5;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      ctx.fillStyle = `rgba(255,255,255,${0.25 * (1 - f)})`;
      ctx.beginPath();
      ctx.arc(ball.x - (ball.vx / speed) * 14 * i, ball.y - (ball.vy / speed) * 14 * i, 9 * (1 - f * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Ground shadow, shrinking as the ball rises.
  const shadowScale = 1 - lift / 240;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 6, 10 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted off the ground by its height.
  const by = ball.y - lift * 1.6;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, by, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - 5, by - 4, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + 5, by - 3, 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, state) {
  const w = 560;
  const h = 52;
  const x = (FIELD.w - w) / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(6,20,12,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px sans-serif';
  // Home chip + name.
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.beginPath();
  ctx.arc(x + 28, y + h / 2, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER', x + 46, y + h / 2);
  // Score.
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${state.score.home} - ${state.score.away}`, FIELD.w / 2, y + h / 2 + 1);
  // Away name + chip.
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('AZURE', x + w - 46, y + h / 2);
  ctx.fillStyle = TEAMS.away.shirt;
  ctx.beginPath();
  ctx.arc(x + w - 28, y + h / 2, 10, 0, Math.PI * 2);
  ctx.fill();
  // Clock.
  ctx.fillStyle = '#ffd21f';
  ctx.font = 'bold 22px monospace, sans-serif';
  ctx.textAlign = 'center';
  const clock = state.phase === 'fulltime' ? 'FULL TIME' : clockText(state);
  ctx.fillText(clock, FIELD.w / 2, y + h + 24);
}

function drawBanner(ctx, text, sub) {
  ctx.fillStyle = 'rgba(6,20,12,0.72)';
  ctx.fillRect(0, FIELD.h / 2 - 78, FIELD.w, 156);
  ctx.fillStyle = '#ffd21f';
  ctx.font = 'bold 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, FIELD.w / 2, FIELD.h / 2 - 12);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(sub, FIELD.w / 2, FIELD.h / 2 + 52);
  }
}

function drawHint(ctx, state) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const controlled = state.controlled;
  const who = controlled ? `#${controlled.num}` : '';
  ctx.fillText(
    `WASD move · Space pass · J / click shoot (hold to charge) · Shift sprint · P pause · M mute — you are ${who} in red`,
    FIELD.w / 2,
    FIELD.h - 12,
  );
}

function drawOverlay(ctx, lines) {
  ctx.fillStyle = 'rgba(6,20,12,0.78)';
  ctx.fillRect(0, 0, FIELD.w, FIELD.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let y = FIELD.h / 2 - (lines.length - 1) * 34;
  for (const line of lines) {
    ctx.fillStyle = line.colour;
    ctx.font = line.font;
    ctx.fillText(line.text, FIELD.w / 2, y);
    y += 68;
  }
}

// Screens: title, play, paused, over. window.__shotReady is NOT set here.
export function draw(ctx, state, screen) {
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, FIELD.w, FIELD.h);
  drawCrowd(ctx, state);
  drawPitch(ctx, state);
  drawGoals(ctx);
  drawPlayers(ctx, state);
  drawBall(ctx, state);
  drawScoreboard(ctx, state);

  if (screen === 'play') {
    if (state.phase === 'goal') {
      const scorer = state._lastGoalTeam ? TEAMS[state._lastGoalTeam].name.toUpperCase() : '';
      drawBanner(ctx, 'GOAL!', `${scorer} — ${state.score.home} : ${state.score.away}`);
    } else if (state.phase === 'kickoff' && !state.started) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${TEAMS[state.kickoffTeam].name} to kick off — Space to pass`, FIELD.w / 2, FIELD.h - 44);
    }
    drawHint(ctx, state);
  } else if (screen === 'title') {
    drawOverlay(ctx, [
      { text: 'EMBER DERBY', font: 'bold 76px sans-serif', colour: '#ffd21f' },
      { text: 'Five-a-side street soccer — Ember Foxes vs Azure Sharks', font: 'bold 24px sans-serif', colour: '#ffffff' },
      { text: 'WASD move · Space pass · J / click shoot · Shift sprint · P pause', font: '20px sans-serif', colour: '#cfe8d4' },
      { text: 'Press SPACE or click to kick off — two minutes, most goals wins', font: '20px sans-serif', colour: '#cfe8d4' },
    ]);
  } else if (screen === 'paused') {
    drawOverlay(ctx, [
      { text: 'PAUSED', font: 'bold 64px sans-serif', colour: '#ffffff' },
      { text: 'Press P to carry on', font: '22px sans-serif', colour: '#cfe8d4' },
    ]);
  } else if (screen === 'over') {
    drawOverlay(ctx, [
      { text: 'FULL TIME', font: 'bold 64px sans-serif', colour: '#ffd21f' },
      { text: resultText(state), font: 'bold 30px sans-serif', colour: '#ffffff' },
      { text: `Ember Foxes ${state.score.home} — ${state.score.away} Azure Sharks`, font: 'bold 28px sans-serif', colour: '#ffffff' },
      { text: 'Press R or Space to play again', font: '20px sans-serif', colour: '#cfe8d4' },
    ]);
  }
}
