// Base de données des techniques. kuzushi : direction du déséquilibre d'uke qui
// favorise la technique, dans le repère d'uke (y > 0 : avant, y < 0 : arrière, x : côté).
// anim : préfixe des animations, impact : instant où uke touche le tatami.

const T = (o) => Object.assign({ min: 0.15, cost: 18, window: 0.38, power: 1, anim: '', impact: 1.3 }, o);

export const TECHNIQUES = [
  T({ id: 'o_soto_gari', name: 'O-soto-gari', family: 'ashi-waza', anim: 'osoto', impact: 1.28,
    kuzushi: [0.3, -1], min: 0.15, cost: 18, window: 0.38, input: 'Pousser + Projeter',
    description: "Grand fauchage extérieur. Pousser uke vers l'arrière puis faucher sa jambe d'appui." }),
  T({ id: 'ko_uchi_gari', name: 'Ko-uchi-gari', family: 'ashi-waza', anim: 'kouchi', impact: 1.15,
    kuzushi: [0, -1], min: 0.08, cost: 12, window: 0.32, power: 0.85, input: 'Projeter sans direction (uke en arrière)',
    description: 'Petit fauchage intérieur, rapide et peu coûteux, efficace sur un uke reculé.' }),
  T({ id: 'de_ashi_barai', name: 'De-ashi-barai', family: 'ashi-waza', anim: 'deashi', impact: 1.0,
    kuzushi: [1, 0], min: 0.1, cost: 10, window: 0.25, power: 0.9, input: 'Côté + Projeter',
    description: 'Balayage du pied avancé au moment où uke déplace son poids sur le côté.' }),
  T({ id: 'o_goshi', name: 'O-goshi', family: 'koshi-waza', anim: 'ogoshi', impact: 1.3,
    kuzushi: [0, 1], min: 0.15, cost: 22, window: 0.42, input: 'Projeter sans direction (uke en avant)',
    description: 'Grande projection de hanche : entrer sous uke, ceinturer et soulever avec les hanches.' }),
  T({ id: 'ippon_seoi_nage', name: 'Ippon-seoi-nage', family: 'te-waza', anim: 'seoi', impact: 1.32,
    kuzushi: [0, 1], min: 0.18, cost: 24, window: 0.42, power: 1.1, input: 'Tirer + Projeter',
    description: "Projection par-dessus l'épaule : tirer uke vers l'avant, entrer bas, charger et projeter." }),
  T({ id: 'tai_otoshi', name: 'Tai-otoshi', family: 'te-waza', anim: 'taiotoshi', impact: 1.26,
    kuzushi: [0.5, 1], min: 0.15, cost: 16, window: 0.4, input: 'Tirer en diagonale + Projeter',
    description: 'Renversement du corps par-dessus la jambe tendue, déséquilibre avant-côté.' }),
  T({ id: 'uchi_mata', name: 'Uchi-mata', family: 'ashi-waza', anim: 'uchimata', impact: 1.32,
    kuzushi: [0.3, 1], min: 0.18, cost: 24, window: 0.4, power: 1.15, input: 'Spécial (favorite par défaut)',
    description: "Fauchage par l'intérieur de la cuisse, la jambe monte très haut. Spectaculaire." }),
  T({ id: 'kesa_gatame', name: 'Kesa-gatame', family: 'osaekomi-waza', cost: 8, input: 'Immobiliser (au sol)',
    description: 'Immobilisation en écharpe, juste après une projection sans ippon.' }),
];

const BY_ID = Object.fromEntries(TECHNIQUES.map((t) => [t.id, t]));
export const byId = (id) => BY_ID[id];

/** Efficacité du déséquilibre k = [x, y] pour la technique t (0..1), symétrique en x. */
export function alignment(t, k) {
  const d = t.kuzushi || [0, 0];
  const l = Math.hypot(d[0], d[1]) || 1;
  const v = (Math.abs(k[0]) * Math.abs(d[0]) + k[1] * d[1]) / l;
  return Math.min(1, Math.max(0, v));
}
