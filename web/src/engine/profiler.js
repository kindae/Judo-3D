// Mesure du temps passé dans chaque sous-système, image par image.
// Lecture par le banc d'essai via window.__judoProf.
//
// Sous-systèmes : ai, logic (combat), anim (squelettes), spawn (création d'objets),
// ui (interface), camera, render (envoi des commandes de dessin), gpu (attente GPU
// si la mesure synchrone est activée).

const CAP = 20000;

export class Profiler {
  constructor() {
    this.names = ['ai', 'logic', 'anim', 'spawn', 'ui', 'camera', 'render', 'gpu'];
    this.cur = {};
    this.start = {};
    for (const n of this.names) this.cur[n] = 0;
    this.frames = []; // [{t, dt, ai, logic, ...}]
    this.enabled = true;
    this.events = []; // évènements notables (création, compilation de shaders...)
  }

  begin(name) {
    this.start[name] = performance.now();
  }

  end(name) {
    const s = this.start[name];
    if (s !== undefined) this.cur[name] += performance.now() - s;
  }

  /** Ajoute une durée mesurée ailleurs. */
  add(name, ms) {
    this.cur[name] = (this.cur[name] || 0) + ms;
  }

  note(kind, detail) {
    this.events.push({ t: performance.now(), kind, detail });
    if (this.events.length > 2000) this.events.shift();
  }

  /** Fin d'image : enregistre la durée depuis l'image précédente et les sous-systèmes. */
  frame(now, dt) {
    if (this.enabled) {
      const f = { t: now, dt };
      for (const n of this.names) f[n] = this.cur[n];
      this.frames.push(f);
      if (this.frames.length > CAP) this.frames.shift();
    }
    for (const n of this.names) this.cur[n] = 0;
  }

  reset() {
    this.frames.length = 0;
    this.events.length = 0;
  }
}

export const prof = new Profiler();
if (typeof window !== 'undefined') window.__judoProf = prof;
