// Sunset Strikers — the boot and the loop. In a browser it runs the title
// screen, the match and the full-time screen on a fixed 60 Hz step. With
// ?shot=start|play|goal|end&seed=N it stages one deterministic scene instead,
// paints it twice, and sets window.__shotReady so the screenshot tool knows
// the frame is final.
import { BEST_KEY, CANVAS_HEIGHT, CANVAS_WIDTH, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_FULLTIME,
  EVENT_GOAL,
  EVENT_KICK,
  EVENT_SAVE,
  PHASE_FULLTIME,
  PHASE_GOAL,
  PHASE_KICKOFF,
  PHASE_PLAY,
  createWorld,
} from './world.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { SHOT_NAMES, stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number.parseInt(params.get('seed') || '20261207', 10) || 20261207;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBest(margin) {
  try {
    window.localStorage.setItem(BEST_KEY, String(margin));
  } catch {
    // Private mode or a locked store: the game plays on without it.
  }
}

if (shot && SHOT_NAMES.includes(shot)) {
  const world = stageShot(shot, seed);
  const state = world.state();
  const renderer = createRenderer(canvas);
  const best = Math.max(0, state.score.home - state.score.away);
  const screen = shot === 'start' ? SCREEN_TITLE : shot === 'end' ? SCREEN_OVER : SCREEN_PLAY;
  renderer.draw(state, screen, best);
  renderer.draw(state, screen, best);
  window.__shotReady = true;
} else {
  const random = createRandom((Math.random() * 0xffffffff) >>> 0);
  const world = createWorld(random);
  const input = createInput(canvas);
  const audio = createAudio();
  const renderer = createRenderer(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let last = performance.now();
  let accumulator = 0;

  // One click starts the match from the title or the full-time screen; during
  // play the same click is a shot, handled by the input module.
  canvas.addEventListener('mousedown', () => {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      audio.resume();
      audio.whistle(1);
      world.reset();
      screen = SCREEN_PLAY;
    }
  });

  function onEvents(events) {
    if (events & EVENT_KICK) audio.thump();
    if (events & EVENT_SAVE) audio.thump();
    if (events & EVENT_GOAL) {
      audio.cheer();
      audio.whistle(1);
    }
    if (events & EVENT_FULLTIME) {
      audio.whistle(3);
      const margin = world.state().score.home - world.state().score.away;
      if (margin > best) {
        best = margin;
        writeBest(best);
      }
    }
  }

  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    const actions = input.takeActions();

    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        audio.resume();
        audio.whistle(1);
        world.reset();
        screen = SCREEN_PLAY;
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
      } else {
        accumulator += elapsed;
        while (accumulator >= STEP) {
          accumulator -= STEP;
          const state = world.state();
          const events = world.step(STEP, input.takeStepInput());
          onEvents(events);
          audio.setCrowd(state.phase === PHASE_GOAL ? 1 : state.crowd);
          if (state.phase === PHASE_FULLTIME) screen = SCREEN_OVER;
        }
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_PAUSE) screen = SCREEN_PLAY;
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        world.reset();
        screen = SCREEN_PLAY;
      }
    }

    renderer.draw(world.state(), screen, best);
    requestAnimationFrame(frame);
  }

  // The title screen shows the kick-off formation behind it, ready to play.
  world.placeKickoff('home');
  world.state().phase = PHASE_KICKOFF;
  requestAnimationFrame(frame);
}

export { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY };
