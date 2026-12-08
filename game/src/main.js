// Sunset Strikers — boots the loop and the screens. The page is either a
// staged screenshot (?shot=start|play|goal|end&seed=…) or the real game:
// title, kick-off, two minutes, full time, play again. No network, no
// accounts, nothing leaves the browser.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_GOAL, EVENT_KICK, EVENT_POST, EVENT_SAVE, EVENT_TACKLE, EVENT_WHISTLE, createWorld } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') || '20261207', 10);

// A staged screenshot: render the scene once and say it is ready.
if (shotName) {
  const world = stageShot(shotName, seed);
  render(ctx, world.state(), { time: 1.0, paused: false });
  window.__shotReady = true;
} else {
  const audio = createAudio();
  const world = createWorld(createRandom(20261207));
  const input = createInput(canvas, {
    onClick: () => {
      audio.unlock();
      if (world.state().phase === 'title' || world.state().phase === 'fulltime') {
        world.kickoff();
        audio.whistle(false);
      }
    },
  });

  let paused = false;
  let last = performance.now();
  let acc = 0;
  let bestMargin = 0;
  try {
    bestMargin = Number.parseInt(window.localStorage.getItem('sunset-strikers-best-margin') || '0', 10) || 0;
  } catch {
    bestMargin = 0;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const time = now / 1000;

    // Edge-triggered keys.
    if (input.consumePause()) {
      const s = world.state();
      if (s.phase === 'play') {
        paused = !paused;
        audio.unlock();
      }
    }
    if (input.consumeEnter()) {
      audio.unlock();
      const s = world.state();
      if (s.phase === 'title' || s.phase === 'fulltime') {
        if (s.phase === 'fulltime') {
          const margin = s.score.home - s.score.away;
          if (margin > bestMargin) {
            bestMargin = margin;
            try {
              window.localStorage.setItem('sunset-strikers-best-margin', String(bestMargin));
            } catch {
              // Storage may be unavailable; the match plays on regardless.
            }
          }
        }
        world.kickoff();
        audio.whistle(false);
        paused = false;
      }
    }

    if (!paused) {
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 8) {
        const events = world.step(STEP, input.read());
        if (events & EVENT_GOAL) {
          audio.goal();
          audio.whistle(false);
        }
        if (events & EVENT_KICK) audio.kick();
        if (events & EVENT_SAVE) audio.tackle();
        if (events & EVENT_TACKLE) audio.tackle();
        if (events & EVENT_POST) audio.post();
        if (events & EVENT_WHISTLE) audio.whistle(true);
        acc -= STEP;
        guard++;
      }
      if (guard >= 8) acc = 0;
    }

    // The crowd swells when the ball is near a goal.
    const s = world.state();
    const nearGoal = Math.min(Math.abs(s.ball.x - 72), Math.abs(s.ball.x - 1208));
    audio.setCrowd(s.phase === 'goal' ? 1 : nearGoal < 260 ? 0.7 : 0.25);

    render(ctx, s, { time, paused });
  }

  render(ctx, world.state(), { time: 0, paused: false });
  requestAnimationFrame(frame);
}
