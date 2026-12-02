// Animations de judo (poses clés + cinématique inverse) : garde, déplacements,
// chutes, salut, gestes de l'arbitre. Portage de godot/scripts/fighter/judo_anims.gd.
// Repère : le judoka regarde +Z, sa gauche est +X (voir PoseSolver).

export const GRIP_DIST = 0.62;
export const V = (x, y, z) => [x, y, z];
export const m = (a, b) => Object.assign({}, a, b);

// ------------------------------------------------------------------ poses de base
export function stand() {
  return {
    hips: V(0, -0.02, 0), spine: V(2, 0, 0),
    foot_l: V(0.12, 0.087, -0.01), foot_r: V(-0.12, 0.087, -0.01),
    hand_l: V(0.21, 0.86, 0.0), hand_r: V(-0.21, 0.86, 0.0),
    elbow_l: V(0.3, 0, -1), elbow_r: V(-0.3, 0, -1),
  };
}

export function guard() {
  return {
    hips: V(0.0, -0.075, -0.01), hips_rot: V(6, 0, 0),
    spine: V(12, 0, 0), neck: V(-10, 0, 0), head: V(-4, 0, 0),
    foot_l: V(0.18, 0.087, -0.07), foot_r: V(-0.17, 0.087, 0.11),
    knee_l: V(0.25, 0, 1), knee_r: V(-0.25, 0, 1),
    foot_yaw_l: 12, foot_yaw_r: -8,
    hand_l: V(0.24, 1.10, 0.30), hand_r: V(-0.21, 1.15, 0.30),
    elbow_l: V(1, -1, -0.4), elbow_r: V(-1, -1, -0.4),
  };
}

export function grip() {
  // main droite au revers gauche d'uke, main gauche à sa manche droite
  return m(guard(), {
    hips: V(0.0, -0.085, -0.03), spine: V(15, 0, 0),
    hand_r: V(-0.07, 1.30, 0.40), elbow_r: V(-1, -1.2, -0.2),
    hand_l: V(0.25, 1.08, 0.46), elbow_l: V(1, -0.8, -0.3),
  });
}

export function defend() {
  // jigotai : bassin bas et en arrière, appuis larges, bras raides
  return m(grip(), {
    hips: V(0.0, -0.19, -0.08), hips_rot: V(14, 0, 0), spine: V(22, 0, 0), neck: V(-16, 0, 0),
    foot_l: V(0.30, 0.087, -0.10), foot_r: V(-0.29, 0.087, 0.05),
    knee_l: V(0.6, 0, 1), knee_r: V(-0.6, 0, 1),
    hand_r: V(-0.07, 1.22, 0.45), hand_l: V(0.26, 1.02, 0.50),
  });
}

// Pose au sol (sur le dos). Le bassin est abaissé de 0,83 m pour que les rotations
// de tout le corps pivotent près des hanches.
export function lying() {
  return {
    root_rot: V(-90, 0, 0), root_pos: V(0, 0.115, -0.47),
    hips: V(0, -0.83, 0), spine: V(-2, 0, 0), neck: V(8, 0, 0),
    foot_l: V(0.17, -0.70, -0.05), foot_r: V(-0.15, -0.68, -0.05),
    knee_l: V(0.2, 0, 1), knee_r: V(-0.2, 0, 1), toe_l: -60, toe_r: -60,
    hand_l: V(0.48, 0.80, -0.07), hand_r: V(-0.48, 0.80, -0.07),
    elbow_l: V(1, 0, -0.3), elbow_r: V(-1, 0, -0.3),
  };
}

// ------------------------------------------------------------------ déplacements (suri-ashi)
export function walk(upper, dir, speed, cycle) {
  // dir : [côté (gauche +), avant]. Le pied posé glisse vers l'arrière pendant que
  // l'autre avance, sans jamais croiser les pieds.
  const amp = (speed * cycle) / 4;
  const keys = [];
  const steps = 8;
  for (let s = 0; s <= steps; s++) {
    const ph = s / steps;
    const p = Object.assign({}, upper);
    for (const side of ['l', 'r']) {
      const phase = (ph + (side === 'l' ? 0 : 0.5)) % 1;
      let off = 0;
      let lift = 0;
      if (phase < 0.5) off = amp - (phase / 0.5) * 2 * amp;
      else {
        const q = (phase - 0.5) / 0.5;
        off = -amp + q * 2 * amp;
        lift = Math.sin(q * Math.PI) * 0.035;
      }
      const b = upper['foot_' + side];
      p['foot_' + side] = V(b[0] + dir[0] * off, b[1] + lift, b[2] + dir[1] * off);
    }
    const bob = -0.012 * Math.abs(Math.cos(ph * Math.PI * 4));
    const h = upper.hips;
    p.hips = V(h[0], h[1] + bob, h[2]);
    keys.push([ph * cycle, p]);
  }
  return keys;
}

