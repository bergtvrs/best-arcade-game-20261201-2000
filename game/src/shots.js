// The screenshot scenes behind ?shot=title|play|surge|gameover. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot (chase
// the nearest wisp, keep clear of wraiths, shoot the nearest wraith, dash when one gets close),
// so the frame is what a short game really looks like and the same seed always gives the
// same frame. The surge scene plays well until a high wave, then stands its ground until one
// lantern is left, then fights back to rebuild its combo. The game-over scene stands still
// and shoots, so the wraiths catch it, as a hurried player is caught.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 5;
const SURGE_WAVE = 5;
const SURGE_COMBO = 35;
const LIMIT_SECONDS = 300;
const IDLE = { mx: 0, my: 0, aimX: FIELD.width / 2, aimY: FIELD.height / 2, firing: false, dash: false };

function nearest(pool, x, y) {
  let best = null;
  let bestD2 = Infinity;
  for (let i = 0; i < pool.length; i += 1) {
    const item = pool[i];
    if (!item.active) continue;
    const dx = item.x - x;
    const dy = item.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = item;
    }
  }
  return { item: best, d2: bestD2 };
}

/** Steer toward the nearest wisp, away from close wraiths, and shoot the nearest wraith. */
function autopilotGood(state) {
  const player = state.player;
  const wisp = nearest(state.wisps, player.x, player.y);
  const wraith = nearest(state.wraiths, player.x, player.y);
  let mx = 0;
  let my = 0;
  if (wisp.item !== null) {
    const len = Math.sqrt(wisp.d2) || 1;
    mx = (wisp.item.x - player.x) / len;
    my = (wisp.item.y - player.y) / len;
  }
  let dash = false;
  if (wraith.item !== null) {
    const d = Math.sqrt(wraith.d2);
    if (d < 150) {
      // Flee: push away from the wraith, stronger the closer it is.
      const away = (150 - d) / 150;
      mx += ((player.x - wraith.item.x) / (d || 1)) * away * 1.8;
      my += ((player.y - wraith.item.y) / (d || 1)) * away * 1.8;
    }
    if (d < 85 && player.dashCooldown <= 0) dash = true;
  }
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  const aim = wraith.item !== null && wraith.d2 < 560 * 560
    ? { x: wraith.item.x, y: wraith.item.y }
    : { x: player.x + player.aimX * 100, y: player.y + player.aimY * 100 };
  return {
    mx, my,
    aimX: aim.x, aimY: aim.y,
    firing: wraith.item !== null && wraith.d2 < 560 * 560,
    dash,
  };
}

/** Stand still and do nothing — the wraiths close in and take their lanterns. */
function autopilotStill() {
  return { mx: 0, my: 0, aimX: FIELD.width / 2, aimY: FIELD.height / 2, firing: false, dash: false };
}

/** Stand still and shoot at whatever comes — a hurried player's last stand. */
function autopilotReckless(state) {
  const player = state.player;
  const wraith = nearest(state.wraiths, player.x, player.y);
  return {
    mx: 0, my: 0,
    aimX: wraith.item !== null ? wraith.item.x : player.x + 100,
    aimY: wraith.item !== null ? wraith.item.y : player.y,
    firing: wraith.item !== null,
    dash: false,
  };
}

function simulate(world, seconds, pilot, stop) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, pilot(world.state), false);
    if (stop !== undefined && stop(world.state, events)) return events;
    if (events & EVENT_OVER) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (title, play, surge or gameover; any other name is title)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // Stop mid-wave, once the fight is busy: past the banner, wraiths on the field.
    simulate(world, 45, autopilotGood, (state) => {
      if (state.wave < 2 || state.bannerTimer > 0) return false;
      let active = 0;
      for (let i = 0; i < state.wraiths.length; i += 1) if (state.wraiths[i].active) active += 1;
      return active >= 3;
    });
    const over = world.state.lives === 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'surge') {
    // Fight well until a high wave, then stand still until one lantern is left, then fight
    // back and rebuild the combo for the frame.
    simulate(world, 120, autopilotGood, (state) => state.wave >= SURGE_WAVE);
    simulate(world, 60, autopilotStill, (state) => state.lives <= 1);
    if (world.state.lives > 0) {
      simulate(world, 14, autopilotGood, (state) => state.combo >= SURGE_COMBO);
    }
    const over = world.state.lives === 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'gameover') {
    simulate(world, LIMIT_SECONDS, autopilotReckless, (state, events) => (events & EVENT_OVER) !== 0);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) world.step(STEP, IDLE, true);
  return { screen: SCREEN_TITLE, best: 0 };
}
