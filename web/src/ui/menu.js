// Menu principal (portage du menu Godot) : dojo en arrière-plan, profil, modes, techniques,
// réglages.
import * as THREE from 'three';
import { Dojo, TATAMI_H } from '../world/dojo.js';
import { Fighter } from '../game/fighter.js';
import { TECHNIQUES } from '../game/technique.js';
import {
  settings, setSetting, profile, rank, rankProgress, playerBelt, BELTS, BELT_NAMES, MODE, game,
  QUALITY_NAMES, DIFF_NAMES,
} from '../game/store.js';
import { prof } from '../engine/profiler.js';

export class MenuScene {
  constructor(app) {
    this.app = app;
    this.t = 0;
    prof.begin('spawn');
    this.dojo = new Dojo(app.quality.profile());
    app.scene.add(this.dojo.group);
    prof.end('spawn');
    this.fighters = [0, 1].map((s) => {
      const f = new Fighter(s, '', s === 0 ? playerBelt() : BELTS.black, s);
      f.root.position.set(s === 0 ? -0.9 : 0.9, TATAMI_H, 0);
      f.faceTowards(new THREE.Vector3(s === 0 ? 0.9 : -0.9, 0, 0), 0);
      f.restart('rei', 0);
      f.once(() => f.play('guard', 0.4));
      f.addTo(app.scene);
      return f;
    });
    app.camera.fov = 50;
    app.camera.updateProjectionMatrix();
    this.build();
  }

  update(dt) {
    this.t += dt;
    const a = this.t * 0.12 + 0.6;
    this.app.camera.position.set(Math.sin(a) * 4.6, 1.7, Math.cos(a) * 4.6);
    this.app.camera.lookAt(0, 1, 0);
    prof.begin('anim');
    for (const f of this.fighters) f.animate(dt);
    prof.end('anim');
  }

  dispose() {
    for (const f of this.fighters) f.removeFrom(this.app.scene);
    this.app.scene.remove(this.dojo.group);
    this.dojo.dispose();
    this.el.remove();
  }

  build() {
    const el = (this.el = document.createElement('div'));
    el.className = 'menu';
    document.getElementById('ui').appendChild(el);
    this.showMain();
  }

  profileCard() {
    const [p, need, next] = rankProgress();
    return `<div class="card"><div class="belt-line"><span class="belt" style="background:#${BELTS[rank()].toString(16).padStart(6, '0')}"></span>
      Ceinture ${BELT_NAMES[rank()].toLowerCase()} · ${profile.xp} XP</div>
      <div class="bar"><i style="width:${p * 100}%"></i></div>
      <small>${next ? `Prochaine ceinture (${BELT_NAMES[next].toLowerCase()}) : ${need} XP` : 'Grade maximal atteint'}<br>
      ${profile.wins} victoires · ${profile.losses} défaites · ${profile.ippons} ippons · ${profile.medals} médailles</small></div>`;
  }

  showMain() {
    this.el.innerHTML = `<div class="side"><h1>JUDO 3D</h1>${this.profileCard()}
      <button class="btn primary" data-a="quick">Combat rapide</button>
      <button class="btn" data-a="tournament">Tournoi (4 combats)</button>
      <button class="btn" data-a="training">Entraînement libre</button>
      <button class="btn" data-a="tutorial">Didacticiel</button>
      <button class="btn" data-a="diff">Difficulté : ${DIFF_NAMES[settings.difficulty]}</button>
      <button class="btn" data-a="techs">Techniques</button>
      <button class="btn" data-a="settings">Réglages</button></div>`;
    this.bind({
      quick: () => this.app.startMatch(MODE.QUICK),
      tournament: () => {
        game.tournament = null;
        this.app.startMatch(MODE.TOURNAMENT);
      },
      training: () => this.app.startMatch(MODE.TRAINING),
      tutorial: () => this.app.startMatch(MODE.TUTORIAL),
      diff: () => {
        setSetting('difficulty', (settings.difficulty + 1) % 3);
        this.showMain();
      },
      techs: () => this.showTechniques(),
      settings: () => this.showSettings(),
    });
  }

  showSettings() {
    const items = [
      ['quality', 'Graphismes', () => QUALITY_NAMES[settings.quality], () => setSetting('quality', (settings.quality + 1) % 3)],
      ['battery', "Économie d'énergie", () => (settings.batterySaver ? '30 FPS' : 'non (60 FPS)'), () => setSetting('batterySaver', !settings.batterySaver)],
      ['sound', 'Son', () => (settings.sound ? 'oui' : 'non'), () => setSetting('sound', !settings.sound)],
      ['slow', 'Ralentis (ippon)', () => (settings.slowMotion ? 'oui' : 'non'), () => setSetting('slowMotion', !settings.slowMotion)],
      ['touch', 'Commandes tactiles', () => (settings.touchControls ? 'oui' : 'non'), () => setSetting('touchControls', !settings.touchControls)],
      ['perf', 'Mesures de performance', () => (settings.showPerf ? 'oui' : 'non'), () => setSetting('showPerf', !settings.showPerf)],
      ['belt', 'Ceinture', () => BELT_NAMES[settings.belt], () => {
        const keys = Object.keys(BELT_NAMES);
        setSetting('belt', keys[(keys.indexOf(settings.belt) + 1) % keys.length]);
        this.fighters[0].setBelt(playerBelt());
      }],
    ];
    this.el.innerHTML = `<div class="side"><h1>Réglages</h1>${items.map(([k, l, g]) => `<button class="btn" data-a="${k}">${l} : ${g()}</button>`).join('')}
      <button class="btn primary" data-a="back">Retour</button></div>`;
    const acts = { back: () => this.showMain() };
    for (const [k, , , act] of items) acts[k] = () => {
      act();
      this.showSettings();
    };
    this.bind(acts);
  }

  showTechniques() {
    this.el.innerHTML = `<div class="side wide"><h1>Techniques</h1><p class="muted">Touchez une projection pour en faire votre technique favorite (bouton SPÉCIAL).</p>
      <div class="list">${TECHNIQUES.map((t) => `<button class="btn tech ${t.id === settings.tokui ? 'fav' : ''}" data-t="${t.id}">${t.id === settings.tokui ? '★ ' : ''}${t.name}</button>
      <p class="muted">${t.family} · ${t.input}<br>${t.description}</p>`).join('')}</div>
      <button class="btn primary" data-a="back">Retour</button></div>`;
    this.el.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => {
      const t = TECHNIQUES.find((x) => x.id === b.dataset.t);
      if (t.anim) {
        setSetting('tokui', t.id);
        this.showTechniques();
      }
    }));
    this.bind({ back: () => this.showMain() });
  }

  bind(actions) {
    this.el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => actions[b.dataset.a] && actions[b.dataset.a]()));
  }

  onBack() {
    this.showMain();
  }
}