// ------------------------------------------------------------------ O-soto-gari (tori)
export const OSOTO_END = V(0.16, 0, 0.22);
export function osotoTori() {
  const g = grip();
  return [
    [0.0, g],
    [0.28, m(g, { // pas d'entrée : pied gauche à côté du pied droit d'uke
      hips: V(0.13, -0.07, 0.12), spine: V(10, -10, 0),
      foot_l: V(0.38, 0.087, 0.40), foot_yaw_l: -10,
      hand_l: V(0.32, 1.02, 0.36), hand_r: V(-0.02, 1.40, 0.46),
    })],
    [0.55, m(g, { // la jambe droite passe derrière la jambe droite d'uke
      hips: V(0.22, -0.05, 0.26), spine: V(18, -14, 0), neck: V(-4, 0, 0),
      foot_l: V(0.38, 0.087, 0.40), foot_yaw_l: -10,
      foot_r: V(0.10, 0.30, 0.78), knee_r: V(0, 0.3, 1),
      hand_l: V(0.36, 0.98, 0.28), hand_r: V(0.0, 1.42, 0.52),
    })],
    [0.82, m(g, { // fauchage : la jambe balaie vers l'arrière, le buste plonge
      hips: V(0.24, -0.04, 0.30), hips_rot: V(28, 0, 0), spine: V(36, -10, 0), neck: V(-30, 0, 0),
      foot_l: V(0.38, 0.087, 0.40), foot_yaw_l: -10, knee_l: V(0, 0, 1),
      foot_r: V(0.05, 0.62, 0.02), knee_r: V(0, -1, 0.2), toe_r: 50,
      hand_l: V(0.36, 0.86, 0.36), hand_r: V(0.02, 1.10, 0.66),
    })],
    [1.1, m(g, {
      hips: V(0.24, -0.10, 0.32), hips_rot: V(34, 0, 0), spine: V(40, -6, 0), neck: V(-32, 0, 0),
      foot_l: V(0.38, 0.087, 0.40), foot_yaw_l: -10, knee_l: V(0, 0, 1),
      foot_r: V(0.0, 0.70, -0.22), knee_r: V(0, -1, 0.2), toe_r: 60,
      hand_l: V(0.34, 0.62, 0.52), hand_r: V(0.0, 0.76, 0.70),
    })],
    [1.5, m(g, { // contrôle d'uke au sol
      hips: V(0.18, -0.24, 0.24), spine: V(32, 0, 0), neck: V(-12, 0, 0),
      foot_l: V(0.38, 0.087, 0.40), foot_yaw_l: -10, foot_r: V(-0.06, 0.087, 0.06),
      hand_l: V(0.36, 0.50, 0.76), hand_r: V(-0.04, 0.74, 0.52),
    })],
    [2.1, m(g, {
      hips: V(0.16, -0.12, 0.22), spine: V(22, 0, 0), neck: V(-14, 0, 0),
      foot_l: V(0.36, 0.087, 0.36), foot_r: V(-0.02, 0.087, 0.12),
      hand_l: V(0.38, 0.62, 0.78), hand_r: V(-0.18, 1.05, 0.40),
    })],
    // retour en garde, décalé : ce décalage est reporté sur la position du judoka
    [2.6, m(guard(), { root_pos: OSOTO_END })],
  ];
}

