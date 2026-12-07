// Ember Derby — headless end-to-end test (38 checks): kick-off, clock holds
// until first touch, passing, a tap-in goal, goal celebration into the next
// kick-off, tackling, stamina, a full AI match to full time, determinism,
// all four shot scenes, and the ball staying in the boards.
// Run: node test-playthrough.mjs

import { PITCH, STEP } from './game/src/config.js';
import { buildShot } from './game/src/shots.js';
import { draw } from './game/src/render.js';
import { clockText, createState, doPass, doShoot, PHASE, playerBy, setupKickoff, stepWorld } from './game/src/world.js';

let passed = 0;
let failed = 0;
const failures = [];
function check(cond, label) {
  if (cond) {
    passed++;
    console.log(`PASS  ${label}`);
  } else {
    failed++;
    failures.push(label);
    console.log(`FAIL  ${label}`);
  }
}

const IDLE = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, charge: 0, shootTarget: null };
const step = (state, human, n = 1) => {
  for (let i = 0; i < n; i++) stepWorld(state, human, STEP);
};

// A stub canvas context: every method a no-op, every property settable.
function stubCtx() {
  return new Proxy(
    {},
    {
      get: () => () => undefined,
      set: () => true,
    },
  );
}

// Run a full AI match (no human) to full time. Returns the state, step
// count, event tallies, and whether the ball ever left the boards.
function runMatch(seed) {
  const state = createState(seed);
  let steps = 0;
  let ballOut = false;
  const events = { pass: 0, shot: 0, tackle: 0, goal: 0 };
  while (state.phase !== PHASE.FULLTIME && steps < 30000) {
    stepWorld(state, null, STEP);
    steps++;
    for (const e of state.events) {
      if (events[e.type] !== undefined) events[e.type]++;
    }
    if (
      state.ball.x < PITCH.x - 30 || state.ball.x > PITCH.x + PITCH.w + 30 ||
      state.ball.y < PITCH.y - 9 || state.ball.y > PITCH.y + PITCH.h + 9
    ) ballOut = true;
  }
  return { state, steps, ballOut, events };
}

// --- 1. Kick-off -----------------------------------------------------------
const s0 = createState(7);
check(s0.phase === PHASE.KICKOFF, '1 kick-off: phase is kickoff');
check(s0.score.home === 0 && s0.score.away === 0, '2 kick-off: score is 0-0');
check(s0.clock === 120 && clockText(s0) === '02:00', '3 kick-off: clock is 02:00');
check(s0.ball.owner === playerBy(s0, 'home', 3), '4 kick-off: home #9 owns the ball at centre');
check(s0.kickoffTeam === 'home', '5 kick-off: Ember Foxes kick off');
check(s0.controlled === playerBy(s0, 'home', 3), '6 kick-off: human controls home #9');
check(s0.players.length === 10, '7 kick-off: 5v5, ten players');

// --- 2. Clock holds until first touch --------------------------------------
const sClock = createState(7);
step(sClock, null, 5);
check(sClock.phase === PHASE.KICKOFF && sClock.clock === 120, '8 clock holds before the first touch (5 steps)');
step(sClock, null, 60);
check(sClock.phase === PHASE.PLAY && sClock.started, '9 clock starts after the kick-off tap-back');
check(sClock.clock < 120, '10 clock ticks once play has started');

// --- 3. Pass finds its man --------------------------------------------------
const sPass = createState(7);
setupKickoff(sPass, 'home');
sPass.phase = PHASE.PLAY;
sPass.started = true;
const passer = playerBy(sPass, 'home', 3);
const receiver = playerBy(sPass, 'home', 4);
passer.x = 580; passer.y = 455; passer.fx = 1; passer.fy = 0;
receiver.x = 730; receiver.y = 455; receiver.fx = 1; receiver.fy = 0;
sPass.ball.owner = passer;
sPass.ball.x = passer.x + 22; sPass.ball.y = passer.y;
sPass.controlled = passer;
doPass(sPass, passer, receiver);
let trappedBy = null;
for (let i = 0; i < 90 && !trappedBy; i++) {
  stepWorld(sPass, IDLE, STEP);
  if (sPass.ball.owner) trappedBy = sPass.ball.owner;
}
check(trappedBy !== null && trappedBy.team === 'home', '11 pass: a Fox traps the pass');
check(trappedBy === receiver, '12 pass: it finds its man, home #11');

// --- 4. Tap-in goal ----------------------------------------------------------
const sGoal = createState(7);
setupKickoff(sGoal, 'home');
sGoal.phase = PHASE.PLAY;
sGoal.started = true;
const striker = playerBy(sGoal, 'home', 3);
striker.x = 1100; striker.y = 330; striker.fx = 1; striker.fy = 0;
sGoal.ball.owner = striker;
sGoal.ball.x = striker.x + 22; sGoal.ball.y = striker.y;
sGoal.controlled = striker;
doShoot(sGoal, striker, 0.6, { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2 - 70 });
let goalScored = false;
for (let i = 0; i < 120 && !goalScored; i++) {
  stepWorld(sGoal, null, STEP);
  if (sGoal.score.home === 1) goalScored = true;
}
check(goalScored, '13 tap-in: a charged shot to the top corner scores');
check(sGoal.phase === PHASE.GOAL && sGoal.goalTimer > 0, '14 goal: celebration phase with the timer running');
const clockAtGoal = sGoal.clock;
step(sGoal, null, 60);
check(sGoal.clock === clockAtGoal && sGoal.phase === PHASE.GOAL, '15 goal: the clock freezes during the celebration');
let phaseAfterGoal = sGoal.phase;
for (let i = 0; i < 200 && phaseAfterGoal === PHASE.GOAL; i++) {
  stepWorld(sGoal, null, STEP);
  phaseAfterGoal = sGoal.phase;
}
check(phaseAfterGoal === PHASE.KICKOFF, '16 goal: celebration ends in a new kick-off');
check(sGoal.kickoffTeam === 'away', '17 goal: the conceding team (Azure) kicks off');
check(sGoal.score.home === 1 && sGoal.score.away === 0, '18 goal: the score survives the restart');

