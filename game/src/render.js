// Drawing only: the world's state in, pixels out. The 1280x720 playfield is scaled
// to fit the window and centred. Everything is drawn in code — flat shapes, a sky
// gradient, procedural hills and clouds — no images, no fonts to load.
import { FIELD, FONT, PALETTE, STAR } from './config.js';
import { LINK_ROPE } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let clouds = [];
  for (let i = 0; i < 6; i += 1) {
    clouds.push({ x: (i * 240 + 80) % FIELD.width, y: 50 + (i * 37) % 130, s: 0.7 + (i % 3) * 0.25, v: 6 + i * 2 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align = 'left', baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    ctx.font = fonts.get(size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(value, x, y);
  }

  function drawSky(time) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1120, 90, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,217,77,0.25)';
    ctx.beginPath();
    ctx.arc(1120, 90, 62, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = PALETTE.cloud;
    for (const c of clouds) {
      const cx = ((c.x + time * c.v) % (FIELD.width + 200)) - 100;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 52 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34 * c.s, c.y + 6, 36 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 36 * c.s, c.y + 8, 30 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hills.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    ctx.quadraticCurveTo(320, 480, 640, FIELD.groundY);
    ctx.quadraticCurveTo(960, 520, 1280, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    ctx.quadraticCurveTo(260, 560, 560, FIELD.groundY);
    ctx.quadraticCurveTo(900, 580, 1280, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    // Build grid.
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    for (let x = 40; x < FIELD.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, FIELD.groundY);
      ctx.stroke();
    }
    for (let y = 40; y < FIELD.groundY; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(FIELD.width, y);
      ctx.stroke();
    }
    // Ground.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 10);
  }

  function drawStar(star, time) {
    if (star.taken) return;
    const pulse = 1 + Math.sin(time * 3) * 0.08;
    const r = star.radius * pulse;
    ctx.save();
    ctx.translate(star.x, star.y);
    ctx.fillStyle = 'rgba(255,217,77,0.3)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.star;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.45;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawWorld(world, drag) {
    const engine = world.engine;
    // Ropes first (under beams), then beams, then balls and wheels.
    for (const l of engine.links) {
      if (l.broken) continue;
      if (l.type === LINK_ROPE) {
        ctx.strokeStyle = PALETTE.rope;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(l.a.x, l.a.y);
        const mx = (l.a.x + l.b.x) / 2;
        const my = (l.a.y + l.b.y) / 2 + 8;
        ctx.quadraticCurveTo(mx, my, l.b.x, l.b.y);
        ctx.stroke();
      }
    }
    for (const l of engine.links) {
      if (l.broken || l.type === LINK_ROPE) continue;
      const dx = l.b.x - l.a.x;
      const dy = l.b.y - l.a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 5;
      const ny = (dx / len) * 5;
      ctx.strokeStyle = PALETTE.beamEdge;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(l.a.x, l.a.y);
      ctx.lineTo(l.b.x, l.b.y);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.beam;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(l.a.x, l.a.y);
      ctx.lineTo(l.b.x, l.b.y);
      ctx.stroke();
      // Bolts at the joints.
      ctx.fillStyle = PALETTE.beamEdge;
      ctx.beginPath();
      ctx.arc(l.a.x, l.a.y, 3, 0, Math.PI * 2);
      ctx.arc(l.b.x, l.b.y, 3, 0, Math.PI * 2);
      ctx.fill();
      void nx;
      void ny;
    }
    // Free points (beam joints) as small wooden pegs.
    for (const p of engine.points) {
      if (p.dead) continue;
      const linked = engine.links.some((l) => !l.broken && (l.a === p || l.b === p));
      if (linked) continue;
      ctx.fillStyle = '#8a6b46';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      if (p.pinned) {
        ctx.fillStyle = PALETTE.pin;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Pinned points on beams.
    for (const p of engine.points) {
      if (p.dead || !p.pinned) continue;
      ctx.fillStyle = PALETTE.pin;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Balls and wheels.
    for (const b of engine.balls) {
      const p = b.p;
      if (b.kind === 'wheel') {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#eceff1';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, b.r - 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = PALETTE.wheelHub;
        ctx.lineWidth = 4;
        for (let i = 0; i < 4; i += 1) {
          const a = b.angle + (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + Math.cos(a) * (b.r - 4), p.y + Math.sin(a) * (b.r - 4));
          ctx.stroke();
        }
        ctx.fillStyle = PALETTE.wheelHub;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(p.x - b.r * 0.3, p.y - b.r * 0.3, b.r * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Particles.
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
    // Build preview: a ghost line from the drag start to the cursor.
    if (drag && drag.active) {
      ctx.strokeStyle = 'rgba(43,124,211,0.8)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(drag.x0, drag.y0);
      ctx.lineTo(drag.x1, drag.y1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(43,124,211,0.9)';
      ctx.beginPath();
      ctx.arc(drag.x1, drag.y1, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    drawStar(world.star, world.engine.time);
  }

  function drawHud(world, screen) {
    const counts = world.engine.counts();
    const h = world.heightNow();
    // Top-left status chip.
    ctx.fillStyle = 'rgba(34,48,60,0.72)';
    roundRect(ctx, 12, 12, 440, 34, 10);
    ctx.fill();
    text(`Parts ${counts.points + counts.balls}   Height ${h.toFixed(1)} m   Best ${world.bestHeight.toFixed(1)} m   Stars ${world.stars}`, 26, 35, 17, '#ffffff');
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(17,28,38,0.45)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      roundRect(ctx, 290, 84, 700, 300, 18);
      ctx.fill();
      text('TUMBLEWORKS', 640, 158, 54, '#22303c', 'center');
      text('A physics sandbox — build it, break it, launch it.', 640, 198, 22, '#5a6b7a', 'center');
      text('Build towers, bridges and cars from beams, ropes,', 640, 242, 20, '#22303c', 'center');
      text('balls and wheels. Reach the golden star, then', 640, 268, 20, '#22303c', 'center');
      text('knock it all down with a blast. Gravity, wind', 640, 294, 20, '#22303c', 'center');
      text('and earthquakes are yours to command.', 640, 320, 20, '#22303c', 'center');
      text('Click or press Space to start', 640, 362, 22, '#2b7cd3', 'center');
    }
  }

  function draw(world, screen, drag) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.skyBottom;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(world.engine.time);
    drawWorld(world, drag);
    drawHud(world, screen);
  }

  resize();
  window.addEventListener('resize', resize);

  return {
    draw,
    /** Convert a client (page) coordinate into playfield coordinates. */
    toField(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left - view.x / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
        y: (clientY - rect.top - view.y / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
      };
    },
  };
}
