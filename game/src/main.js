// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. The game moves between two
// screens: title and play (pause is a state of play).
//
// ?seed=N fixes the random pattern. ?shot=start|build|collapse|fly (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_GUST, ACTION_MUTE, ACTION_PAUSE, ACTION_RESET, ACTION_SHAKE, createInput } from './input.js';
import { createRenderer, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_BOUNCE, EVENT_BREAK, EVENT_LAND } from './physics.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const toolbar = document.getElementById('toolbar');
const hint = document.getElementById('hint');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best height then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastStars = 0;

  const input = createInput(canvas, renderer.toField.bind(renderer), world, updateHint, sound);

  function announce(message) {
    status.textContent = message;
  }

  function updateHint(tool) {
    const hints = {
      move: 'Grab: drag parts around.',
      beam: 'Beam: click a point and drag to another to join them.',
      ball: 'Ball: click to drop a bouncy ball.',
      wheel: 'Wheel: click to drop a rolling wheel.',
      rope: 'Rope: click and drag between two points to string a rope.',
      crate: 'Crate: click to drop a wooden crate.',
      pin: 'Pin: click a point to pin it in the air — or unpin it.',
      blast: 'Blast: click to set off a blast.',
      erase: 'Erase: click a part to remove it.',
    };
    hint.textContent = hints[tool] ?? '';
    for (const btn of toolbar.querySelectorAll('[data-tool]')) {
      btn.classList.toggle('active', btn.dataset.tool === tool);
    }
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce('Playing. Build something, then knock it down.');
  }

  function step() {
    const events = world.step(STEP);
    if (events & EVENT_BREAK) sound.snap();
    else if (events & EVENT_LAND) sound.thud();
    else if (events & EVENT_BOUNCE) sound.pop();
    if (world.stars > lastStars) {
      lastStars = world.stars;
      sound.star();
    }
    if (world.bestHeight > best) {
      best = world.bestHeight;
      saveBest(best);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      world.running = !world.running;
      announce(world.running ? 'Playing.' : 'Paused.');
    } else if (actions & ACTION_RESET) {
      world.reset();
      announce('Fresh sandbox. Tower and bridge rebuilt.');
    } else if (actions & ACTION_SHAKE) {
      world.shake();
      sound.thud();
    } else if (actions & ACTION_GUST) {
      world.gust();
    } else if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      document.getElementById('mute').textContent = muted ? 'Unmute' : 'Mute';
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY || screen === SCREEN_TITLE) {
      // The title screen's backdrop is the live world settling behind the panel.
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, input.drag);
  }

  // Toolbar buttons.
  for (const btn of toolbar.querySelectorAll('[data-tool]')) {
    btn.addEventListener('click', () => input.setTool(btn.dataset.tool));
  }
  for (const btn of toolbar.querySelectorAll('[data-preset]')) {
    btn.addEventListener('click', () => {
      world.buildPreset(btn.dataset.preset);
      sound.pop();
    });
  }
  document.getElementById('play-pause').addEventListener('click', () => {
    world.running = !world.running;
    document.getElementById('play-pause').textContent = world.running ? 'Pause' : 'Play';
  });
  document.getElementById('reset').addEventListener('click', () => {
    world.reset();
    announce('Fresh sandbox. Tower and bridge rebuilt.');
  });
  document.getElementById('clear').addEventListener('click', () => {
    world.clear();
    announce('Cleared. An empty field, ready for anything.');
  });
  document.getElementById('shake').addEventListener('click', () => {
    world.shake();
    sound.thud();
  });
  document.getElementById('gust').addEventListener('click', () => world.gust());
  document.getElementById('mute').addEventListener('click', () => {
    const muted = sound.toggleMute();
    document.getElementById('mute').textContent = muted ? 'Unmute' : 'Mute';
  });
  const gravitySlider = document.getElementById('gravity');
  gravitySlider.addEventListener('input', () => {
    world.engine.gravity = 900 * Number.parseFloat(gravitySlider.value);
    document.getElementById('gravity-val').textContent = `${Number.parseFloat(gravitySlider.value).toFixed(1)}x`;
  });

  updateHint(world.tool);
  announce('Tumbleworks. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
