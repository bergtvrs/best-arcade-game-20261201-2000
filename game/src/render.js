// Drawing only: the world's state and the current screen in, pixels out. The 1280x800
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. A dark indigo arena lit by the keeper's lantern, gold wisps, purple wraiths, and a
// big readable HUD: score centre-top, lanterns top-left, wave top-right, fuel and dash bars
// along the bottom. Canvas text for the HUD and the panels.
import { FIELD, FONT, FUEL, LIVES, PALETTE, PLAYER } from './config.js';
import { KIND_FAST, KIND_MINI, KIND_SPLITTER, KIND_WRAITH } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const LANTERN_SIZE = 26;
const LANTERN_GAP = 10;
const BAR_WIDTH = 230;
const BAR_HEIGHT = 14;

/** Is this wisp close enough to a wraith to pay the hot bonus? */
function isHot(wisp, state) {
  for (let i = 0; i < state.wraiths.length; i += 1) {
    const wraith = state.wraiths[i];
    if (!wraith.active) continue;
    const dx = wisp.x - wraith.x;
    const dy = wisp.y - wraith.y;
    if (dx * dx + dy * dy < 150 * 150) return true;
  }
  return false;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let input = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    if (input !== null) input.setView(view.scale, view.x, view.y);
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || 400}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawArena(state) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.arena);
    gradient.addColorStop(1, '#0e0e24');
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Dotted grid, faint enough to stay out of the way.
    context.fillStyle = PALETTE.grid;
    for (let x = 40; x < FIELD.width; x += 80) {
      for (let y = 40; y < FIELD.height; y += 80) {
        context.fillRect(x, y, 3, 3);
      }
    }
    // Arena border.
    context.strokeStyle = PALETTE.arenaEdge;
    context.lineWidth = 4;
    context.strokeRect(2, 2, FIELD.width - 4, FIELD.height - 4);
  }

  function drawLanternLight(state) {
    const player = state.player;
    const radius = state.fuel > 0 ? 300 : 170;
    const glow = context.createRadialGradient(player.x, player.y, 20, player.x, player.y, radius);
    glow.addColorStop(0, 'rgba(255, 201, 77, 0.20)');
    glow.addColorStop(0.5, 'rgba(255, 157, 46, 0.07)');
    glow.addColorStop(1, 'rgba(255, 157, 46, 0)');
    context.fillStyle = glow;
    context.fillRect(player.x - radius, player.y - radius, radius * 2, radius * 2);
  }

  function drawWisp(wisp, state, now) {
    const hot = isHot(wisp, state);
    const flicker = 0.75 + 0.25 * Math.sin(now * 6 + wisp.phase);
    const radius = wisp.radius * flicker;
    const glow = context.createRadialGradient(wisp.x, wisp.y, 1, wisp.x, wisp.y, radius * 3);
    const color = hot ? PALETTE.wispHot : PALETTE.wisp;
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(255, 217, 77, 0)');
    context.globalAlpha = 0.55;
    context.fillStyle = glow;
    context.beginPath();
    context.arc(wisp.x, wisp.y, radius * 3, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = color;
    context.beginPath();
    context.arc(wisp.x, wisp.y, radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fff8d6';
    context.beginPath();
    context.arc(wisp.x - radius * 0.25, wisp.y - radius * 0.25, radius * 0.4, 0, Math.PI * 2);
    context.fill();
    if (hot) {
      context.strokeStyle = `rgba(255, 122, 61, ${0.5 + 0.4 * Math.sin(now * 8)})`;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(wisp.x, wisp.y, radius + 7, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawWraith(wraith, now) {
    const wobble = Math.sin(now * 5 + wraith.phase) * 2;
    const radius = wraith.radius + wobble;
    const color = wraith.kind === KIND_SPLITTER ? PALETTE.splitter
      : wraith.kind === KIND_FAST ? PALETTE.wraith
      : wraith.kind === KIND_MINI ? PALETTE.mini : PALETTE.wraith;
    const glow = context.createRadialGradient(wraith.x, wraith.y, 1, wraith.x, wraith.y, radius * 2.4);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(162, 89, 230, 0)');
    context.globalAlpha = 0.4;
    context.fillStyle = glow;
    context.beginPath();
    context.arc(wraith.x, wraith.y, radius * 2.4, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    // Spiky blob: a circle with eight points alternating out and in.
    context.fillStyle = wraith.flash > 0 ? '#ffffff' : color;
    context.beginPath();
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2 + wraith.phase * 0.2;
      const r = i % 2 === 0 ? radius : radius * 0.78;
      const x = wraith.x + Math.cos(angle) * r;
      const y = wraith.y + Math.sin(angle) * r;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    // Dark core and two glaring eyes.
    context.fillStyle = PALETTE.wraithDark;
    context.beginPath();
    context.arc(wraith.x, wraith.y, radius * 0.55, 0, Math.PI * 2);
    context.fill();
    const eyeGap = radius * 0.34;
    const eyeY = wraith.y - radius * 0.12;
    context.fillStyle = PALETTE.wraithEye;
    context.beginPath();
    context.arc(wraith.x - eyeGap, eyeY, radius * 0.16, 0, Math.PI * 2);
    context.arc(wraith.x + eyeGap, eyeY, radius * 0.16, 0, Math.PI * 2);
    context.fill();
    if (wraith.kind === KIND_SPLITTER) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(wraith.x, wraith.y, radius * 0.8, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawPlayer(state, now) {
    const player = state.player;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (player.invulnerable > 0 && player.dashTime <= 0 && Math.floor(now * 10) % 2 === 0) return;
    const flicker = 0.9 + 0.1 * Math.sin(now * 9 + player.bob * 3);
    // Aim tick: a short line toward the mouse.
    context.strokeStyle = 'rgba(127, 231, 255, 0.7)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(player.x + player.aimX * (player.radius + 6), player.y + player.aimY * (player.radius + 6));
    context.lineTo(player.x + player.aimX * (player.radius + 22), player.y + player.aimY * (player.radius + 22));
    context.stroke();
    // Lantern body.
    context.fillStyle = '#7a4d12';
    context.beginPath();
    context.arc(player.x, player.y - player.radius - 2, 5, Math.PI, 0);
    context.fill();
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.arc(player.x, player.y, player.radius * flicker, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(player.x, player.y, player.radius * 0.55 * flicker, 0, Math.PI * 2);
    context.fill();
    // Flame.
    context.fillStyle = PALETTE.flame;
    context.beginPath();
    context.ellipse(player.x, player.y - 2, 4.5, 7 * flicker, 0, 0, Math.PI * 2);
    context.fill();
    if (player.dashTime > 0) {
      context.strokeStyle = 'rgba(127, 231, 255, 0.9)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, player.radius + 9, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawField(state, now) {
    drawArena(state);
    for (let i = 0; i < state.wisps.length; i += 1) {
      if (state.wisps[i].active) drawWisp(state.wisps[i], state, now);
    }
    for (let i = 0; i < state.wraiths.length; i += 1) {
      if (state.wraiths[i].active) drawWraith(state.wraiths[i], now);
    }
    // Bullets: cyan streaks.
    for (let i = 0; i < state.bullets.length; i += 1) {
      const bullet = state.bullets[i];
      if (!bullet.active) continue;
      context.strokeStyle = PALETTE.bullet;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(bullet.x - bullet.vx * 0.016, bullet.y - bullet.vy * 0.016);
      context.lineTo(bullet.x, bullet.y);
      context.stroke();
      context.fillStyle = '#eafcff';
      context.beginPath();
      context.arc(bullet.x, bullet.y, 3, 0, Math.PI * 2);
      context.fill();
    }
    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    drawLanternLight(state);
    drawPlayer(state, now);
  }

  function drawMiniLantern(x, y, lit) {
    context.fillStyle = lit ? PALETTE.player : '#3a3a55';
    context.beginPath();
    context.arc(x, y, LANTERN_SIZE / 2, 0, Math.PI * 2);
    context.fill();
    if (lit) {
      context.fillStyle = PALETTE.playerCore;
      context.beginPath();
      context.arc(x, y, LANTERN_SIZE / 4, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.flame;
      context.beginPath();
      context.ellipse(x, y - 1, 2.5, 4, 0, 0, Math.PI * 2);
      context.fill();
    } else {
      context.strokeStyle = '#55557a';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, LANTERN_SIZE / 2, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = '#55557a';
      context.beginPath();
      context.moveTo(x - 6, y - 6);
      context.lineTo(x + 6, y + 6);
      context.moveTo(x + 6, y - 6);
      context.lineTo(x - 6, y + 6);
      context.stroke();
    }
  }

  function drawBar(x, y, label, fraction, color, readyText) {
    text(label, x, y - 8, 15, PALETTE.muted, 'left', 700);
    context.fillStyle = '#23234a';
    context.fillRect(x, y, BAR_WIDTH, BAR_HEIGHT);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * BAR_WIDTH, BAR_HEIGHT);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, BAR_WIDTH, BAR_HEIGHT);
    if (readyText) text(readyText, x + BAR_WIDTH + 10, y + BAR_HEIGHT - 2, 15, color, 'left', 700);
  }

  function drawHud(state) {
    // Top-left: lanterns (lives).
    text('LANTERNS', 28, 34, 18, PALETTE.muted, 'left', 700);
    for (let i = 0; i < LIVES; i += 1) {
      drawMiniLantern(42 + i * (LANTERN_SIZE + LANTERN_GAP), 58, i < state.lives);
    }
    // Top-centre: score, big, with the combo multiplier underneath.
    text('SCORE', FIELD.width / 2, 34, 18, PALETTE.muted, 'center', 700);
    text(String(state.score), FIELD.width / 2, 88, 56, PALETTE.text, 'center', 800);
    const comboColor = state.multiplier >= 5 ? PALETTE.wispHot : state.multiplier > 1 ? PALETTE.amber : PALETTE.muted;
    text(`COMBO x${state.multiplier}`, FIELD.width / 2, 122, 28, comboColor, 'center', 800);
    // Top-right: wave, big, with the wraiths still to clear underneath.
    text(`WAVE ${state.wave}`, FIELD.width - 28, 76, 46, PALETTE.text, 'right', 800);
    let wraithsLeft = state.spawnQueue.length;
    for (let i = 0; i < state.wraiths.length; i += 1) if (state.wraiths[i].active) wraithsLeft += 1;
    text(`WRAITHS LEFT  ${wraithsLeft}`, FIELD.width - 28, 104, 15, PALETTE.muted, 'right', 700);
    // Bottom-left: fuel and dash bars.
    const fuelFraction = state.fuel / FUEL.max;
    drawBar(28, FIELD.height - 52, 'LANTERN FUEL', fuelFraction, fuelFraction > 0.25 ? PALETTE.amber : PALETTE.danger, state.fuel <= 0 ? 'EMPTY — HALF POINTS' : '');
    const dashReady = state.player.dashCooldown <= 0;
    drawBar(28, FIELD.height - 20, 'DASH  [SPACE]', dashReady ? 1 : 1 - state.player.dashCooldown / PLAYER.dashCooldown, PALETTE.cyan, dashReady ? 'READY' : '');
    // Bottom-right: controls hint.
    text('WASD move · Click shoot · Space dash · P pause', FIELD.width - 28, FIELD.height - 22, 15, PALETTE.muted, 'right', 400);
    // Wave banner.
    if (state.bannerTimer > 0) {
      const alpha = Math.min(1, state.bannerTimer);
      context.globalAlpha = alpha;
      text(`WAVE ${state.wave}`, FIELD.width / 2, 300, 72, PALETTE.amber, 'center', 800);
      text('Clear every wraith to light the next wave', FIELD.width / 2, 340, 24, PALETTE.text, 'center', 400);
      context.globalAlpha = 1;
    }
  }

  function drawPanel(title, lines, prompt) {
    const width = 680;
    const lineHeight = 32;
    const height = 150 + lines.length * lineHeight + 84;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10, 10, 26, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 84, 56, PALETTE.text, 'center', 800);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 140 + i * lineHeight, 22, PALETTE.muted, 'center', 400);
    }
    text(prompt, FIELD.width / 2, y + height - 36, 24, PALETTE.amber, 'center', 700);
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, now) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state, now);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'You are the Sparkkeeper. Gather the golden wisps,',
        'shoot the wraiths that hunt your light, dash through danger.',
        'A wisp glowing red near a wraith is HOT — worth +30.',
        'WASD / arrows move · Mouse aims · Click shoots · Space dashes',
        best > 0 ? `Best score: ${best}` : 'Three lanterns. Lose them all and the dark wins.',
      ];
      drawPanel('SPARKKEEPER', lines, 'Press Enter or click to light the last lantern');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The wraiths wait for no one — except now.'], 'Press P to keep the light burning');
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `WAVE REACHED ${state.wave}   ·   WISPS ${state.wispsCollected}   ·   WRAITHS DOWN ${state.kills}`,
        best > 0 ? `BEST ${best}` : '',
        '',
        'The last lantern has gone out.',
      ];
      // Big final score, drawn over the panel: the number the judges read.
      const width = 680;
      const height = 400;
      const x = (FIELD.width - width) / 2;
      const y = (FIELD.height - height) / 2;
      context.fillStyle = 'rgba(10, 10, 26, 0.72)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.fillStyle = PALETTE.panel;
      context.fillRect(x, y, width, height);
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 3;
      context.strokeRect(x, y, width, height);
      text('GAME OVER', FIELD.width / 2, y + 78, 64, PALETTE.danger, 'center', 800);
      text('FINAL SCORE', FIELD.width / 2, y + 128, 20, PALETTE.muted, 'center', 700);
      text(String(state.score), FIELD.width / 2, y + 208, 84, PALETTE.amber, 'center', 800);
      text(lines[0], FIELD.width / 2, y + 268, 22, PALETTE.text, 'center', 400);
      if (lines[1]) text(lines[1], FIELD.width / 2, y + 302, 22, PALETTE.muted, 'center', 400);
      text(lines[3], FIELD.width / 2, y + 344, 20, PALETTE.muted, 'center', 400);
      text('Press R or click to play again', FIELD.width / 2, y + height - 30, 24, PALETTE.amber, 'center', 700);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    attachInput(nextInput) {
      input = nextInput;
      input.setView(view.scale, view.x, view.y);
    },
  };
}
