// Ember Derby — boot + fixed-step loop + screens.
// Logical area 1280x720; the renderer scales to the window. ?seed=N picks a
// match seed; ?shot=cover|play|goal|fulltime stages a screenshot scene,
// paints it twice and sets window.__shotReady.

import { FIELD, STEP } from './config.js';
import { createAudio } from './audio.js';
import { ACTION, createInput } from './input.js';
import { draw } from './render.js';
import { buildShot } from './shots.js';
import { PHASE, createState, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) ? seedParam : 7;
const shotName = params.get('shot');

const audio = createAudio();
let state = createState(seed);
let screen = 'title';

const input = createInput(canvas, (clientX, clientY) => {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / FIELD.w, rect.height / FIELD.h);
  const ox = (rect.width - FIELD.w * scale) / 2;
  const oy = (rect.height - FIELD.h * scale) / 2;
  return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
});

// The live handle playtests use: screen, phase, clock, score, controlled
// player and ball, so a headless driver can watch a match unfold.
window.__soccer = {
  screen: 'title',
  phase: 'kickoff',
  clock: '02:00',
  score: '0-0',
  controlled: null,
  controlledPos: null,
  ballOwner: null,
  ball: { x: 0, y: 0 },
};

function syncHandle() {
  const handle = window.__soccer;
  handle.screen = screen;
  handle.phase = state.phase;
  handle.clock = Math.ceil(state.clock);
  handle.score = `${state.score.home}-${state.score.away}`;
  handle.controlled = state.controlled ? `#${state.controlled.num}` : null;
  handle.controlledPos = state.controlled ? { x: Math.round(state.controlled.x), y: Math.round(state.controlled.y) } : null;
  handle.ballOwner = state.ball.owner ? `${state.ball.owner.team}#${state.ball.owner.num}` : null;
  handle.ball = { x: Math.round(state.ball.x), y: Math.round(state.ball.y) };
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}

function renderFrame() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = Math.min(canvas.width / FIELD.w, canvas.height / FIELD.h);
  const ox = (canvas.width - FIELD.w * scale) / 2;
  const oy = (canvas.height - FIELD.h * scale) / 2;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0d1a12';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  draw(ctx, state, screen);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function playEventSounds() {
  for (const event of state.events) {
    if (event.type === 'goal') {
      audio.cheer();
      audio.whistle(false);
      announce(`Goal! ${event.team === 'home' ? 'Ember Foxes' : 'Azure Sharks'} score. ${state.score.home} - ${state.score.away}`);
    } else if (event.type === 'fulltime') {
      audio.whistle(true);
      announce(`Full time. Ember Foxes ${state.score.home}, Azure Sharks ${state.score.away}.`);
    } else if (event.type === 'bounce') {
      audio.bounce();
    } else if (event.type === 'pass' || event.type === 'shot' || event.type === 'clear') {
      audio.kick();
    } else if (event.type === 'tackle') {
      audio.bounce();
    }
  }
  audio.setCrowd(state.excitement);
}

function startMatch() {
  state = createState(seed);
  screen = 'play';
  audio.unlock();
  audio.click();
  announce('Kick-off. Ember Foxes to start.');
}

function restartMatch() {
  state = createState((Math.random() * 1e9) | 0);
  screen = 'play';
  audio.unlock();
  audio.click();
  announce('New match. Kick-off.');
}

// A screen change spends the frame's actions: starting the game must not
// also pass, and restarting must not also shoot.
function handleScreenActions(actions) {
  if (screen === 'title' && (actions.shoot || actions.pass)) {
    startMatch();
    return true;
  }
  if (screen === 'over' && (actions.restart || actions.shoot || actions.pass)) {
    restartMatch();
    return true;
  }
  if (screen === 'play' && actions.pause) {
    screen = 'paused';
    audio.click();
    return true;
  }
  if (screen === 'paused' && (actions.pause || actions.shoot || actions.pass)) {
    screen = 'play';
    audio.click();
    return true;
  }
  return false;
}

let lastNow = performance.now();
let accumulator = 0;
let firstFrame = true;

function frame(now) {
  const dt = Math.min(0.25, (now - lastNow) / 1000);
  lastNow = now;
  const actions = input.takeActions();
  const move = input.moveVector();

  if (actions.mute) {
    audio.setMuted(!audio.isMuted());
  }
  if (actions.shoot || actions.pass) audio.unlock();

  const spent = handleScreenActions(actions);

  if (screen === 'play' && !spent) {
    accumulator += dt;
    let stepped = false;
    let first = true;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const human = first
        ? {
            move,
            sprint: input.sprint(),
            pass: actions.pass,
            shoot: actions.shoot,
            charge: actions.charge,
            shootTarget: actions.shootTarget,
          }
        : { move, sprint: input.sprint(), pass: false, shoot: false, charge: 0, shootTarget: null };
      stepWorld(state, human, STEP);
      first = false;
      stepped = true;
    }
    if (stepped) playEventSounds();
    if (state.phase === PHASE.FULLTIME) screen = 'over';
  } else if (screen === 'title' || screen === 'over') {
    // Idle drift behind the screens: the crowd still breathes.
    state.time += dt;
    accumulator = 0;
  } else {
    accumulator = 0;
  }

  syncHandle();
  renderFrame();
  if (firstFrame) {
    firstFrame = false;
    announce('Ember Derby. Press Space or click to kick off.');
  }
  requestAnimationFrame(frame);
}

function stageShot(name) {
  state = buildShot(name, seed);
  screen = name === 'fulltime' ? 'over' : 'play';
  syncHandle();
  renderFrame();
  renderFrame();
  window.__shotReady = true;
}

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play') screen = 'paused';
});
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });

resize();
if (shotName) {
  stageShot(shotName);
} else {
  requestAnimationFrame((now) => {
    lastNow = now;
    requestAnimationFrame(frame);
  });
}
