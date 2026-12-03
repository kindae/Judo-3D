// Dojo construit par code : tatami réglementaire (aire 8 x 8 m + 3 m de sécurité),
// murs, plafond, fenêtres shoji, gradins, décor, lumières.
// Portage de godot/scripts/env/dojo.gd.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CONTEST_HALF = 4;
export const SAFETY = 3;
export const TATAMI_H = 0.06;
export const HALL = { x: 26, y: 7.5, z: 24 };
export const START_X = 2;

export function startPosition(side) {
  return new THREE.Vector3(side === 0 ? -START_X : START_X, TATAMI_H, 0);
}

const texLoader = new THREE.TextureLoader();
const texCache = {};
/** Promesses de chargement des textures : le préchauffage attend qu'elles soient prêtes. */
export const texturesPending = [];
function tex(name, rx, ry, srgb) {
  const key = `${name}_${rx}_${ry}`;
  if (!texCache[key]) {
    let done;
    texturesPending.push(new Promise((r) => (done = r)));
    const t = texLoader.load(`./assets/textures/${name}.jpg`, done, undefined, done);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texCache[key] = t;
  }
  return texCache[key];
}

export class Dojo {
  constructor(profile) {
    this.group = new THREE.Group();
    this.group.name = 'Dojo';
    this.profile = profile;
    this.mats = {};
    this.batches = new Map();
    // le décor est dans son propre groupe : la qualité l'affiche ou non, sans reconstruire
    this.decorGroup = new THREE.Group();
    this.group.add(this.decorGroup);
    this.target = this.group;
    this.build();
  }

  texMat(base, rx, ry, tint = 0xffffff, rough = 1) {
    const key = `${base}_${rx}_${ry}_${tint}_${rough}`;
    if (this.mats[key]) return this.mats[key];
    const m = new THREE.MeshStandardMaterial({ map: tex(base + '_albedo', rx, ry, true), color: tint, roughness: rough });
    if (this.profile.texDetail) {
      m.normalMap = tex(base + '_normal', rx, ry, false);
      if (base !== 'shoji_paper') m.roughnessMap = tex(base + '_rough', rx, ry, false);
    }
    return (this.mats[key] = m);
  }

  flat(color, rough = 0.8, emissive = 0, metal = 0) {
    const key = `flat_${color}_${rough}_${emissive}_${metal}`;
    if (this.mats[key]) return this.mats[key];
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (emissive > 0) {
      m.emissive = new THREE.Color(color);
      m.emissiveIntensity = emissive;
    }
    return (this.mats[key] = m);
  }

  /** Boîte statique : regroupée par matériau puis fusionnée (un appel de dessin par matériau). */
  box(sx, sy, sz, x, y, z, mat) {
    const key = this.target === this.decorGroup ? 'decor' : 'main';
    if (!this.batches.has(key)) this.batches.set(key, new Map());
    const b = this.batches.get(key);
    if (!b.has(mat)) b.set(mat, []);
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate(x, y, z);
    b.get(mat).push(g);
  }

