// Point d'entrée : chargement, boucle de jeu, navigation menu <-> combat.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildLibrary } from './anim/library.js';
import { shared } from './game/fighter.js';
import { Match } from './game/match.js';
import { MenuScene } from './ui/menu.js';
import { Hud } from './ui/hud.js';
import { World } from './world/world.js';
import { texturesPending } from './world/dojo.js';
import { Input } from './ui/input.js';
import { Quality } from './engine/quality.js';
import { FramePacer } from './engine/pacer.js';
import { AutoQuality } from './engine/autoquality.js';
import { prof } from './engine/profiler.js';
import { sfx } from './audio/sfx.js';
import { byId } from './game/technique.js';
import { settings, setSetting, onSettings, game, MODE, newTournament } from './game/store.js';
import './style.css';

const params = new URLSearchParams(location.search);

class App {
  constructor() {
    this.canvas = document.getElementById('game');
    // anticrénelage matériel (MSAA) : choisi à la création du contexte selon la qualité
    const aa = params.has('aa') ? params.get('aa') === '1' : true;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: aa, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x171410);
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 60);
    if (params.has('quality')) settings.quality = parseInt(params.get('quality'), 10);
    this.quality = new Quality(settings);
    this.input = new Input(this);
    this.world = new World(this);
    this.screen = null;
    this.paused = false;
    this.timeScale = 1;
    this.lastDt = 0;
    this.lastRendered = 0;
    // cadence alignée sur l'écran : toute la fréquence sur ordinateur, ~60 sur téléphone
    this.pacer = new FramePacer({ capFps: this.capFps() });
    // qualité automatique : résolution ajustée pour tenir la cadence du niveau choisi
    this.autoQ = params.get('autoq') !== '0' && settings.autoQuality !== false;
    this.aq = new AutoQuality();
    this.pacer.canSlowDown = () => !this.autoQ || this.aq.atMinimum();
    this.syncGpu = params.has('syncgpu');
    this.forcedPR = params.has('pr') ? parseFloat(params.get('pr')) : 0;
    window.addEventListener('resize', () => this.resize());
    // en arrière-plan, le navigateur arrête requestAnimationFrame : aucun calcul inutile
    document.addEventListener('visibilitychange', () => (document.hidden ? this.onHidden() : this.onVisible()));
    onSettings((k) => {
      if (k === 'quality') this.changeQuality();
      if (k === 'batterySaver') this.pacer.setCap(this.capFps());
      if (k === 'theme') this.world.applyTheme();
      if (k === 'autoQuality') {
        this.autoQ = settings.autoQuality;
        this.aq = new AutoQuality();
        this.quality.dynScale = 1;
        this.resize();
      }
      if (k === 'showPerf') this.perfEl.style.display = settings.showPerf ? '' : 'none';
    });
    this.perfEl = document.getElementById('perf');
    this.perfEl.style.display = settings.showPerf ? '' : 'none';
    this.perfAcc = { t: 0, n: 0, max: 0 };
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(this.forcedPR || this.quality.pixelRatio());
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  async load() {
    const bar = document.querySelector('#loading .bar i');
    const label = document.querySelector('#loading .load-step');
    const step = (p, text) => {
      bar.style.transform = `scaleX(${p / 100})`;
      if (text) label.textContent = text;
    };
    step(5, 'Chargement des judokas…');
    const [gltf, hands] = await Promise.all([
      new GLTFLoader().loadAsync('./assets/characters/judoka.glb'),
      fetch('./assets/data/hand_poses.json').then((r) => r.json()),
    ]);
    step(50, 'Préparation des animations…');
    shared.gltf = gltf;
    let bones = null;
    gltf.scene.traverse((o) => {
      if (o.isSkinnedMesh && !bones) bones = o.skeleton.bones;
    });
    const lib = buildLibrary(bones, hands.Sword_Idle);
    shared.clips = lib.clips;
    shared.staticPose = lib.staticPose;
    step(80);
    const nt = new THREE.TextureLoader().load('./assets/textures/gi_fabric_normal.jpg');
    nt.wrapS = nt.wrapT = THREE.RepeatWrapping;
    nt.repeat.set(7, 7);
    shared.giNormal = nt;
    await sfx.load();
    step(85, 'Construction du dojo…');
    // tout le monde 3D et l'interface sont préparés ici, une création par image
    await this.world.build((p) => step(85 + p * 10));
    this.hud = new Hud(this);
    step(95, 'Préparation des graphismes…');
    await this.warmUp();
    step(100);
    document.getElementById('loading').classList.add('hide');
  }

  /**
   * Préchauffage, derrière l'écran de chargement : compilation de tous les shaders
   * (objets masqués compris), envoi des textures au GPU et une image de chauffe.
   * Sans cela, la première image du jeu se figeait ~0,7 s (mesuré).
   */
  async warmUp() {
    const t0 = performance.now();
    await Promise.all(texturesPending);
    const hidden = [];
    this.scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    this.camera.position.set(0, 3, 8);
    this.camera.lookAt(0, 1, 0);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.scene.traverse((o) => {
      const m = o.material;
      if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (mm[k]) this.renderer.initTexture(mm[k]);
      }
    });
    this.renderer.render(this.scene, this.camera);
    for (const o of hidden) o.visible = false;
    prof.note('warmup', `${Math.round(performance.now() - t0)} ms`);
    console.info(`[Préchauffage] ${Math.round(performance.now() - t0)} ms`);
  }

  /** Changement de qualité : les nouveaux shaders sont compilés derrière un écran opaque. */
  async changeQuality() {
    this.aq = new AutoQuality();
    this.quality.dynScale = 1;
    const busy = document.getElementById('busy');
    busy.classList.add('show');
    this.opaque = true;
    this.resize();
    this.world.applyQuality();
    await new Promise((r) => requestAnimationFrame(r));
    await this.renderer.compileAsync(this.scene, this.camera);
    this.opaque = false;
    busy.classList.remove('show');
  }

  start() {
    if (params.has('autoplay')) {
      game.autoplay = true;
      this.startMatch(MODE.QUICK);
    } else this.toMenu();
    requestAnimationFrame((t) => this.frame(t));
  }

  setScreen(s) {
    if (this.screen) this.screen.dispose();
    this.screen = null;
    this.paused = false;
    this.timeScale = 1;
    this.screen = s();
  }

  toMenu() {
    sfx.crowd(false);
    this.setScreen(() => new MenuScene(this));
  }

  startMatch(mode) {
    game.mode = mode;
    if (mode === MODE.TOURNAMENT && !game.tournament) newTournament();
    this.setScreen(() => new Match(this));
  }

  onBack() {
    if (this.screen instanceof Match) this.screen.togglePause();
    else if (this.screen && this.screen.onBack) this.screen.onBack();
  }

  capFps() {
    if (settings.batterySaver) return 30;
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
    return mobile ? 60 : Infinity;
  }

  /** Arrière-plan (onglet caché, application Android en pause) : pause et silence. */
  onHidden() {
    if (this.screen instanceof Match && !this.paused) this.screen.togglePause();
    if (sfx.ctx && sfx.ctx.state === 'running') sfx.ctx.suspend();
  }

  onVisible() {
    if (sfx.ctx && sfx.ctx.state === 'suspended') sfx.ctx.resume();
    // l'intervalle passé en arrière-plan n'est pas une image à simuler
    this.lastRendered = 0;
  }

  togglePerf() {
    setSetting('showPerf', !settings.showPerf);
  }

  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    // un rafraîchissement sur N : cadence régulière (voir engine/pacer.js)
    const stepMs = this.pacer.tick(now);
    if (!stepMs) return;
    const t0 = performance.now();
    const dtMs = this.lastRendered ? now - this.lastRendered : stepMs;
    this.lastRendered = now;
    const dt = Math.min(stepMs / 1000, 0.1);
    this.lastDt = dt;
    if (this.screen && !this.paused) this.screen.update(dt * this.timeScale);
    // rien n'est dessiné derrière un écran opaque
    if (!this.opaque) {
      prof.begin('render');
      this.renderer.render(this.scene, this.camera);
      prof.end('render');
    }
    if (this.syncGpu) {
      prof.begin('gpu');
      this.renderer.getContext().finish();
      prof.end('gpu');
    }
    prof.frame(now, dtMs);
    this.pacer.report(now, performance.now() - t0, dtMs);
    if (this.autoQ && !this.opaque) {
      const sc = this.aq.update(now, dtMs, this.pacer.baseIntervalMs());
      if (sc !== null) {
        this.quality.dynScale = sc;
        this.resize();
        prof.note('autoquality', sc);
      }
    }
    this.perf(dtMs);
  }

  perf(dtMs) {
    if (!settings.showPerf) return;
    const a = this.perfAcc;
    a.t += dtMs;
    a.n++;
    a.max = Math.max(a.max, dtMs);
    if (a.t < 500) return;
    const info = this.renderer.info.render;
    const c = this.canvas;
    this.perfEl.textContent = `${Math.round((1000 * a.n) / a.t)} img/s (cible ${Math.round(this.pacer.targetFps())}, écran ${this.pacer.refresh} Hz) · résolution ${Math.round(this.quality.dynScale * 100)} % · pire ${a.max.toFixed(1)} ms · ${info.calls} appels · ${(info.triangles / 1000).toFixed(0)}k tri · ${c.width}×${c.height}`;
    a.t = 0;
    a.n = 0;
    a.max = 0;
  }
}

const app = new App();
window.__judoApp = app;
window.__setQuality = (q) => setSetting('quality', q); // banc d'essai
window.__judoTech = (id) => byId(id); // contrôle visuel des projections
app.load().then(() => app.start());
