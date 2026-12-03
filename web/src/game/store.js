// Réglages, profil (expérience, ceintures), mode de jeu et tournoi.
// Sauvegarde locale (localStorage), aucune connexion réseau.

export const BELTS = {
  white: 0xededE6, yellow: 0xf2cc1a, orange: 0xf27314, green: 0x1a8c33,
  blue: 0x1a4dcc, brown: 0x59331a, black: 0x0a0a0a, red_white: 0xcc1a1a,
};
export const BELT_NAMES = {
  rank: 'Mon grade', white: 'Blanche', yellow: 'Jaune', orange: 'Orange', green: 'Verte',
  blue: 'Bleue', brown: 'Marron', black: 'Noire', red_white: 'Rouge et blanche',
};
export const RANKS = [['white', 0], ['yellow', 150], ['orange', 400], ['green', 800],
  ['blue', 1400], ['brown', 2200], ['black', 3200]];
export const ROUND_NAMES = ['1er tour', 'Quart de finale', 'Demi-finale', 'Finale'];
const NAMES = ['K. Tanabe', 'L. Moreau', 'D. Petrov', 'A. Benali', 'M. Silva', 'J. Kowalski',
  'T. Okafor', 'R. Lindqvist', 'H. Sato', 'N. Dubois', 'E. Rossi', 'S. Haddad', 'B. Novak', 'I. Mensah'];
export const MODE = { QUICK: 0, TRAINING: 1, TOURNAMENT: 2, TUTORIAL: 3 };
export const QUALITY_NAMES = ['Faible', 'Moyen', 'Élevé'];
export const DIFF_NAMES = ['Facile', 'Normale', 'Difficile'];

function load(key, def) {
  try {
    const s = localStorage.getItem(key);
    return s ? Object.assign({}, def, JSON.parse(s)) : Object.assign({}, def);
  } catch {
    return Object.assign({}, def);
  }
}
function save(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* stockage indisponible : on continue sans sauvegarde */
  }
}

const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

export const settings = load('judo3d.settings', {
  quality: isMobile ? 1 : 2,
  batterySaver: false,
  slowMotion: true,
  showPerf: false,
  difficulty: 1,
  touchControls: isMobile || (typeof window !== 'undefined' && 'ontouchstart' in window),
  belt: 'rank',
  tokui: 'uchi_mata',
  sound: true,
  volume: 0.8,
  autoQuality: true,
});
const listeners = [];
export function onSettings(cb) {
  listeners.push(cb);
}
export function setSetting(k, v) {
  settings[k] = v;
  save('judo3d.settings', settings);
  for (const cb of listeners) cb(k, v);
}

export const profile = load('judo3d.profile', {
  xp: 0, wins: 0, losses: 0, ippons: 0, tournaments: 0, medals: 0,
  name: 'Judoka', coins: 0,
  owned: ['tatami_classic', 'amb_day'], tatami: 'tatami_classic', ambiance: 'amb_day',
});
export const saveProfile = () => save('judo3d.profile', profile);

/** Boutique : thèmes de tatami et ambiances lumineuses (achetés avec des « kin »). */
export const SHOP = [
  { id: 'tatami_classic', kind: 'tatami', name: 'Tatami classique', price: 0, contest: 0xfff2cc, safety: 0x6b9e85 },
  { id: 'tatami_comp', kind: 'tatami', name: 'Tatami compétition', price: 150, contest: 0x3d6fd1, safety: 0xf2cf4a },
  { id: 'tatami_night', kind: 'tatami', name: 'Tatami nuit', price: 250, contest: 0x4a4f5c, safety: 0x9e2b2b },
  { id: 'tatami_sakura', kind: 'tatami', name: 'Tatami sakura', price: 300, contest: 0xf7d9df, safety: 0x7c9e6b },
  { id: 'amb_day', kind: 'ambiance', name: 'Lumière du jour', price: 0, sun: 0xfff2db, sunI: 2.2, hemi: 0xc7bdb0, hemiI: 1.15, bg: 0x171410, exposure: 1.05 },
  { id: 'amb_evening', kind: 'ambiance', name: 'Soirée de gala', price: 200, sun: 0xffc98a, sunI: 1.8, hemi: 0x8a6f5c, hemiI: 0.85, bg: 0x0d0a08, exposure: 1.15 },
  { id: 'amb_dawn', kind: 'ambiance', name: 'Aube', price: 200, sun: 0xd8e4ff, sunI: 1.9, hemi: 0xa8b4c7, hemiI: 1.05, bg: 0x10141c, exposure: 1.1 },
];
export const shopItem = (id) => SHOP.find((x) => x.id === id);

