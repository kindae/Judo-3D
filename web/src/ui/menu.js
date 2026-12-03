// Menu principal posé sur le monde vivant (le dojo et les judokas restent animés derrière).
// Écrans : accueil, profil, boutique, techniques, réglages. Paysage et portrait.
// Seules des transformations et l'opacité sont animées (CSS), aucun flou d'arrière-plan.
import * as THREE from 'three';
import { TATAMI_H } from '../world/dojo.js';
import { TECHNIQUES } from '../game/technique.js';
import {
  settings, setSetting, profile, saveProfile, rank, rankProgress, playerBelt, BELTS, BELT_NAMES, MODE, game,
  QUALITY_NAMES, DIFF_NAMES, SHOP, buy, equip,
} from '../game/store.js';
import { sfx } from '../audio/sfx.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Icônes (SVG en ligne, aucune ressource externe)
const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M7 4h10v3a5 5 0 0 1-10 0zM5 5h2v2a2 2 0 0 1-2-2zm12 0h2a2 2 0 0 1-2 2zM10 13h4v3h3v3H7v-3h3z"/></svg>',
  dumbbell: '<svg viewBox="0 0 24 24"><path d="M3 10h2V8h2v8H5v-2H3zm16 0h2v4h-2v2h-2V8h2zM8 11h8v2H8z"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M5 4h6a3 3 0 0 1 1 .2V20a3 3 0 0 0-1-.2H5zm14 0h-6a3 3 0 0 0-1 .2V20a3 3 0 0 1 1-.2h6z"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M4 6h3v3H4zm5 0h11v3H9zM4 11h3v3H4zm5 0h11v3H9zM4 16h3v3H4zm5 0h11v3H9z"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><path d="M6 8h12l-1 12H7zm3 0V7a3 3 0 0 1 6 0v1h-2V7a1 1 0 0 0-2 0v1z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M4 6h9v2H4zm12-2h2v6h-2zm2 2h2v2h-2zM4 16h3v2H4zm5-2h2v6H9zm2 2h9v2h-9z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5" fill="none" stroke="#0f1117" stroke-width="2"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
};

export class MenuScene {
  constructor(app) {
    this.app = app;
    this.t = 0;
    // monde persistant : les judokas du combat sont recyclés pour le menu
    this.fighters = app.world.fighters.map((f, s) => {
      f.configure({ belt: s === 0 ? playerBelt() : BELTS.black });
      f.root.position.set(s === 0 ? -0.9 : 0.9, TATAMI_H, 0);
      f.faceTowards(new THREE.Vector3(s === 0 ? 0.9 : -0.9, 0, 0), 0);
      f.restart('rei', 0);
      f.once(() => f.play('guard', 0.4));
      return f;
    });
    app.camera.fov = 50;
    app.camera.updateProjectionMatrix();
    this.el = document.createElement('div');
    this.el.className = 'menu';
    document.getElementById('ui').appendChild(this.el);
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.showMain();
  }

  update(dt) {
    this.t += dt;
    // caméra : lent travelling autour des judokas ; en portrait elle recule pour les cadrer
    const portrait = window.innerHeight > window.innerWidth;
    const r = portrait ? 6.2 : 4.6;
    const a = this.t * 0.12 + 0.6;
    this.app.camera.position.set(Math.sin(a) * r, portrait ? 2.1 : 1.7, Math.cos(a) * r);
    this.app.camera.lookAt(0, portrait ? 0.8 : 1, 0);
    for (const f of this.fighters) f.animate(dt);
  }

  dispose() {
    for (const f of this.fighters) f.configure();
    this.el.remove();
  }

  onBack() {
    if (this.view !== 'main') this.showMain();
  }

  // ------------------------------------------------------------------ rendu
  render(view, html) {
    this.view = view;
    this.el.dataset.view = view;
    this.el.innerHTML = html;
    this.actions = this.actions || {};
  }

  onClick(e) {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    sfx.play('click', -6, 0);
    const fn = this.actions[b.dataset.a];
    if (fn) fn(b);
  }

  profileChip() {
    const [p, , next] = rankProgress();
    return `<button class="chip-profile" data-a="profile" aria-label="Profil">
      <span class="avatar" style="--belt:${hex(BELTS[rank()])}">${esc(profile.name.slice(0, 1).toUpperCase())}</span>
      <span class="who"><b>${esc(profile.name)}</b><small>Ceinture ${BELT_NAMES[rank()].toLowerCase()}${next ? '' : ' · grade max'}</small>
      <span class="xp"><i style="transform:scaleX(${p.toFixed(3)})"></i></span></span>
      <span class="coins">${ICON.coin}${profile.coins}</span></button>`;
  }

