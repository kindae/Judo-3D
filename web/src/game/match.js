// Déroulement d'un combat : salut, hajime, saisies, projections synchronisées,
// ne-waza / osaekomi, sorties, passivité, chronomètre, golden score, fin.
// Portage de godot/scripts/core/match.gd.
import * as THREE from 'three';
import { Fighter, S, MAX_STAMINA } from './fighter.js';
import { Referee } from './referee.js';
import { AI } from './ai.js';
import { Scoreboard } from './scoreboard.js';
import { byId, alignment } from './technique.js';
import { PHASE } from './phases.js';
import { MatchCamera } from './camera.js';
import { Tutorial } from './tutorial.js';
import { Dojo, CONTEST_HALF, TATAMI_H, startPosition } from '../world/dojo.js';
import { GRIP_DIST } from '../anim/judoAnims.js';
import { ukeAnim } from '../anim/judoThrows.js';
import { sfx } from '../audio/sfx.js';
import { prof } from '../engine/profiler.js';
import {
  settings, game, MODE, opponentLevel, opponentName, opponentBelt, BELTS, playerBelt, recordResult, ROUND_NAMES,
} from './store.js';

const GRIP_RANGE = 1.05;
const MIN_DIST = 0.72;
const NEWAZA_WINDOW = 3;
const PASSIVITY_TIME = 45;
const rnd = (a, b) => a + Math.random() * (b - a);

export class Match {
  constructor(app) {
    this.app = app;
    this.training = game.mode === MODE.TRAINING || game.mode === MODE.TUTORIAL;
    this.board = new Scoreboard();
    this.phase = PHASE.INTRO;
    this.phaseTime = 0;
    this.engaged = false;
    this.throwInfo = {};
    this.osae = {};
    this.clock = 0;
    this.slowmoUntil = -1;
    this.slowmoAt = -1;
    this.passivity = [0, 0];
    this.listeners = [];
    this.mateStep = 0;

    const scene = app.scene;
    prof.begin('spawn');
    this.dojo = new Dojo(app.quality.profile());
    scene.add(this.dojo.group);
    prof.end('spawn');
    this.player = new Fighter(0, 'Vous', playerBelt(), 0);
    this.cpu = new Fighter(1, opponentName(), BELTS[opponentBelt()], 1);
    this.fighters = [this.player, this.cpu];
    this.player.opponent = this.cpu;
    this.cpu.opponent = this.player;
    for (const f of this.fighters) f.addTo(scene);
    this.referee = new Referee(this);
    this.referee.addTo(scene);
    this.referee.root.position.set(0, TATAMI_H, -2.5);
    this.camera = new MatchCamera(app.camera, this);
    this.ai = new AI(this.cpu, this.player, this, opponentLevel());
    this.ai.passive = this.training;
    this.ai2 = game.autoplay ? new AI(this.player, this.cpu, this, 1) : null;
    if (this.training) this.player.infiniteStamina = true;
    this.on((k) => sfx.onEvent(k));
    sfx.crowd(true);
    this.hud = app.ui.createHud(this);
    if (game.mode === MODE.TUTORIAL) this.tutorial = new Tutorial(this);
    this.placeAtStart();
    this.camera.snap();
    for (const f of this.fighters) f.restart('rei', 0);
    this.referee.gesture('rei', 2.6);
    this.hud.announce('REI', 1.4);
    if (game.mode === MODE.TOURNAMENT && game.tournament) {
      this.hud.hint(`Tournoi · ${ROUND_NAMES[game.tournament.round]} · contre ${opponentName()}`, 4);
    }
  }

  on(cb) {
    this.listeners.push(cb);
  }

  emit(kind, side = -1) {
    for (const cb of this.listeners) cb(kind, side);
  }

  dispose() {
    const scene = this.app.scene;
    for (const f of this.fighters) f.removeFrom(scene);
    this.referee.removeFrom(scene);
    scene.remove(this.dojo.group);
    this.dojo.dispose();
    this.hud.dispose();
    if (this.tutorial) this.tutorial.dispose();
  }