// ------------------------------------------------------------------ autres séquences
export const GETUP_END = V(0, 0, -0.62);
export function getup() {
  const l = lying();
  const sit = {
    root_rot: V(-30, 0, 0), root_pos: V(0, 0.07, -0.53),
    hips: V(0, -0.83, 0), spine: V(26, 0, 0), neck: V(-8, 0, 0),
    foot_l: V(0.18, -0.30, 0.30), foot_r: V(-0.18, -0.30, 0.34),
    knee_l: V(0.2, 1, 0.3), knee_r: V(-0.2, 1, 0.3), toe_l: -20, toe_r: -20,
    hand_l: V(0.36, 0.30, -0.12), hand_r: V(-0.36, 0.30, -0.12),
  };
  const squat = {
    root_rot: V(0, 0, 0), root_pos: V(0, 0, -0.62),
    hips: V(0, -0.48, -0.08), hips_rot: V(20, 0, 0), spine: V(25, 0, 0), neck: V(-15, 0, 0),
    foot_l: V(0.20, 0.087, 0.12), foot_r: V(-0.20, 0.087, 0.16),
    knee_l: V(0.4, 0, 1), knee_r: V(-0.4, 0, 1),
    hand_l: V(0.30, 0.55, 0.40), hand_r: V(-0.30, 0.55, 0.40),
  };
  const end = m(guard(), { root_pos: GETUP_END });
  return [[0.0, l], [0.45, sit], [0.95, squat], [1.4, end]];
}

export function rei() {
  const s = m(stand(), {
    foot_l: V(0.09, 0.087, 0.0), foot_r: V(-0.09, 0.087, 0.0), foot_yaw_l: 15, foot_yaw_r: -15,
    hand_l: V(0.20, 0.84, 0.06), hand_r: V(-0.20, 0.84, 0.06),
  });
  const bow = m(s, {
    hips: V(0, -0.02, -0.06), hips_rot: V(12, 0, 0), spine: V(22, 0, 0), neck: V(6, 0, 0),
    hand_l: V(0.17, 0.74, 0.22), hand_r: V(-0.17, 0.74, 0.22),
  });
  return [[0.0, s], [0.4, s], [1.0, bow], [1.6, bow], [2.2, s], [2.6, s]];
}

export function victory() {
  const s = stand();
  const up = m(s, {
    spine: V(-6, 0, 0), neck: V(-14, 0, 0),
    hand_l: V(0.34, 1.98, 0.12), hand_r: V(-0.34, 1.98, 0.12),
    elbow_l: V(1, 0, -0.2), elbow_r: V(-1, 0, -0.2),
  });
  const up2 = m(up, { hand_l: V(0.38, 2.02, 0.16), hand_r: V(-0.30, 1.96, 0.10), spine: V(-4, 4, 0) });
  return [[0.0, s], [0.5, up], [1.1, up2], [1.7, up]];
}

export function defeat() {
  const s = stand();
  const down = m(s, {
    hips: V(0, -0.03, 0), spine: V(14, 0, 0), neck: V(28, 0, 0), head: V(8, 0, 0),
    hand_l: V(0.20, 0.82, 0.08), hand_r: V(-0.30, 0.86, 0.10),
  });
  return [[0.0, s], [0.8, down], [2.0, m(down, { spine: V(16, 0, 0) })]];
}

export function attackBlocked() {
  // tori entre, uke résiste en jigotai, tori est repoussé
  const g = grip();
  return [
    [0.0, g],
    [0.28, m(g, { hips: V(0.12, -0.07, 0.12), spine: V(12, -10, 0), foot_l: V(0.36, 0.087, 0.38) })],
    [0.5, m(g, { hips: V(0.14, -0.06, 0.16), spine: V(22, -12, 0), foot_l: V(0.36, 0.087, 0.38),
      foot_r: V(0.06, 0.26, 0.60), knee_r: V(0, 0.3, 1) })],
    [0.85, m(g, { hips: V(0.0, -0.06, -0.06), spine: V(6, 0, 0), foot_l: V(0.22, 0.087, 0.0) })],
    [1.1, g],
  ];
}

export function defendBlock() {
  const d = defend();
  return [[0.0, grip()], [0.2, d], [0.85, d], [1.1, grip()]];
}

