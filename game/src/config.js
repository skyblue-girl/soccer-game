// Sunset Strikers — tuning and layout constants. One place for every number the
// game balances on, so the world, the renderer and the screenshots agree.
export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
export const HUD_HEIGHT = 64;

// The pitch, in canvas pixels. Goals sit on the left and right ends.
export const PITCH = {
  left: 64,
  top: 88,
  right: 1216,
  bottom: 664,
};
export const PITCH_WIDTH = PITCH.right - PITCH.left;
export const PITCH_HEIGHT = PITCH.bottom - PITCH.top;
export const CENTRE = { x: (PITCH.left + PITCH.right) / 2, y: (PITCH.top + PITCH.bottom) / 2 };

export const GOAL = {
  mouthTop: 301,
  mouthBottom: 451,
  depth: 28,
  barHeight: 45, // a ball higher than this over the line hits the bar, not the net
};
export const GOAL_MOUTH = GOAL.mouthBottom - GOAL.mouthTop;

export const BALL_RADIUS = 7;
export const PLAYER_RADIUS = 13;

// Speeds are pixels per second.
export const SPEED = {
  walk: 165,
  sprint: 238,
  sprintWithBall: 175,
  ai: 158,
  dribble: 170,
  goalkeeper: 205,
  pass: 430,
  shoot: 640,
  shootMax: 780,
};

export const STAMINA = {
  max: 100,
  sprintDrain: 34, // per second while sprinting
  regen: 20, // per second while not sprinting
  sprintFloor: 25, // must recover past this to sprint again
};

export const TEAMS = {
  home: {
    name: 'Sunset Strikers',
    short: 'SUN',
    kit: '#f5a623',
    kitDark: '#c47f0e',
    trim: '#fff3d6',
    gkKit: '#3fae5a',
  },
  away: {
    name: 'Harbour City',
    short: 'HAR',
    kit: '#1fb6c9',
    kitDark: '#0f7d8c',
    trim: '#e2f7fa',
    gkKit: '#8e5bd6',
  },
};

// Formation spots, as fractions of the pitch (x from the team's own goal line).
// Home attacks right, away attacks left; away spots are mirrored at reset.
export const FORMATION = [
  { role: 'GK', x: 0.03, y: 0.5 },
  { role: 'DF', x: 0.22, y: 0.28 },
  { role: 'DF', x: 0.22, y: 0.72 },
  { role: 'MF', x: 0.42, y: 0.5 },
  { role: 'FW', x: 0.55, y: 0.5 },
];

export const BEST_KEY = 'sunset-strikers-best';
