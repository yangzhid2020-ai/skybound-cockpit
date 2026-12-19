// Keyboard + mouse. Held keys feed the flight model; discrete presses are
// queued as actions for the main loop (flaps, gear, camera, ...).
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.actions = [];
    this.mouse = { x: 640, y: 360, down: false, dragX: 0, dragY: 0, clicked: null };
    this.wheel = 0;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
      if (!e.repeat) this.actions.push(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    const toLocal = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / r.width * 1280,
        y: (e.clientY - r.top) / r.height * 720,
      };
    };
    canvas.addEventListener('pointermove', (e) => {
      const p = toLocal(e);
      if (this.mouse.down) {
        this.mouse.dragX = (p.x - this.mouse.startX) / 260;
        this.mouse.dragY = (p.y - this.mouse.startY) / 220;
      }
      this.mouse.x = p.x; this.mouse.y = p.y;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const p = toLocal(e);
      this.mouse.down = true;
      this.mouse.startX = p.x; this.mouse.startY = p.y;
      this.mouse.dragX = 0; this.mouse.dragY = 0;
      this.mouse.clicked = p;
      this.actions.push('__click');
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
      this.mouse.dragX = 0; this.mouse.dragY = 0;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += e.deltaY < 0 ? 0.06 : -0.06;
    }, { passive: false });
  }
  has(...ks) { return ks.some((k) => this.keys.has(k)); }
  // Continuous stick/throttle demand for this frame.
  axes() {
    let pitch = 0, roll = 0, yaw = 0, throttle = 0;
    if (this.has('w', 'arrowup')) pitch += 1;
    if (this.has('s', 'arrowdown')) pitch -= 1;
    if (this.has('a', 'arrowleft')) roll -= 1;
    if (this.has('d', 'arrowright')) roll += 1;
    if (this.has('q')) yaw -= 1;
    if (this.has('e')) yaw += 1;
    if (this.has('shift', '+', '=')) throttle += 1;
    if (this.has('control', '-', '_')) throttle -= 1;
    if (this.mouse.down) {
      roll += clampNum(this.mouse.dragX, -1, 1);
      pitch += clampNum(-this.mouse.dragY, -1, 1);
    }
    return {
      pitch: clampNum(pitch, -1, 1),
      roll: clampNum(roll, -1, 1),
      yaw,
      throttle,
      brakes: this.has(' '),
    };
  }
  drainActions() {
    const a = this.actions;
    this.actions = [];
    return a;
  }
}
function clampNum(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