export function pinTori() {
  // Kesa-gatame : assis à droite d'uke, buste sur sa poitrine, bras autour du cou.
  const p = {
    root_rot: V(0, 0, 0), root_pos: V(0, 0, 0),
    hips: V(0.0, -0.80, 0.0), hips_rot: V(0, 0, 0), spine: V(30, 0, 18), neck: V(-10, 0, 0),
    foot_r: V(-0.22, 0.06, 0.58), foot_l: V(0.52, 0.06, -0.42),
    knee_r: V(-0.3, 1, 0.4), knee_l: V(0.6, 1, -0.2), toe_l: -70, toe_r: -70,
    hand_r: V(-0.34, 0.30, 0.42), hand_l: V(0.12, 0.40, 0.32),
    elbow_r: V(-1, 0.3, 0), elbow_l: V(1, 0, -0.4),
  };
  const p2 = m(p, { spine: V(33, 0, 21), hips: V(0.02, -0.80, 0.02) });
  return [[0.0, p], [0.8, p2], [1.6, p]];
}

export function pinnedUke() {
  const l = lying();
  const push = m(l, { hips: V(0.05, -0.80, 0.03), spine: V(-6, 0, -8),
    hand_l: V(0.20, 1.20, 0.25), hand_r: V(-0.40, 0.95, 0.10),
    foot_l: V(0.22, -0.50, 0.12), knee_l: V(0, 0.6, 1) });
  return [[0.0, l], [0.4, push], [0.9, l]];
}

// ------------------------------------------------------------------ arbitre (gestes FIJ)
export function refStand() {
  return m(stand(), { foot_l: V(0.14, 0.087, -0.02), foot_r: V(-0.14, 0.087, -0.02),
    hand_l: V(0.22, 0.84, 0.02), hand_r: V(-0.22, 0.84, 0.02) });
}

function gesture(pose, hold = 1.2) {
  const s = refStand();
  const g = m(s, pose);
  return [[0.0, s], [0.3, g], [0.3 + hold, g], [0.6 + hold, s]];
}

export function refGestures() {
  const up = { hand_r: V(-0.14, 2.02, 0.08), elbow_r: V(-1, 0, -0.2) };
  return {
    // ippon : bras levé au-dessus de la tête, paume vers l'avant
    ref_ippon: gesture(up, 1.6),
    // waza-ari : bras sur le côté à hauteur d'épaule
    ref_wazaari: gesture({ hand_r: V(-0.70, 1.44, 0.06), elbow_r: V(0, -1, -0.3) }, 1.4),
    // yuko : bras sur le côté, 45° vers le bas
    ref_yuko: gesture({ hand_r: V(-0.56, 1.02, 0.08), elbow_r: V(0, -1, -0.3) }, 1.4),
    // mate : bras tendu vers l'avant à hauteur d'épaule
    ref_mate: gesture({ hand_r: V(-0.16, 1.44, 0.48), elbow_r: V(-1, -0.4, 0) }, 0.9),
    // hajime : pas en avant, bras ouverts
    ref_hajime: gesture({ hand_r: V(-0.30, 1.05, 0.30), hand_l: V(0.30, 1.05, 0.30), foot_r: V(-0.14, 0.087, 0.16) }, 0.6),
    // shido : index pointé vers le judoka sanctionné
    ref_shido: gesture({ hand_r: V(-0.10, 1.36, 0.52), elbow_r: V(-1, -1, 0), spine: V(6, 0, 0) }, 1.2),
    // victoire : bras levé en diagonale vers le vainqueur
    ref_winner: gesture({ hand_r: V(-0.46, 1.78, 0.24), elbow_r: V(-1, 0, -0.3) }, 2.4),
  };
}

export function refOsaekomi() {
  const p = m(refStand(), { hips: V(0, -0.06, -0.04), spine: V(24, 0, 0), neck: V(-14, 0, 0),
    hand_r: V(-0.16, 1.02, 0.56), elbow_r: V(-1, 0, 0), foot_r: V(-0.16, 0.087, 0.16) });
  return [[0.0, p], [0.8, m(p, { spine: V(25, 0, 0) })], [1.6, p]];
}

export function refToketa() {
  const s = refStand();
  const a = m(s, { hand_r: V(-0.32, 1.30, 0.44), elbow_r: V(-1, -1, 0) });
  const b = m(s, { hand_r: V(0.02, 1.30, 0.46), elbow_r: V(-1, -1, 0) });
  return [[0.0, s], [0.25, a], [0.45, b], [0.65, a], [0.85, b], [1.05, a], [1.4, s]];
}
