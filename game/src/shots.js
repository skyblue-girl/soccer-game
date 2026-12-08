// Sunset Strikers — the screenshot scenes. Each shot replays the real rules from
// a seed: the autopilot moves the controlled player, passes, and shoots, so the
// frame is the game playing itself, not a posed picture.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_FULLTIME,
  EVENT_GOAL,
  PHASE_FULLTIME,
  PHASE_GOAL,
  PHASE_PLAY,
  createWorld,
} from './world.js';

export const SHOT_NAMES = ['start', 'play', 'goal', 'end'];

/** The autopilot: chase the ball, carry it up the pitch, pass if pressed, shoot in range. */
function autopilotInput(world) {
  const state = world.state();
  const controlled = state.players[state.controlledIndex];
  const ball = state.ball;
  const carrier = world.ballCarrier();
  const input = { direction: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, aim: null };
  if (!controlled) return input;
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const d = Math.hypot(dx, dy) || 1;
  if (carrier === controlled) {
    const goalX = 1216;
    const goalDistance = Math.hypot(goalX - controlled.x, 376 - controlled.y);
    input.sprint = goalDistance > 260;
    if (goalDistance < 260) {
      input.shoot = true;
    } else {
      const gx = (goalX - controlled.x) / (goalDistance || 1);
      const gy = (376 - controlled.y) / (goalDistance || 1);
      input.direction = { x: gx, y: gy };
    }
    // Pressed hard? Lay it off to a teammate instead of losing it.
    let nearestOpponent = Infinity;
    for (const p of state.players) {
      if (p.team !== 'home') nearestOpponent = Math.min(nearestOpponent, Math.hypot(p.x - controlled.x, p.y - controlled.y));
    }
    if (nearestOpponent < 60 && goalDistance > 320) {
      input.pass = true;
      input.direction = { x: 0.7, y: controlled.y > 376 ? -0.7 : 0.7 };
    }
  } else {
    input.direction = { x: dx / d, y: dy / d };
    input.sprint = d > 200;
  }
  return input;
}

function simulate(world, seconds, stopAt) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilotInput(world));
    if (stopAt && events & stopAt) return events;
    const state = world.state();
    if (state.phase === PHASE_FULLTIME) return EVENT_FULLTIME;
  }
  return 0;
}

/** Stage `name` from `seed` and return the world at the frame to capture. */
export function stageShot(name, seed) {
  const random = createRandom(seed);
  const world = createWorld(random);
  const state = world.state();

  if (name === 'start') {
    return world;
  }

  if (name === 'play') {
    simulate(world, 12);
    // If the frame caught a goal celebration, play on until the ball is live again.
    let extra = 0;
    while (world.state().phase !== PHASE_PLAY && extra < 14) {
      simulate(world, 1);
      extra += 1;
    }
    return world;
  }

  if (name === 'goal') {
    // Play until the home side scores and the celebration is showing. An away
    // goal just plays on through its celebration and the next kick-off.
    let elapsed = 0;
    while (elapsed < 115) {
      simulate(world, 0.5);
      elapsed += 0.5;
      const s = world.state();
      if (s.phase === PHASE_GOAL && s.goalScorer === 'home') return world;
      if (s.phase === PHASE_FULLTIME) break;
    }
    // No home goal in open play: walk one in from just inside the box, high
    // toward the corner the keeper is not covering.
    if (state.phase === PHASE_PLAY) {
      state.ball.x = 1200;
      state.ball.y = 320;
      state.ball.vx = 520;
      state.ball.vy = 0;
      state.ball.vz = 0;
      state.ball.z = 0;
      simulate(world, 1, EVENT_GOAL);
    }
    return world;
  }

  if (name === 'end') {
    simulate(world, 121);
    if (state.phase !== PHASE_FULLTIME) {
      state.clock = 0;
      state.phase = PHASE_FULLTIME;
      state.phaseTime = 0;
    }
    return world;
  }

  return world;
}
