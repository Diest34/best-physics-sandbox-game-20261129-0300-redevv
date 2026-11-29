// The sandbox itself: what the player builds, the presets, the star to reach, the
// particles, and the score. The engine does the physics; this file decides what a
// click means, what a preset looks like, and when the player has done something
// worth celebrating.
import { FIELD, PHYSICS, STAR, TOOLS } from './config.js';
import { createEngine, createLink, createPoint, LINK_BAR, LINK_ROPE } from './physics.js';

const BALL_COLORS = ['#e5534b', '#4fc3f7', '#ffb300', '#7ed957', '#b388ff'];

export function createWorld(random) {
  const engine = createEngine();
  const particles = [];
  let tool = TOOLS.move;
  let running = true;
  let stars = 0;
  let bestHeight = 0;
  let star = { ...STAR, taken: false, respawn: 0 };
  let shakeTimer = 0;
  let gustTimer = 0;

  function addParticle(x, y, vx, vy, color, size, life) {
    particles.push({ x, y, vx, vy, color, size, life, maxLife: life });
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const s = (0.3 + random() * 0.7) * speed;
      addParticle(x, y, Math.cos(a) * s, Math.sin(a) * s - speed * 0.3, color, 2 + random() * 4, 0.5 + random() * 0.6);
    }
  }

  function confetti(x, y) {
    const colors = ['#ffd94d', '#e5534b', '#4fc3f7', '#7ed957', '#b388ff'];
    for (let i = 0; i < 60; i += 1) {
      addParticle(x, y, (random() - 0.5) * 500, -100 - random() * 320, colors[i % colors.length], 3 + random() * 4, 1 + random());
    }
  }

  /** A beam between two points: the points plus the bar that holds them apart. */
  function beamBetween(a, b) {
    engine.addLink(createLink(a, b, LINK_BAR, 1));
  }

  function spawnPoint(x, y, radius = 4) {
    if (engine.counts().points >= PHYSICS.maxPoints) return null;
    return engine.addPoint(createPoint(x, y, radius));
  }

  function spawnBall(x, y) {
    const r = 16 + random() * 12;
    const p = spawnPoint(x, y, r);
    if (!p) return null;
    const color = BALL_COLORS[Math.floor(random() * BALL_COLORS.length)];
    engine.addBall(p, r, 'ball', color);
    burst(x, y, color, 6, 90);
    return p;
  }

  function spawnWheel(x, y) {
    const r = 26 + random() * 8;
    const p = spawnPoint(x, y, r);
    if (!p) return null;
    engine.addBall(p, r, 'wheel', '#37474f');
    burst(x, y, '#ffb300', 6, 90);
    return p;
  }

  function spawnCrate(x, y) {
    const s = 34;
    const pts = [
      spawnPoint(x - s / 2, y - s / 2),
      spawnPoint(x + s / 2, y - s / 2),
      spawnPoint(x + s / 2, y + s / 2),
      spawnPoint(x - s / 2, y + s / 2),
    ];
    if (pts.some((p) => p === null)) return;
    for (let i = 0; i < 4; i += 1) beamBetween(pts[i], pts[(i + 1) % 4]);
    beamBetween(pts[0], pts[2]);
    beamBetween(pts[1], pts[3]);
  }

  function spawnBeam(a, b) {
    if (a === b) return;
    beamBetween(a, b);
    burst((a.x + b.x) / 2, (a.y + b.y) / 2, '#b07a3e', 4, 60);
  }

  function spawnRope(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const segments = Math.max(2, Math.round(dist / 26));
    let prev = a;
    for (let i = 1; i < segments; i += 1) {
      const p = spawnPoint(a.x + (dx * i) / segments, a.y + (dy * i) / segments, 3);
      if (!p) return;
      engine.addLink(createLink(prev, p, LINK_ROPE, 1));
      prev = p;
    }
    engine.addLink(createLink(prev, b, LINK_ROPE, 1));
  }

  function eraseAt(x, y) {
    const ball = engine.ballAt(x, y);
    if (ball) {
      burst(ball.p.x, ball.p.y, ball.color, 10, 120);
      engine.removePoint(ball.p);
      return true;
    }
    const p = engine.pointAt(x, y, 18);
    if (p) {
      burst(p.x, p.y, '#b07a3e', 8, 100);
      engine.removePoint(p);
      return true;
    }
    return false;
  }

  function togglePin(x, y) {
    const p = engine.pointAt(x, y, 20);
    if (!p) return false;
    p.pinned = !p.pinned;
    burst(p.x, p.y, '#ff5252', 8, 80);
    return true;
  }

  function blastAt(x, y) {
    engine.blast(x, y, 260, 260);
    burst(x, y, '#ffb300', 26, 320);
    burst(x, y, '#e5534b', 18, 220);
    return true;
  }

  // ---- presets: one click builds something worth playing with ----

  function presetTower() {
    const baseY = FIELD.groundY;
    const w = 90;
    const levels = 5;
    const rows = [];
    for (let level = 0; level < levels; level += 1) {
      const y = baseY - 14 - level * 52;
      const left = spawnPoint(560 - w / 2, y);
      const right = spawnPoint(560 + w / 2, y);
      if (!left || !right) return;
      rows.push([left, right]);
      beamBetween(left, right);
      if (level > 0) {
        beamBetween(rows[level - 1][0], left);
        beamBetween(rows[level - 1][1], right);
        beamBetween(rows[level - 1][0], right);
        beamBetween(rows[level - 1][1], left);
      }
    }
    // A flag on top, and a ball to knock it all down with.
    const top = rows[levels - 1];
    const tip = spawnPoint(560, baseY - 14 - levels * 52 - 26);
    if (tip) {
      beamBetween(top[0], tip);
      beamBetween(top[1], tip);
    }
    spawnBall(760, 120);
  }

  function presetBridge() {
    const y = FIELD.groundY - 170;
    const left = spawnPoint(300, y);
    const right = spawnPoint(980, y);
    if (!left || !right) return;
    left.pinned = true;
    right.pinned = true;
    let prev = left;
    const span = 7;
    for (let i = 1; i < span; i += 1) {
      const p = spawnPoint(300 + ((980 - 300) * i) / span, y + 8);
      if (!p) return;
      beamBetween(prev, p);
      prev = p;
    }
    beamBetween(prev, right);
    // A rope handrail above, sagging in the middle.
    const railL = spawnPoint(300, y - 46);
    const railR = spawnPoint(980, y - 46);
    if (railL && railR) {
      railL.pinned = true;
      railR.pinned = true;
      spawnRope(railL, railR);
    }
    spawnBall(640, 90);
    spawnCrate(700, 120);
  }

  function presetCar() {
    const x = 640;
    const y = FIELD.groundY - 60;
    const w1 = spawnWheel(x, y);
    const w2 = spawnWheel(x + 120, y);
    if (!w1 || !w2) return;
    const chassisA = spawnPoint(x - 10, y - 42);
    const chassisB = spawnPoint(x + 130, y - 42);
    if (!chassisA || !chassisB) return;
    beamBetween(chassisA, chassisB);
    beamBetween(chassisA, w1);
    beamBetween(chassisA, w2);
    beamBetween(chassisB, w1);
    beamBetween(chassisB, w2);
    // A little ramp to launch it off: a slope with an open top, so the car flies
    // off the end instead of stopping against a wall.
    const r1 = spawnPoint(900, FIELD.groundY);
    const r2 = spawnPoint(1060, FIELD.groundY - 70);
    if (r1 && r2) {
      r1.pinned = true;
      r2.pinned = true;
      beamBetween(r1, r2);
      const r3 = spawnPoint(1060, FIELD.groundY);
      if (r3) {
        r3.pinned = true;
        beamBetween(r1, r3);
      }
    }
    // Nudge the car toward the ramp.
    w1.ox -= 12;
    w2.ox -= 12;
  }

  function presetCatapult() {
    const base = spawnPoint(320, FIELD.groundY - 10);
    const arm = spawnPoint(320, FIELD.groundY - 150);
    const tip = spawnPoint(430, FIELD.groundY - 190);
    if (!base || !arm || !tip) return;
    base.pinned = true;
    beamBetween(base, arm);
    beamBetween(arm, tip);
    const anchor = spawnPoint(470, FIELD.groundY - 10);
    if (anchor) {
      anchor.pinned = true;
      engine.addLink(createLink(anchor, tip, LINK_ROPE, 1));
    }
    spawnBall(430, FIELD.groundY - 230);
    spawnCrate(760, 200);
    spawnCrate(820, 200);
    spawnCrate(790, 120);
  }

  function presetDominoes() {
    for (let i = 0; i < 9; i += 1) {
      const x = 260 + i * 62;
      const top = spawnPoint(x, FIELD.groundY - 64);
      const bottom = spawnPoint(x, FIELD.groundY - 8);
      if (!top || !bottom) return;
      beamBetween(top, bottom);
    }
    spawnBall(180, FIELD.groundY - 60);
  }

  const PRESETS = {
    tower: presetTower,
    bridge: presetBridge,
    car: presetCar,
    catapult: presetCatapult,
    dominoes: presetDominoes,
  };

  function buildPreset(name) {
    const fn = PRESETS[name];
    if (fn) fn();
  }

  function clear() {
    engine.clear();
    particles.length = 0;
    star = { ...STAR, taken: false, respawn: 0 };
  }

  function reset() {
    clear();
    presetTower();
    presetBridge();
  }

  /** Height in metres of the highest live part above the ground (1 m = 40 px). */
  function heightNow() {
    let top = FIELD.groundY;
    for (const p of engine.points) {
      if (!p.dead && p.y < top) top = p.y;
    }
    return Math.max(0, (FIELD.groundY - top) / 40);
  }

  function step(dt) {
    if (shakeTimer > 0) {
      engine.shake(2.2);
      shakeTimer -= dt;
    }
    if (gustTimer > 0) {
      engine.wind = 420;
      gustTimer -= dt;
    } else {
      engine.wind = 0;
    }
    let events = 0;
    if (running) events = engine.step(dt);
    // Particles always fall, even when paused.
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      pt.vy += 500 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.y > FIELD.groundY) {
        pt.y = FIELD.groundY;
        pt.vy *= -0.4;
        pt.vx *= 0.7;
      }
    }
    // The star: any live point close enough collects it.
    if (!star.taken) {
      for (const p of engine.points) {
        if (p.dead) continue;
        if (Math.hypot(p.x - star.x, p.y - star.y) < star.radius + 10) {
          star.taken = true;
          star.respawn = 2.5;
          stars += 1;
          confetti(star.x, star.y);
          break;
        }
      }
    } else if (star.respawn > 0) {
      star.respawn -= dt;
      if (star.respawn <= 0) {
        star.x = 300 + random() * 680;
        star.y = 120 + random() * 180;
        star.taken = false;
      }
    }
    const h = heightNow();
    if (h > bestHeight) bestHeight = h;
    return events;
  }

  function shake() {
    shakeTimer = 0.7;
    burst(640, FIELD.groundY - 10, '#8a6b46', 20, 160);
  }

  function gust() {
    gustTimer = 1.6;
  }

  reset();

  return {
    engine,
    particles,
    get tool() {
      return tool;
    },
    set tool(v) {
      tool = v;
    },
    get running() {
      return running;
    },
    set running(v) {
      running = v;
    },
    get stars() {
      return stars;
    },
    get bestHeight() {
      return bestHeight;
    },
    get star() {
      return star;
    },
    spawnBall,
    spawnWheel,
    spawnCrate,
    spawnBeam,
    spawnRope,
    spawnPoint,
    eraseAt,
    togglePin,
    blastAt,
    buildPreset,
    clear,
    reset,
    step,
    shake,
    gust,
    burst,
    heightNow,
  };
}
