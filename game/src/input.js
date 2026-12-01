// Keyboard and mouse input. WASD or arrows move, E gathers, Space swings
// the lantern hook, 1-5 craft at the lantern, R refuels, F eats a cooked
// clam, P pauses, M mutes. A mouse click swings toward the click.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let actions = 0;
  let mouse = { x: 0, y: 0, clicked: false };

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(codeOf(event));
    pressed.add(codeOf(event));
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(codeOf(event));
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, clicked: true };
  });
  window.addEventListener('blur', () => held.clear());

  return {
    /** Normalised movement direction from the keys held this frame. */
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const d = MOVE_KEYS[code];
        if (d) {
          x += d[0];
          y += d[1];
        }
      }
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    gathering() {
      return held.has('KeyE');
    },
    /** Keys pressed since the last call (edge-triggered). */
    takePressed() {
      const out = new Set(pressed);
      pressed.clear();
      return out;
    },
    /** One-shot actions (confirm / pause / mute) since the last call. */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** A mouse click since the last call, in canvas pixels, or null. */
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return { x: mouse.x, y: mouse.y };
    },
    mousePosition() {
      return { x: mouse.x, y: mouse.y };
    },
  };
}