// --- 5. Tackle ---------------------------------------------------------------
const sTackle = createState(7);
setupKickoff(sTackle, 'home');
sTackle.phase = PHASE.PLAY;
sTackle.started = true;
const carrier = playerBy(sTackle, 'home', 3);
carrier.x = 700; carrier.y = 360; carrier.fx = 1; carrier.fy = 0;
carrier.holdTime = 0;
sTackle.ball.owner = carrier;
sTackle.ball.x = carrier.x + 22; sTackle.ball.y = carrier.y;
sTackle.controlled = carrier;
const defender = playerBy(sTackle, 'away', 3);
defender.x = 715; defender.y = 360;
step(sTackle, null, 3);
check(sTackle.ball.owner === defender, '19 tackle: a Shark within 30px wins the ball');

// --- 6. Stamina ---------------------------------------------------------------
const sStam = createState(7);
const sprinter = playerBy(sStam, 'home', 3);
const sprintHuman = { move: { x: 0, y: -1 }, sprint: true, pass: false, shoot: false, charge: 0, shootTarget: null };
step(sStam, sprintHuman, 60);
check(sprinter.stamina < 99, `20 sprint: stamina drains while sprinting (${sprinter.stamina.toFixed(1)})`);
const drained = sprinter.stamina;
step(sStam, IDLE, 120);
check(sprinter.stamina > drained, `21 stamina: rest refills it (${drained.toFixed(1)} -> ${sprinter.stamina.toFixed(1)})`);

// --- 7. A full AI match -------------------------------------------------------
const match = runMatch(7);
check(match.state.phase === PHASE.FULLTIME, '22 full match: reaches full time');
check(match.state.clock === 0, '23 full match: clock reads 0:00');
check(!match.ballOut, '24 full match: the ball stays in the boards');
check(match.events.pass > 0, `25 full match: passes happen (${match.events.pass})`);
check(match.events.shot > 0, `26 full match: shots happen (${match.events.shot})`);
check(match.events.tackle > 0, `27 full match: tackles happen (${match.events.tackle})`);

// --- 8. Determinism ------------------------------------------------------------
const replayA = runMatch(7);
const replayB = runMatch(7);
check(
  replayA.state.score.home === replayB.state.score.home &&
    replayA.state.score.away === replayB.state.score.away &&
    replayA.state.log.length === replayB.state.log.length,
  `28 determinism: seed 7 replays the same match (${replayA.state.score.home}-${replayA.state.score.away}, ${replayA.state.log.length} log lines)`,
);

// --- 9. Goal life: 12 seeded matches ------------------------------------------
let totalGoals = 0;
let matchesWithGoal = 0;
for (let seed = 1; seed <= 12; seed++) {
  const m = runMatch(seed);
  const goals = m.state.score.home + m.state.score.away;
  totalGoals += goals;
  if (goals > 0) matchesWithGoal++;
}
check(totalGoals >= 10, `29 goal life: ${totalGoals} goals across 12 seeded matches (>= 10)`);
check(matchesWithGoal >= 8, `30 goal life: ${matchesWithGoal}/12 matches have at least one goal (>= 8)`);
check(totalGoals <= 40, `31 goal life: not a goal-fest (${totalGoals} <= 40)`);

// --- 10. Shot scenes ------------------------------------------------------------
const cover = buildShot('cover', 7);
check(cover.score.home === 1 && cover.score.away === 0 && cover.clock === 72, '32 shot cover: 1-0 at 01:12, ball rising to the corner');
const play = buildShot('play', 7);
check(play.score.home === 0 && play.score.away === 0 && play.clock === 47, '33 shot play: 0-0 at 00:47, winger carrying');
const goalShot = buildShot('goal', 7);
check(goalShot.phase === PHASE.GOAL && goalShot.score.home === 2 && goalShot.score.away === 1, '34 shot goal: 2-1 in the GOAL! phase');
const full = buildShot('fulltime', 7);
const goalLines = full.log.filter((line) => line.includes('GOAL!')).length;
check(full.phase === PHASE.FULLTIME && full.score.home === 3 && full.score.away === 2, '35 shot fulltime: 3-2 at the whistle');
check(goalLines === 5 && full.log.some((line) => line.includes('FULL TIME')), '36 shot fulltime: log holds 5 goals + the full-time line');
check(
  cover.controlled === playerBy(cover, 'home', 3) &&
    play.controlled === playerBy(play, 'home', 3) &&
    goalShot.controlled === playerBy(goalShot, 'home', 3) &&
    full.controlled === playerBy(full, 'home', 3),
  '37 shots: home #9 is the controlled Fox in every scene',
);

// --- 11. Render smoke test (stub context, no browser) ---------------------------
try {
  const ctx = stubCtx();
  draw(ctx, cover, 'play');
  draw(ctx, goalShot, 'play');
  draw(ctx, full, 'over');
  draw(ctx, createState(7), 'title');
  draw(ctx, createState(7), 'paused');
  check(true, '38 render: all screens draw without throwing (stub context)');
} catch (err) {
  check(false, `38 render: all screens draw without throwing (${err.message})`);
}

console.log(`\n${passed}/38 checks passed${failed > 0 ? ` — FAILED: ${failures.join('; ')}` : ''}`);
process.exit(failed === 0 ? 0 : 1);