export function buy(id) {
  const it = shopItem(id);
  if (!it || profile.owned.includes(id) || profile.coins < it.price) return false;
  profile.coins -= it.price;
  profile.owned.push(id);
  saveProfile();
  return true;
}

export function equip(id) {
  const it = shopItem(id);
  if (!it || !profile.owned.includes(id)) return false;
  profile[it.kind] = id;
  saveProfile();
  for (const cb of listeners) cb('theme', id);
  return true;
}

export const game = {
  mode: MODE.QUICK,
  autoplay: false,
  tournament: null,
  lastReward: {},
};

export function rank() {
  let r = 'white';
  for (const [b, xp] of RANKS) if (profile.xp >= xp) r = b;
  return r;
}

export function rankProgress() {
  for (let i = 0; i < RANKS.length - 1; i++) {
    if (profile.xp < RANKS[i + 1][1]) {
      const a = RANKS[i][1];
      const b = RANKS[i + 1][1];
      return [(profile.xp - a) / (b - a), b - profile.xp, RANKS[i + 1][0]];
    }
  }
  return [1, 0, ''];
}

export function playerBelt() {
  return BELTS[settings.belt === 'rank' ? rank() : settings.belt] ?? BELTS.white;
}

export function opponentLevel() {
  if (game.mode === MODE.TOURNAMENT && game.tournament) return game.tournament.levels[game.tournament.round];
  if (game.mode === MODE.TUTORIAL) return 0;
  return settings.difficulty;
}
export function opponentName() {
  if (game.mode === MODE.TOURNAMENT && game.tournament) return game.tournament.opponents[game.tournament.round];
  if (game.mode === MODE.TUTORIAL) return 'Partenaire';
  return 'CPU · ' + DIFF_NAMES[settings.difficulty];
}
export function opponentBelt() {
  const lv = opponentLevel();
  return lv < 0.5 ? 'green' : lv < 1.2 ? 'brown' : 'black';
}

export function newTournament() {
  const names = NAMES.slice().sort(() => Math.random() - 0.5);
  const base = [[0, 0.3, 0.6, 1.0], [0.8, 1.0, 1.3, 1.6], [1.5, 1.7, 1.85, 2.0]][settings.difficulty];
  game.tournament = { round: 0, opponents: names.slice(0, 4), levels: base, results: [] };
}

export function recordResult(won, ipponWin) {
  let xp = 0;
  if (game.mode === MODE.TUTORIAL) xp = won ? 50 : 0;
  else if (game.mode !== MODE.TRAINING) {
    const lv = opponentLevel();
    xp = Math.round((60 + 40 * lv) * (won ? 1 : 0.25));
    if (won && ipponWin) {
      xp += 30;
      profile.ippons++;
    }
    if (won) profile.wins++;
    else profile.losses++;
  }
  const before = rank();
  let medal = '';
  const t = game.tournament;
  if (game.mode === MODE.TOURNAMENT && t) {
    t.results.push(won);
    if (won && t.round === 3) {
      xp += 250;
      profile.tournaments++;
      profile.medals++;
      medal = 'or';
    } else if (!won) {
      medal = ['', '', 'bronze', 'argent'][t.round];
      if (medal) profile.medals++;
    }
  }
  profile.xp += xp;
  // monnaie de la boutique : la moitié de l'expérience gagnée
  const coins = Math.round(xp / 2);
  profile.coins += coins;
  save('judo3d.profile', profile);
  game.lastReward = { xp, coins, before, after: rank(), medal };
}

export function tournamentOver() {
  const t = game.tournament;
  if (!t) return true;
  const r = t.results;
  return r.length > 0 && (!r[r.length - 1] || t.round >= 3);
}

export function nextRound() {
  const t = game.tournament;
  if (!t || tournamentOver()) {
    game.tournament = null;
    return false;
  }
  t.round++;
  return true;
}
