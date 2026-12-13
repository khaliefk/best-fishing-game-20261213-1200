// state.js — game state, the day clock, catch log and shop bookkeeping.

import { SHOP_ITEMS } from './species.js';

export const DAY_START_MIN = 6 * 60;   // 06:00
export const DAY_END_MIN = 19 * 60;    // 19:00, +1h per Fast Boat level

// Small deterministic RNG so screenshot poses and tests are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGameState() {
  return {
    phase: 'title',          // title|choose|aim|cast|wait|bite|fight|catch|shop|dayend
    prevPhase: 'choose',
    day: 1,
    gold: 60,
    target: 600,
    dayGold: 0,
    caughtToday: 0,
    totalCaught: 0,
    clockMin: DAY_START_MIN,
    spot: 1,
    bait: 0,
    gear: { rod: 0, line: 0, boat: 0, net: 0 },
    log: [],                 // {name, kg, price, color}
    bestKg: {},              // species id -> heaviest kg
    castPower: 0,
    castDir: 1,
    castT: 0,
    bobber: { x: 820, y: 470 },
    biteIn: 0,               // seconds until the real bite
    nibbleIn: 0,             // seconds until a fake nibble
    biteWindow: 0,           // seconds left to hook
    pendingFish: null,       // species waiting under the bobber
    hooked: null,            // {species, kg, price, stamina, tension, distance, runT, jumpT}
    lastCatch: null,         // {species, kg, price, record}
    message: '',
    messageT: 0,
    animT: 0,
    frozen: false,           // screenshot poses hold still
    paused: false,
    help: false,
    buttons: [],             // click targets registered by the renderer
    particles: [],
    rng: mulberry32(20261214),
  };
}

export function dayEndMin(state) {
  return DAY_END_MIN + state.gear.boat * 60;
}

export function clockLabel(state) {
  const h = Math.floor(state.clockMin / 60);
  const m = Math.floor(state.clockMin % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// 0 at dawn, 1 at dusk — drives sky colour.
export function dayFraction(state) {
  const span = dayEndMin(state) - DAY_START_MIN;
  return Math.min(1, Math.max(0, (state.clockMin - DAY_START_MIN) / span));
}

export function advanceClock(state, minutes) {
  state.clockMin += minutes;
  return state.clockMin >= dayEndMin(state);
}

export function recordCatch(state, species, kg, price) {
  const record = kg > (state.bestKg[species.id] || 0);
  if (record) state.bestKg[species.id] = kg;
  state.gold += price;
  state.dayGold += price;
  state.caughtToday += 1;
  state.totalCaught += 1;
  state.log.unshift({ name: species.name, kg, price, color: species.body });
  state.lastCatch = { species, kg, price, record };
  return record;
}

export function shopPrice(state, item) {
  const level = state.gear[item.id];
  return level >= item.prices.length ? null : item.prices[level];
}

// Returns true when the purchase went through.
export function buyUpgrade(state, itemId) {
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) return false;
  const price = shopPrice(state, item);
  if (price === null || state.gold < price) return false;
  state.gold -= price;
  state.gear[item.id] += 1;
  return true;
}

export function startNextDay(state) {
  state.day += 1;
  state.target += 150;
  state.dayGold = 0;
  state.caughtToday = 0;
  state.log = [];
  state.clockMin = DAY_START_MIN;
  state.phase = 'choose';
}

export function restartRun(state) {
  const fresh = createGameState();
  fresh.phase = 'choose';
  Object.assign(state, fresh);
}

export function say(state, text, seconds = 2.4) {
  state.message = text;
  state.messageT = seconds;
}
