// Sunset Strikers — keyboard and mouse. Pass and shoot are one-shot actions:
// they fire once per press, not once per frame the key is held.

const KEY_DIRS = {
  KeyW: { x: 0, y: -1 },
  ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

export function createInput(canvas, hooks) {
  const keys = new Set();
  const pointer = { x: 0, y: 0, inside: false };
  let passQueued = false;
  let shootQueued = false;
  let shootAim = null;
  let pauseQueued = false;
  let enterQueued = false;

  function toGame(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / Math.max(1, rect.width);
    const sy = canvas.height / Math.max(1, rect.height);
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
  }

  function onKeyDown(e) {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') passQueued = true;
    if (e.code === 'KeyK') {
      shootQueued = true;
      shootAim = null;
    }
    if (e.code === 'KeyP') pauseQueued = true;
    if (e.code === 'Enter') enterQueued = true;
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onMouseMove(e) {
    const p = toGame(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
  }

  function onMouseDown(e) {
    const p = toGame(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
    // A click shoots toward the pointer.
    shootQueued = true;
    shootAim = { x: p.x, y: p.y };
    if (hooks && hooks.onClick) hooks.onClick(p);
  }

  function onBlur() {
    keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    pointer,
    // The movement + action input for this frame. One-shot flags are
    // consumed here, so holding Space does not pass every frame.
    read() {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const d = KEY_DIRS[code];
        if (d) {
          x += d.x;
          y += d.y;
        }
      }
      const len = Math.hypot(x, y);
      if (len > 0) {
        x /= len;
        y /= len;
      }
      const out = {
        direction: { x, y },
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        pass: passQueued,
        shoot: shootQueued,
        aim: shootAim,
      };
      passQueued = false;
      shootQueued = false;
      shootAim = null;
      return out;
    },
    // Edge-triggered UI keys, consumed by the caller.
    consumePause() {
      const v = pauseQueued;
      pauseQueued = false;
      return v;
    },
    consumeEnter() {
      const v = enterQueued;
      enterQueued = false;
      return v;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
    },
  };
}
