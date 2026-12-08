// Sunset Strikers — keyboard and mouse. Reads the keys and the pointer, and hands
// the world one clean input object per step: a move direction, a sprint flag, and
// pass / shoot as one-shot actions (a held key does not repeat them).
export const ACTION_NONE = 0;
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const KEY_DIRECTIONS = {
  ArrowUp: { x: 0, y: -1 },
  KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyD: { x: 1, y: 0 },
};

export function createInput(canvas) {
  const keys = new Set();
  let passQueued = false;
  let shootQueued = false;
  let aim = null;
  let actions = ACTION_NONE;

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'KeyJ') {
      passQueued = true;
      event.preventDefault();
    } else if (event.code === 'KeyK') {
      shootQueued = true;
      aim = null;
    } else if (event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseDown(event) {
    aim = canvasPoint(event.clientX, event.clientY);
    shootQueued = true;
  }

  function onMouseMove(event) {
    aim = canvasPoint(event.clientX, event.clientY);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);

  /** The move direction right now, normalised (zero when no key is held). */
  function direction() {
    let x = 0;
    let y = 0;
    for (const code of keys) {
      const d = KEY_DIRECTIONS[code];
      if (d) {
        x += d.x;
        y += d.y;
      }
    }
    const length = Math.hypot(x, y);
    if (length === 0) return { x: 0, y: 0 };
    return { x: x / length, y: y / length };
  }

  /** One step's input; pass / shoot are consumed here, so a tap fires once. */
  function takeStepInput() {
    const stepInput = {
      direction: direction(),
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      pass: passQueued,
      shoot: shootQueued,
      aim,
    };
    passQueued = false;
    shootQueued = false;
    return stepInput;
  }

  /** Confirm / pause presses since the last call, as action bits. */
  function takeActions() {
    const taken = actions;
    actions = ACTION_NONE;
    return taken;
  }

  return { direction, takeStepInput, takeActions };
}
