export interface InputState {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  fire: boolean;
  turretLeft: boolean;
  turretRight: boolean;
  mouseX: number;
  mouseY: number;
  pointerLocked: boolean;
}

export class InputManager {
  readonly state: InputState = {
    forward: false,
    back: false,
    left: false,
    right: false,
    boost: false,
    fire: false,
    turretLeft: false,
    turretRight: false,
    mouseX: 0,
    mouseY: 0,
    pointerLocked: false,
  };

  private canvas: HTMLCanvasElement;
  private disposed = false;
  private queuedAbility: 'shield' | 'boost' | 'missile' | 'repair' | null = null;
  private opticQueued = false;
  private wheel = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('pointerlockchange', this.onPointerLock);
    window.addEventListener('blur', this.onBlur);
    canvas.addEventListener('click', this.requestLock);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private onContextMenu = (e: Event) => {
    e.preventDefault();
  };

  private requestLock = () => {
    if (document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock?.();
    }
  };

  private onPointerLock = () => {
    this.state.pointerLocked = document.pointerLockElement === this.canvas;
  };

  private typingTarget(e: Event) {
    const target = e.target as HTMLElement | null;
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.typingTarget(e)) return;
    if (e.repeat && e.code !== 'Space') return;
    switch (e.code) {
      case 'KeyW':
        this.state.forward = true;
        break;
      case 'KeyS':
        this.state.back = true;
        break;
      case 'KeyA':
        this.state.left = true;
        break;
      case 'KeyD':
        this.state.right = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.state.boost = true;
        break;
      case 'Space':
        e.preventDefault();
        this.state.fire = true;
        break;
      case 'KeyQ':
        this.state.turretLeft = true;
        break;
      case 'KeyE':
        this.state.turretRight = true;
        break;
      case 'Digit1':
        this.queuedAbility = 'shield';
        break;
      case 'Digit2':
        this.queuedAbility = 'boost';
        break;
      case 'Digit3':
        this.queuedAbility = 'missile';
        break;
      case 'Digit4':
        this.queuedAbility = 'repair';
        break;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (this.typingTarget(e)) return;
    switch (e.code) {
      case 'KeyW':
        this.state.forward = false;
        break;
      case 'KeyS':
        this.state.back = false;
        break;
      case 'KeyA':
        this.state.left = false;
        break;
      case 'KeyD':
        this.state.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.state.boost = false;
        break;
      case 'Space':
        this.state.fire = false;
        break;
      case 'KeyQ':
        this.state.turretLeft = false;
        break;
      case 'KeyE':
        this.state.turretRight = false;
        break;
    }
  };

  private onBlur = () => {
    this.state.forward = false;
    this.state.back = false;
    this.state.left = false;
    this.state.right = false;
    this.state.boost = false;
    this.state.fire = false;
    this.state.turretLeft = false;
    this.state.turretRight = false;
  };

  consumeAbility() {
    const ability = this.queuedAbility;
    this.queuedAbility = null;
    return ability;
  }

  consumeOptic() {
    const queued = this.opticQueued;
    this.opticQueued = false;
    return queued;
  }

  consumeWheel() {
    const wheel = this.wheel;
    this.wheel = 0;
    return wheel;
  }

  private onWheel = (e: WheelEvent) => {
    if (this.typingTarget(e)) return;
    e.preventDefault();
    this.wheel += e.deltaY;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.state.pointerLocked) return;
    this.state.mouseX += e.movementX;
    this.state.mouseY += e.movementY;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button === 2) {
      const onCanvas = e.target === this.canvas;
      if (onCanvas || this.state.pointerLocked) this.opticQueued = true;
      return;
    }
    if (e.button !== 0) return;
    const onCanvas = e.target === this.canvas;
    if (!onCanvas && !this.state.pointerLocked) return;
    this.state.fire = true;
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.state.fire = false;
  };

  consumeMouseDelta(): { x: number; y: number } {
    const x = this.state.mouseX;
    const y = this.state.mouseY;
    this.state.mouseX = 0;
    this.state.mouseY = 0;
    return { x, y };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('pointerlockchange', this.onPointerLock);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('click', this.requestLock);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('wheel', this.onWheel);
  }
}
