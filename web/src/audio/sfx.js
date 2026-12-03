// Effets sonores (sons synthétisés par godot/tools/make_sounds.py) et ambiance du public.
// Web Audio : décodage au chargement, lecture sans création d'élément <audio>.
import { settings, onSettings } from '../game/store.js';

const NAMES = ['impact_heavy', 'impact_light', 'grip', 'whoosh', 'block', 'crowd_loop', 'cheer',
  'ooh', 'gong', 'bell', 'beep', 'click', 'step'];

class Sfx {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.master = null;
    this.crowdGain = null;
    this.crowdSrc = null;
    this.crowdTarget = 0;
  }

  async load(base = './assets/sounds/') {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0;
    this.crowdGain.connect(this.master);
    this.applyVolume();
    onSettings(() => this.applyVolume());
    await Promise.all(NAMES.map(async (n) => {
      try {
        const r = await fetch(`${base}${n}.wav`);
        this.buffers[n] = await this.ctx.decodeAudioData(await r.arrayBuffer());
      } catch {
        /* son manquant : le jeu continue sans */
      }
    }));
    // l'audio ne peut démarrer qu'après un geste de l'utilisateur
    const unlock = () => this.ctx && this.ctx.state === 'suspended' && this.ctx.resume();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
  }

  applyVolume() {
    if (this.master) this.master.gain.value = settings.sound ? settings.volume : 0;
  }

  play(name, db = 0, pitchVar = 0.06) {
    const b = this.buffers[name];
    if (!b || !this.ctx || this.ctx.state !== 'running') return;
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchVar;
    const g = this.ctx.createGain();
    g.gain.value = Math.pow(10, db / 20);
    src.connect(g).connect(this.master);
    src.start();
  }

  crowd(on) {
    if (!this.ctx || !this.buffers.crowd_loop) return;
    if (on && !this.crowdSrc) {
      this.crowdSrc = this.ctx.createBufferSource();
      this.crowdSrc.buffer = this.buffers.crowd_loop;
      this.crowdSrc.loop = true;
      this.crowdSrc.connect(this.crowdGain);
      this.crowdSrc.start();
    }
    this.crowdTarget = on ? 0.14 : 0;
    this.crowdGain.gain.setTargetAtTime(this.crowdTarget, this.ctx.currentTime, 0.6);
  }

  /** Pic de bruit du public, qui redescend tout seul. */
  swell(level = 0.45) {
    if (!this.crowdGain) return;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.cancelScheduledValues(t);
    this.crowdGain.gain.setValueAtTime(level, t);
    this.crowdGain.gain.setTargetAtTime(this.crowdTarget, t + 0.3, 1.2);
  }

  onEvent(kind) {
    switch (kind) {
      case 'hajime': case 'golden': this.play('bell', -6, 0); break;
      case 'mate': this.play('beep', -8, 0); break;
      case 'grip': this.play('grip', -6); break;
      case 'attack': this.play('whoosh', -4); break;
      case 'blocked': this.play('block', -4); break;
      case 'impact': this.play('impact_heavy', 0); break;
      case 'ippon': this.play('cheer', -2, 0.02); this.swell(0.5); break;
      case 'waza-ari': this.play('ooh', -4); this.swell(0.3); break;
      case 'yuko': case 'toketa': this.play('ooh', -9); break;
      case 'osaekomi': this.play('bell', -9, 0); break;
      case 'shido': this.play('beep', -6, 0); break;
      case 'end': this.play('gong', -3, 0); this.swell(0.4); break;
    }
  }
}

export const sfx = new Sfx();
