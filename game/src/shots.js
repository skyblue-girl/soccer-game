// Sunset Strikers — the four screenshot scenes. Each one is staged by
// replaying the real rules from a seed: a world is built, the autopilot plays
// it forward, and the scene is the world at the moment the shot wants.
//   stageShot('start', seed)  kick-off, title over the formation, 0-0, 02:00
//   stageShot('play', seed)   open play, the ball moving up, 0-0, ~01:50
//   stageShot('goal', seed)   a goal just scored, 1-1, ~01:08
//   stageShot('end', seed)    full time, SUN 1 - 2 HAR, 00:00
// The returned world has .state(), so the balance harness can read a match
// off stageShot('end', seed) without opening a browser.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_GOAL, createWorld } from './world.js';

// The autopilot that drives the home side while a scene is staged: chase
// the ball, carry it at the goal, lay it off under pressure, shoot in range.
export function autopilotInput(world) {
  const s = world.state();
  const me = s.players[s.controlledIndex];
  const ball = s.ball;
  // NB: state() returns copies, so compare by id, never by object identity.
  const iAmCarrier = ball.carrierId === me.id;
  const input = { direction: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, aim: null };
  if (!me) return input;
  const dx = ball.x - me.x;
  const dy = ball.y - me.y;
  const d = Math.hypot(dx, dy) || 1;
  if (iAmCarrier) {
    const goalX = 1208;
    const goalD = Math.hypot(goalX - me.x, 360 - me.y);
    if (goalD < 380) {
      input.shoot = true;
      return input;
    }
    let foeNear = Infinity;
    for (const p of s.players) {
      if (p.team !== 'home') foeNear = Math.min(foeNear, Math.hypot(p.x - me.x, p.y - me.y));
    }
    // Lay it off early, before the press wins the ball.
    if (foeNear < 95 && goalD > 300) {
      input.pass = true;
      input.direction = { x: 0.72, y: me.y > 360 ? -0.7 : 0.7 };
      return input;
    }
    input.sprint = goalD > 300;
    input.direction = { x: (goalX - me.x) / goalD, y: (360 - me.y) / goalD };
    return input;
  }
  // Not mine: hunt the ball.
  input.direction = { x: dx / d, y: dy / d };
  input.sprint = d > 210;
  return input;
}

function stepMatch(world, maxSeconds, until) {
  const maxSteps = Math.ceil(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i++) {
    const events = world.step(STEP, autopilotInput(world));
    if (until && until(world, events)) return true;
    if (world.state().phase === 'fulltime') return false;
  }
  return false;
}

export function stageShot(name, seed) {
  const world = createWorld(createRandom(seed));
  if (name === 'start') {
    // Kick-off: title over the formation, 0-0, 02:00. Nothing to simulate.
    return world;
  }
  if (name === 'play') {
    world.kickoff();
    // Ten seconds of open play.
    stepMatch(world, 10, null);
    return world;
  }
  if (name === 'goal') {
    world.kickoff();
    // Play until the score first stands 1-1: the world is in its goal
    // celebration the moment that goal goes in, banner and all.
    const reached = stepMatch(world, 130, (w, events) => {
      const s = w.state();
      return (events & EVENT_GOAL) !== 0 && s.score.home === 1 && s.score.away === 1;
    });
    if (!reached) {
      // The seed did not produce 1-1: keep the world at the last goal so
      // the shot still shows a real goal, and let the balance harness say so.
      stepMatch(world, 130, (w, events) => (events & EVENT_GOAL) !== 0);
    }
    return world;
  }
  if (name === 'end') {
    world.kickoff();
    // The whole match, to the final whistle.
    stepMatch(world, 140, null);
    return world;
  }
  throw new Error(`stageShot: unknown scene ${name}`);
}
