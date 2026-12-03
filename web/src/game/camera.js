// Caméra à la troisième personne : derrière le joueur, cadre les deux combattants,
// ajuste sa distance, recentre l'action pendant les projections.
// Portage de godot/scripts/camera/match_camera.gd.
import * as THREE from 'three';

const _mid = new THREE.Vector3();
const _tf = new THREE.Vector3();
const _pos = new THREE.Vector3();

export class MatchCamera {
  constructor(cam, match) {
    this.cam = cam;
    this.m = match;
    this.focus = null; // pendant une projection : uke
    this.f = new THREE.Vector3();
    this.yaw = 0;
    this.dist = 4;
    this.shakeAmt = 0;
    this.orbit = 0;
    cam.fov = 55;
    cam.near = 0.1;
    cam.far = 60;
    cam.updateProjectionMatrix();
  }

  snap() {
    this.update(1, true);
  }

  shake(a) {
    this.shakeAmt = Math.max(this.shakeAmt, a);
  }

  update(dt, instant = false) {
    const a = this.m.player.position;
    const b = this.m.cpu.position;
    const mid = _mid.addVectors(a, b).multiplyScalar(0.5);
    const sep = Math.hypot(a.x - b.x, a.z - b.z);
    const tf = _tf.copy(mid);
    tf.y += 0.95;
    let wantDist = THREE.MathUtils.clamp(3.2 + sep * 0.75, 3.4, 6.5);
    if (this.focus) {
      this.focus.pelvisWorld(tf);
      tf.y = THREE.MathUtils.clamp(tf.y, 0.5, 1);
      wantDist = 3.9;
    }
    // derrière le joueur, légèrement décalé sur le côté pour voir les deux judokas
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    if (dx * dx + dz * dz < 0.0025) {
      const fw = this.m.player.forward();
      dx = fw.x;
      dz = fw.z;
    }
    const wantYaw = Math.atan2(dx, dz) + THREE.MathUtils.degToRad(28) + this.orbit;
    const k = instant ? 1 : Math.min(1, dt * 3);
    this.f.lerp(tf, instant ? 1 : Math.min(1, dt * 5));
    let d = wantYaw - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * k * 0.8;
    if (instant) this.yaw = wantYaw;
    this.dist += (wantDist - this.dist) * k;
    const pos = _pos.copy(this.f);
    pos.x -= Math.sin(this.yaw) * this.dist;
    pos.z -= Math.cos(this.yaw) * this.dist;
    pos.y += 1.05 + this.dist * 0.16;
    pos.x = THREE.MathUtils.clamp(pos.x, -12.4, 12.4);
    pos.z = THREE.MathUtils.clamp(pos.z, -10.6, 10.6);
    if (this.shakeAmt > 0) {
      pos.x += (Math.random() * 2 - 1) * this.shakeAmt * 0.05;
      pos.y += (Math.random() * 2 - 1) * this.shakeAmt * 0.05;
      pos.z += (Math.random() * 2 - 1) * this.shakeAmt * 0.05;
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 3);
    }
    this.cam.position.copy(pos);
    this.cam.lookAt(this.f);
  }
}
