// COASTAL APEX — input.js
// One job: keyboard + mouse state, and the edge-triggered keys the state
// machine consumes (Enter to start, P to pause, R to restart, M to mute).

export function createInput() {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered: consumed by readPressed()
  let anyKey = false;

  function down(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    if (!e.repeat) pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    anyKey = true;
  }

  function up(e) {
    keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  }

  function blur() {
    keys.clear();
  }

  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);

  const api = {
    keys,
    get anyKey() {
      return anyKey;
    },
    // Steering: -1 left, +1 right. Arrows or WASD.
    get steer() {
      const l = keys.has('ArrowLeft') || keys.has('a') ? 1 : 0;
      const r = keys.has('ArrowRight') || keys.has('d') ? 1 : 0;
      return r - l;
    },
    get throttle() {
      return keys.has('ArrowUp') || keys.has('w');
    },
    get brake() {
      return keys.has('ArrowDown') || keys.has('s');
    },
    get drift() {
      return keys.has(' ');
    },
    // True once per physical press.
    readPressed(name) {
      if (pressed.has(name)) {
        pressed.delete(name);
        return true;
      }
      return false;
    },
    consumeAllPressed() {
      pressed.clear();
    },
    // Mouse: a click anywhere (used to start from the title screen).
    clicked: false,
  };

  window.addEventListener('mousedown', () => {
    api.clicked = true;
    anyKey = true;
  });

  return api;
}