  placeAtStart() {
    for (const f of this.fighters) {
      f.root.position.copy(startPosition(f.side));
      f.faceTowards(startPosition(1 - f.side), 0);
      f.setState(S.FREE);
      f.hasGrip = false;
      f.kuzushi.set(0, 0);
      f.faceLock = false;
    }
    this.engaged = false;
  }

  setPhase(p) {
    this.phase = p;
    this.phaseTime = 0;
  }

  // ------------------------------------------------------------------ requêtes
  isAttacking(f) {
    return this.phase === PHASE.THROW && this.throwInfo.tori === f && this.throwInfo.t < this.throwInfo.window;
  }

  canPin(f) {
    return this.phase === PHASE.NEWAZA && this.throwInfo.tori === f && this.phaseTime < NEWAZA_WINDOW &&
      (f.state === S.FREE || f.state === S.ATTACK);
  }

  distance() {
    return this.player.flatPos().distanceTo(this.cpu.flatPos());
  }

  onAction(f, a) {
    const opp = f.opponent;
    if (a === 'grip') {
      if (this.phase !== PHASE.FIGHT || !f.canAct() || f.hasGrip) return;
      if (this.distance() > GRIP_RANGE) {
        if (f === this.player) this.hud.hint('Trop loin pour saisir : rapprochez-vous');
        return;
      }
      if (!f.spend(4)) return;
      f.hasGrip = true;
      this.emit('grip', f.side);
      if (!this.engaged) {
        this.engaged = true;
        for (const x of this.fighters) x.setState(S.GRIP);
      }
      if (f === this.player) this.hud.hint("Saisie ! Poussez (joystick vers l'adversaire) pour le déséquilibrer vers l'arrière");
    } else if (a === 'defend') {
      f.lastDefendPress = this.clock;
      if (this.phase === PHASE.OSAEKOMI && f.state === S.PINNED) {
        this.escapePress(f);
        return;
      }
      if (this.phase === PHASE.FIGHT && this.engaged && opp.hasGrip && f.spend(5)) {
        // kumikata : tenter de casser la saisie adverse
        if (Math.random() < 0.45 + (f.stamina - opp.stamina) / 250) {
          opp.hasGrip = false;
          if (f === this.player) this.hud.hint('Saisie adverse cassée');
          if (!f.hasGrip) this.disengage();
        }
      }
    } else if (a === 'throw' || a === 'special') {
      if (this.phase !== PHASE.FIGHT || f.state !== S.GRIP || !f.hasGrip || f.techCooldown > 0) {
        if (f === this.player && this.phase === PHASE.FIGHT && !f.hasGrip) this.hud.hint("Saisissez d'abord l'adversaire");
        return;
      }
      const tech = this.chooseTechnique(f, a === 'special');
      if (!f.spend(tech.cost * (a === 'special' ? 1.3 : 1))) {
        if (f === this.player) this.hud.hint(`Pas assez d'endurance pour ${tech.name}`);
        return;
      }
      this.startThrow(f, tech, a === 'special');
    } else if (a === 'pin') {
      if (this.canPin(f) && f.spend(byId('kesa_gatame').cost)) this.startOsaekomi(f);
    }
  }

  disengage() {
    this.engaged = false;
    for (const x of this.fighters) {
      x.hasGrip = false;
      if (x.state === S.GRIP) x.setState(S.FREE);
    }
    const n = new THREE.Vector3().subVectors(this.cpu.position, this.player.position).setY(0).normalize();
    this.player.position.addScaledVector(n, -0.12);
    this.cpu.position.addScaledVector(n, 0.12);
  }

