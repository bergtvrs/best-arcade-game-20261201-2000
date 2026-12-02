// The game's rules and state, with no drawing and no browser in it: the lantern keeper, the
// drifting wisps, the wraiths that hunt them, bullets, dash, waves, combo scoring and lives.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react (sound, announcements) without the world knowing about screens. Nothing here allocates
// after createWorld returns: every entity comes from a pool made at boot.
import { COMBO, FIELD, FUEL, LIVES, PLAYER, WAVE, WISP, WRAITH } from './config.js';

export const KIND_WRAITH = 0;
export const KIND_FAST = 1;
export const KIND_SPLITTER = 2;
export const KIND_MINI = 3;

export const EVENT_HIT = 1;
export const EVENT_SCORE = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_DASH = 16;

const WISP_POOL = 24;
const WRAITH_POOL = 48;
const BULLET_POOL = 64;
const PARTICLE_POOL = 160;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, radius: PLAYER.radius,
    kx: 0, ky: 0, invulnerable: 0, dashTime: 0, dashCooldown: 0,
    dashX: 1, dashY: 0, fireCooldown: 0, aimX: 1, aimY: 0, bob: 0,
  };
  const wisps = [];
  for (let i = 0; i < WISP_POOL; i += 1) {
    wisps.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, phase: 0, radius: WISP.radius });
  }
  const wraiths = [];
  for (let i = 0; i < WRAITH_POOL; i += 1) {
    wraiths.push({ active: false, kind: KIND_WRAITH, x: 0, y: 0, radius: 18, hp: 1, speed: 100, phase: 0, flash: 0 });
  }
  const bullets = [];
  for (let i = 0; i < BULLET_POOL; i += 1) {
    bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  }
  const particles = [];
  for (let i = 0; i < PARTICLE_POOL; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#ffffff', size: 3 });
  }
  const state = {
    player, wisps, wraiths, bullets, particles,
    score: 0, lives: LIVES, wave: 1, combo: 0, comboTimer: 0, multiplier: 1,
    fuel: FUEL.max, elapsed: 0, wispsCollected: 0, kills: 0, shotsFired: 0, dashes: 0,
    spawnQueue: [], spawnTimer: 0, wispTimer: 0, betweenTimer: 0, bannerTimer: 0, waveState: 'fighting',
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function burst(x, y, color, count, speed, size) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.maxLife = 0.4 + random() * 0.4;
      p.life = p.maxLife;
      p.color = color;
      p.size = size * (0.6 + random() * 0.8);
    }
  }

  function multiplierFor(combo) {
    return Math.min(COMBO.maxMultiplier, 1 + Math.floor(combo / COMBO.perMultiplier));
  }

  function addScore(base) {
    let points = base * state.multiplier;
    if (state.fuel <= 0) points = Math.ceil(points / 2);
    state.score += points;
    state.combo += 1;
    state.comboTimer = COMBO.window;
    state.multiplier = multiplierFor(state.combo);
    return points;
  }

  function edgePoint(margin) {
    const side = Math.floor(random() * 4);
    if (side === 0) return { x: random() * FIELD.width, y: -margin };
    if (side === 1) return { x: FIELD.width + margin, y: random() * FIELD.height };
    if (side === 2) return { x: random() * FIELD.width, y: FIELD.height + margin };
    return { x: -margin, y: random() * FIELD.height };
  }

  function spawnWisp() {
    const wisp = free(wisps);
    if (wisp === null) return;
    const at = edgePoint(24);
    const angle = Math.atan2(FIELD.height / 2 - at.y, FIELD.width / 2 - at.x);
    wisp.active = true;
    wisp.x = at.x; wisp.y = at.y;
    wisp.vx = Math.cos(angle) * WISP.drift;
    wisp.vy = Math.sin(angle) * WISP.drift;
    wisp.phase = random() * Math.PI * 2;
  }

  function wraithStats(kind, wave) {
    if (kind === KIND_FAST) return { radius: 14, hp: 1, speed: 168 + wave * 8 };
    if (kind === KIND_SPLITTER) return { radius: 25, hp: 2, speed: 76 + wave * 7 };
    if (kind === KIND_MINI) return { radius: 11, hp: 1, speed: 196 + wave * 8 };
    return { radius: 18, hp: 1, speed: WRAITH.baseSpeed + wave * WRAITH.speedPerWave };
  }

  function spawnWraith(kind) {
    const wraith = free(wraiths);
    if (wraith === null) return;
    const at = edgePoint(36);
    const stats = wraithStats(kind, state.wave);
    wraith.active = true;
    wraith.kind = kind;
    wraith.x = at.x; wraith.y = at.y;
    wraith.radius = stats.radius;
    wraith.hp = stats.hp;
    wraith.speed = stats.speed;
    wraith.phase = random() * Math.PI * 2;
    wraith.flash = 0;
  }

  function buildQueue(wave) {
    const count = WAVE.baseCount + WAVE.perWave * wave;
    const fasts = wave >= 2 ? Math.min(4, wave - 1) : 0;
    const splitters = wave >= 3 ? Math.min(3, Math.floor(wave / 2)) : 0;
    const queue = [];
    for (let i = 0; i < count - fasts - splitters; i += 1) queue.push(KIND_WRAITH);
    for (let i = 0; i < fasts; i += 1) queue.push(KIND_FAST);
    for (let i = 0; i < splitters; i += 1) queue.push(KIND_SPLITTER);
    // Shuffle in place with the seeded random so the wave order is repeatable.
    for (let i = queue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = queue[i];
      queue[i] = queue[j];
      queue[j] = tmp;
    }
    return queue;
  }

  function startWave(wave) {
    state.wave = wave;
    state.spawnQueue = buildQueue(wave);
    state.spawnTimer = 0.6;
    state.waveState = 'fighting';
    state.bannerTimer = 2.2;
  }

  function activeWraiths() {
    let count = 0;
    for (let i = 0; i < wraiths.length; i += 1) if (wraiths[i].active) count += 1;
    return count;
  }

  function activeWisps() {
    let count = 0;
    for (let i = 0; i < wisps.length; i += 1) if (wisps[i].active) count += 1;
    return count;
  }

  function killWraith(wraith, byDash) {
    wraith.active = false;
    state.kills += 1;
    burst(wraith.x, wraith.y, wraith.kind === KIND_SPLITTER ? '#c77dff' : '#a259e6', 14, 170, 4);
    if (wraith.kind === KIND_SPLITTER) {
      for (let i = 0; i < 2; i += 1) {
        const mini = free(wraiths);
        if (mini === null) break;
        const stats = wraithStats(KIND_MINI, state.wave);
        mini.active = true;
        mini.kind = KIND_MINI;
        mini.x = wraith.x + (i === 0 ? -14 : 14);
        mini.y = wraith.y + (i === 0 ? -10 : 10);
        mini.radius = stats.radius;
        mini.hp = stats.hp;
        mini.speed = stats.speed;
        mini.phase = random() * Math.PI * 2;
        mini.flash = 0;
      }
    }
    addScore(byDash ? WRAITH.dashKillPoints : WRAITH.killPoints);
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.kx = 0; player.ky = 0;
    player.invulnerable = 0;
    player.dashTime = 0;
    player.dashCooldown = 0;
    player.fireCooldown = 0;
    player.aimX = 1; player.aimY = 0;
    for (const w of wisps) w.active = false;
    for (const w of wraiths) w.active = false;
    for (const b of bullets) b.active = false;
    for (const p of particles) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.fuel = FUEL.max;
    state.elapsed = 0;
    state.wispsCollected = 0;
    state.kills = 0;
    state.shotsFired = 0;
    state.dashes = 0;
    state.wispTimer = 0.4;
    state.betweenTimer = 0;
    startWave(1);
    // A few wisps already drifting in, so the opening frame is alive.
    for (let i = 0; i < 5; i += 1) spawnWisp();
  }

  /**
   * One fixed step. `control` is { mx, my, aimX, aimY, firing, dash }. With `harmless` set
   * (the title screen's backdrop) things drift but nothing touches the player and nothing scores.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    player.bob += dt;

    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.fireCooldown > 0) player.fireCooldown = Math.max(0, player.fireCooldown - dt);

    // Lantern fuel drains; wisps refill it. An empty lantern halves the points.
    if (!harmless) state.fuel = Math.max(0, state.fuel - FUEL.drain * dt);

    // --- player movement and dash ---
    let speed = PLAYER.speed;
    if (control.dash && player.dashCooldown <= 0 && !harmless) {
      const hasMove = control.mx !== 0 || control.my !== 0;
      const dx = hasMove ? control.mx : control.aimX - player.x;
      const dy = hasMove ? control.my : control.aimY - player.y;
      const len = Math.hypot(dx, dy) || 1;
      player.dashX = dx / len;
      player.dashY = dy / len;
      player.dashTime = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      player.invulnerable = Math.max(player.invulnerable, PLAYER.dashTime + 0.12);
      state.dashes += 1;
      events |= EVENT_DASH;
      burst(player.x, player.y, '#7fe7ff', 10, 130, 3);
    }
    if (player.dashTime > 0) {
      player.dashTime = Math.max(0, player.dashTime - dt);
      speed = PLAYER.dashSpeed;
      player.x += player.dashX * speed * dt;
      player.y += player.dashY * speed * dt;
      const trail = free(particles);
      if (trail !== null) {
        trail.active = true;
        trail.x = player.x; trail.y = player.y;
        trail.vx = 0; trail.vy = 0;
        trail.maxLife = 0.35; trail.life = 0.35;
        trail.color = '#7fe7ff'; trail.size = 5;
      }
    } else {
      player.x += control.mx * speed * dt;
      player.y += control.my * speed * dt;
    }
    // Knockback decays.
    player.x += player.kx * dt;
    player.y += player.ky * dt;
    player.kx *= Math.max(0, 1 - 8 * dt);
    player.ky *= Math.max(0, 1 - 8 * dt);
    player.x = Math.min(FIELD.width - player.radius, Math.max(player.radius, player.x));
    player.y = Math.min(FIELD.height - player.radius, Math.max(player.radius, player.y));

    // Aim direction, for the lantern's glow and the firing direction.
    const aimDx = control.aimX - player.x;
    const aimDy = control.aimY - player.y;
    if (Math.hypot(aimDx, aimDy) > 4) {
      const len = Math.hypot(aimDx, aimDy);
      player.aimX = aimDx / len;
      player.aimY = aimDy / len;
    }

    // --- firing ---
    if (control.firing && !harmless && player.fireCooldown <= 0) {
      const bullet = free(bullets);
      if (bullet !== null) {
        bullet.active = true;
        bullet.x = player.x + player.aimX * (player.radius + 8);
        bullet.y = player.y + player.aimY * (player.radius + 8);
        bullet.vx = player.aimX * PLAYER.bulletSpeed;
        bullet.vy = player.aimY * PLAYER.bulletSpeed;
        bullet.life = 0.9;
        player.fireCooldown = PLAYER.fireCooldown;
        state.shotsFired += 1;
      }
    }

    // --- wisps: drift, wander, spawn ---
    state.wispTimer -= dt;
    if (state.wispTimer <= 0) {
      if (activeWisps() < WISP.maxActive) spawnWisp();
      state.wispTimer = WISP.interval;
    }
    for (let i = 0; i < wisps.length; i += 1) {
      const wisp = wisps[i];
      if (!wisp.active) continue;
      wisp.phase += dt * 2;
      const wobble = Math.sin(wisp.phase) * 22;
      wisp.x += (wisp.vx + Math.cos(wisp.phase * 0.7) * wobble * 0.4) * dt;
      wisp.y += (wisp.vy + Math.sin(wisp.phase * 0.7) * wobble * 0.4) * dt;
      if (wisp.x < -60 || wisp.x > FIELD.width + 60 || wisp.y < -60 || wisp.y > FIELD.height + 60) {
        wisp.active = false;
        continue;
      }
      if (harmless) continue;
      const reach = wisp.radius + player.radius + 6;
      if (dist2(wisp.x, wisp.y, player.x, player.y) < reach * reach) {
        wisp.active = false;
        state.wispsCollected += 1;
        state.fuel = Math.min(FUEL.max, state.fuel + WISP.fuel);
        let hot = false;
        for (let j = 0; j < wraiths.length; j += 1) {
          const wraith = wraiths[j];
          if (wraith.active && dist2(wisp.x, wisp.y, wraith.x, wraith.y) < WISP.hotRadius * WISP.hotRadius) {
            hot = true;
            break;
          }
        }
        addScore(hot ? WISP.hotPoints : WISP.basePoints);
        burst(wisp.x, wisp.y, hot ? '#ff7a3d' : '#ffd94d', 8, 120, 3);
        events |= EVENT_SCORE;
      }
    }

    // --- wraiths: spawn the wave, chase, collide ---
    if (harmless) {
      // Title backdrop: a few wraiths drift in for atmosphere, never touching the keeper.
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && activeWraiths() < 5) {
        spawnWraith(KIND_WRAITH);
        state.spawnTimer = 2.2;
      }
    } else if (state.waveState === 'between') {
      state.betweenTimer -= dt;
      if (state.betweenTimer <= 0) startWave(state.wave + 1);
    } else if (!harmless) {
      if (state.spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnWraith(state.spawnQueue.shift());
          const interval = Math.max(
            WRAITH.minInterval,
            WRAITH.interval * WRAITH.intervalScale ** (state.wave - 1),
          );
          state.spawnTimer = interval;
        }
      } else if (activeWraiths() === 0) {
        state.score += WAVE.clearBonus * state.wave;
        state.waveState = 'between';
        state.betweenTimer = WAVE.betweenSeconds;
        state.bannerTimer = 0;
        events |= EVENT_WAVE;
        burst(player.x, player.y, '#ffc94d', 24, 220, 4);
      }
    }
    for (let i = 0; i < wraiths.length; i += 1) {
      const wraith = wraiths[i];
      if (!wraith.active) continue;
      if (wraith.flash > 0) wraith.flash = Math.max(0, wraith.flash - dt);
      const dx = player.x - wraith.x;
      const dy = player.y - wraith.y;
      const len = Math.hypot(dx, dy) || 1;
      const wobble = Math.sin(state.elapsed * 2 + wraith.phase) * 0.35;
      const px = -dy / len;
      const py = dx / len;
      wraith.x += (dx / len * wraith.speed + px * wobble * wraith.speed * 0.5) * dt;
      wraith.y += (dy / len * wraith.speed + py * wobble * wraith.speed * 0.5) * dt;
      if (harmless) continue;
      const reach = wraith.radius + player.radius - 2;
      if (dist2(wraith.x, wraith.y, player.x, player.y) >= reach * reach) continue;
      if (player.dashTime > 0) {
        killWraith(wraith, true);
        events |= EVENT_SCORE;
        continue;
      }
      if (player.invulnerable > 0) continue;
      wraith.active = false;
      state.lives -= 1;
      state.combo = 0;
      state.comboTimer = 0;
      state.multiplier = 1;
      player.invulnerable = PLAYER.invulnerable;
      const knock = 520 / len;
      player.kx = -dx * knock;
      player.ky = -dy * knock;
      burst(player.x, player.y, '#ff5d6c', 18, 220, 4);
      events |= EVENT_HIT;
      if (state.lives <= 0) {
        events |= EVENT_OVER;
        break;
      }
    }
    // Gentle separation so wraiths do not stack into one blob.
    for (let i = 0; i < wraiths.length; i += 1) {
      const a = wraiths[i];
      if (!a.active) continue;
      for (let j = i + 1; j < wraiths.length; j += 1) {
        const b = wraiths[j];
        if (!b.active) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }

    // --- bullets: fly, hit wraiths ---
    for (let i = 0; i < bullets.length; i += 1) {
      const bullet = bullets[i];
      if (!bullet.active) continue;
      bullet.life -= dt;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
        bullet.active = false;
        continue;
      }
      for (let j = 0; j < wraiths.length; j += 1) {
        const wraith = wraiths[j];
        if (!wraith.active) continue;
        const reach = wraith.radius + 6;
        if (dist2(bullet.x, bullet.y, wraith.x, wraith.y) < reach * reach) {
          bullet.active = false;
          wraith.hp -= 1;
          wraith.flash = 0.12;
          if (wraith.hp <= 0) {
            killWraith(wraith, false);
            events |= EVENT_SCORE;
          }
          break;
        }
      }
    }

    // --- particles ---
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.max(0, 1 - 3 * dt);
      p.vy *= Math.max(0, 1 - 3 * dt);
    }

    return events;
  }

  reset();
  return { state, reset, step };
}