  header(title) {
    return `<header class="sheet-head"><button class="icon-btn" data-a="main" aria-label="Retour">${ICON.back}</button><h2>${title}</h2><span class="coins">${ICON.coin}${profile.coins}</span></header>`;
  }

  showMain() {
    this.render('main', `
      <div class="shade"></div>
      <div class="home">
        <div class="brand"><h1>JUDO<span>3D</span></h1><p>Le judo comme sur le tatami</p></div>
        ${this.profileChip()}
        <div class="actions">
          <button class="cta" data-a="quick"><span class="ico">${ICON.play}</span><span><b>Combat rapide</b><small>Difficulté ${DIFF_NAMES[settings.difficulty].toLowerCase()} · 4 min</small></span></button>
          <div class="modes">
            <button class="tile" data-a="tournament"><span class="ico">${ICON.trophy}</span><b>Tournoi</b><small>4 combats</small></button>
            <button class="tile" data-a="training"><span class="ico">${ICON.dumbbell}</span><b>Entraînement</b><small>Libre</small></button>
            <button class="tile" data-a="tutorial"><span class="ico">${ICON.book}</span><b>Didacticiel</b><small>7 étapes</small></button>
          </div>
          <div class="row-small">
            <button class="pill" data-a="diff">Difficulté : <b>${DIFF_NAMES[settings.difficulty]}</b></button>
            <button class="pill" data-a="techs">${ICON.list}Techniques</button>
            <button class="pill" data-a="shop">${ICON.bag}Boutique</button>
            <button class="pill" data-a="settings">${ICON.gear}Réglages</button>
          </div>
        </div>
      </div>`);
    this.actions = {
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
      shop: () => this.showShop(),
      settings: () => this.showSettings(),
      profile: () => this.showProfile(),
      main: () => this.showMain(),
    };
  }

  showProfile() {
    const [p, need, next] = rankProgress();
    const pr = profile;
    this.render('sheet', `<div class="shade"></div><section class="sheet">
      ${this.header('Profil')}
      <div class="sheet-body">
        <div class="profile-card">
          <span class="avatar big" style="--belt:${hex(BELTS[rank()])}">${esc(pr.name.slice(0, 1).toUpperCase())}</span>
          <label class="field"><span>Pseudo</span><input id="pseudo" maxlength="16" value="${esc(pr.name)}" autocomplete="off" /></label>
          <p class="muted">Profil enregistré sur cet appareil (aucun compte en ligne pour l'instant).</p>
        </div>
        <div class="belt-progress"><div class="belt-line"><span class="belt" style="background:${hex(BELTS[rank()])}"></span>
          Ceinture ${BELT_NAMES[rank()].toLowerCase()} · ${pr.xp} XP</div>
          <div class="bar"><i style="transform:scaleX(${p.toFixed(3)})"></i></div>
          <small class="muted">${next ? `Ceinture ${BELT_NAMES[next].toLowerCase()} dans ${need} XP` : 'Grade maximal atteint'}</small></div>
        <div class="stats">
          <div><b>${pr.wins}</b><small>victoires</small></div><div><b>${pr.losses}</b><small>défaites</small></div>
          <div><b>${pr.ippons}</b><small>ippons</small></div><div><b>${pr.medals}</b><small>médailles</small></div>
          <div><b>${pr.tournaments}</b><small>tournois gagnés</small></div><div><b>${pr.coins}</b><small>kin</small></div>
        </div>
      </div></section>`);
    const input = this.el.querySelector('#pseudo');
    input.addEventListener('change', () => {
      profile.name = input.value.trim().slice(0, 16) || 'Judoka';
      saveProfile();
    });
    this.actions = { main: () => this.showMain() };
  }