  /**
   * Technique déclenchée par « Projeter » : direction du joystick (pousser, tirer,
   * diagonale arrière, côté) ou, sans direction, déséquilibre actuel d'uke.
   */
  chooseTechnique(f, special = false) {
    if (special) return byId(settings.tokui) || byId('uchi_mata');
    const mv = f.moveInput.clone();
    if (mv.length() > 1) mv.normalize();
    const toOpp = new THREE.Vector3().subVectors(f.opponent.position, f.position).setY(0).normalize();
    const left = new THREE.Vector3(toOpp.z, 0, -toOpp.x);
    const w = new THREE.Vector3(mv.x, 0, mv.y);
    const fw = w.dot(toOpp);
    const n = mv.length();
    if (n > 0.35) {
      if (fw > 0.6 * n) return byId('o_soto_gari');
      if (fw < -0.75 * n) return byId('ippon_seoi_nage');
      if (fw < -0.2 * n) return byId('tai_otoshi');
      return byId('de_ashi_barai');
    }
    const k = f.opponent.kuzushi;
    if (k.length() < 0.15 || (k.y < 0 && Math.abs(k.y) >= Math.abs(k.x))) return byId('ko_uchi_gari');
    if (Math.abs(k.x) > Math.abs(k.y)) return byId('de_ashi_barai');
    return byId('o_goshi');
  }

  // ------------------------------------------------------------------ boucle
  update(dt) {
    this.clock += dt;
    this.phaseTime += dt;
    if (this.slowmoUntil > 0 && this.clock > this.slowmoUntil) {
      this.app.timeScale = 1;
      this.slowmoUntil = -1;
    }
    prof.begin('ai');
    this.ai.update(dt);
    if (this.ai2) this.ai2.update(dt);
    prof.end('ai');
    prof.begin('logic');
    if (!this.ai2) this.app.input.apply(this.player, this);
    switch (this.phase) {
      case PHASE.INTRO:
        if (this.phaseTime > 2.7) this.hajime();
        break;
      case PHASE.FIGHT:
        this.tickClock(dt);
        if (this.phase === PHASE.FIGHT) this.fight(dt);
        break;
      case PHASE.THROW:
        this.throwStep(dt);
        break;
      case PHASE.NEWAZA:
        this.tickClock(dt);
        if (this.phase === PHASE.NEWAZA && this.phaseTime > NEWAZA_WINDOW) this.mate('');
        break;
      case PHASE.OSAEKOMI:
        this.tickClock(dt);
        this.osaekomiStep(dt);
        break;
      case PHASE.MATE:
        this.mateTick();
        break;
    }
    for (const f of this.fighters) f.update(dt);
    if (this.tutorial) this.tutorial.update(dt);
    prof.end('logic');
    prof.begin('anim');
    for (const f of this.fighters) f.animate(dt);
    this.referee.tick(dt);
    prof.end('anim');
    prof.begin('camera');
    this.camera.update(dt);
    prof.end('camera');
    prof.begin('ui');
    this.hud.refresh();
    prof.end('ui');
  }

  tickClock(dt) {
    if (this.training) return;
    const b = this.board;
    if (b.golden) {
      b.goldenTime += dt;
      return;
    }
    b.timeLeft = Math.max(0, b.timeLeft - dt);
    // à la fin du temps, une immobilisation en cours continue (règle FIJ)
    if (b.timeLeft <= 0 && (this.phase === PHASE.FIGHT || this.phase === PHASE.NEWAZA)) {
      if (b.onTimeUp()) {
        this.hud.announce('SORE-MADE · GOLDEN SCORE', 2);
        this.mate('golden');
      } else this.endMatch();
    }
  }

  hajime() {
    this.setPhase(PHASE.FIGHT);
    for (const f of this.fighters) {
      f.setState(S.FREE);
      f.play('guard', 0.3);
    }
    this.hud.announce('HAJIME !', 1);
    this.emit('hajime');
  }

