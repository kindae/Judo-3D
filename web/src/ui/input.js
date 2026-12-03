// Entrées : clavier (ZQSD/WASD/flèches + J K L I U, Échap/P, F3) et commandes tactiles
// multipoint (joystick à gauche, boutons à droite). Les directions sont relatives à la caméra.
import * as THREE from 'three';

const KEYS_MOVE = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const _v = new THREE.Vector2();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const KEYS_ACTION = { KeyJ: 'grip', KeyK: 'throw', KeyL: 'defend', KeyI: 'special', KeyU: 'pin' };

export class Input {
  constructor(app) {
    this.app = app;
    this.held = new Set();
    this.touchMove = new THREE.Vector2();
    this.touchDefend = false;
    this.queue = [];
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.held.add(e.code);
      if (KEYS_ACTION[e.code]) this.queue.push(KEYS_ACTION[e.code]);
      if (e.code === 'Escape' || e.code === 'KeyP') app.onBack();
      if (e.code === 'F3') {
        e.preventDefault();
        app.togglePerf();
      }
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
  }

  press(action) {
    this.queue.push(action);
  }

  /** Applique les entrées au judoka du joueur (direction relative à la caméra). */
  apply(player, match) {
    const v = _v.set(0, 0);
    for (const k of this.held) {
      const m = KEYS_MOVE[k];
      if (m) {
        v.x += m[0];
        v.y += m[1];
      }
    }
    if (v.length() > 1) v.normalize();
    if (this.touchMove.length() > v.length()) v.copy(this.touchMove);
    const fwd = this.app.camera.getWorldDirection(_fwd);
    fwd.y = 0;
    fwd.normalize();
    const right = _right.crossVectors(fwd, UP).normalize();
    player.moveInput.set(right.x * v.x + fwd.x * v.y, right.z * v.x + fwd.z * v.y);
    player.defending = this.held.has('KeyL') || this.touchDefend;
    while (this.queue.length) match.onAction(player, this.queue.shift());
  }
}

/** Commandes tactiles : joystick flottant et boutons d'action. */
export class TouchControls {
  constructor(root, input, match) {
    this.input = input;
    this.match = match;
    this.el = document.createElement('div');
    this.el.className = 'touch';
    this.el.innerHTML = `
      <div class="joy-zone"><div class="joy"><div class="knob"></div></div></div>
      <button class="tb tb-throw" data-a="throw">PROJETER</button>
      <button class="tb tb-grip" data-a="grip">SAISIR</button>
      <button class="tb tb-defend" data-a="defend">DÉFENSE</button>
      <button class="tb tb-special" data-a="special">SPÉCIAL</button>
      <button class="tb tb-pin" data-a="pin">IMMOBILISER</button>`;
    root.appendChild(this.el);
    this.joy = this.el.querySelector('.joy');
    this.knob = this.el.querySelector('.knob');
    this.pin = this.el.querySelector('.tb-pin');
    this.joyId = null;
    this.center = [0, 0];
    const zone = this.el.querySelector('.joy-zone');
    zone.addEventListener('pointerdown', (e) => {
      if (this.joyId !== null) return;
      this.joyId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      this.center = [e.clientX, e.clientY];
      this.joy.style.left = e.clientX + 'px';
      this.joy.style.top = e.clientY + 'px';
      this.joy.classList.add('active');
      this.move(e);
    });
    zone.addEventListener('pointermove', (e) => e.pointerId === this.joyId && this.move(e));
    const up = (e) => {
      if (e.pointerId !== this.joyId) return;
      this.joyId = null;
      input.touchMove.set(0, 0);
      this.knob.style.transform = 'translate(-50%,-50%)';
      this.joy.classList.remove('active');
      this.joy.style.left = '';
      this.joy.style.top = '';
    };
    zone.addEventListener('pointerup', up);
    zone.addEventListener('pointercancel', up);
    for (const b of this.el.querySelectorAll('.tb')) {
      const a = b.dataset.a;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.classList.add('down');
        if (a === 'defend') input.touchDefend = true;
        input.press(a);
      });
      const rel = () => {
        b.classList.remove('down');
        if (a === 'defend') input.touchDefend = false;
      };
      b.addEventListener('pointerup', rel);
      b.addEventListener('pointercancel', rel);
      b.addEventListener('pointerleave', rel);
    }
  }

  move(e) {
    const R = 70;
    let dx = e.clientX - this.center[0];
    let dy = e.clientY - this.center[1];
    const l = Math.hypot(dx, dy);
    if (l > R) {
      // le socle suit le doigt
      this.center[0] += (dx / l) * (l - R);
      this.center[1] += (dy / l) * (l - R);
      this.joy.style.left = this.center[0] + 'px';
      this.joy.style.top = this.center[1] + 'px';
      dx = (dx / l) * R;
      dy = (dy / l) * R;
    }
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    this.input.touchMove.set(dx / R, -dy / R);
  }

  update() {
    const v = !!this.match && this.match.canPin(this.match.player);
    if (v !== this.pinShown) {
      this.pinShown = v;
      this.pin.style.display = v ? '' : 'none';
    }
  }

  dispose() {
    this.el.remove();
  }
}
