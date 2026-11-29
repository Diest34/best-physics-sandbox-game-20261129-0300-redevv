// Tumbleworks — a 2D physics sandbox. Every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window.

export const FIELD = { width: 1280, height: 720, groundY: 648 };

/** Fixed simulation step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many times constraints are relaxed per step. */
export const ITERATIONS = 8;

export const PHYSICS = {
  gravity: 900, // px/s^2 at gravity slider 1.0
  airDrag: 0.999,
  groundFriction: 0.82,
  wallBounce: 0.35,
  ballBounce: 0.55,
  /** A bar snaps when stretched past this multiple of its rest length. */
  barBreakStrain: 1.35,
  /** A rope snaps when stretched past this multiple of its rest length. */
  ropeBreakStrain: 1.6,
  maxPoints: 400,
  maxLinks: 600,
};

export const TOOLS = {
  move: 'move',
  beam: 'beam',
  ball: 'ball',
  wheel: 'wheel',
  rope: 'rope',
  crate: 'crate',
  pin: 'pin',
  blast: 'blast',
  erase: 'erase',
};

export const TOOL_ORDER = ['move', 'beam', 'ball', 'wheel', 'rope', 'crate', 'pin', 'blast', 'erase'];

export const TOOL_LABELS = {
  move: 'Grab',
  beam: 'Beam',
  ball: 'Ball',
  wheel: 'Wheel',
  rope: 'Rope',
  crate: 'Crate',
  pin: 'Pin',
  blast: 'Blast',
  erase: 'Erase',
};

export const TOOL_KEYS = { move: '1', beam: '2', ball: '3', wheel: '4', rope: '5', crate: '6', pin: '7', blast: '8', erase: '9' };

export const TOOL_HINTS = {
  move: 'Drag parts around. Drag a pinned point to move a whole structure.',
  beam: 'Click a point (or empty space) and drag to another point to join them with a wooden beam.',
  ball: 'Click to drop a bouncy ball.',
  wheel: 'Click to drop a rolling wheel.',
  rope: 'Click and drag between two points to string a rope.',
  crate: 'Click to drop a wooden crate.',
  pin: 'Click a point to pin it in the air — or unpin it.',
  blast: 'Click to set off a blast that throws everything nearby.',
  erase: 'Click a part to remove it.',
};

export const PALETTE = {
  skyTop: '#7ec8f7',
  skyBottom: '#dff3ff',
  sun: '#ffd94d',
  cloud: '#ffffff',
  hillFar: '#9ccb8f',
  hillNear: '#7fb873',
  ground: '#8a6b46',
  groundTop: '#69a84f',
  grid: 'rgba(255,255,255,0.10)',
  beam: '#b07a3e',
  beamEdge: '#7d5426',
  rope: '#e8d9a0',
  ball: '#e5534b',
  ball2: '#4fc3f7',
  wheel: '#37474f',
  wheelHub: '#ffb300',
  crate: '#c98f4e',
  pin: '#ff5252',
  star: '#ffd94d',
  text: '#22303c',
  panel: 'rgba(255,255,255,0.88)',
  accent: '#2b7cd3',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The star hangs this high above the ground; touch it with any part to collect it. */
export const STAR = { x: 640, y: 190, radius: 26 };

export const BEST_KEY = 'tumbleworks.best-height';
export const STARS_KEY = 'tumbleworks.stars';