  fight(dt) {
    const a = this.player;
    const b = this.cpu;
    // non-combativité : shido après 45 s de combat sans attaque (règle FIJ)
    if (!this.training) {
      for (const f of this.fighters) {
        this.passivity[f.side] += dt;
        if (this.passivity[f.side] > PASSIVITY_TIME) {
          this.passivity = [0, 0];
          const msg = this.board.addShido(f.side);
          this.hud.announce(`MATE · ${msg} (passivité)`, 1.8);
          this.emit('shido', f.side);
          if (this.board.isOver()) this.endMatch();
          else this.mate('');
          return;
        }
        if (f === a && this.passivity[0] > PASSIVITY_TIME - 10 && this.passivity[0] - dt <= PASSIVITY_TIME - 10) {
          this.hud.hint('Attention : attaquez, sinon shido pour passivité !');
        }
      }
    }
    if (this.engaged) {
      // les deux judokas se déplacent ensemble ; le plus engagé entraîne l'autre
      const da = a.locomotion(dt, b.position);
      const db = b.locomotion(dt, a.position);
      const pair = da.add(db).multiplyScalar(0.5);
      a.position.add(pair);
      b.position.add(pair);
      this.applyKuzushi(a, b, dt);
      this.applyKuzushi(b, a, dt);
      const mid = new THREE.Vector3().addVectors(a.position, b.position).multiplyScalar(0.5);
      const n = new THREE.Vector3().subVectors(b.position, a.position).setY(0).normalize();
      const k = Math.min(1, dt * 6);
      a.position.lerp(mid.clone().addScaledVector(n, -GRIP_DIST * 0.5), k);
      b.position.lerp(mid.clone().addScaledVector(n, GRIP_DIST * 0.5), k);
      if (!a.hasGrip && !b.hasGrip) this.disengage();
    } else {
      a.position.add(a.locomotion(dt, b.position));
      b.position.add(b.locomotion(dt, a.position));
      const d = new THREE.Vector3().subVectors(b.position, a.position).setY(0);
      if (d.length() < MIN_DIST) {
        const push = d.normalize().multiplyScalar((MIN_DIST - d.length()) * 0.5);
        a.position.sub(push);
        b.position.add(push);
      }
    }
    for (const f of this.fighters) f.position.y = TATAMI_H;
    if (!this.training) {
      // sortie de l'aire de combat
      for (const f of this.fighters) {
        const p = f.position;
        if (Math.abs(p.x) > CONTEST_HALF + 0.15 || Math.abs(p.z) > CONTEST_HALF + 0.15) {
          const msg = this.board.addShido(f.side);
          this.hud.announce(`MATE · ${msg} (sortie)`, 1.6);
          this.emit('shido', f.side);
          if (this.board.isOver()) this.endMatch();
          else this.mate('');
          return;
        }
      }
    } else {
      for (const f of this.fighters) {
        f.position.x = THREE.MathUtils.clamp(f.position.x, -CONTEST_HALF - 1.5, CONTEST_HALF + 1.5);
        f.position.z = THREE.MathUtils.clamp(f.position.z, -CONTEST_HALF - 1.5, CONTEST_HALF + 1.5);
      }
    }
  }

  /** tori pousse/tire : modifie le déséquilibre d'uke (repère d'uke). */
  applyKuzushi(tori, uke, dt) {
    if (!tori.hasGrip) return;
    const mv = tori.moveInput.clone();
    if (mv.length() > 1) mv.normalize();
    if (mv.length() < 0.15) return;
    const w = new THREE.Vector3(mv.x, 0, mv.y);
    const fwd = uke.forward();
    const left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const effect = new THREE.Vector2(w.dot(left), w.dot(fwd));
    // résistance d'uke : marcher contre la poussée ou se mettre en défense
    let resist = 0;
    const uw = new THREE.Vector3(uke.moveInput.x, 0, uke.moveInput.y);
    if (uw.length() > 0.15) {
      resist = THREE.MathUtils.clamp(uw.clone().normalize().dot(w.clone().normalize().negate()), 0, 1) * 0.7;
      if (resist > 0) uke.spend(5 * dt);
    }
    if (uke.defending) resist += 0.45;
    const gain = 0.95 * (1 - THREE.MathUtils.clamp(resist, 0, 0.9)) * (0.6 + (0.4 * tori.stamina) / MAX_STAMINA);
    uke.kuzushi.addScaledVector(effect, gain * dt * 1.6);
    if (uke.kuzushi.length() > 1) uke.kuzushi.normalize();
    tori.spend(2 * dt);
  }

