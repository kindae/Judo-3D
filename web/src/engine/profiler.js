// Mesure du temps passé dans chaque sous-système, image par image.
// Lecture par le banc d'essai via window.__judoProf.
//
// Sous-systèmes : ai, logic (combat), anim (squelettes), spawn (création d'objets),
// ui (interface), camera, render (envoi des commandes de dessin), gpu (attente GPU
// si la mesure synchrone est activée).

const CAP = 20000;

/**
 * Les mesures sont rangées dans des tableaux typés circulaires (aucune allocation par
 * image) ; `frames` reconstruit la liste d'objets seulement quand on la lit.
 */
export class Profiler {
  constructor() {
    this.names = ['ai', 'logic', 'anim', 'spawn', 'ui', 'camera', 'render', 'gpu'];
    this.idx = {};
    this.names.forEach((n, i) => (this.idx[n] = i));
    this.cur = new Float64Array(this.names.length);
    this.start = new Float64Array(this.names.length);
    this.cols = this.names.map(() => new Float32Array(CAP));
    this.t = new Float64Array(CAP);
    this.dt = new Float32Array(CAP);
    this.n = 0; // nombre total d'images enregistrées
    this.enabled = true;
    this.events = []; // évènements notables (rares)
  }

  begin(name) {
    this.start[this.idx[name]] = performance.now();
  }

  end(name) {
    const i = this.idx[name];
    this.cur[i] += performance.now() - this.start[i];
  }

  add(name, ms) {
    this.cur[this.idx[name]] += ms;
  }

  note(kind, detail) {
    this.events.push({ t: performance.now(), kind, detail });
    if (this.events.length > 2000) this.events.shift();
  }

  frame(now, dt) {
    if (this.enabled) {
      const k = this.n % CAP;
      this.t[k] = now;
      this.dt[k] = dt;
      for (let i = 0; i < this.cur.length; i++) this.cols[i][k] = this.cur[i];
      this.n++;
    }
    this.cur.fill(0);
  }

  /** Liste des images enregistrées (pour le banc d'essai). */
  get frames() {
    const out = [];
    const count = Math.min(this.n, CAP);
    for (let j = this.n - count; j < this.n; j++) {
      const k = j % CAP;
      const f = { t: this.t[k], dt: this.dt[k] };
      this.names.forEach((nm, i) => (f[nm] = this.cols[i][k]));
      out.push(f);
    }
    return out;
  }

  reset() {
    this.n = 0;
    this.events.length = 0;
  }
}

export const prof = new Profiler();
if (typeof window !== 'undefined') window.__judoProf = prof;
