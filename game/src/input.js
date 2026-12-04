// Starlight Voyager — keyboard and mouse. WASD / arrows thrust, Space brake,
// E scan, F dock / interact, M map, H help, P pause, R restart, Esc close.
// Mouse: click a point to set an autopilot target; the ship flies there.
export function createInput() {
  return {
    keys: new Set(),
    mouse: { x: 0, y: 0, down: false },
    autopilot: null,
    pressed: new Set(),
  };
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'brake',
};

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const action = KEYMAP[event.code] ?? event.code;
    input.keys.add(action);
    input.pressed.add(action);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(KEYMAP[event.code] ?? event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.mouse.down = true;
  });
  window.addEventListener('pointerup', () => {
    input.mouse.down = false;
  });
}

/** Consume a just-pressed key (true once per press). */
export function wasPressed(input, action) {
  if (!input.pressed.has(action)) return false;
  input.pressed.delete(action);
  return true;
}

/** Thrust vector from held keys, or from the autopilot target. */
export function thrustVector(input, ship, camera) {
  let x = 0;
  let y = 0;
  if (input.keys.has('left')) x -= 1;
  if (input.keys.has('right')) x += 1;
  if (input.keys.has('up')) y -= 1;
  if (input.keys.has('down')) y += 1;
  if (x === 0 && y === 0 && input.autopilot) {
    const dx = input.autopilot.x - ship.x;
    const dy = input.autopilot.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) {
      input.autopilot = null;
    } else {
      x = dx / d;
      y = dy / d;
    }
  }
  if (x !== 0 && y !== 0) {
    const n = Math.hypot(x, y);
    x /= n;
    y /= n;
  }
  return { x, y, brake: input.keys.has('brake') };
}

/** Turn a mouse click (screen coords) into a world-space autopilot target. */
export function setAutopilot(input, screenX, screenY, camera) {
  input.autopilot = {
    x: camera.x + screenX - camera.w / 2,
    y: camera.y + screenY - camera.h / 2,
  };
}