  // ------------------------------------------------------------------ projections
  startThrow(tori, tech, special, counter = false) {
    const uke = tori.opponent;
    this.setPhase(PHASE.THROW);
    tori.setState(S.ATTACK);
    uke.setState(S.THROWN);
    tori.faceLock = true;
    uke.faceLock = true;
    tori.faceTowards(uke.position, 0);
    uke.position.copy(tori.position).addScaledVector(tori.forward(), GRIP_DIST);
    uke.faceTowards(tori.position, 0);
    tori.landed = false;
    uke.landed = false;
    tori.restart(tech.anim + '_tori', 0.1);
    uke.restart(ukeAnim(tech.anim, 'ippon'), 0.1);
    this.throwInfo = { tori, uke, tech, t: 0, window: tech.window, decided: false, blocked: false, scored: false,
      landed: false, special, counter, startClock: this.clock, result: '', perfect: false };
    this.camera.focus = uke;
    let label = tech.name;
    if (counter) label = 'Kaeshi-waza : ' + tech.name;
    else if (special) label += ' (spécial)';
    this.hud.technique(label, tori === this.player);
    this.passivity[tori.side] = 0;
    this.emit('attack', tori.side);
  }

  throwStep(dt) {
    const ti = this.throwInfo;
    ti.t += dt;
    const { tori, uke, tech } = ti;
    if (!ti.decided && ti.t >= tech.window) {
      ti.decided = true;
      this.decideThrow(ti);
      if (ti.blocked) return;
      // variante de chute selon la note : identique à « ippon » jusqu'à l'impact
      if (ti.result !== 'ippon') {
        uke.restart(ukeAnim(tech.anim, ti.result), 0);
        uke.seek(ti.t);
      }
      if (settings.slowMotion && ti.result === 'ippon') this.slowmoAt = this.clock + (tech.impact - ti.t) - 0.35;
    }
    if (this.slowmoAt > 0 && this.clock >= this.slowmoAt) {
      this.slowmoAt = -1;
      this.app.timeScale = 0.35;
      this.slowmoUntil = this.clock + 0.5;
    }
    if (ti.blocked) {
      if (ti.t > tech.window + 0.75) {
        this.camera.focus = null;
        for (const f of [tori, uke]) {
          f.setState(S.GRIP);
          f.faceLock = false;
        }
        tori.techCooldown = 1.2;
        this.setPhase(PHASE.FIGHT);
        if (ti.perfect) this.counter(uke, tech);
      }
      return;
    }
    if (!ti.scored && ti.t >= tech.impact) {
      ti.scored = true;
      this.camera.shake(ti.result === 'ippon' ? 1.4 : 0.9);
      this.emit('impact', tori.side);
      if (ti.result === '') {
        this.hud.announce('Pas de score', 1.2);
        this.emit('noscore', tori.side);
      } else {
        const msg = this.board.addScore(tori.side, ti.result);
        this.hud.announce(msg, 1.8);
        this.emit(ti.result, tori.side);
        this.trainingContinue();
      }
    }
    // fin de la chute (animation d'uke terminée, position reportée)
    if (ti.scored && !ti.landed && uke.landed) {
      ti.landed = true;
      uke.setState(S.DOWN);
      this.camera.focus = null;
      if (this.board.isOver()) {
        this.endMatch();
        return;
      }
      this.setPhase(PHASE.NEWAZA);
      if (tori === this.player) this.hud.hint('IMMOBILISER pour enchaîner au sol (kesa-gatame)');
      if (!tori.isPlaying()) this.toriRecovered(tori);
      else tori.once(() => this.toriRecovered(tori));
    }
  }

  toriRecovered(tori) {
    if (tori.state === S.ATTACK) {
      tori.setState(S.FREE);
      tori.faceLock = false;
      tori.play('guard', 0);
    }
  }

