// main.js — Golden Goliath game loop, input and the cast/bite/fight rules.

import { SPOTS, BAITS, SPECIES, pickSpecies, rollWeightKg, priceFor } from './species.js';
import {
  createGameState, advanceClock, dayEndMin, recordCatch, buyUpgrade,
  startNextDay, restartRun, say, mulberry32,
} from './state.js';
import { drawScene, W, H } from './render.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const state = createGameState();
const sound = new SoundBank();
let spaceHeld = false;
let mouseHeld = false;

const SURFACE = { shallows: 452, falls: 482, deep: 492 };
const surfaceY = () => SURFACE[SPOTS[state.spot].backdrop];

function splashParticles(x, y, count, colors, power = 1) {
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (state.rng() - 0.5) * 1.7;
    const speed = (120 + state.rng() * 260) * power;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 3 + state.rng() * 6,
      life: 0.7 + state.rng() * 0.6,
      color: colors[i % colors.length],
    });
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 620 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// ------------------------------------------------------------- flow actions

function startCastAim() {
  const bait = BAITS[state.bait];
  if (state.gold < bait.cost) {
    say(state, `Not enough gold for ${bait.name} — back to worms!`);
    state.bait = 0;
    return;
  }
  state.phase = 'aim';
  state.castPower = 0;
  state.castDir = 1;
}

function launchCast() {
  const bait = BAITS[state.bait];
  state.gold -= bait.cost;
  state.phase = 'cast';
  state.castT = 0;
  state.castFrom = { x: 520, y: surfaceY() - 150 };
  state.castTo = { x: 560 + state.castPower * 560, y: surfaceY() + 26 };
  state.bobber = { ...state.castFrom };
  sound.castWhoosh();
  advanceClock(state, 12);
}

function landBobber() {
  state.phase = 'wait';
  state.bobber = { ...state.castTo };
  const bait = BAITS[state.bait];
  const depthBonus = state.castPower > 0.75 ? 0.75 : 1; // long casts reach deep fish sooner
  state.biteIn = (2.2 + state.rng() * 4.5) / bait.biteSpeed * depthBonus;
  state.nibbleIn = 0.7 + state.rng() * 1.4;
  state.pendingFish = pickSpecies(state.spot, bait, state.rng, state.clockMin);
  splashParticles(state.bobber.x, state.bobber.y, 22, ['#ffffff', '#a8e6ff'], 0.8);
  sound.splash(false);
}

function beginBite() {
  state.phase = 'bite';
  const fish = state.pendingFish;
  // Dashers give a blink; sippers (and the King) hang on a little longer.
  state.biteWindow = fish.bite === 'dash' ? 0.62 : fish.bite === 'nibble' ? 0.85 : 1.1;
  state.bobber.y = surfaceY() + 40;
  splashParticles(state.bobber.x, surfaceY() + 24, 26, ['#ffffff', '#ffd60a'], 0.9);
  sound.biteAlarm();
  sound.plip();
}

function missBite(reason) {
  state.phase = 'choose';
  state.pendingFish = null;
  say(state, reason);
  advanceClock(state, 8);
  checkDayEnd();
}

function hookFish() {
  const species = state.pendingFish;
  const kg = rollWeightKg(species, state.rng);
  state.hooked = {
    species,
    kg,
    price: priceFor(species, kg, state.gear.net),
    stamina: 1,
    tension: 0.34,
    distance: 0.55 + state.castPower * 0.4,
    runT: 1.2 + state.rng() * 1.6,
    jumpT: 0,
    running: 0,
  };
  state.phase = 'fight';
  sound.hookSet();
  if (species.id === 'goliath') say(state, 'THE GOLDEN GOLIATH! HOLD ON!', 3.2);
}

function landFish() {
  const { species, kg, price } = state.hooked;
  const record = recordCatch(state, species, kg, price);
  state.hooked = null;
  state.phase = 'catch';
  splashParticles(420, 318, 70, ['#ffd60a', '#06d6a0', '#ef476f', '#4cc9f0'], 1.15);
  sound.catchFanfare(species.id === 'goliath');
  sound.coin();
  if (record && species.id !== 'goliath') say(state, 'A new personal best!', 2);
  advanceClock(state, 18);
}

function snapLine() {
  const name = state.hooked ? state.hooked.species.name : 'fish';
  state.hooked = null;
  state.phase = 'choose';
  say(state, `SNAP! The ${name} took your line!`, 3);
  sound.lineSnap();
  advanceClock(state, 14);
  checkDayEnd();
}

function checkDayEnd() {
  if (state.clockMin >= dayEndMin(state) && state.phase !== 'dayend') {
    state.phase = 'dayend';
    sound.dayEnd(state.dayGold >= state.target);
  }
}

function openShop() {
  state.prevPhase = state.phase === 'dayend' ? 'dayend' : 'choose';
  state.phase = 'shop';
}

function leaveShop() {
  state.phase = state.prevPhase === 'dayend' ? 'dayend' : 'choose';
}

// ------------------------------------------------------------- per-frame rules