  plane(w, h, x, y, z, rx, ry, rz, mat) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  build() {
    this.lights();
    const H = HALL;
    // sol et murs
    this.plane(H.x, H.z, 0, 0, 0, -Math.PI / 2, 0, 0, this.texMat('floor_wood', H.x / 2, H.z / 2, 0xffffff, 0.9));
    this.box(14.1, 0.02, 14.1, 0, 0.011, 0, this.flat(0x0d0d0d));
    this.tatami();
    const hx = H.x / 2;
    const hz = H.z / 2;
    const plaster = this.texMat('wall_plaster', 6, 2, 0xf5f0e6, 0.95);
    this.plane(H.x, H.y, 0, H.y / 2, -hz, 0, 0, 0, plaster);
    this.plane(H.x, H.y, 0, H.y / 2, hz, 0, Math.PI, 0, plaster);
    this.plane(H.z, H.y, -hx, H.y / 2, 0, 0, Math.PI / 2, 0, plaster);
    this.plane(H.z, H.y, hx, H.y / 2, 0, 0, -Math.PI / 2, 0, plaster);
    const wood = this.texMat('wood_panel', 8, 1, 0xd9b38c, 0.7);
    for (const s of [-1, 1]) {
      this.box(H.x, 1.2, 0.06, 0, 0.6, s * (hz - 0.03), wood);
      this.box(0.06, 1.2, H.z, s * (hx - 0.03), 0.6, 0, wood);
    }
    // fenêtres shoji (lumière naturelle) sur le mur nord
    const paper = new THREE.MeshStandardMaterial({ map: tex('shoji_paper_albedo', 1, 1, true), color: 0xfff7e6,
      emissive: 0xfff0d1, emissiveMap: tex('shoji_paper_albedo', 1, 1, true), emissiveIntensity: 1.1, roughness: 1 });
    const frame = this.flat(0x40291a, 0.6);
    for (let i = 0; i < 5; i++) {
      const x = -9 + i * 4.5;
      this.box(3.2, 2.6, 0.04, x, 4.1, -hz + 0.05, paper);
      for (let k = 0; k < 5; k++) this.box(0.05, 2.6, 0.06, x - 1.6 + k * 0.8, 4.1, -hz + 0.08, frame);
      for (let k = 0; k < 4; k++) this.box(3.2, 0.05, 0.06, x, 2.8 + k * 0.866, -hz + 0.08, frame);
    }
    const post = this.texMat('wood_panel', 1, 4, 0x8c6140, 0.6);
    for (const x of [-11, -6, 0, 6, 11]) for (const s of [-1, 1]) this.box(0.35, H.y, 0.35, x, H.y / 2, s * (hz - 0.18), post);
    // plafond
    this.plane(H.x, H.z, 0, H.y, 0, Math.PI / 2, 0, 0, this.flat(0xd9d4cc, 1));
    const beam = this.texMat('wood_panel', 6, 1, 0x80593a, 0.6);
    for (let i = 0; i < 9; i++) this.box(0.3, 0.4, H.z, -12 + i * 3, H.y - 0.2, 0, beam);
    const panel = this.flat(0xfffaf0, 0.5, 2.0);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) this.box(2, 0.05, 1, -6 + i * 4, H.y - 0.45, -5 + j * 5, panel);
    // gradins
    const step = this.texMat('wood_panel', 6, 0.5, 0xb88f6b, 0.7);
    const seat = this.flat(0x1f3361, 0.55);
    for (const s of [-1, 1]) {
      for (let t = 0; t < 4; t++) {
        const depth = 0.8;
        const z = s * (hz - 0.6 - (3 - t) * depth);
        const h = 0.45 * (t + 1);
        this.box(18, h, depth, 0, h / 2, z, step);
        this.box(17.6, 0.06, 0.38, 0, h + 0.03, z + s * 0.12, seat);
      }
    }
    this.target = this.decorGroup;
    this.decorations();
    this.target = this.group;
    this.flush();
  }

  lights() {
    this.hemi = new THREE.HemisphereLight(0xc7bdb0, 0x6b5a48, 1.15);
    this.group.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2db, 2.2);
    this.sun.position.set(-4, 9, -6);
    this.sun.castShadow = this.profile.shadows;
    this.sun.shadow.mapSize.set(this.profile.shadowSize, this.profile.shadowSize);
    const c = this.sun.shadow.camera;
    c.left = -7; c.right = 7; c.top = 7; c.bottom = -7; c.near = 1; c.far = 25;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    this.group.add(this.sun);
    this.group.add(this.sun.target);
    this.fill = new THREE.DirectionalLight(0xd1e0ff, 0.6);
    this.fill.position.set(5, 8, 6);
    this.fill.visible = this.profile.fillLight;
    this.group.add(this.fill);
  }

  tatami() {
    const total = (CONTEST_HALF + SAFETY) * 2;
    const geo = new THREE.BoxGeometry(0.992, TATAMI_H - 0.02, 1.992);
    const mat = this.texMat('tatami', 1, 1, 0xffffff, 0.85);
    const count = (total / 2) * total;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.receiveShadow = true;
    this.tatamiMesh = mesh;
    this.tatamiInside = [];
    this.tatamiVar = [];
    const contest = new THREE.Color(1.0, 0.95, 0.8);
    const safety = new THREE.Color(0.42, 0.62, 0.52);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    let i = 0;
    for (let row = 0; row < total / 2; row++) {
      for (let col = 0; col < total; col++) {
        const x = -total / 2 + col + 0.5;
        const z = -total / 2 + row * 2 + 1;
        const inside = Math.abs(x) < CONTEST_HALF && Math.abs(z) < CONTEST_HALF;
        m.makeTranslation(x, 0.02 + (TATAMI_H - 0.02) / 2, z);
        mesh.setMatrixAt(i, m);
        const v = 0.96 + (Math.abs(Math.sin(col * 12.9898 + row * 78.233) * 43758.5453) % 1) * 0.06;
        this.tatamiInside.push(inside);
        this.tatamiVar.push(v);
        c.copy(inside ? contest : safety).multiplyScalar(v);
        mesh.setColorAt(i, c);
        i++;
      }
    }
    this.group.add(mesh);
    // marques de départ et limite rouge de l'aire de combat
    const y = TATAMI_H + 0.002;
    this.box(0.08, 0.004, 0.5, -START_X, y, 0, this.flat(0xf2f2f2, 0.6));
    this.box(0.08, 0.004, 0.5, START_X, y, 0, this.flat(0x1a4dd9, 0.6));
    const red = this.flat(0xbf1a14, 0.7);
    for (const s of [-1, 1]) {
      this.box(CONTEST_HALF * 2 + 0.1, 0.004, 0.05, 0, y, s * CONTEST_HALF, red);
      this.box(0.05, 0.004, CONTEST_HALF * 2 + 0.1, s * CONTEST_HALF, y, 0, red);
    }
  }

  decorations() {
    const hx = HALL.x / 2;
    const cols = [0xb81414, 0xf2f2eb, 0x14296b];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        this.box(0.03, 3.2, 1.1, s * (hx - 0.12), 4.6, -2.6 + i * 2.6, this.flat(cols[i], 0.9));
        this.box(0.06, 0.06, 1.3, s * (hx - 0.12), 6.25, -2.6 + i * 2.6, this.flat(0x4d331f, 0.5));
      }
      this.box(0.12, 1.3, 3.2, s * (hx - 0.1), 2.35, 7.2, this.flat(0x08080a, 0.3));
      this.box(0.02, 1.1, 1.4, s * (hx - 0.17), 2.35, 6.4, this.flat(0xe6e6e0, 0.4, 0.6));
      this.box(0.02, 1.1, 1.4, s * (hx - 0.17), 2.35, 8.0, this.flat(0x1a4dd9, 0.4, 0.9));
      const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 32), this.flat(0xf2f2f2, 0.4));
      clock.position.set(s * (hx - 0.06), 5.2, 7.2);
      clock.rotation.z = Math.PI / 2;
      this.decorGroup.add(clock);
    }
    const tableMat = this.flat(0x2e2e33, 0.5);
    this.box(2.4, 0.06, 0.8, 0, 0.75, 8.1, tableMat);
    this.box(2.4, 0.7, 0.04, 0, 0.38, 7.72, this.flat(0x14296b, 0.7));
    for (let i = 0; i < 3; i++) {
      const x = -0.8 + i * 0.8;
      this.box(0.45, 0.05, 0.45, x, 0.46, 8.75, this.flat(0x1a1a1a, 0.5));
      this.box(0.45, 0.5, 0.05, x, 0.72, 8.97, this.flat(0x1a1a1a, 0.5));
      this.box(0.18, 0.1, 0.12, x, 0.83, 8.0, this.flat(0x404047, 0.3, 0, 0.6));
    }
    for (let i = 0; i < 4; i++) this.box(0.07, 0.24, 0.07, 7.6, 0.18, -2 + i * 0.12, this.flat(0x338ce6, 0.15));
    for (let i = 0; i < 6; i++) this.box(1, 0.04, 2, -10.6, 0.02 + i * 0.045, -8.5, this.flat(0x4d806b, 0.85));
    const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.2, 24), this.flat(0x73140f, 0.6));
    bag.position.set(10.6, 0.6, -8.4);
    this.decorGroup.add(bag);
  }

  flush() {
    for (const [key, b] of this.batches) {
      for (const [mat, geos] of b) {
        const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
        mesh.receiveShadow = true;
        (key === 'decor' ? this.decorGroup : this.group).add(mesh);
        for (const g of geos) g.dispose();
      }
    }
    this.batches.clear();
  }

  /** Thème de tatami (boutique) : simple changement des couleurs d'instances. */
  setTatami(theme) {
    const m = this.tatamiMesh;
    const c = new THREE.Color();
    for (let i = 0; i < m.count; i++) {
      c.setHex(this.tatamiInside[i] ? theme.contest : theme.safety).multiplyScalar(this.tatamiVar[i]);
      m.setColorAt(i, c);
    }
    m.instanceColor.needsUpdate = true;
  }

  /** Ambiance lumineuse (boutique) : couleurs et intensités seulement, aucun shader recompilé. */
  setAmbiance(a, renderer, scene) {
    this.sun.color.setHex(a.sun);
    this.sun.intensity = a.sunI;
    this.hemi.color.setHex(a.hemi);
    this.hemi.intensity = a.hemiI;
    scene.background.setHex(a.bg);
    renderer.toneMappingExposure = a.exposure;
  }

  /** Applique un profil de qualité sans rien reconstruire. */
  applyQuality(p) {
    this.decorGroup.visible = p.decor;
    this.fill.visible = p.fillLight;
    if (this.sun.castShadow !== p.shadows || this.sun.shadow.mapSize.x !== p.shadowSize) {
      this.sun.castShadow = p.shadows;
      this.sun.shadow.mapSize.set(p.shadowSize, p.shadowSize);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
    for (const m of Object.values(this.mats)) {
      if (m.userData.normal === undefined) m.userData.normal = m.normalMap || null;
      if (m.userData.rough === undefined) m.userData.rough = m.roughnessMap || null;
      const n = p.texDetail ? m.userData.normal : null;
      const r = p.texDetail ? m.userData.rough : null;
      if (m.normalMap !== n || m.roughnessMap !== r) {
        m.normalMap = n;
        m.roughnessMap = r;
        m.needsUpdate = true;
      }
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
  }
}