  decideThrow(ti) {
    const { tori, uke, tech } = ti;
    const align = alignment(tech, [uke.kuzushi.x, uke.kuzushi.y]);
    const sincePress = this.clock - uke.lastDefendPress;
    const defended = uke.defending || sincePress < tech.window + 0.05;
    // défense parfaite : déclenchée dans les tout premiers instants de l'attaque
    const pressRel = uke.lastDefendPress - ti.startClock;
    const perfect = pressRel >= -0.05 && pressRel <= 0.2;
    let block = 0;
    if (defended) block = THREE.MathUtils.clamp(0.92 - align * 0.6 + (uke.stamina - tori.stamina) / 400, 0.12, 0.95);
    if (align < tech.min) block = Math.max(block, 0.55); // sans kuzushi, uke reste solide
    if (ti.counter) block *= 0.5;
    if (Math.random() < block) {
      ti.blocked = true;
      ti.perfect = perfect && defended && !ti.counter && uke.stamina > 25 && Math.random() < 0.55;
      tori.restart('attack_blocked', 0.15);
      tori.seek(Math.min(tech.window, 0.4));
      uke.restart('defend_block', 0.15);
      uke.seek(0.2);
      tori.kuzushi.y = Math.min(1, tori.kuzushi.y + 0.3);
      tori.spend(6);
      this.hud.announce(defended ? 'Bloqué !' : 'Pas de déséquilibre', 1);
      this.emit('blocked', uke.side);
      this.camera.focus = null;
      return;
    }
    let q = 0.2 + align * 0.62 * tech.power + (tori.stamina / MAX_STAMINA) * 0.12;
    if (ti.special) q += 0.12;
    if (ti.counter) q += 0.15;
    if (defended) q -= 0.14;
    q += rnd(-0.08, 0.08);
    ti.result = q >= 0.74 ? 'ippon' : q >= 0.52 ? 'waza-ari' : q >= 0.32 ? 'yuko' : '';
    uke.kuzushi.set(0, 0);
    tori.kuzushi.set(0, 0);
    tori.hasGrip = false;
    uke.hasGrip = false;
    this.engaged = false;
  }

  /** Kaeshi-waza : après une défense parfaite, uke contre-attaque immédiatement. */
  counter(f, attackedWith) {
    const fwdThrow = attackedWith.kuzushi[1] > 0;
    f.opponent.kuzushi.set(0, fwdThrow ? -0.6 : -0.7);
    f.hasGrip = true;
    this.engaged = true;
    this.startThrow(f, byId(fwdThrow ? 'o_soto_gari' : 'ko_uchi_gari'), false, true);
  }

  /** En entraînement, un ippon ne termine pas la séance : le tableau repart à zéro. */
  trainingContinue() {
    if (this.training && this.board.isOver()) this.board = new Scoreboard();
  }

  // ------------------------------------------------------------------ ne-waza
  startOsaekomi(tori) {
    const uke = tori.opponent;
    this.setPhase(PHASE.OSAEKOMI);
    tori.setState(S.PIN);
    uke.setState(S.PINNED);
    // tori s'installe à droite d'uke, face à sa tête (kesa-gatame)
    const fu = uke.forward();
    const rightU = new THREE.Vector3(-fu.z, 0, fu.x);
    const hips = uke.pelvisWorld();
    hips.y = TATAMI_H;
    this.pinFrom = tori.position.clone();
    this.pinTo = hips.addScaledVector(rightU, 0.42).addScaledVector(fu, -0.12);
    this.pinT = 0;
    tori.faceLock = true;
    tori.root.rotation.y = Math.atan2(-fu.x, -fu.z);
    tori.play('pin_tori', 0.3);
    uke.play('pinned_uke', 0.2);
    this.osae = { tori, uke, time: 0, escape: 0 };
    this.hud.announce('OSAEKOMI !', 1.2);
    this.emit('osaekomi', tori.side);
    if (uke === this.player) this.hud.hint('Tapotez DÉFENSE pour vous dégager !');
  }

