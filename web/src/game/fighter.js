// Un judoka : modèle 3D, animations, déplacements, endurance et déséquilibre (kuzushi).
// Les décisions (saisie, projections, points) sont prises par le Match.
// Portage de godot/scripts/fighter/fighter.gd.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ENDS, applyStaticPose } from '../anim/library.js';
import { TATAMI_H } from '../world/dojo.js';
import { sfx } from '../audio/sfx.js';
import { prof } from '../engine/profiler.js';

export const S = { FREE: 0, GRIP: 1, ATTACK: 2, THROWN: 3, DOWN: 4, GETUP: 5, PIN: 6, PINNED: 7, BLOCKED: 8, CEREMONY: 9 };
export const WALK_SPEED = 0.8;
export const SIDE_SPEED = 0.62;
export const GRIP_SPEED = 0.55;
export const MAX_STAMINA = 100;
export const GI_WHITE = 0xededE8;
export const GI_BLUE = 0x0d3a9e;
const HAIR_COLORS = [0x291c14, 0x0f0d0d];
const HAIRS = ['Hair_SimpleParted', 'Hair_Buzzed'];

/** Ressources partagées : modèle source, clips, textures. */
export const shared = { gltf: null, clips: null, staticPose: {}, giNormal: null, blobTex: null };

function blobTexture() {
  if (shared.blobTex) return shared.blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,1)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  shared.blobTex = new THREE.CanvasTexture(c);
  return shared.blobTex;
}

