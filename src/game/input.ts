class Input {
  keys = new Set<string>();
  virt = new Set<string>();
  pressed = new Set<string>();
  moveX = 0;
  moveY = 0;
  lookDX = 0;
  lookDY = 0;
  left = false;
  right = false;
  wheel = 0;
  touchMode = false;
  locked = false;
  mouseX = 0;
  mouseY = 0;
  enabled = true;

  down(c: string) {
    return this.keys.has(c) || this.virt.has(c);
  }
  hit(c: string) {
    return this.pressed.has(c);
  }
  tap(c: string) {
    this.pressed.add(c);
  }
  hold(c: string, on: boolean) {
    if (on) this.virt.add(c);
    else this.virt.delete(c);
  }
  get axisX() {
    const k = (this.down('KeyD') || this.down('ArrowRight') ? 1 : 0) - (this.down('KeyA') || this.down('ArrowLeft') ? 1 : 0);
    return Math.max(-1, Math.min(1, k + this.moveX));
  }
  get axisY() {
    const k = (this.down('KeyW') || this.down('ArrowUp') ? 1 : 0) - (this.down('KeyS') || this.down('ArrowDown') ? 1 : 0);
    return Math.max(-1, Math.min(1, k + this.moveY));
  }
  get fire() {
    return this.left || this.down('FireBtn');
  }
  get aim() {
    return this.right || this.down('AimBtn');
  }
  endFrame() {
    this.pressed.clear();
    this.lookDX = 0;
    this.lookDY = 0;
    this.wheel = 0;
  }
  reset() {
    this.keys.clear();
    this.virt.clear();
    this.pressed.clear();
    this.left = this.right = false;
    this.moveX = this.moveY = 0;
  }
}
export const input = new Input();

let attached = false;
export function attachInput(canvas: HTMLElement) {
  if (attached) return;
  attached = true;
  window.addEventListener('keydown', (e) => {
    if (!input.enabled) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.code);
    input.keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => input.reset());
  document.addEventListener('pointerlockchange', () => {
    input.locked = document.pointerLockElement === canvas;
  });
  window.addEventListener('mousemove', (e) => {
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
    if (input.locked) {
      input.lookDX += e.movementX;
      input.lookDY += e.movementY;
    }
  });
  window.addEventListener('mousedown', (e) => {
    if (!input.enabled || input.touchMode) return;
    if ((e.target as HTMLElement).closest('[data-ui]')) return;
    if (e.button === 0) {
      input.left = true;
      input.pressed.add('MouseLeft');
    }
    if (e.button === 2) input.right = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.left = false;
    if (e.button === 2) input.right = false;
  });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener(
    'wheel',
    (e) => {
      if (!input.enabled) return;
      if ((e.target as HTMLElement).closest('[data-scroll]')) return;
      input.wheel += Math.sign(e.deltaY);
    },
    { passive: true }
  );
}
