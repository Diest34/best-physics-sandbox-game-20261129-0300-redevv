// The physics engine: verlet points joined by bar and rope constraints, with circles
// (balls and wheels) as fat points. No library, no browser in here — pure numbers in,
// a world out — so the same code runs the game and the screenshot scenes.
//
// A point remembers where it was, not how fast it moves: velocity is (now - before),
// which makes gravity, collisions and dragging all fall out of one integration step.
// A bar holds two points at a fixed distance (a wooden beam); a rope only pulls when
// it is stretched (a slack rope does nothing). Bars snap when pulled too far, so a
// tower built too tall really does collapse instead of hanging in the air.
import { FIELD, ITERATIONS, PHYSICS } from './config.js';

export const LINK_BAR = 0;
export const LINK_ROPE = 1;

export const EVENT_BREAK = 1;
export const EVENT_BOUNCE = 2;
export const EVENT_LAND = 4;

let nextId = 1;

export function createPoint(x, y, radius = 4) {
  return { id: nextId++, x, y, ox: x, oy: y, pinned: false, r: radius, dead: false };
}

export function createLink(a, b, type = LINK_BAR, stiffness = 1) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { id: nextId++, a, b, rest: Math.hypot(dx, dy), type, stiffness, broken: false };
}

export function createEngine() {
  const points = [];
  const links = [];
  const balls = []; // { p, r, kind: 'ball' | 'wheel', angle, spin, color }
  let gravity = PHYSICS.gravity;
  let wind = 0;
  let time = 0;

  function addPoint(p) {
    points.push(p);
    return p;
  }

  function addLink(l) {
    links.push(l);
    return l;
  }

  function addBall(p, radius, kind, color) {
    p.r = radius;
    const ball = { p, r: radius, kind, angle: 0, spin: 0, color };
    balls.push(ball);
    return ball;
  }

  function removePoint(p) {
    p.dead = true;
    for (const l of links) if (l.a === p || l.b === p) l.broken = true;
    const bi = balls.findIndex((b) => b.p === p);
    if (bi !== -1) balls.splice(bi, 1);
  }

  function livePoints() {
    return points.filter((p) => !p.dead);
  }

  function liveLinks() {
    return links.filter((l) => !l.broken);
  }

  function pointAt(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const p of points) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function ballAt(x, y) {
    for (const b of balls) {
      if (Math.hypot(b.p.x - x, b.p.y - y) <= b.r + 6) return b;
    }
    return null;
  }

  function integrate(dt) {
    const g = gravity * dt * dt;
    const w = wind * dt * dt;
    for (const p of points) {
      if (p.dead || p.pinned) continue;
      const vx = (p.x - p.ox) * PHYSICS.airDrag;
      const vy = (p.y - p.oy) * PHYSICS.airDrag;
      p.ox = p.x;
      p.oy = p.y;
      p.x += vx + w;
      p.y += vy + g;
    }
  }

  function satisfyLinks() {
    for (const l of links) {
      if (l.broken) continue;
      const { a, b } = l;
      if (a.dead || b.dead) {
        l.broken = true;
        continue;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - l.rest) / dist;
      // A rope only pulls when stretched; a bar pushes and pulls.
      if (l.type === LINK_ROPE && diff < 0) continue;
      const k = l.stiffness * 0.5;
      const ox = dx * diff * k;
      const oy = dy * diff * k;
      const aFree = a.pinned ? 0 : 1;
      const bFree = b.pinned ? 0 : 1;
      const sum = aFree + bFree;
      if (sum === 0) continue;
      a.x += (ox * 2 * aFree) / sum;
      a.y += (oy * 2 * aFree) / sum;
      b.x -= (ox * 2 * bFree) / sum;
      b.y -= (oy * 2 * bFree) / sum;
    }
  }

  function collide(dt) {
    let events = 0;
    for (const p of points) {
      if (p.dead || p.pinned) continue;
      // Ground.
      if (p.y + p.r > FIELD.groundY) {
        const impact = p.y - p.oy;
        p.y = FIELD.groundY - p.r;
        if (impact > 6) events |= EVENT_LAND;
        // Friction: kill some horizontal motion on a hard landing. Balls and wheels
        // roll, so they keep most of their speed; bare beam joints grip hard.
        const isBall = balls.some((b) => b.p === p);
        const grip = isBall ? 0.995 : PHYSICS.groundFriction;
        const vx = p.x - p.ox;
        p.ox = p.x - vx * grip;
        p.oy = p.y + (p.y - p.oy) * -PHYSICS.ballBounce * 0.4;
        if (Math.abs(p.y - p.oy) < 0.4) p.oy = p.y;
      }
      // Walls.
      if (p.x - p.r < 0) {
        p.x = p.r;
        p.ox = p.x + (p.x - p.ox) * PHYSICS.wallBounce;
      } else if (p.x + p.r > FIELD.width) {
        p.x = FIELD.width - p.r;
        p.ox = p.x + (p.x - p.ox) * PHYSICS.wallBounce;
      }
      // Ceiling.
      if (p.y - p.r < 0) {
        p.y = p.r;
        p.oy = p.y + (p.y - p.oy) * PHYSICS.wallBounce;
      }
    }
    // Balls and wheels against beams: a ball dropped on a bridge rests on it, and a
    // car can climb a ramp instead of passing through it.
    for (const b of balls) {
      const p = b.p;
      if (p.dead || p.pinned) continue;
      for (const l of links) {
        if (l.broken || l.type === LINK_ROPE) continue;
        const ax = l.a.x;
        const ay = l.a.y;
        const bx = l.b.x;
        const by = l.b.y;
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy;
        if (len2 === 0) continue;
        let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = ax + dx * t;
        const cy = ay + dy * t;
        let nx = p.x - cx;
        let ny = p.y - cy;
        const d = Math.hypot(nx, ny);
        if (d >= p.r || d === 0) continue;
        nx /= d;
        ny /= d;
        p.x = cx + nx * p.r;
        p.y = cy + ny * p.r;
        const rvx = p.x - p.ox;
        const rvy = p.y - p.oy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          p.ox -= nx * vn * 0.8;
          p.oy -= ny * vn * 0.8;
        }
        if (Math.abs(vn) > 4) events |= EVENT_LAND;
      }
    }
    // Circle against circle: balls and wheels push each other apart.
    for (let i = 0; i < balls.length; i += 1) {
      for (let j = i + 1; j < balls.length; j += 1) {
        const a = balls[i];
        const b = balls[j];
        const dx = b.p.x - a.p.x;
        const dy = b.p.y - a.p.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d / 2;
        const ax = dx * push;
        const ay = dy * push;
        if (!a.p.pinned) {
          a.p.x -= ax;
          a.p.y -= ay;
        }
        if (!b.p.pinned) {
          b.p.x += ax;
          b.p.y += ay;
        }
        events |= EVENT_BOUNCE;
      }
    }
    // Wheels roll: spin follows horizontal speed while touching the ground.
    for (const b of balls) {
      if (b.kind !== 'wheel') continue;
      const vx = b.p.x - b.p.ox;
      if (b.p.y + b.r >= FIELD.groundY - 1) b.angle += vx / b.r;
      b.spin = vx;
    }
    return events;
  }

  function breakStrained() {
    let broke = false;
    for (const l of links) {
      if (l.broken) continue;
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const dist = Math.hypot(dx, dy);
      const limit = l.type === LINK_ROPE ? PHYSICS.ropeBreakStrain : PHYSICS.barBreakStrain;
      if (dist > l.rest * limit) {
        l.broken = true;
        broke = true;
      }
    }
    return broke;
  }

  function step(dt) {
    time += dt;
    integrate(dt);
    for (let i = 0; i < ITERATIONS; i += 1) satisfyLinks();
    let events = collide(dt);
    if (breakStrained()) events |= EVENT_BREAK;
    return events;
  }

  /** Throw every free point away from (x, y) with the given power. */
  function blast(x, y, power, radius) {
    for (const p of points) {
      if (p.dead || p.pinned) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius) continue;
      const force = (power * (1 - d / radius)) / d;
      p.ox -= dx * force;
      p.oy -= dy * force;
    }
  }

  /** Shake the whole world sideways, as if the ground jumped. */
  function shake(power) {
    for (const p of points) {
      if (p.dead || p.pinned) continue;
      p.ox -= (Math.random() - 0.5) * power;
    }
  }

  function clear() {
    points.length = 0;
    links.length = 0;
    balls.length = 0;
  }

  function counts() {
    return {
      points: livePoints().length,
      links: liveLinks().length,
      balls: balls.length,
    };
  }

  return {
    points,
    links,
    balls,
    get time() {
      return time;
    },
    get gravity() {
      return gravity;
    },
    set gravity(v) {
      gravity = v;
    },
    get wind() {
      return wind;
    },
    set wind(v) {
      wind = v;
    },
    addPoint,
    addLink,
    addBall,
    removePoint,
    livePoints,
    liveLinks,
    pointAt,
    ballAt,
    step,
    blast,
    shake,
    clear,
    counts,
  };
}
