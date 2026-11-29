// The screenshot scenes behind ?shot=start|build|collapse|fly. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, so the frame is
// what a short game really looks like and the same seed always gives the same frame.
//
// - start: the title screen over a tower and a bridge, a ball in the air.
// - build: a tower half-built, beams swinging, a ball rolling in.
// - collapse: the tower shaken hard, mid-collapse, beams flying.
// - fly: the car preset launched off its ramp, mid-flight over the ground.
import { FIELD, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const BUILD_SECONDS = 9;
const COLLAPSE_SHAKE_AT = 4;
const COLLAPSE_SECONDS = 6.2;
const FLY_SECONDS = 0.9;

export function stageShot(name, world) {
  world.clear();
  if (name === 'build') {
    world.buildPreset('tower');
    world.spawnBall(760, 90);
    world.spawnBall(880, 60);
    for (let i = 0; i < BUILD_SECONDS / STEP; i += 1) world.step(STEP);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'collapse') {
    world.buildPreset('tower');
    world.buildPreset('bridge');
    world.spawnBall(760, 90);
    for (let i = 0; i < COLLAPSE_SHAKE_AT / STEP; i += 1) world.step(STEP);
    world.shake();
    world.gust();
    world.blastAt(560, FIELD.groundY - 260);
    for (let i = 0; i < (COLLAPSE_SECONDS - COLLAPSE_SHAKE_AT) / STEP; i += 1) world.step(STEP);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'fly') {
    world.buildPreset('car');
    // A blast's shove, as a player would give it: the car launches off the ramp.
    for (const b of world.engine.balls) {
      if (b.kind === 'wheel') b.p.ox -= 6;
    }
    for (let i = 0; i < FLY_SECONDS / STEP; i += 1) world.step(STEP);
    return { screen: SCREEN_PLAY };
  }
  // start (and anything unknown): title over a settled tower and bridge.
  world.buildPreset('tower');
  world.buildPreset('bridge');
  world.spawnBall(760, 90);
  for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP);
  return { screen: SCREEN_TITLE };
}
