// The fish of Lantern Tide. Depth is where a species cruises (0 shallow, 1 mid, 2 deep);
// a long cast sinks the bait deep, a short one keeps it near the surface. Base price is
// coins for a 1 kg fish before the tide multiplier moves it.
export const SPECIES = [
  { id: 'sardine',  name: 'Sardine',      depth: 0, rarity: 34, base: 9,   kg: [0.2, 0.6], size: 34, body: '#9fd8e8', belly: '#e8f6fa', fin: '#4d8fa8', pattern: 'plain',  fight: 0.5 },
  { id: 'mackerel', name: 'Mackerel',     depth: 0, rarity: 24, base: 16,  kg: [0.4, 1.1], size: 46, body: '#3e9db8', belly: '#d7f0e8', fin: '#1d5f78', pattern: 'stripes', fight: 0.8 },
  { id: 'perch',    name: 'Lantern Perch', depth: 1, rarity: 16, base: 26, kg: [0.5, 1.4], size: 48, body: '#f2a541', belly: '#ffe3ae', fin: '#c96a1e', pattern: 'glow',   fight: 1.0 },
  { id: 'trout',    name: 'Coral Trout',  depth: 1, rarity: 12, base: 38,  kg: [0.8, 2.2], size: 58, body: '#ef6f8f', belly: '#ffd9e2', fin: '#b83a5e', pattern: 'spots',  fight: 1.2 },
  { id: 'moonfin',  name: 'Moonfin',      depth: 1, rarity: 8,  base: 55,  kg: [0.7, 1.8], size: 54, body: '#a78bfa', belly: '#ede9fe', fin: '#6d4fc2', pattern: 'crescent', fight: 1.3 },
  { id: 'koi',      name: 'Ember Koi',    depth: 2, rarity: 6,  base: 82,  kg: [1.2, 3.0], size: 66, body: '#f97316', belly: '#ffedd5', fin: '#c2410c', pattern: 'patches', fight: 1.6 },
  { id: 'marlin',   name: 'Golden Marlin', depth: 2, rarity: 3, base: 140, kg: [3.0, 7.0], size: 96, body: '#facc15', belly: '#fef9c3', fin: '#a16207', pattern: 'bill',   fight: 2.1 },
  { id: 'serpent',  name: 'Tide Serpent', depth: 2, rarity: 1.4, base: 260, kg: [4.0, 9.0], size: 118, body: '#2dd4bf', belly: '#ccfbf1', fin: '#0f766e', pattern: 'serpent', fight: 2.5 },
  // The thief: it never enters the creel. Hook it and it is gone with your bait.
  { id: 'eel',      name: 'Glass Eel',    depth: 1, rarity: 7,  base: 0,   kg: [0.3, 0.8], size: 62, body: 'rgba(190,242,255,0.55)', belly: 'rgba(255,255,255,0.35)', fin: 'rgba(125,211,252,0.6)', pattern: 'eel', fight: 0 },
];

export const TIDES = [
  { name: 'SLACK',   mult: 1.0,  arrow: '→', color: '#94a3b8', note: 'prices at base' },
  { name: 'RISING',  mult: 1.45, arrow: '↑', color: '#4ade80', note: 'prices climbing' },
  { name: 'HIGH',    mult: 1.95, arrow: '▲', color: '#facc15', note: 'peak prices, sell!' },
  { name: 'FALLING', mult: 1.25, arrow: '↓', color: '#fb923c', note: 'prices dropping' },
];
export const TIDE_SECONDS = 9; // each phase; a full tide cycle is 36 seconds

export const UPGRADES = [
  { id: 'rod',     name: 'Stronger Rod',   desc: 'line holds far more tension', costs: [60, 130, 240] },
  { id: 'bait',    name: 'Glow Bait',      desc: 'rare fish bite much sooner',  costs: [50, 110, 200] },
  { id: 'lantern', name: 'Brighter Lantern', desc: 'rare fish drift in, eels too', costs: [50, 110, 200] },
  { id: 'creel',   name: 'Bigger Creel',   desc: '+5 fish before you must sell', costs: [45, 100, 180] },
];
