// Every tuning number and colour in one place. The playfield is a fixed 1280x800 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 340,
  dashSpeed: 920,
  dashTime: 0.22,
  dashCooldown: 2.2,
  invulnerable: 1.5,
  fireCooldown: 0.16,
  bulletSpeed: 780,
};

export const LIVES = 3;

export const WISP = {
  radius: 10,
  basePoints: 10,
  hotPoints: 30,
  hotRadius: 150,
  interval: 0.85,
  maxActive: 14,
  drift: 46,
  fuel: 15,
};

export const WRAITH = {
  interval: 0.72,
  intervalScale: 0.94,
  minInterval: 0.3,
  killPoints: 50,
  dashKillPoints: 25,
  baseSpeed: 96,
  speedPerWave: 9,
};

export const WAVE = {
  baseCount: 4,
  perWave: 2,
  clearBonus: 100,
  betweenSeconds: 1.6,
};

export const COMBO = {
  window: 4,
  perMultiplier: 5,
  maxMultiplier: 9,
};

export const FUEL = { max: 100, drain: 0.8 };

export const PALETTE = {
  backdrop: '#0b0b1e',
  arena: '#12122b',
  arenaEdge: '#1b1b3d',
  grid: '#232350',
  player: '#ffc94d',
  playerCore: '#fff3c4',
  flame: '#ff9d2e',
  wisp: '#ffd94d',
  wispHot: '#ff7a3d',
  wraith: '#a259e6',
  wraithDark: '#6d2fb0',
  wraithEye: '#ff5d8f',
  splitter: '#c77dff',
  mini: '#b366ff',
  bullet: '#7fe7ff',
  panel: '#171733',
  panelEdge: '#3a3a6e',
  text: '#f2f0ff',
  muted: '#9d9dc4',
  amber: '#ffc94d',
  cyan: '#7fe7ff',
  danger: '#ff5d6c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'sparkkeeper.best';