  escapePress(f) {
    if (!f.spend(1.5)) return;
    const tori = this.osae.tori;
    this.osae.escape += 0.075 * (0.5 + f.stamina / 200) * (1.25 - tori.stamina / 400);
  }

  osaekomiStep(dt) {
    const o = this.osae;
    if (this.pinT < 1) {
      this.pinT = Math.min(1, this.pinT + dt / 0.35);
      o.tori.position.lerpVectors(this.pinFrom, this.pinTo, this.pinT);
    }
    o.time += dt;
    o.escape = Math.max(0, o.escape - 0.05 * dt);
    // waza-ari-awasete-ippon : si tori a déjà waza-ari, 10 s suffisent
    if (this.board.wazaari[o.tori.side] >= 1 && o.time >= 10 && !this.board.golden) return this.endOsaekomi(false);
    if (o.time >= this.board.osaekomiLimit()) return this.endOsaekomi(false);
    if (o.escape >= 1) this.endOsaekomi(true);
  }

  endOsaekomi(escaped) {
    const tori = this.osae.tori;
    const res = this.board.osaekomiResult(this.osae.time);
    let msg = '';
    if (res) {
      msg = this.board.addScore(tori.side, res);
      this.trainingContinue();
    }
    const head = escaped ? 'TOKETA' : this.board.isOver() ? 'SORE-MADE' : 'IPPON';
    this.emit(escaped ? 'toketa' : 'osaekomi_end', tori.side);
    if (res) this.emit(res, tori.side);
    this.hud.announce(msg ? `${head} · ${msg}` : head, 1.8);
    tori.faceLock = false;
    if (this.board.isOver()) this.endMatch();
    else this.mate('');
  }

  // ------------------------------------------------------------------ mate / fin
  mate(reason) {
    this.mateStep = 0;
    this.setPhase(PHASE.MATE);
    this.camera.focus = null;
    if (reason === '' && !this.hud.isAnnouncing()) this.hud.announce('MATE', 1);
    this.emit(reason === 'golden' ? 'golden' : 'mate');
    for (const f of this.fighters) {
      f.hasGrip = false;
      f.faceLock = false;
      if (f.state === S.DOWN || f.state === S.PINNED || f.state === S.THROWN) {
        f.setState(S.GETUP);
        f.restart('getup', 0.25);
      } else if (f.state === S.PIN) {
        f.setState(S.GETUP);
        f.position.addScaledVector(f.forward(), -0.3);
        f.restart('getup', 0.3);
      } else {
        f.setState(S.FREE);
        f.play('guard', 0.3);
      }
    }
    this.engaged = false;
  }

  mateTick() {
    if (this.mateStep === 0 && this.phaseTime > 1.6) {
      this.mateStep = 1;
      this.placeAtStart();
      for (const f of this.fighters) f.restart('guard', 0);
      this.camera.snap();
    } else if (this.mateStep === 1 && this.phaseTime > 2.2) this.hajime();
  }

  endMatch() {
    this.setPhase(PHASE.END);
    this.app.timeScale = 1;
    this.camera.focus = null;
    const w = this.board.winner;
    for (const f of this.fighters) {
      f.faceLock = false;
      f.hasGrip = false;
      const won = f.side === w;
      f.setState(S.CEREMONY);
      if (f.isLying()) {
        f.restart('getup', 0.25);
        f.once(() => f.restart(won ? 'victory' : 'defeat', 0.3));
      } else f.restart(won ? 'victory' : 'defeat', 0.3);
    }
    if (!game.autoplay) recordResult(w === 0, w >= 0 ? this.board.ippon[w] : false);
    this.emit('end', w);
    this.hud.showResult(w === 0, this.board.reason);
  }

  togglePause() {
    if (this.phase === PHASE.END && !this.app.paused) return;
    this.app.paused = !this.app.paused;
    this.app.timeScale = 1;
    this.hud.showPause(this.app.paused);
  }
}