  showShop() {
    const item = (it) => {
      const owned = profile.owned.includes(it.id);
      const on = profile[it.kind] === it.id;
      const sw = it.kind === 'tatami'
        ? `<span class="swatch"><i style="background:${hex(it.safety)}"></i><i style="background:${hex(it.contest)}"></i></span>`
        : `<span class="swatch"><i style="background:${hex(it.sun)}"></i><i style="background:${hex(it.bg)}"></i></span>`;
      const btn = on ? '<span class="tag">Équipé</span>'
        : owned ? `<button class="btn-s" data-a="equip" data-id="${it.id}">Équiper</button>`
          : `<button class="btn-s buy ${profile.coins < it.price ? 'off' : ''}" data-a="buy" data-id="${it.id}">${ICON.coin}${it.price}</button>`;
      return `<div class="shop-item ${on ? 'on' : ''}">${sw}<b>${it.name}</b>${btn}</div>`;
    };
    this.render('sheet', `<div class="shade"></div><section class="sheet">
      ${this.header('Boutique')}
      <div class="sheet-body">
        <p class="muted">Gagnez des kin en combattant (la moitié de l'expérience gagnée). Les thèmes changent le dojo en direct.</p>
        <h3>Tatamis</h3><div class="shop-grid">${SHOP.filter((x) => x.kind === 'tatami').map(item).join('')}</div>
        <h3>Ambiances</h3><div class="shop-grid">${SHOP.filter((x) => x.kind === 'ambiance').map(item).join('')}</div>
      </div></section>`);
    this.actions = {
      main: () => this.showMain(),
      buy: (b) => {
        if (buy(b.dataset.id)) {
          sfx.play('bell', -10, 0);
          equip(b.dataset.id);
        }
        this.showShop();
      },
      equip: (b) => {
        equip(b.dataset.id);
        this.showShop();
      },
    };
  }

  showTechniques() {
    this.render('sheet', `<div class="shade"></div><section class="sheet">
      ${this.header('Techniques')}
      <div class="sheet-body">
        <p class="muted">Touchez une projection pour en faire votre technique favorite (bouton SPÉCIAL).</p>
        <div class="tech-list">${TECHNIQUES.map((t) => `
          <button class="tech-card ${t.id === settings.tokui ? 'fav' : ''}" data-a="fav" data-id="${t.id}" ${t.anim ? '' : 'disabled'}>
            <span class="tech-top"><b>${t.name}</b><span class="tag">${t.family}</span>${t.id === settings.tokui ? `<span class="star">${ICON.star}</span>` : ''}</span>
            <span class="tech-input">${t.input}</span><span class="tech-desc">${t.description}</span>
          </button>`).join('')}</div>
      </div></section>`);
    this.actions = {
      main: () => this.showMain(),
      fav: (b) => {
        setSetting('tokui', b.dataset.id);
        this.showTechniques();
      },
    };
  }

  showSettings() {
    const toggles = [
      ['autoQuality', 'Qualité automatique', 'Ajuste la résolution pour rester fluide'],
      ['batterySaver', "Économie d'énergie", '30 images/s'],
      ['sound', 'Son', ''],
      ['slowMotion', 'Ralenti sur ippon', ''],
      ['touchControls', 'Commandes tactiles', ''],
      ['showPerf', 'Mesures de performance', 'Images/s, résolution, appels de dessin'],
    ];
    const seg = (key, labels) => `<div class="seg">${labels.map((l, i) => `<button data-a="seg" data-k="${key}" data-v="${i}" class="${settings[key] === i ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    this.render('sheet', `<div class="shade"></div><section class="sheet">
      ${this.header('Réglages')}
      <div class="sheet-body">
        <div class="set-row"><span>Graphismes</span>${seg('quality', QUALITY_NAMES)}</div>
        <div class="set-row"><span>Difficulté</span>${seg('difficulty', DIFF_NAMES)}</div>
        ${toggles.map(([k, l, d]) => `<button class="set-row toggle" data-a="tog" data-k="${k}"><span>${l}${d ? `<small>${d}</small>` : ''}</span>
          <span class="switch ${settings[k] ? 'on' : ''}"><i></i></span></button>`).join('')}
        <div class="set-row"><span>Ceinture affichée</span><button class="btn-s" data-a="belt">${BELT_NAMES[settings.belt]}</button></div>
        <p class="muted small">Rendu ${this.app.renderer.getContext() instanceof WebGL2RenderingContext ? 'WebGL 2' : 'WebGL'} · version ${__APP_VERSION__}</p>
      </div></section>`);
    this.actions = {
      main: () => this.showMain(),
      seg: (b) => {
        setSetting(b.dataset.k, parseInt(b.dataset.v, 10));
        this.showSettings();
      },
      tog: (b) => {
        setSetting(b.dataset.k, !settings[b.dataset.k]);
        this.showSettings();
      },
      belt: () => {
        const keys = Object.keys(BELT_NAMES);
        setSetting('belt', keys[(keys.indexOf(settings.belt) + 1) % keys.length]);
        this.fighters[0].setBelt(playerBelt());
        this.showSettings();
      },
    };
  }
}