export class Fighter {
  constructor(side, name, beltColor, hairVariant = side, giColor = null) {
    prof.begin('spawn');
    this.side = side;
    this.name = name;
    this.opponent = null;
    this.state = S.FREE;
    this.stateTime = 0;
    this.moveInput = new THREE.Vector2();
    this.stamina = MAX_STAMINA;
    this.infiniteStamina = false;
    this.kuzushi = new THREE.Vector2();
    this.hasGrip = false;
    this.defending = false;
    this.lastDefendPress = -100;
    this.techCooldown = 0;
    this.faceLock = false;
    this.cur = '';
    this.action = null;
    this.landed = false;
    this.listeners = [];
    this.stepT = 0;
    // vecteurs de travail réutilisés (aucune allocation dans les boucles chaudes)
    this._fwd = new THREE.Vector3();
    this._flat = new THREE.Vector2();
    this._mv = new THREE.Vector2();
    this._left = new THREE.Vector3();
    this._step = new THREE.Vector3();
    this._pel = new THREE.Vector3();

    this.root = new THREE.Group();
    this.root.name = 'Fighter' + side;
    this.model = SkeletonUtils.clone(shared.gltf.scene);
    this.root.add(this.model);
    this.materials(giColor ?? (side === 0 ? GI_WHITE : GI_BLUE), beltColor, hairVariant);
    this.pelvis = this.model.getObjectByName('pelvis');
    applyStaticPose(this.model, shared.staticPose);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.mixer.addEventListener('finished', (e) => this.onFinished(e.action));
    // ombre de contact douce
    const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity: 0.5, depthWrite: false });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), blobMat);
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.renderOrder = -1;
    this.play('guard', 0);
    prof.end('spawn');
    prof.note('spawn', this.root.name);
  }

  materials(gi, belt, hairVariant) {
    const giMat = new THREE.MeshStandardMaterial({ color: gi, roughness: 0.92, side: THREE.DoubleSide });
    if (shared.giNormal) {
      giMat.normalMap = shared.giNormal;
      giMat.normalScale.set(0.6, 0.6);
    }
    this.giMat = giMat;
    this.beltMat = new THREE.MeshStandardMaterial({ color: belt, roughness: 0.8 });
    const hairName = HAIRS[hairVariant % HAIRS.length];
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;
      const n = o.name;
      if (n.startsWith('Judogi')) o.material = giMat;
      else if (n === 'Belt') {
        o.material = this.beltMat;
        this.beltMesh = o;
      } else if (n.startsWith('Hair_') && !n.startsWith(hairName)) o.visible = false;
      else if (n.startsWith('Hair_') || n === 'Eyebrows') {
        o.material = o.material.clone();
        o.material.color.setHex(HAIR_COLORS[hairVariant % HAIR_COLORS.length]);
      } else if (n === 'Eyes') o.castShadow = false;
    });
  }

  setBelt(color) {
    this.beltMat.color.setHex(color);
  }

  /** Recyclage : remet le judoka à neuf pour un nouvel écran (rien n'est recréé). */
  configure({ name, belt } = {}) {
    if (name !== undefined) this.name = name;
    if (belt !== undefined) this.setBelt(belt);
    this.opponent = null;
    this.state = S.FREE;
    this.stateTime = 0;
    this.moveInput.set(0, 0);
    this.stamina = MAX_STAMINA;
    this.infiniteStamina = false;
    this.kuzushi.set(0, 0);
    this.hasGrip = false;
    this.defending = false;
    this.lastDefendPress = -100;
    this.techCooldown = 0;
    this.faceLock = false;
    this.landed = false;
    this.listeners.length = 0;
    this.root.visible = true;
    this.blob.visible = true;
  }

  // ------------------------------------------------------------------ animation
  on(cb) {
    this.listeners.push(cb);
  }

  once(cb) {
    const w = (a) => {
      this.listeners.splice(this.listeners.indexOf(w), 1);
      cb(a);
    };
    this.listeners.push(w);
  }

  play(name, blend = 0.18, speed = 1) {
    if (this.cur === name && this.action && this.action.isRunning()) {
      this.action.timeScale = speed;
      return;
    }
    this.switchTo(name, blend, speed);
  }

  restart(name, blend = 0.12) {
    this.switchTo(name, blend, 1);
  }

  switchTo(name, blend, speed) {
    const clip = shared.clips[name];
    if (!clip) return;
    const a = this.mixer.clipAction(clip);
    const prev = this.action;
    a.reset();
    a.setLoop(clip.userData.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = true;
    a.timeScale = speed;
    a.enabled = true;
    a.setEffectiveWeight(1);
    a.play();
    if (prev && prev !== a) {
      if (blend > 0) a.crossFadeFrom(prev, blend, false);
      else prev.stop();
    }
    this.action = a;
    this.cur = name;
  }

  seek(t) {
    if (this.action) this.action.time = t;
  }

  isPlaying() {
    return !!this.action && this.action.isRunning();
  }

  onFinished(action) {
    if (action !== this.action) return;
    const name = this.cur;
    const e = ENDS[name];
    if (e) {
      // on reporte le déplacement (et la rotation) de l'animation sur le judoka
      const off = new THREE.Vector3(e.pos[0], 0, e.pos[2]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.root.rotation.y);
      this.root.position.add(off);
      this.root.rotation.y += (e.yaw * Math.PI) / 180;
      // la pose finale correspond à « down » (uke) ou à la garde (tori, relèvement)
      if (name.includes('_uke_')) {
        this.landed = true;
        this.switchTo('down', 0, 1);
      } else this.switchTo('guard', 0, 1);
      this.mixer.update(0);
    }
    for (const cb of this.listeners.slice()) cb(name);
  }

  setState(s) {
    this.state = s;
    this.stateTime = 0;
  }

  // ------------------------------------------------------------------ utilitaires
  /** Direction du regard (vecteur réutilisé : à copier si on doit le garder). */
  forward(out = this._fwd) {
    const r = this.root.rotation.y;
    return out.set(Math.sin(r), 0, Math.cos(r));
  }

  get position() {
    return this.root.position;
  }

  flatPos(out = this._flat) {
    return out.set(this.root.position.x, this.root.position.z);
  }

  faceTowards(target, dt, rate = 8) {
    const dx = target.x - this.root.position.x;
    const dz = target.z - this.root.position.z;
    if (dx * dx + dz * dz < 0.0001) return;
    const want = Math.atan2(dx, dz);
    if (dt <= 0) {
      this.root.rotation.y = want;
      return;
    }
    let d = want - this.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * Math.min(1, rate * dt);
  }

  canAct() {
    return this.state === S.FREE || this.state === S.GRIP;
  }

  spend(amount) {
    if (this.infiniteStamina) return true;
    if (this.stamina < amount) return false;
    this.stamina -= amount;
    return true;
  }

  isLying() {
    return this.cur === 'down' || this.cur === 'pinned_uke' || this.cur.includes('_uke');
  }

  /** Position du bassin dans le monde (met à jour la seule chaîne des parents). */
  pelvisWorld(out = new THREE.Vector3()) {
    this.pelvis.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(this.pelvis.matrixWorld);
  }

  // ------------------------------------------------------------------ mise à jour
  update(dt) {
    this.stateTime += dt;
    this.techCooldown = Math.max(0, this.techCooldown - dt);
    let regen = 7;
    if (this.state === S.GRIP) regen = 3;
    else if (this.state === S.ATTACK || this.state === S.PIN || this.state === S.PINNED || this.state === S.THROWN) regen = 0;
    if (this.defending) regen -= 4;
    this.stamina = THREE.MathUtils.clamp(this.stamina + regen * dt, 0, MAX_STAMINA);
    if (this.infiniteStamina) this.stamina = MAX_STAMINA;
    const rec = 0.55 * (this.defending ? 1.8 : 1) * (0.6 + (0.4 * this.stamina) / MAX_STAMINA);
    const l = this.kuzushi.length();
    if (l > 0) this.kuzushi.multiplyScalar(Math.max(0, l - rec * dt) / l);
  }

  animate(dt) {
    this.mixer.update(dt);
    this.updateBlob();
  }

  /** Déplacement libre ou en saisie. Retourne le déplacement monde voulu pour ce pas. */
  locomotion(dt, oppPos) {
    if (!this.faceLock) this.faceTowards(oppPos, dt, this.state === S.FREE ? 10 : 6);
    // aucun objet créé ici : vecteurs de travail réutilisés à chaque image
    const mv = this._mv.copy(this.moveInput);
    if (mv.length() > 1) mv.normalize();
    const fwd = this.forward();
    const left = this._left.set(fwd.z, 0, -fwd.x); // UP x fwd
    const f = mv.x * fwd.x + mv.y * fwd.z;
    const l = mv.x * left.x + mv.y * left.z;
    const gripping = this.state === S.GRIP;
    const prefix = gripping ? 'gwalk_' : 'walk_';
    if (this.defending && gripping) this.play('defend', 0.2);
    else if (mv.length() < 0.12) this.play(gripping ? 'grip_idle' : 'guard', 0.22);
    else {
      const a = Math.abs(f) >= Math.abs(l) ? prefix + (f > 0 ? 'fwd' : 'back') : prefix + (l > 0 ? 'left' : 'right');
      this.play(a, 0.2, THREE.MathUtils.clamp(mv.length() * 1.1, 0.5, 1.2));
    }
    if (mv.length() > 0.3) {
      this.stepT -= dt * mv.length();
      if (this.stepT <= 0) {
        this.stepT = 0.32;
        sfx.play('step', this.side === 0 ? -16 : -20, 0.15);
      }
    }
    let speed = gripping ? GRIP_SPEED : Math.abs(f) >= Math.abs(l) ? WALK_SPEED : SIDE_SPEED;
    if (this.defending) speed *= 0.5;
    if (this.stamina < 15) speed *= 0.7;
    return this._step.copy(fwd).multiplyScalar(f).addScaledVector(left, l).multiplyScalar(speed * dt);
  }

  updateBlob() {
    const p = this.pelvisWorld(this._pel);
    const lying = this.isLying();
    this.blob.position.set(p.x, TATAMI_H + 0.002, p.z);
    const h = THREE.MathUtils.clamp(p.y, 0.1, 1);
    const s = 0.85 + (1 - h) * 0.6;
    this.blob.scale.set(s, s * (lying ? 1.8 : 1), 1);
    this.blob.rotation.z = lying ? this.root.rotation.y : 0;
  }

  addTo(scene) {
    scene.add(this.root);
    scene.add(this.blob);
  }

  removeFrom(scene) {
    scene.remove(this.root);
    scene.remove(this.blob);
  }
}
