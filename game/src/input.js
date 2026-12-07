// Ember Derby — keyboard + mouse input.
// WASD/arrows move; Space passes; J/Enter/click shoots (hold to charge, click
// shoots toward the pointer); Shift sprints; P pauses; R restarts; M mutes.
// Pass/shoot/pause/restart/mute are edge-triggered bits: takeActions() drains
// them once per frame, so a frame that runs several fixed steps spends them
// on the first step only. Movement is level-triggered and read every step.

export const ACTION = {
  PASS: 1,
  SHOOT: 2,
  PAUSE: 4,
  RESTART: 8,
  MUTE: 16,
};

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas, toLogical) {
  const held = new Set();
  let queued = 0;
  let shootCharge = 0;
  let shootStartedAt = 0;
  let shootTarget = null;
  let pointerDownAt = 0;
  let pointerTarget = null;
  let sprintHeld = false;

  function press(code) {
    if (code === 'Space') queued |= ACTION.PASS;
    else if (code === 'KeyJ' || code === 'Enter') {
      if (shootStartedAt === 0) shootStartedAt = performance.now();
    } else if (code === 'KeyP') queued |= ACTION.PAUSE;
    else if (code === 'KeyR') queued |= ACTION.RESTART;
    else if (code === 'KeyM') queued |= ACTION.MUTE;
  }

  function release(code) {
    if ((code === 'KeyJ' || code === 'Enter') && shootStartedAt !== 0) {
      shootCharge = Math.min(0.6, (performance.now() - shootStartedAt) / 1000);
      shootStartedAt = 0;
      queued |= ACTION.SHOOT;
    }
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') sprintHeld = true;
    press(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      sprintHeld = !held.has('ShiftLeft') && !held.has('ShiftRight') ? false : sprintHeld;
      if (!held.has('ShiftLeft') && !held.has('ShiftRight')) sprintHeld = false;
    }
    release(event.code);
  }

  function onPointerDown(event) {
    if (pointerDownAt !== 0) return;
    pointerDownAt = performance.now();
    pointerTarget = toLogical ? toLogical(event.clientX, event.clientY) : { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event) {
    if (pointerDownAt === 0) return;
    shootCharge = Math.min(0.6, (performance.now() - pointerDownAt) / 1000);
    pointerDownAt = 0;
    shootTarget = pointerTarget;
    pointerTarget = null;
    queued |= ACTION.SHOOT;
  }

  const hasDocument = typeof document !== 'undefined' && canvas;
  if (hasDocument) {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
  }

  return {
    // Held movement vector, normalised, from WASD/arrows.
    moveVector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    sprint() {
      return sprintHeld;
    },
    // Drain the edge-triggered bits once. A shoot also carries its charge
    // (seconds held, capped at 0.6) and, for a click, its target point.
    takeActions() {
      const bits = queued;
      queued = 0;
      const out = {
        pass: Boolean(bits & ACTION.PASS),
        shoot: Boolean(bits & ACTION.SHOOT),
        pause: Boolean(bits & ACTION.PAUSE),
        restart: Boolean(bits & ACTION.RESTART),
        mute: Boolean(bits & ACTION.MUTE),
        charge: shootCharge,
        shootTarget,
      };
      shootCharge = 0;
      shootTarget = null;
      return out;
    },
    // Seconds the shoot key/button has been held so far (max 0.6), for the
    // stamina bar / power meter while the player winds up.
    charge() {
      if (shootStartedAt !== 0) return Math.min(0.6, (performance.now() - shootStartedAt) / 1000);
      if (pointerDownAt !== 0) return Math.min(0.6, (performance.now() - pointerDownAt) / 1000);
      return 0;
    },
    // Test / headless hook: queue an action bit without a real key event.
    queue(bit) {
      queued |= bit;
    },
  };
}