function updateAim(dt) {
  state.castPower += state.castDir * dt * 1.15;
  if (state.castPower >= 1) { state.castPower = 1; state.castDir = -1; }
  if (state.castPower <= 0) { state.castPower = 0; state.castDir = 1; }
}

function updateCastFlight(dt) {
  state.castT += dt / 0.85;
  const t = Math.min(1, state.castT);
  state.bobber.x = state.castFrom.x + (state.castTo.x - state.castFrom.x) * t;
  state.bobber.y = state.castFrom.y + (state.castTo.y - state.castFrom.y) * t
    - Math.sin(t * Math.PI) * (120 + state.castPower * 130);
  if (t >= 1) landBobber();
}

function updateWait(dt) {
  state.bobber.y = surfaceY() + 26 + Math.sin(state.animT * 2.4) * 5;
  state.biteIn -= dt;
  state.nibbleIn -= dt;
  if (state.nibbleIn <= 0 && state.biteIn > 0.55) {
    // A lying nibble: small dip, small ripple. Hooking now scares the fish.
    state.nibbleIn = 0.9 + state.rng() * 1.6;
    state.bobber.y += 9;
    splashParticles(state.bobber.x, surfaceY() + 24, 6, ['#ffffff'], 0.45);
    sound.nibble();
  }
  if (state.biteIn <= 0) beginBite();
}

function updateFight(dt) {
  const h = state.hooked;
  if (!h) return;
  const reeling = spaceHeld || mouseHeld;
  const rodBonus = 1 + state.gear.rod * 0.25;
  const lineBonus = 1 - state.gear.line * 0.22;
  h.runT -= dt;
  if (h.runT <= 0) {
    h.running = 0.8 + state.rng() * 0.9;
    h.runT = 1.6 + state.rng() * 2.2;
    if (state.rng() < 0.45) {
      h.jumpT = 0.9;
      splashParticles(520 + h.distance * 500, surfaceY() + 20, 34, ['#ffffff', '#a8e6ff'], 1.1);
      sound.splash(true);
    }
  }
  if (h.jumpT > 0) h.jumpT -= dt;
  const runPressure = h.running > 0 ? h.species.fight * 0.34 : 0;
  if (h.running > 0) h.running -= dt;

  if (reeling) {
    h.tension += dt * (0.34 + runPressure) * lineBonus * SPOTS[state.spot].risk;
    h.distance -= dt * 0.16 * rodBonus * (h.tension > 0.8 ? 0.35 : 1);
    if (h.tension < 0.8) h.stamina -= dt * 0.14 * rodBonus;
    sound.reelClick();
  } else {
    h.tension -= dt * 0.55;
    h.distance += dt * (h.running > 0 ? 0.075 : 0.018) * h.species.fight;
    h.stamina += dt * 0.012; // a rested fish recovers a little
  }
  h.tension = Math.max(0.04, h.tension);
  h.stamina = Math.min(1, Math.max(0, h.stamina));
  h.distance = Math.min(1.05, h.distance);
  if (h.tension >= 1) { snapLine(); return; }
  if (h.distance <= 0.02 || h.stamina <= 0) landFish();
}

function update(dt) {
  if (state.frozen || state.paused || state.help) return;
  state.animT += dt;
  if (state.messageT > 0) state.messageT -= dt;
  updateParticles(dt);
  switch (state.phase) {
    case 'aim': updateAim(dt); break;
    case 'cast': updateCastFlight(dt); break;
    case 'wait': updateWait(dt); break;
    case 'bite':
      state.biteWindow -= dt;
      state.bobber.y = surfaceY() + 40 + Math.sin(state.animT * 18) * 4;
      if (state.biteWindow <= 0) missBite('Too slow — it spat the hook!');
      break;
    case 'fight': updateFight(dt); break;
    default: break;
  }
}

// ------------------------------------------------------------------- input

function pressAction() {
  sound.unlock();
  if (state.help) { state.help = false; return; }
  switch (state.phase) {
    case 'title': state.phase = 'choose'; break;
    case 'choose': startCastAim(); break;
    case 'aim': launchCast(); break;
    case 'wait': missBite('Too soon — that was only a nibble!'); break;
    case 'bite': hookFish(); break;
    case 'catch':
      state.phase = 'choose';
      checkDayEnd();
      break;
    case 'dayend': startNextDay(state); break;
    default: break;
  }
}

