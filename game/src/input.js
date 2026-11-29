// Mouse and keyboard input. A click means something different per tool, so this file
// owns the whole gesture: press, drag, release. One-shot presses (pause, reset, tool
// keys) are queued as flags and taken once by the loop, so a press between two frames
// is never lost and never counted twice.
import { TOOL_KEYS, TOOLS } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_SHAKE = 8;
export const ACTION_GUST = 16;
export const ACTION_MUTE = 32;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESET = new Set(['KeyR']);
const SHAKE = new Set(['KeyQ']);
const GUST = new Set(['KeyW']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas, toField, world, onToolChange, sound) {
  let actions = 0;
  let mouse = { x: 0, y: 0, down: false };
  let drag = { active: false, x0: 0, y0: 0, x1: 0, y1: 0, startPoint: null };
  let grabbed = null;
  let grabOffset = { x: 0, y: 0 };

  function fieldPos(event) {
    return toField(event.clientX, event.clientY);
  }

  function setTool(name) {
    world.tool = name;
    drag.active = false;
    grabbed = null;
    onToolChange(name);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (RESET.has(event.code)) actions |= ACTION_RESET;
    else if (SHAKE.has(event.code)) actions |= ACTION_SHAKE;
    else if (GUST.has(event.code)) actions |= ACTION_GUST;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
    else {
      for (const [tool, key] of Object.entries(TOOL_KEYS)) {
        if (event.code === `Digit${key}`) setTool(tool);
      }
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    mouse.down = false;
    drag.active = false;
    grabbed = null;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const pos = fieldPos(event);
    mouse = { x: pos.x, y: pos.y, down: true };
    canvas.setPointerCapture(event.pointerId);
    const tool = world.tool;
    if (tool === TOOLS.move) {
      const p = world.engine.pointAt(pos.x, pos.y, 26) ?? world.engine.ballAt(pos.x, pos.y)?.p ?? null;
      if (p) {
        grabbed = p;
        grabOffset = { x: p.x - pos.x, y: p.y - pos.y };
      }
      return;
    }
    if (tool === TOOLS.ball) {
      world.spawnBall(pos.x, pos.y);
      return;
    }
    if (tool === TOOLS.wheel) {
      world.spawnWheel(pos.x, pos.y);
      return;
    }
    if (tool === TOOLS.crate) {
      world.spawnCrate(pos.x, pos.y);
      return;
    }
    if (tool === TOOLS.erase) {
      world.eraseAt(pos.x, pos.y);
      return;
    }
    if (tool === TOOLS.pin) {
      world.togglePin(pos.x, pos.y);
      return;
    }
    if (tool === TOOLS.blast) {
      world.blastAt(pos.x, pos.y);
      if (sound) sound.blast();
      return;
    }
    if (tool === TOOLS.beam || tool === TOOLS.rope) {
      const start = world.engine.pointAt(pos.x, pos.y, 22) ?? world.spawnPoint(pos.x, pos.y);
      drag = { active: true, x0: start ? start.x : pos.x, y0: start ? start.y : pos.y, x1: pos.x, y1: pos.y, startPoint: start };
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const pos = fieldPos(event);
    mouse.x = pos.x;
    mouse.y = pos.y;
    if (drag.active) {
      drag.x1 = pos.x;
      drag.y1 = pos.y;
    }
    if (grabbed) {
      grabbed.x = pos.x + grabOffset.x;
      grabbed.y = pos.y + grabOffset.y;
      grabbed.ox = grabbed.x;
      grabbed.oy = grabbed.y;
    }
  });

  canvas.addEventListener('pointerup', (event) => {
    const pos = fieldPos(event);
    mouse.down = false;
    if (grabbed) {
      grabbed = null;
      return;
    }
    if (drag.active) {
      drag.active = false;
      const tool = world.tool;
      if (tool !== TOOLS.beam && tool !== TOOLS.rope) return;
      const start = drag.startPoint;
      if (!start || start.dead) return;
      const end = world.engine.pointAt(pos.x, pos.y, 22);
      const dist = Math.hypot(pos.x - start.x, pos.y - start.y);
      if (dist < 18) return;
      const target = end ?? world.spawnPoint(pos.x, pos.y);
      if (!target) return;
      if (tool === TOOLS.beam) world.spawnBeam(start, target);
      else world.spawnRope(start, target);
    }
  });

  return {
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    get mouse() {
      return mouse;
    },
    get drag() {
      return drag.active ? drag : null;
    },
    setTool,
  };
}
