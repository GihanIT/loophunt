/** Gameplay input: keyboard, mouse look, pointer lock with a graceful fallback. */
export class InputManager {
  private canvas: HTMLCanvasElement;
  keys = new Set<string>();
  pressed = new Set<string>();
  mouse = new Set<number>();
  mousePressed = new Set<number>();
  lookX = 0;
  lookY = 0;
  wheelDelta = 0;
  enabled = false;
  pointerLocked = false;
  fallbackAim = false;
  private hadLock = false;
  private lockTimer = 0;

  onPointerLockChange: ((locked: boolean) => void) | null = null;
  onEscape: (() => void) | null = null;
  onWheel: ((delta: number) => void) | null = null;
  onFirstGesture: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.attach();
  }

  private attach(): void {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        // Handle Escape even while pointer-locked; the browser may also release
        // the lock, in which case Game's pause guard prevents a double toggle.
        this.onEscape?.();
        return;
      }
      if (this.isTyping()) return;
      if (this.enabled) {
        const block = [
          'Tab',
          'Space',
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ShiftLeft',
          'ShiftRight',
          'KeyE',
          'KeyR',
          'KeyQ',
          'KeyG',
          'KeyC',
          'Digit1',
          'Digit2',
          'Digit3',
          'Digit4',
        ];
        if (block.includes(e.code)) e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.clear();
    });

    window.addEventListener('mousedown', (e) => {
      this.onFirstGesture?.();
      if (!this.enabled) return;
      if (!this.pointerLocked && !this.fallbackAim) return;
      if (e.button === 0 || e.button === 2) {
        this.mouse.add(e.button);
        this.mousePressed.add(e.button);
      }
    });

    window.addEventListener('mouseup', (e) => {
      this.mouse.delete(e.button);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (!this.pointerLocked && !this.fallbackAim) return;
      this.lookX += e.movementX || 0;
      this.lookY += e.movementY || 0;
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled) return;
        if (!this.pointerLocked && !this.fallbackAim) return;
        e.preventDefault();
        this.wheelDelta += Math.sign(e.deltaY);
        this.onWheel?.(Math.sign(e.deltaY));
      },
      { passive: false },
    );

    window.addEventListener('contextmenu', (e) => {
      if (this.enabled) e.preventDefault();
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      const was = this.pointerLocked;
      this.pointerLocked = locked;
      if (locked) {
        this.hadLock = true;
        this.fallbackAim = false;
      }
      if (was !== locked) this.onPointerLockChange?.(locked);
    });

    document.addEventListener('pointerlockerror', () => {
      this.enableFallbackAim();
    });

    // Keep the fallback cursor hidden while aiming.
    this.canvas.addEventListener('mousemove', () => {
      if (this.fallbackAim && this.enabled) this.canvas.classList.add('aiming');
    });
  }

  private isTyping(): boolean {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
  }

  requestLock(): void {
    if (this.pointerLocked) return;
    const anyCanvas = this.canvas as HTMLCanvasElement & {
      requestPointerLock: (opts?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    };
    try {
      const p = anyCanvas.requestPointerLock();
      if (p && typeof (p as Promise<void>).then === 'function') {
        (p as Promise<void>).catch(() => this.enableFallbackAim());
      }
      if (this.lockTimer) clearTimeout(this.lockTimer);
      this.lockTimer = window.setTimeout(() => {
        if (!this.pointerLocked && this.enabled) this.enableFallbackAim();
      }, 600);
    } catch {
      this.enableFallbackAim();
    }
  }

  enableFallbackAim(): void {
    if (this.hadLock) return;
    this.fallbackAim = true;
    this.canvas.classList.add('fallback-aim');
    this.canvas.classList.add('aiming');
  }

  exitLock(): void {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.canvas.classList.remove('fallback-aim', 'aiming');
    this.fallbackAim = false;
  }

  /** True when gameplay input should be accepted. */
  get aiming(): boolean {
    return this.pointerLocked || this.fallbackAim;
  }

  isDown(code: string): boolean {
    return this.enabled && this.keys.has(code);
  }

  wasPressed(code: string): boolean {
    return this.enabled && this.pressed.has(code);
  }

  mouseDown(button = 0): boolean {
    return this.enabled && this.mouse.has(button);
  }

  mouseWasPressed(button = 0): boolean {
    return this.enabled && this.mousePressed.has(button);
  }

  consumeLook(): { x: number; y: number } {
    const out = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  endFrame(): void {
    this.pressed.clear();
    this.mousePressed.clear();
    this.wheelDelta = 0;
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) {
      this.keys.clear();
      this.mouse.clear();
      this.lookX = 0;
      this.lookY = 0;
    }
  }
}
