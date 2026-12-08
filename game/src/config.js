// Sunset Strikers — every tuning number in one place.
// The world is drawn 1:1 onto a 1280x656 canvas; the page adds a footer below it.

export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;

// ---- canvas and pitch -------------------------------------------------------
export const CANVAS_W = 1280;
export const CANVAS_H = 656;
export const SCOREBAR_H = 64;

// The pitch rectangle (the white lines). The ball bounces off its edges except
// through a goal mouth, where it may enter the net.
export const PITCH = { left: 72, right: 1208, top: 92, bottom: 628 };
export const PITCH_CX = (PITCH.left + PITCH.right) / 2; // 640
export const PITCH_CY = (PITCH.top + PITCH.bottom) / 2; // 360

// Goal mouth: centred on the pitch's middle line. The nets stick out past the
// goal lines by GOAL_DEPTH.
export const GOAL_HALF = 78;
export const GOAL_TOP = PITCH_CY - GOAL_HALF;
export const GOAL_BOTTOM = PITCH_CY + GOAL_HALF;
export const GOAL_DEPTH = 26;
// A shot higher than this over the goal line is over the bar, not a goal.
export const CROSSBAR_Z = 30;

// ---- players ----------------------------------------------------------------
export const PLAYER_R = 13;
export const KEEPER_R = 14;
export const TEAM_SIZE = 5;

// Speeds are pitch units per second.
export const WALK_SPEED = 178;
export const SPRINT_SPEED = 268;
export const CARRIER_SPEED = 158;
export const CARRIER_SPRINT_SPEED = 238;
export const ACCEL = 1400;
// A sprinting carrier outruns a walking chaser only briefly; chasers close in.
export const CHASER_SPEED = 196;

// Stamina: sprint drains it, it refills when not sprinting, and sprint needs
// a quarter tank before it can start again.
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 30;
export const STAMINA_REGEN = 16;
export const STAMINA_MIN_SPRINT = 25;

// A defender who stays this close to the carrier for this long wins the ball.
export const TACKLE_RADIUS = 30;
export const TACKLE_TIME = 0.75;
// A loose ball is picked up by the first player this close to it.
export const PICKUP_RADIUS = 24;

// ---- ball -------------------------------------------------------------------
export const BALL_R = 7;
// Rolling friction: the ball loses this fraction of speed per second.
export const BALL_FRICTION = 0.55;
// The walls give back most of the speed.
export const WALL_BOUNCE = 0.72;
// A pass travels at this speed; a shot is faster and lifts the ball.
export const PASS_SPEED = 430;
export const SHOT_SPEED = 740;
export const SHOT_LIFT = 95;
export const PASS_LIFT = 12;
// Gravity pulls a lifted ball back to the ground (z units per second squared).
export const GRAVITY = 260;
// The ball is "in the air" above this height; the keeper's reach is judged by it.
export const AIR_Z = 6;

// ---- shooting and keeping ----------------------------------------------------
export const SHOOT_RANGE = 430;
export const SHOOT_AIM_SPREAD = 26;
// The keeper shadows the ball along the line and dives at a shot that comes near.
export const KEEPER_LINE_OFFSET = 18;
export const KEEPER_TRACK_SPEED = 150;
export const KEEPER_DIVE_SPEED = 210;
export const KEEPER_REACH = 30;
export const KEEPER_REACH_HIGH = 20;
// A shot the keeper cannot reach still has to beat the posts: the mouth is
// wider than the keeper, so a well-placed low shot goes in.
export const SAVE_CHANCE_CLOSE = 0.9;

// ---- match flow ---------------------------------------------------------------
export const GOAL_CELEBRATION = 2.6;
export const KICKOFF_FREEZE = 0.9;

// ---- look ---------------------------------------------------------------------
export const COLOURS = {
  home: '#f5a623',
  homeDark: '#c47f0e',
  away: '#2fb3a3',
  awayDark: '#1d7f75',
  keeper: '#8b5cf6',
  pitchA: '#2e8b46',
  pitchB: '#2a7d3f',
  line: 'rgba(255,255,255,0.85)',
  board: '#131a2c',
  boardLine: '#f5a623',
  text: '#f2f5f9',
  dim: '#9aa7bd',
  ball: '#f8fafc',
};
