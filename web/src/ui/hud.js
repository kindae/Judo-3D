// Interface du combat : tableau de marque, chronomètre, endurance, déséquilibre,
// annonces de l'arbitre, aperçu de technique, osaekomi, pause, résultat.
// Portage de godot/scripts/ui/hud.gd.
import { PHASE } from '../game/phases.js';
import { S } from '../game/fighter.js';
import { alignment } from '../game/technique.js';
import { TouchControls } from './input.js';
import { game, settings, MODE, ROUND_NAMES, BELT_NAMES, tournamentOver, nextRound } from '../game/store.js';

const fmt = (t) => {
  const s = Math.ceil(t);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export class Hud {
  /** Construit une seule fois ; bind()/unbind() à chaque combat (aucune recréation). */
  constructor(app) {
    this.app = app;
    this.m = null;
    this.announceT = 0;
    this.hintT = 0;
    this.techT = 0;
    const el = (this.el = document.createElement('div'));
    el.className = 'hud';
    el.innerHTML = `
      <div class="board">
        <div class="row w"><span class="chip"></span><div class="who"><span class="nm"></span><div class="bar"><i></i></div></div><span class="sc"></span><span class="shido"></span></div>
        <div class="row b"><span class="chip"></span><div class="who"><span class="nm"></span><div class="bar"><i></i></div></div><span class="sc"></span><span class="shido"></span></div>
        <div class="clock"><span class="time">4:00</span><span class="gs">GOLDEN SCORE</span></div>
        <div class="legend">I · W · Y</div>
      </div>
      <canvas class="kuz" width="120" height="120"></canvas><div class="kuz-l">Déséquilibre adverse</div>
      <button class="pause-btn" aria-label="Pause">II</button>
      <div class="announce"></div><div class="tech"></div><div class="hint"></div>
      <div class="preview"></div>
      <div class="osae"><span></span><div class="bar"><i></i></div></div>
      <div class="overlay pause"><div class="panel"><h2>PAUSE</h2>
        <button class="btn primary" data-a="resume">Reprendre</button>
        <button class="btn" data-a="restart">Recommencer</button>
        <button class="btn" data-a="menu">Menu principal</button>
        <p class="keys">Clavier : ZQSD/WASD/flèches · J saisir · K projeter · L défense · I spécial · U immobiliser · Échap pause · F3 mesures</p></div></div>
      <div class="overlay result"><div class="panel"><h2></h2><p class="reason"></p><p class="reward"></p>
        <button class="btn primary" data-a="next">Rejouer</button><button class="btn" data-a="menu">Menu principal</button></div></div>`;
    el.style.display = 'none';
    document.getElementById('ui').appendChild(el);
    const q = (s) => el.querySelector(s);
    this.rows = [q('.row.w'), q('.row.b')].map((r) => ({
      nm: r.querySelector('.nm'), sc: r.querySelector('.sc'), bar: r.querySelector('.bar i'), shido: r.querySelector('.shido'),
    }));
    this.time = q('.time');
    this.gs = q('.gs');
    this.kuz = q('.kuz');
    this.annEl = q('.announce');
    this.techEl = q('.tech');
    this.hintEl = q('.hint');
    this.prev = q('.preview');
    this.osae = q('.osae');
    this.osaeTxt = q('.osae span');
    this.osaeBar = q('.osae .bar i');
    this.pause = q('.overlay.pause');
    this.result = q('.overlay.result');
    q('.pause-btn').addEventListener('click', () => this.m && this.m.togglePause());
    el.addEventListener('click', (e) => {
      const a = e.target.dataset && e.target.dataset.a;
      if (!a || !this.m) return;
      if (a === 'resume') this.m.togglePause();
      if (a === 'restart') app.startMatch(game.mode);
      if (a === 'menu') app.toMenu();
      if (a === 'next') this.nextAction();
    });
    this.touch = new TouchControls(el, app.input, null);
  }

  bind(match) {
    this.m = match;
    this.touch.match = match;
    this.touch.el.style.display = settings.touchControls ? '' : 'none';
    match.fighters.forEach((f, i) => (this.rows[i].nm.textContent = f.name));
    this.announceT = this.hintT = this.techT = 0;
    this.annEl.textContent = this.hintEl.textContent = this.techEl.textContent = this.prev.textContent = '';
    this.pause.classList.remove('show');
    this.result.classList.remove('show');
    clearTimeout(this.resultTimer);
    this.el.style.display = '';
  }

  unbind() {
    this.m = null;
    this.touch.match = null;
    clearTimeout(this.resultTimer);
    this.el.style.display = 'none';
  }

  announce(text, d = 1.5) {
    console.info('[ARBITRE] ' + text);
    this.annEl.textContent = text;
    this.announceT = d;
  }

  isAnnouncing() {
    return this.announceT > 0;
  }

  hint(text, d = 3) {
    this.hintEl.textContent = text;
    this.hintT = d;
  }

  technique(name, byPlayer) {
    console.info(`[TECHNIQUE] ${name} (${byPlayer ? 'blanc' : 'bleu'})`);
    this.techEl.textContent = name;
    this.techEl.style.color = byPlayer ? '#f5c740' : '#8cb3ff';
    this.techT = 1.6;
  }

  showPause(on) {
    this.pause.classList.toggle('show', on);
  }

  showResult(won, reason) {
    this.resultTimer = setTimeout(() => {
      this.result.querySelector('h2').textContent = won ? 'VICTOIRE' : 'DÉFAITE';
      this.result.querySelector('.reason').textContent = reason;
      const r = game.lastReward;
      const lines = [];
      const t = game.tournament;
      if (game.mode === MODE.TOURNAMENT && t) {
        if (won && t.round === 3) lines.push('Tournoi gagné : médaille d\'or !');
        else if (!won) lines.push(`Éliminé en ${ROUND_NAMES[t.round].toLowerCase()}${r.medal ? ' · médaille de ' + r.medal : ''}`);
        else lines.push(`${ROUND_NAMES[t.round]} gagné !`);
      }
      if (r.xp > 0) lines.push(`+${r.xp} XP`);
      if (r.after && r.after !== r.before) lines.push(`Nouvelle ceinture : ${BELT_NAMES[r.after]} !`);
      this.result.querySelector('.reward').innerHTML = lines.join('<br>');
      const btn = this.result.querySelector('[data-a=next]');
      if (game.mode === MODE.TOURNAMENT) {
        btn.textContent = tournamentOver() ? 'Nouveau tournoi' : `${ROUND_NAMES[t.round + 1]} contre ${t.opponents[t.round + 1]}`;
      } else btn.textContent = 'Rejouer';
      this.result.classList.add('show');
    }, 1800);
  }

  nextAction() {
    if (game.mode === MODE.TOURNAMENT) {
      if (tournamentOver()) game.tournament = null;
      else nextRound();
    }
    this.app.startMatch(game.mode);
  }

  refresh() {
    const m = this.m;
    const b = m.board;
    const dt = this.app.lastDt;
    for (let s = 0; s < 2; s++) {
      const r = this.rows[s];
      r.bar.style.width = m.fighters[s].stamina + '%';
      r.sc.textContent = `${b.ippon[s] ? 1 : 0}   ${b.wazaari[s]}   ${b.yuko[s]}`;
      r.shido.innerHTML = '<i></i>'.repeat(b.shido[s]);
    }
    this.time.textContent = m.training ? 'ENTRAÎNEMENT' : b.golden ? '+' + fmt(b.goldenTime) : fmt(b.timeLeft);
    this.gs.style.display = b.golden ? '' : 'none';
    this.drawKuzushi();
    // technique que déclencherait « Projeter » et efficacité du déséquilibre
    const pl = m.player;
    if (m.phase === PHASE.FIGHT && pl.state === S.GRIP && pl.hasGrip && !game.autoplay) {
      const t = m.chooseTechnique(pl);
      const al = alignment(t, [m.cpu.kuzushi.x, m.cpu.kuzushi.y]);
      this.prev.textContent = `PROJETER → ${t.name} · déséquilibre ${Math.round(al * 100)} %`;
      this.prev.style.color = al < t.min ? '#bbb' : al < 0.55 ? '#f5c740' : '#66ff80';
    } else this.prev.textContent = '';
    const os = m.phase === PHASE.OSAEKOMI;
    this.osae.style.display = os ? '' : 'none';
    if (os) {
      const o = m.osae;
      this.osaeBar.style.width = (100 * o.time) / b.osaekomiLimit() + '%';
      this.osaeTxt.textContent = `OSAEKOMI ${Math.floor(o.time)} s · ${o.tori === pl ? 'Vous immobilisez' : 'Vous êtes immobilisé'} · dégagement ${Math.round(o.escape * 100)} %`;
    }
    this.announceT -= dt / Math.max(this.app.timeScale, 0.01);
    this.annEl.style.opacity = Math.max(0, Math.min(1, this.announceT * 2));
    this.hintT -= dt;
    this.hintEl.style.opacity = Math.max(0, Math.min(1, this.hintT * 2));
    this.techT -= dt;
    this.techEl.style.opacity = Math.max(0, Math.min(1, this.techT * 2));
    if (this.touch) this.touch.update();
  }

  drawKuzushi() {
    const g = this.kuz.getContext('2d');
    const k = this.m.cpu.kuzushi;
    const c = 60;
    const r = 46;
    g.clearRect(0, 0, 120, 120);
    g.fillStyle = 'rgba(15,17,23,0.7)';
    g.beginPath();
    g.arc(c, c, r + 8, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(c, c, r, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(242,89,64,0.8)';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(c, c, r, Math.PI * 0.25, Math.PI * 0.75);
    g.stroke();
    const l = Math.hypot(k.x, k.y);
    const col = l < 0.35 ? '#66e680' : l < 0.6 ? '#ffcc40' : '#ff5940';
    const px = c - k.x * r;
    const py = c - k.y * r;
    g.strokeStyle = col;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(c, c);
    g.lineTo(px, py);
    g.stroke();
    g.fillStyle = col;
    g.beginPath();
    g.arc(px, py, 7, 0, Math.PI * 2);
    g.fill();
  }
}