function handleButton(id) {
  sound.unlock();
  if (id === 'start') state.phase = 'choose';
  else if (id.startsWith('spot')) state.spot = Number(id.slice(4));
  else if (id.startsWith('bait')) state.bait = Number(id.slice(4));
  else if (id === 'shop') openShop();
  else if (id === 'back') leaveShop();
  else if (id === 'nextday') startNextDay(state);
  else if (id === 'continue') { state.phase = 'choose'; checkDayEnd(); }
  else if (id.startsWith('buy:')) {
    if (buyUpgrade(state, id.slice(4))) {
      sound.coin();
      say(state, 'Upgrade fitted! The dock approves.');
    } else {
      say(state, 'Not enough gold for that yet.');
    }
  }
}

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === ' ' || key === 'spacebar') {
    event.preventDefault();
    spaceHeld = true;
    if (state.phase !== 'fight') pressAction();
    else sound.unlock();
  } else if (key === '1' || key === '2' || key === '3') {
    const n = Number(key) - 1;
    if (state.phase === 'choose') {
      // First press picks the spot, pressing the same number again cycles bait.
      if (state.spot === n) state.bait = (state.bait + 1) % BAITS.length;
      state.spot = n;
    }
  } else if (key === 's') {
    if (state.phase === 'shop') leaveShop();
    else if (state.phase === 'choose' || state.phase === 'dayend') openShop();
  } else if (key === 'escape') {
    if (state.phase === 'shop') leaveShop();
    state.help = false;
  } else if (key === 'h') {
    state.help = !state.help;
  } else if (key === 'p') {
    state.paused = !state.paused;
  } else if (key === 'r') {
    restartRun(state);
    say(state, 'A fresh morning on the terraces.');
  } else if (key === 'enter') {
    pressAction();
  }
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ') spaceHeld = false;
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener('pointerdown', (event) => {
  const p = canvasPoint(event);
  mouseHeld = true;
  const hit = state.buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (hit) handleButton(hit.id);
  else if (state.phase !== 'fight') pressAction();
  else sound.unlock();
});
window.addEventListener('pointerup', () => { mouseHeld = false; });

// ------------------------------------------------- screenshot poses (?shot=)
// Deterministic, frozen scenes rendered by the game's own code for screenshots.
function setupShot(name) {
  state.rng = mulberry32(777);
  state.frozen = true;
  state.animT = 2.35;
  state.day = 3;
  state.target = 600;
  // Arithmetic is exact in every pose: the visible log rows sum to
  // dayGold (the DAY LOG header) and caughtToday = number of log rows.
  // Prices match species priceKg x kg (salmon 3.2x55, trout 3.8x38,
  // pike 2.5x42, koi 2.6x34). Base: 176+144+103+88 = 511, 4 fish.
  state.gold = 511;
  state.dayGold = 511;
  state.caughtToday = 4;
  state.log = [
    { name: 'CRIMSON SALMON', kg: 3.2, price: 176, color: '#ef476f' },
    { name: 'RAINBOW TROUT', kg: 3.8, price: 144, color: '#4cc9f0' },
    { name: 'EMERALD PIKE', kg: 2.5, price: 103, color: '#38b000' },
    { name: 'CORAL KOI', kg: 2.6, price: 88, color: '#ff6b9d' },
  ];
  if (name === 'cover') {
    state.phase = 'title';
    state.clockMin = 10 * 60;
    splashParticles(900, 505, 60, ['#ffffff', '#a8e6ff', '#ffd60a'], 1.5);
    for (const p of state.particles) { p.x += (state.rng() - 0.5) * 420; p.y -= 20 + state.rng() * 130; p.life = 1; }
  } else if (name === 'cast') {
    state.phase = 'bite';
    state.spot = 1;
    state.bait = 2;
    state.clockMin = 8 * 60 + 20; // dawn golden hour: DAWN BONUS on show
    state.castPower = 0.86;
    state.bobber = { x: 880, y: 522 };
    state.pendingFish = SPECIES[5];
  } else if (name === 'catch') {
    state.phase = 'catch';
    state.clockMin = 11 * 60 + 30;
    // Card fish IS the top log row: 945+176+144+103+88 = 1456, 5 fish.
    state.lastCatch = { species: SPECIES[8], kg: 31.5, price: 945, record: true };
    state.log.unshift({ name: 'GOLDEN GOLIATH', kg: 31.5, price: 945, color: '#ffb703' });
    state.dayGold = 1456;
    state.gold = 1456;
    state.caughtToday = 5;
    splashParticles(420, 300, 46, ['#ffd60a', '#06d6a0', '#ef476f'], 1.1);
    for (const p of state.particles) { p.x += (state.rng() - 0.5) * 560; p.y -= 20 + state.rng() * 200; p.life = 1; }
  } else if (name === 'shop') {
    state.phase = 'shop';
    state.clockMin = 19 * 60 + 5;
    // Same day, one more catch since the Goliath (catfish 5.0x48=240):
    // 240+945+176+144+103+88 = 1696, 6 fish. Wallet $640 is what is
    // left after buying the gear levels shown (rod/line/net).
    state.log.unshift(
      { name: 'VIOLET CATFISH', kg: 5.0, price: 240, color: '#7b2cbf' },
      { name: 'GOLDEN GOLIATH', kg: 31.5, price: 945, color: '#ffb703' },
    );
    state.dayGold = 1696;
    state.gold = 640;
    state.caughtToday = 6;
    state.gear = { rod: 1, line: 1, boat: 0, net: 2 };
  }
  updateParticles(0.001);
}

const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) setupShot(shotParam);

// Small debug/test hook: lets automated play drive and inspect the real loop.
window.__goliath = {
  state,
  press: pressAction,
  button: handleButton,
  setHeld(held) { spaceHeld = held; },
  species: SPECIES,
};

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
