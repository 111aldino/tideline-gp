// Keyboard and mouse input: held keys become driving controls, taps become one-shot
// actions the screen logic consumes. The game never reads the DOM anywhere else.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_PICK_1 = 8;
export const ACTION_PICK_2 = 16;
export const ACTION_PICK_3 = 32;
export const ACTION_LEFT = 64;
export const ACTION_RIGHT = 128;

const HELD = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space',
]);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let clicked = null;
  let interacted = false;

  function onKeyDown(event) {
    interacted = true;
    if (HELD.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'Digit1') actions |= ACTION_PICK_1;
    if (event.code === 'Digit2') actions |= ACTION_PICK_2;
    if (event.code === 'Digit3') actions |= ACTION_PICK_3;
    if (event.code === 'ArrowLeft' || event.code === 'KeyA') actions |= ACTION_LEFT;
    if (event.code === 'ArrowRight' || event.code === 'KeyD') actions |= ACTION_RIGHT;
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onPointerDown(event) {
    interacted = true;
    const rect = canvas.getBoundingClientRect();
    clicked = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** Driving controls from held keys, in the shape carPhysics expects. */
    drivingControls() {
      const throttle = held.has('ArrowUp') || held.has('KeyW') ? 1 : 0;
      const brake = held.has('ArrowDown') || held.has('KeyS') ? 1 : 0;
      const left = held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0;
      const right = held.has('ArrowRight') || held.has('KeyD') ? 1 : 0;
      return { throttle, brake, steer: right - left, handbrake: held.has('Space') };
    },
    /** One-shot actions since the last call; reading clears them. */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** The last canvas click in canvas pixels, or null; reading clears it. */
    takeClick() {
      const out = clicked;
      clicked = null;
      return out;
    },
    /** True once the player has pressed or clicked anything (audio may start then). */
    hasInteracted() {
      return interacted;
    },
  };
}
