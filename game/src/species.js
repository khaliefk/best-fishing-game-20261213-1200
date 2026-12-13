// species.js — the lake's fish, spots, baits and shop gear (pure data + rolls).

export const SPOTS = [
  { id: 'shallows', name: 'SUNNY SHALLOWS', depth: '2 m', blurb: 'Easy fish, quick bites',
    backdrop: 'shallows', risk: 0.7 },
  { id: 'falls', name: 'THREE FALLS', depth: '6 m', blurb: 'Trout & salmon country',
    backdrop: 'falls', risk: 1.0 },
  { id: 'deep', name: 'DEEP GOLD', depth: '14 m', blurb: 'Giants live down here',
    backdrop: 'deep', risk: 1.45 },
];

export const BAITS = [
  { id: 'worm', name: 'WORM', cost: 0, biteSpeed: 1.0, rareBoost: 0, blurb: 'Free. Honest.' },
  { id: 'shrimp', name: 'SHRIMP', cost: 4, biteSpeed: 1.5, rareBoost: 0.6, blurb: '$4/cast, fast bites' },
  { id: 'lure', name: 'GOLD LURE', cost: 12, biteSpeed: 1.25, rareBoost: 2.2, blurb: '$12/cast, kings notice' },
];

// body/belly/fin colours, pattern, size in px at 1x, weight kg range,
// price per kg, fight = stamina+tension pressure, bite = how it takes the bait.
export const SPECIES = [
  { id: 'perch', name: 'SUNNY PERCH', body: '#ff9f1c', belly: '#ffe8b3', fin: '#e36414',
    pattern: 'stripes', len: 120, kg: [0.3, 1.2], priceKg: 18, fight: 0.55, bite: 'nibble',
    spots: [10, 4, 1] },
  { id: 'bluegill', name: 'BLUEGILL BANDIT', body: '#2a9d8f', belly: '#caf0f8', fin: '#15616d',
    pattern: 'mask', len: 130, kg: [0.4, 1.6], priceKg: 22, fight: 0.7, bite: 'nibble',
    spots: [8, 6, 2] },
  { id: 'koi', name: 'CORAL KOI', body: '#ff6b9d', belly: '#fff0f3', fin: '#ff8fab',
    pattern: 'spots', len: 170, kg: [0.8, 3.2], priceKg: 34, fight: 0.85, bite: 'sip',
    spots: [5, 3, 1] },
  { id: 'trout', name: 'RAINBOW TROUT', body: '#4cc9f0', belly: '#f1fa8c', fin: '#7209b7',
    pattern: 'rainbow', len: 200, kg: [0.9, 4.0], priceKg: 38, fight: 1.0, bite: 'dash',
    spots: [2, 9, 3] },
  { id: 'pike', name: 'EMERALD PIKE', body: '#38b000', belly: '#d8f3dc', fin: '#1b4332',
    pattern: 'spots', len: 250, kg: [1.5, 6.5], priceKg: 42, fight: 1.25, bite: 'dash',
    spots: [1, 6, 5] },
  { id: 'salmon', name: 'CRIMSON SALMON', body: '#ef476f', belly: '#ffd6a5', fin: '#9d0208',
    pattern: 'stripes', len: 260, kg: [2.0, 8.0], priceKg: 55, fight: 1.45, bite: 'dash',
    spots: [0, 7, 5] },
  { id: 'catfish', name: 'VIOLET CATFISH', body: '#7b2cbf', belly: '#e0aaff', fin: '#3c096c',
    pattern: 'whiskers', len: 280, kg: [3.0, 11.0], priceKg: 48, fight: 1.6, bite: 'sip',
    spots: [1, 3, 8] },
  { id: 'sturgeon', name: 'SILVER STURGEON', body: '#adb5bd', belly: '#f8f9fa', fin: '#495057',
    pattern: 'plates', len: 340, kg: [6.0, 22.0], priceKg: 65, fight: 1.95, bite: 'sip',
    spots: [0, 1, 7] },
  { id: 'goliath', name: 'GOLDEN GOLIATH', body: '#ffb703', belly: '#fff3b0', fin: '#fb8500',
    pattern: 'crown', len: 430, kg: [18.0, 42.0], priceKg: 30, fight: 2.6, bite: 'sip',
    spots: [0, 1, 4] },
];

export const SHOP_ITEMS = [
  { id: 'rod', name: 'POWER ROD', icon: 'rod', prices: [120, 300, 650],
    effect: 'Reel 25% faster each level' },
  { id: 'line', name: 'STEEL LINE', icon: 'line', prices: [100, 260, 560],
    effect: 'Tension builds 22% slower' },
  { id: 'boat', name: 'FAST BOAT', icon: 'boat', prices: [150, 380, 800],
    effect: '+1 hour of daylight each level' },
  { id: 'net', name: 'LUCKY NET', icon: 'net', prices: [90, 240, 520],
    effect: 'Fish sell for +20% each level' },
];

// Time-of-day factor: dawn (06:00-09:00) and dusk (16:00-19:00) are the
// golden hours — rare/golden species bite far more readily then, while
// midday favours the common fish. Shown in-game as DAWN/DUSK BONUS.
export function timeBonus(clockMin) {
  const dawn = clockMin >= 6 * 60 && clockMin < 9 * 60;
  const dusk = clockMin >= 16 * 60 && clockMin < 19 * 60;
  if (dawn || dusk) {
    return { label: dawn ? 'DAWN BONUS' : 'DUSK BONUS', golden: true,
      rareMult: 2.6, commonMult: 0.65 };
  }
  return { label: 'MIDDAY', golden: false, rareMult: 0.7, commonMult: 1.35 };
}

// Weighted species roll for a spot; bait rareBoost and the dawn/dusk
// golden hours lift the heavy end, midday lifts the common end.
export function pickSpecies(spotIndex, bait, rng, clockMin = 12 * 60) {
  const tod = timeBonus(clockMin);
  const weights = SPECIES.map((s, i) => {
    let w = s.spots[spotIndex];
    if (w > 0 && i >= 5) w *= (1 + bait.rareBoost * (i - 4) * 0.55) * tod.rareMult;
    else if (w > 0 && i < 3) w *= tod.commonMult;
    if (s.id === 'goliath' && bait.id === 'lure') w *= 3.2;
    return w;
  });
  let total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

// Skewed weight roll: most fish mid-size, the odd whopper near the top.
export function rollWeightKg(species, rng) {
  const t = Math.pow(rng(), 1.6);
  const kg = species.kg[0] + (species.kg[1] - species.kg[0]) * t;
  return Math.round(kg * 10) / 10;
}

export function priceFor(species, kg, netLevel) {
  const base = kg * species.priceKg;
  const trophy = kg > species.kg[1] * 0.8 ? 1.5 : 1;
  return Math.max(3, Math.round(base * trophy * (1 + netLevel * 0.2)));
}
