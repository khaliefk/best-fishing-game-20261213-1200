// Lantern Tide: fish three evenings from a lantern boat. The twist is the tide clock:
// fish prices ride the tide phase (slack, rising, high, falling), so every catch asks
// the same question: sell now, or hold the creel and risk the light going?
import { SPECIES, TIDES, TIDE_SECONDS, UPGRADES } from './species.js';
import { sfx, setMuted, isMuted, unlockAudio } from './audio.js';

const W = 1280, H = 720, WATER_Y = 302;
const DAY_SECONDS = 105, DAYS = 3, TARGET = 600;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed') || 7) >>> 0;
function rng() { // mulberry32, so ?seed= and ?shot= frames are reproducible
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (a, b) => a + rng() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const G = {
  mode: 'title', // title ready charging casting waiting bite fight caught shop over
  t: 0, day: 1, dayT: DAY_SECONDS, coins: 40, earned: 0,
  creel: [], caughtToday: [], totalCaught: 0,
  upgrades: { rod: 0, bait: 0, lantern: 0, creel: 0 },
  power: 0, powerDir: 1, castT: 0, castFrom: null, castTo: null,
  bobber: null, bait: null, waitT: 0, nibbleT: 0, biteT: 0, suitor: null,
  fight: null, banner: null, message: '', messageT: 0,
  paused: false, shopFinal: false, won: false, grade: '',
  fish: [], particles: [], bubbles: [], stars: [], holding: false,
  tideT: TIDE_SECONDS * 1.2, flash: 0, shake: 0,
};

for (let i = 0; i < 110; i++) G.stars.push({ x: rng() * W, y: rng() * 240, r: rand(0.8, 2.2), tw: rng() * 6.28 });
for (let i = 0; i < 26; i++) G.bubbles.push({ x: rand(40, W - 40), y: rand(WATER_Y + 30, H - 30), r: rand(1.5, 4.5), s: rand(9, 26) });

const creelCap = () => 8 + G.upgrades.creel * 5;
const tidePhase = () => Math.floor(G.tideT / TIDE_SECONDS) % 4;
const tide = () => TIDES[tidePhase()];
const creelValue = () => G.creel.reduce((s, f) => s + Math.round(f.baseValue * tide().mult), 0);
const depthY = (d) => [rand(352, 438), rand(458, 548), rand(562, 652)][d];

function pickSpecies(depth) {
  const pool = SPECIES.filter((s) => Math.abs(s.depth - depth) <= (rng() < 0.22 ? 1 : 0));
  let total = 0;
  const weights = pool.map((s) => {
    let w = s.rarity;
    if (s.base >= 55) w *= 1 + G.upgrades.lantern * 0.85 + G.upgrades.bait * 0.45; // light draws the rare ones
    if (s.id === 'eel') w *= 1 + G.upgrades.lantern * 0.7; // ...and the thief
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll <= 0) return pool[i]; }
  return pool[0];
}

function spawnFish(x) {
  const depth = Math.floor(rng() * 3);
  const sp = pickSpecies(depth);
  const dir = rng() < 0.5 ? 1 : -1;
  return {
    sp, x: x ?? rand(60, W - 60), y: depthY(sp.depth), dir,
    speed: rand(22, 46) * (sp.size > 80 ? 0.7 : 1), phase: rng() * 6.28,
    state: 'swim', tx: 0, ty: 0,
  };
}
for (let i = 0; i < 15; i++) G.fish.push(spawnFish());

function say(msg, seconds = 2.6) {
  G.message = msg; G.messageT = seconds;
  statusEl.textContent = msg;
}

function splash(x, y, n = 16, color = '#bfe9ff') {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y, vx: rand(-95, 95), vy: rand(-190, -40), r: rand(1.6, 4.2),
      life: rand(0.35, 0.8), t: 0, color,
    });
  }
}

function resetRun() {
  G.day = 1; G.dayT = DAY_SECONDS; G.coins = 40; G.earned = 0;
  G.creel = []; G.caughtToday = []; G.totalCaught = 0;
  G.upgrades = { rod: 0, bait: 0, lantern: 0, creel: 0 };
  G.tideT = TIDE_SECONDS * 1.2; G.shopFinal = false; G.won = false;
  G.fight = null; G.bobber = null; G.bait = null; G.banner = null;
  G.mode = 'ready';
  say('Evening 1. Hold SPACE to charge a cast, release to throw.', 4);
}

function startCastCharge() {
  if (G.creel.length >= creelCap()) { say('Creel is full. Press B to sell before you cast again.', 3); sfx.denied(); return; }
  G.mode = 'charging'; G.power = 0; G.powerDir = 1;
}

function releaseCast() {
  const p = G.power;
  const tip = rodTip();
  G.castFrom = tip;
  G.castTo = { x: lerp(540, 1175, p), y: WATER_Y + 4 };
  G.castDepth = p < 0.34 ? 0 : p < 0.68 ? 1 : 2;
  G.castT = 0; G.mode = 'casting';
  sfx.cast();
}

function landCast() {
  G.bobber = { x: G.castTo.x, y: WATER_Y + 4, dip: 0 };
  const baitY = [392, 500, 606][G.castDepth];
  G.bait = { x: G.castTo.x, y: baitY };
  G.mode = 'waiting'; G.waitT = 0; G.suitor = null;
  G.biteAt = rand(2.2, 5.2) / (1 + G.upgrades.bait * 0.35);
  G.nibbled = false;
  splash(G.bobber.x, WATER_Y, 18);
  sfx.splash();
  say(['Shallow water. Sardines and mackerel live here.', 'Mid water. Perch, trout and moonfin cruise here.', 'Deep water. Koi, marlin... and worse.'][G.castDepth], 2.4);
}

function chooseSuitor() {
  // The fish that will bite: nearest in the bait's depth band, weighted to the lantern.
  const baitDepth = G.castDepth;
  let best = null, bestScore = -1;
  for (const f of G.fish) {
    if (f.state !== 'swim') continue;
    const score = rng() * (f.sp.depth === baitDepth ? 3 : 0.7) + (f.sp.base >= 55 ? G.upgrades.lantern * 0.5 : 0);
    if (score > bestScore) { bestScore = score; best = f; }
  }
  if (!best) return;
  // Re-roll its species for the depth actually fished, so deep casts can meet deep fish.
  if (best.sp.depth !== baitDepth && rng() < 0.8) best.sp = pickSpecies(baitDepth);
  best.state = 'approach';
  G.suitor = best;
}

function startBite() {
  G.mode = 'bite'; G.biteT = 0.95;
  if (G.bobber) G.bobber.dip = 14;
  splash(G.bobber.x, WATER_Y, 12);
  sfx.bite();
  say('BITE! Press SPACE now!', 1);
}

function hookFish() {
  const f = G.suitor;
  if (!f) return;
  if (f.sp.id === 'eel') {
    f.state = 'flee'; f.dir = 1; f.speed = 240;
    G.suitor = null; G.bobber = null; G.bait = null; G.mode = 'ready';
    splash(f.x, WATER_Y + 6, 14, '#a5f3fc');
    sfx.steal();
    say('A glass eel! It took your bait and vanished. The lantern draws thieves too.', 3.4);
    return;
  }
  const kg = rand(f.sp.kg[0], f.sp.kg[1]);
  G.fight = {
    fish: f, kg, dist: 100, tension: 34, slackT: 0,
    surgeT: rand(1.4, 2.6), surging: 0, x: f.x, y: f.y, leap: 0,
  };
  f.state = 'hooked';
  G.mode = 'fight';
  sfx.hook();
  say(`Hooked a ${f.sp.name}! Hold to reel, ease off when it surges.`, 3);
}

function endFight(result) {
  const fight = G.fight;
  const f = fight.fish;
  G.bobber = null; G.bait = null; G.suitor = null; G.fight = null;
  if (result === 'caught') {
    const baseValue = Math.max(3, Math.round(f.sp.base * fight.kg));
    const catchInfo = { sp: f.sp, kg: fight.kg, baseValue };
    G.creel.push(catchInfo); G.caughtToday.push(catchInfo); G.totalCaught++;
    G.banner = { ...catchInfo, t: 0 };
    G.mode = 'caught';
    splash(452, WATER_Y, 26, '#ffe9a8');
    sfx.caught();
    say(`${f.sp.name}, ${fight.kg.toFixed(1)} kg. Worth ${Math.round(baseValue * tide().mult)} coins at this tide.`, 3.4);
    replaceFish(f);
  } else {
    f.state = 'flee'; f.speed = 260; f.dir = f.x < W / 2 ? -1 : 1;
    G.mode = 'ready';
    if (result === 'snap') { sfx.snap(); G.shake = 0.35; say('The line snapped! Ease off during a surge.', 3); }
    else { sfx.escape(); say('Too much slack. It shook the hook and is gone.', 3); }
  }
}

function replaceFish(f) {
  const i = G.fish.indexOf(f);
  if (i >= 0) G.fish[i] = spawnFish(rng() < 0.5 ? -60 : W + 60);
}

function openShop(final = false) {
  G.shopFinal = final;
  G.mode = 'shop';
  G.bobber = null; G.bait = null;
  if (G.suitor) { G.suitor.state = 'swim'; G.suitor = null; }
}

function sellAll() {
  if (!G.creel.length) { say('Creel is empty. Nothing to sell.', 2); sfx.denied(); return 0; }
  const value = creelValue();
  G.coins += value; G.earned += value;
  const n = G.creel.length;
  G.creel = [];
  sfx.coin();
  say(`Sold ${n} fish for ${value} coins at ${tide().name} tide (x${tide().mult}).`, 3.2);
  return value;
}

function buyUpgrade(id) {
  const up = UPGRADES.find((u) => u.id === id);
  const level = G.upgrades[id];
  if (level >= up.costs.length) { say(`${up.name} is already top quality.`, 2); sfx.denied(); return false; }
  const cost = up.costs[level];
  if (G.coins < cost) { say(`Need ${cost} coins for ${up.name}. Sell fish first.`, 2.4); sfx.denied(); return false; }
  G.coins -= cost; G.upgrades[id]++;
  sfx.buy();
  say(`${up.name} upgraded to level ${G.upgrades[id]}.`, 2.4);
  return true;
}

function closeShop() {
  if (G.shopFinal) {
    if (G.day >= DAYS) { finishRun(); return; }
    G.day++; G.dayT = DAY_SECONDS; G.caughtToday = []; G.shopFinal = false;
    G.mode = 'ready';
    sfx.day();
    say(`Evening ${G.day} of ${DAYS}. ${TARGET - G.coins > 0 ? `${TARGET - G.coins} coins still to find.` : 'Target met. Fish for a better grade.'}`, 3.6);
  } else {
    G.mode = 'ready';
  }
}

function finishRun() {
  G.mode = 'over';
  G.won = G.coins >= TARGET;
  G.grade = G.coins >= 950 ? 'S' : G.coins >= 750 ? 'A' : G.won ? 'B' : G.coins >= 420 ? 'C' : 'D';
  if (G.won) sfx.win();
  say(G.won ? `Target met with ${G.coins} coins. Grade ${G.grade}.` : `${G.coins} coins. The lantern fee was ${TARGET}. Grade ${G.grade}.`, 6);
}

function rodTip() {
  const bend = G.mode === 'fight' && G.fight ? G.fight.tension / 100 * 46 : G.mode === 'charging' ? G.power * 18 : 6;
  return { x: 474 - bend * 0.55, y: 186 + bend };
}

function update(dt) {
  G.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  if (G.shake > 0) G.shake -= dt;
  // Ambient life always runs, even behind title and shop.
  for (const b of G.bubbles) { b.y -= b.s * dt; if (b.y < WATER_Y + 16) { b.y = H - rand(10, 60); b.x = rand(40, W - 40); } }
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; }
  G.particles = G.particles.filter((p) => p.t < p.life);
  for (const f of G.fish) {
    f.phase += dt * (f.state === 'hooked' ? 14 : 5);
    if (f.state === 'swim' || f.state === 'flee') {
      f.x += f.dir * f.speed * dt;
      f.y += Math.sin(G.t * 1.4 + f.phase) * 7 * dt;
      if (f.x < -90) { f.x = W + 80; f.sp = pickSpecies(f.sp.depth); f.y = depthY(f.sp.depth); f.state = 'swim'; f.speed = rand(22, 46); }
      if (f.x > W + 90) { f.x = -80; f.sp = pickSpecies(f.sp.depth); f.y = depthY(f.sp.depth); f.state = 'swim'; f.speed = rand(22, 46); }
    } else if (f.state === 'approach' && G.bait) {
      const dx = G.bait.x - f.x, dy = G.bait.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = clamp(d * 1.6, 46, 150);
      f.x += (dx / d) * sp * dt; f.y += (dy / d) * sp * dt;
      f.dir = dx >= 0 ? 1 : -1;
    }
  }
  if (G.paused || G.mode === 'title' || G.mode === 'over' || G.mode === 'shop') return;

  // The tide clock and the evening clock only run while you fish.
  G.tideT += dt;
  G.dayT -= dt;
  if (G.dayT <= 0) {
    G.dayT = 0;
    say(G.day >= DAYS ? 'Last light. Sell what you have.' : `Evening ${G.day} is over. Time to sell and upgrade.`, 3.4);
    sfx.day();
    openShop(true);
    return;
  }

  if (G.mode === 'charging') {
    G.power += G.powerDir * dt * 0.85;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.mode === 'casting') {
    G.castT += dt / 0.85;
    if (G.castT >= 1) landCast();
  } else if (G.mode === 'waiting') {
    G.waitT += dt;
    if (!G.suitor && G.waitT > 0.7) chooseSuitor();
    if (!G.nibbled && G.waitT > G.biteAt - 0.9) {
      G.nibbled = true; if (G.bobber) G.bobber.dip = 7; sfx.nibble();
      say('Something is nosing the bait...', 1.2);
    }
    if (G.waitT >= G.biteAt) startBite();
  } else if (G.mode === 'bite') {
    G.biteT -= dt;
    if (G.biteT <= 0) {
      if (G.suitor) { G.suitor.state = 'swim'; G.suitor = null; }
      G.bobber = null; G.bait = null; G.mode = 'ready';
      say('Too slow. It spat the bait and left.', 2.6);
      sfx.escape();
    }
  } else if (G.mode === 'fight' && G.fight) {
    const fight = G.fight, f = fight.fish;
    fight.surgeT -= dt;
    if (fight.surgeT <= 0 && fight.surging <= 0) {
      fight.surging = rand(0.9, 1.5) * (0.7 + f.sp.fight * 0.25);
      fight.surgeT = rand(1.6, 3.0);
      sfx.surge(); splash(fight.x, WATER_Y, 10);
    }
    if (fight.surging > 0) fight.surging -= dt;
    const surging = fight.surging > 0;
    const rodHold = 1 + G.upgrades.rod * 0.45;
    if (G.holding) {
      fight.dist -= dt * (15 / (0.65 + f.sp.fight * 0.42)) * (surging ? 0.25 : 1);
      fight.tension += dt * (surging ? 46 * f.sp.fight : 13) / rodHold;
      if (rng() < dt * 14) sfx.reel();
    } else {
      fight.tension -= dt * 34;
      fight.dist += dt * (surging ? 3.2 * f.sp.fight : 0.6);
    }
    if (surging && !G.holding) fight.tension += dt * 6;
    fight.tension = clamp(fight.tension, 0, 112);
    fight.dist = clamp(fight.dist, 0, 100);
    if (fight.tension < 9) { fight.slackT += dt; } else fight.slackT = Math.max(0, fight.slackT - dt * 2);
    // The fish works its way toward the boat as dist falls, thrashing at the surface.
    const near = 1 - fight.dist / 100;
    fight.x = lerp(f.x, 486, clamp(near * 1.15, 0, 1)) + Math.sin(G.t * (surging ? 13 : 6)) * (surging ? 26 : 10);
    fight.y = lerp(f.y, WATER_Y + 26, clamp(near * 1.3, 0, 1)) + Math.sin(G.t * 9) * 8;
    f.x = fight.x; f.y = fight.y; f.dir = -1;
    if (rng() < dt * (surging ? 9 : 3)) splash(fight.x, WATER_Y + 2, 5);
    if (fight.tension >= 100) endFight('snap');
    else if (fight.slackT > 2.6) endFight('escape');
    else if (fight.dist <= 0) endFight('caught');
  } else if (G.mode === 'caught' && G.banner) {
    G.banner.t += dt;
    if (G.banner.t > 2.4) { G.banner = null; G.mode = 'ready'; }
  }
  if (G.bobber && G.bobber.dip > 0) G.bobber.dip = Math.max(0, G.bobber.dip - dt * 16);
}

// ---------- input ----------
const keys = new Set();
function pressAction() {
  unlockAudio();
  if (G.paused) { G.paused = false; return; }
  if (G.mode === 'title') { resetRun(); return; }
  if (G.mode === 'over') { G.mode = 'title'; return; }
  if (G.mode === 'ready') startCastCharge();
  else if (G.mode === 'bite') hookFish();
  else if (G.mode === 'caught') { G.banner = null; G.mode = 'ready'; }
}
function releaseAction() {
  if (G.mode === 'charging') releaseCast();
}

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (k === ' ' || k === 'enter') { e.preventDefault(); G.holding = true; pressAction(); }
  else if (k === 'p' || k === 'escape') {
    if (G.mode === 'shop' && k === 'escape') closeShop();
    else if (G.mode !== 'title') G.paused = !G.paused;
  } else if (k === 'm') { setMuted(!isMuted()); say(isMuted() ? 'Sound off.' : 'Sound on.', 1.4); }
  else if (k === 'r' && (G.mode === 'over' || G.mode === 'ready' || G.mode === 'shop')) resetRun();
  else if (k === 'b') {
    if (G.mode === 'shop') closeShop();
    else if (G.mode === 'ready' || G.mode === 'caught') { G.banner = null; openShop(false); }
  } else if (G.mode === 'shop') {
    if (k === 's') sellAll();
    else if (['1', '2', '3', '4'].includes(k)) buyUpgrade(UPGRADES[Number(k) - 1].id);
    else if (k === 'enter') closeShop();
  } else if (k === 'x' && (G.mode === 'waiting' || G.mode === 'bite')) {
    if (G.suitor) { G.suitor.state = 'swim'; G.suitor = null; }
    G.bobber = null; G.bait = null; G.mode = 'ready'; say('Reeled the bait back in.', 1.6);
  }
});
addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === ' ' || k === 'enter') { G.holding = false; releaseAction(); }
});

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
let shopButtons = [];
canvas.addEventListener('pointerdown', (e) => {
  const p = canvasPos(e);
  unlockAudio();
  if (G.mode === 'shop') {
    for (const b of shopButtons) {
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.fn(); return; }
    }
    return;
  }
  G.holding = true;
  pressAction();
});
addEventListener('pointerup', () => { G.holding = false; releaseAction(); });

// ---------- drawing ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function outlined(str, x, y, size, color, align = 'center') {
  ctx.font = `900 ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(4, size / 9); ctx.strokeStyle = 'rgba(6,18,34,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}

function drawFish(f, x = f.x, y = f.y, scale = 1, angle = 0) {
  const sp = f.sp, s = sp.size * scale, h = s * 0.44;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(f.dir, 1);
  const wag = Math.sin(f.phase) * 0.32;
  if (sp.pattern === 'glow' || sp.pattern === 'patches' || sp.pattern === 'bill' || sp.pattern === 'serpent') {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.95);
    glow.addColorStop(0, sp.body + '55'); glow.addColorStop(1, sp.body + '00');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.95, 0, 6.29); ctx.fill();
  }
  // tail
  ctx.save();
  ctx.translate(-s * 0.42, 0); ctx.rotate(wag);
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(-s * 0.34, -h * 0.62); ctx.lineTo(-s * 0.26, 0); ctx.lineTo(-s * 0.34, h * 0.62);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // body
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, sp.body); grad.addColorStop(0.62, sp.body); grad.addColorStop(1, sp.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.46, 0);
  ctx.quadraticCurveTo(-s * 0.1, -h * 0.62, s * 0.28, -h * 0.34);
  ctx.quadraticCurveTo(s * 0.52, -h * 0.12, s * 0.52, 0);
  ctx.quadraticCurveTo(s * 0.52, h * 0.14, s * 0.26, h * 0.36);
  ctx.quadraticCurveTo(-s * 0.12, h * 0.6, -s * 0.46, 0);
  ctx.fill();
  // dorsal fin
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-s * 0.14, -h * 0.42); ctx.quadraticCurveTo(s * 0.02, -h * 0.86, s * 0.2, -h * 0.36);
  ctx.quadraticCurveTo(0, -h * 0.3, -s * 0.14, -h * 0.42);
  ctx.fill();
  // patterns, clipped to the body
  ctx.save();
  ctx.clip();
  if (sp.pattern === 'stripes') {
    ctx.fillStyle = 'rgba(10,50,70,0.5)';
    for (let i = 0; i < 5; i++) { ctx.save(); ctx.translate(-s * 0.3 + i * s * 0.16, 0); ctx.rotate(0.35); ctx.fillRect(-3, -h, 7, h * 2); ctx.restore(); }
  } else if (sp.pattern === 'spots') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(-s * 0.34 + (i % 5) * s * 0.17, -h * 0.22 + Math.floor(i / 5) * h * 0.4, 3.4, 0, 6.29); ctx.fill(); }
  } else if (sp.pattern === 'patches') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-s * 0.16, -h * 0.1, s * 0.17, h * 0.3, 0.4, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(s * 0.2, h * 0.16, s * 0.13, h * 0.24, -0.3, 0, 6.29); ctx.fill();
  } else if (sp.pattern === 'crescent') {
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(s * 0.05, 0, h * 0.3, 0.7, 5.6); ctx.stroke();
  } else if (sp.pattern === 'glow') {
    ctx.fillStyle = '#fff7cc';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-s * 0.26 + i * s * 0.18, h * 0.18, 4.4, 0, 6.29); ctx.fill(); }
  } else if (sp.pattern === 'serpent') {
    ctx.strokeStyle = 'rgba(204,251,241,0.8)'; ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-s * 0.3 + i * s * 0.2, 0, h * 0.34, -1.2, 1.2); ctx.stroke(); }
  }
  ctx.restore();
  if (sp.pattern === 'bill') { // marlin spear
    ctx.strokeStyle = sp.fin; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s * 0.5, -2); ctx.lineTo(s * 0.86, -5); ctx.stroke();
  }
  if (sp.pattern === 'eel') {
    ctx.strokeStyle = 'rgba(224,242,254,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-s * 0.44, 0); ctx.quadraticCurveTo(0, Math.sin(f.phase) * 10, s * 0.48, 0); ctx.stroke();
  }
  // pectoral fin + eye + gill
  ctx.fillStyle = sp.fin;
  ctx.save(); ctx.translate(s * 0.1, h * 0.16); ctx.rotate(0.7 + wag * 0.5);
  ctx.beginPath(); ctx.ellipse(0, h * 0.2, s * 0.07, h * 0.3, 0, 0, 6.29); ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(s * 0.3, 0, h * 0.34, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * 0.38, -h * 0.12, Math.max(3.4, s * 0.055), 0, 6.29); ctx.fill();
  ctx.fillStyle = '#10202e'; ctx.beginPath(); ctx.arc(s * 0.4, -h * 0.12, Math.max(1.9, s * 0.03), 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawScene() {
  const dayProgress = 1 - G.dayT / DAY_SECONDS;
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, '#172554'); sky.addColorStop(0.45, '#5b3a7a');
  sky.addColorStop(0.78, '#c2516b'); sky.addColorStop(1, '#f59e5b');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, WATER_Y);
  for (const st of G.stars) {
    ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(G.t * 0.8 + st.tw)) * (0.4 + dayProgress * 0.6);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // setting sun, sinking as the evening runs out
  const sunX = 980, sunY = lerp(120, WATER_Y - 6, dayProgress);
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  sunGlow.addColorStop(0, 'rgba(255,214,140,0.95)'); sunGlow.addColorStop(0.25, 'rgba(255,160,90,0.45)'); sunGlow.addColorStop(1, 'rgba(255,140,80,0)');
  ctx.fillStyle = sunGlow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#ffd98c'; ctx.beginPath(); ctx.arc(sunX, sunY, 42, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(sunX, sunY, 33, 0, 6.29); ctx.fill();
  // moon, opposite corner
  ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(1136, 84, 27, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3b2f63'; ctx.beginPath(); ctx.arc(1150, 74, 23, 0, 6.29); ctx.fill();
  // mountains
  ctx.fillStyle = '#2c2757';
  ctx.beginPath(); ctx.moveTo(0, WATER_Y);
  const peaks = [[0, 252], [150, 176], [300, 244], [470, 158], [640, 238], [810, 186], [980, 250], [1130, 196], [1280, 246]];
  for (const [x, y] of peaks) ctx.lineTo(x, y);
  ctx.lineTo(W, WATER_Y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,140,0.20)';
  ctx.beginPath(); ctx.moveTo(470, 158); ctx.lineTo(530, 208); ctx.lineTo(470, 226); ctx.lineTo(414, 204); ctx.closePath(); ctx.fill();
  // water
  const water = ctx.createLinearGradient(0, WATER_Y, 0, H);
  water.addColorStop(0, '#1b7f8e'); water.addColorStop(0.35, '#12637e'); water.addColorStop(1, '#082f4d');
  ctx.fillStyle = water; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // sun glitter path + lantern reflection
  for (let i = 0; i < 46; i++) {
    const y = WATER_Y + 8 + i * 8.6;
    const wob = Math.sin(G.t * 2.2 + i * 1.7) * (6 + i * 0.7);
    const jitter = Math.sin(i * 12.9898) * 43758.5453;
    const frac = jitter - Math.floor(jitter);
    ctx.globalAlpha = (0.30 - i * 0.004) * (0.4 + frac * 0.6);
    ctx.fillStyle = '#ffb36b';
    const sunW = (18 + i * 1.6) * (0.45 + frac * 0.8);
    rr(980 + wob + (frac - 0.5) * 60 - sunW / 2, y, sunW, 3.4, 2); ctx.fill();
    ctx.globalAlpha = (0.26 - i * 0.003) * (0.4 + frac * 0.6);
    ctx.fillStyle = '#ffd98c';
    const lanW = 26 * (0.5 + frac);
    rr(404 + Math.sin(G.t * 2.8 + i * 2.1) * 10 + (frac - 0.5) * 26 - lanW / 2, y, lanW, 3.2, 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // depth zone guides, faint
  ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 2; ctx.setLineDash([8, 10]);
  for (const y of [448, 556]) { ctx.beginPath(); ctx.moveTo(500, y); ctx.lineTo(W - 26, y); ctx.stroke(); }
  ctx.setLineDash([]);
  text('SHALLOW', W - 34, 408, 15, 'rgba(255,255,255,0.45)', 'right');
  text('MID', W - 34, 504, 15, 'rgba(255,255,255,0.45)', 'right');
  text('DEEP', W - 34, 612, 15, 'rgba(255,255,255,0.45)', 'right');
  // seaweed and rocks
  ctx.strokeStyle = '#0e5c4a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const x = 560 + i * 62 + Math.sin(i * 7) * 16;
    ctx.beginPath(); ctx.moveTo(x, H);
    ctx.quadraticCurveTo(x + Math.sin(G.t + i) * 12, H - 44, x + Math.sin(G.t * 0.8 + i * 2) * 20, H - 78 - (i % 3) * 18);
    ctx.stroke();
  }
  ctx.fillStyle = '#0b3d5c';
  for (const [x, w] of [[600, 120], [880, 160], [1140, 130]]) {
    ctx.beginPath(); ctx.ellipse(x, H + 6, w / 2, 34, 0, Math.PI, 6.29); ctx.fill();
  }
  for (const b of G.bubbles) {
    ctx.strokeStyle = 'rgba(200,240,255,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.29); ctx.stroke();
  }
  // fish under the surface
  for (const f of G.fish) {
    if (G.fight && f === G.fight.fish) continue;
    drawFish(f);
  }
  // surface waves
  ctx.strokeStyle = 'rgba(220,250,255,0.75)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 16) {
    const y = WATER_Y + Math.sin(x * 0.028 + G.t * 2.4) * 3.4;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(180,235,255,0.28)'; ctx.lineWidth = 2;
  for (let row = 0; row < 3; row++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 22) {
      const y = WATER_Y + 22 + row * 30 + Math.sin(x * 0.02 + G.t * 1.7 + row * 2) * 3;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  drawBoat();
  drawLineAndBobber();
  for (const p of G.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBoat() {
  const bob = Math.sin(G.t * 1.6) * 3.5;
  ctx.save();
  ctx.translate(0, bob);
  // lantern light cone into the water
  const lantern = { x: 404, y: 214 };
  const cone = ctx.createRadialGradient(lantern.x, lantern.y, 6, lantern.x, lantern.y, 300 + G.upgrades.lantern * 60);
  cone.addColorStop(0, 'rgba(255,205,110,0.55)'); cone.addColorStop(0.5, 'rgba(255,180,90,0.16)'); cone.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = cone;
  ctx.beginPath(); ctx.arc(lantern.x, lantern.y, 300 + G.upgrades.lantern * 60, 0, 6.29); ctx.fill();
  // hull
  const hull = ctx.createLinearGradient(0, 268, 0, 348);
  hull.addColorStop(0, '#8a4b2a'); hull.addColorStop(1, '#4c2817');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(128, 282); ctx.lineTo(472, 282); ctx.lineTo(424, 344);
  ctx.quadraticCurveTo(300, 362, 182, 344); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c47b45'; ctx.fillRect(120, 272, 360, 15);
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 3;
  for (const y of [304, 324]) { ctx.beginPath(); ctx.moveTo(150, y); ctx.lineTo(450, y - 4); ctx.stroke(); }
  text('LANTERN', 300, 316, 21, '#ffd98c', 'center');
  // creel basket on deck, fills as you catch
  ctx.fillStyle = '#a16207'; rr(168, 238, 58, 38, 6); ctx.fill();
  ctx.strokeStyle = '#713f12'; ctx.lineWidth = 3;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(168 + i * 14, 238); ctx.lineTo(168 + i * 14, 276); ctx.stroke(); }
  const inCreel = Math.min(G.creel.length, 5);
  for (let i = 0; i < inCreel; i++) {
    const sp = G.creel[i].sp;
    drawFish({ sp, dir: i % 2 ? -1 : 1, phase: G.t * 3 + i }, 184 + (i % 3) * 15, 236 - Math.floor(i / 3) * 9, 0.42, i % 2 ? 0.5 : -0.5);
  }
  // fisherman silhouette
  ctx.fillStyle = '#1c2438';
  ctx.beginPath(); ctx.ellipse(302, 252, 26, 34, 0.12, 0, 6.29); ctx.fill(); // torso
  ctx.beginPath(); ctx.arc(310, 208, 16, 0, 6.29); ctx.fill(); // head
  ctx.fillStyle = '#e8b64c'; // straw hat
  ctx.beginPath(); ctx.ellipse(310, 197, 30, 8, -0.08, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(310, 192, 16, 9, 0, Math.PI, 6.29); ctx.fill();
  ctx.strokeStyle = '#1c2438'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(316, 238); ctx.lineTo(356, 254); ctx.stroke(); // arm to rod
  ctx.beginPath(); ctx.moveTo(292, 282); ctx.lineTo(330, 286); ctx.stroke(); // leg
  ctx.fillStyle = '#31456e'; rr(282, 224, 42, 30, 10); ctx.fill(); // jacket back
  // lantern pole + lantern
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(404, 282); ctx.lineTo(404, 196); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(404, 196); ctx.lineTo(428, 206); ctx.stroke();
  const flicker = 1 + Math.sin(G.t * 11) * 0.06 + Math.sin(G.t * 23) * 0.04;
  ctx.save(); ctx.translate(428, 226); ctx.scale(flicker, flicker);
  ctx.fillStyle = '#ffd98c'; rr(-13, -17, 26, 34, 9); ctx.fill();
  ctx.fillStyle = '#fff3cf'; rr(-7, -11, 14, 22, 6); ctx.fill();
  ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 3; rr(-13, -17, 26, 34, 9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-13, -6); ctx.lineTo(13, -6); ctx.moveTo(-13, 6); ctx.lineTo(13, 6); ctx.stroke();
  ctx.restore();
  // rod
  const tip = rodTip();
  ctx.strokeStyle = '#5b3a22'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(338, 262);
  ctx.quadraticCurveTo(lerp(338, tip.x, 0.55), lerp(262, tip.y, 0.55) - 16, tip.x, tip.y);
  ctx.stroke();
  ctx.fillStyle = '#d6d3d1'; ctx.beginPath(); ctx.arc(352, 256, 8, 0, 6.29); ctx.fill(); // reel
  ctx.restore();
}

function drawSplashCrown(x, y, scale = 1) {
  ctx.fillStyle = 'rgba(224,248,255,0.9)';
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI * (0.12 + (i / 13) * 0.76);
    const r = (34 + Math.sin(G.t * 9 + i * 2.4) * 10 + (i % 3) * 13) * scale;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.72, 2.6 + (i % 3), 0, 6.29);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(224,248,255,0.65)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x, y + 3, 58 * scale, 13 * scale, 0, 0, 6.29); ctx.stroke();
}

function drawLineAndBobber() {
  const tip = rodTip();
  ctx.lineCap = 'round';
  const lineTo = (x, y, sag = 26) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + x) / 2, Math.max(tip.y, y) + sag, x, y);
    ctx.stroke();
  };
  if (G.mode === 'casting') {
    const t = clamp(G.castT, 0, 1);
    const x = lerp(G.castFrom.x, G.castTo.x, t);
    const y = lerp(G.castFrom.y, G.castTo.y, t) - Math.sin(t * Math.PI) * 150;
    lineTo(x, y, 10);
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y - 3, 5, 0, 6.29); ctx.fill();
  } else if (G.bobber && (G.mode === 'waiting' || G.mode === 'bite')) {
    const bobY = WATER_Y + 3 + Math.sin(G.t * 3) * 3 + G.bobber.dip;
    lineTo(G.bobber.x, bobY, 34);
    // leader down to the bait
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(G.bobber.x, bobY); ctx.lineTo(G.bait.x, G.bait.y); ctx.stroke();
    // ripples
    ctx.strokeStyle = 'rgba(220,250,255,0.6)'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      const r = 16 + ((G.t * 26 + i * 17) % 44);
      ctx.globalAlpha = 0.65 - r / 80;
      ctx.beginPath(); ctx.ellipse(G.bobber.x, WATER_Y + 6, r, r * 0.3, 0, 0, 6.29); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(G.bobber.x, bobY, 10, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(G.bobber.x, bobY - 4, 6.5, 0, 6.29); ctx.fill();
    // glowing bait + hook
    const bg = ctx.createRadialGradient(G.bait.x, G.bait.y, 1, G.bait.x, G.bait.y, 34 + G.upgrades.bait * 10);
    bg.addColorStop(0, 'rgba(190,242,100,0.85)'); bg.addColorStop(1, 'rgba(190,242,100,0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(G.bait.x, G.bait.y, 34 + G.upgrades.bait * 10, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#d9f99d'; ctx.beginPath(); ctx.arc(G.bait.x, G.bait.y, 6, 0, 6.29); ctx.fill();
    if (G.mode === 'bite') {
      const pop = 1 + Math.sin(G.t * 18) * 0.14;
      ctx.save(); ctx.translate(G.bobber.x, bobY - 62); ctx.scale(pop, pop);
      outlined('!', 0, 0, 64, '#fde047');
      ctx.restore();
      outlined('SPACE!', G.bobber.x, bobY - 108, 30, '#fff');
    } else if (G.nibbled && G.suitor) {
      outlined('...', G.bobber.x, bobY - 48, 34, '#e0f2fe');
    }
  } else if (G.mode === 'fight' && G.fight) {
    const f = G.fight;
    lineTo(f.x - f.fish.sp.size * 0.4, f.y - 6, 6);
    const leapAngle = Math.sin(G.t * 7) * 0.5 - 0.25;
    drawFish(f.fish, f.x, f.y, 1.12, leapAngle);
    drawSplashCrown(f.x, WATER_Y + 4, f.surging > 0 ? 1.25 : 0.8);
  } else if (G.shotLeap) {
    lineTo(G.shotLeap.x - 40, G.shotLeap.y - 8, 8);
    drawFish(G.shotLeap.fish, G.shotLeap.x, G.shotLeap.y, 1.3, -0.55);
    drawSplashCrown(G.shotLeap.x, WATER_Y + 4, 1.2);
  }
}

function pill(x, y, w, h) {
  ctx.fillStyle = 'rgba(7,22,40,0.78)'; rr(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; rr(x, y, w, h, 14); ctx.stroke();
}

function drawHUD() {
  pill(14, 12, 1252, 62);
  // coins
  ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(52, 43, 17, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#a16207'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(52, 43, 12, 0, 6.29); ctx.stroke();
  text('c', 52, 44, 19, '#854d0e', 'center');
  text(`${G.coins}`, 80, 36, 30, '#fff');
  text(`target ${TARGET}`, 80, 60, 15, '#a5c4de');
  // target progress
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(170, 32, 120, 13, 7); ctx.fill();
  ctx.fillStyle = G.coins >= TARGET ? '#4ade80' : '#facc15';
  rr(170, 32, 120 * clamp(G.coins / TARGET, 0, 1), 13, 7); ctx.fill();
  text(G.coins >= TARGET ? 'TARGET MET' : `${TARGET - G.coins} to go`, 170, 60, 15, '#a5c4de');
  // creel count + live value at this tide
  text('CREEL', 326, 30, 15, '#a5c4de');
  text(`${G.creel.length}/${creelCap()} fish`, 326, 55, 25, '#fff');
  text(`worth ${creelValue()}c now`, 462, 43, 23, '#fde68a');
  // evening + sun timer
  text(`EVENING ${G.day}/${DAYS}`, 668, 30, 16, '#a5c4de');
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(668, 44, 150, 14, 7); ctx.fill();
  const frac = clamp(G.dayT / DAY_SECONDS, 0, 1);
  ctx.fillStyle = frac < 0.18 ? '#f87171' : '#fb923c';
  rr(668, 44, 150 * frac, 14, 7); ctx.fill();
  text(`${Math.ceil(G.dayT)}s of light`, 828, 52, 17, '#ffd9b0');
  // tide phase: the price clock
  const td = tide();
  ctx.fillStyle = td.color; rr(976, 20, 276, 46, 12); ctx.fill();
  const phaseFrac = (G.tideT % TIDE_SECONDS) / TIDE_SECONDS;
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; rr(976, 56, 276 * phaseFrac, 10, 5); ctx.fill();
  text(`TIDE ${td.name} ${td.arrow}  x${td.mult.toFixed(2)}`, 1114, 40, 26, '#14202e', 'center');
  // bottom hint bar
  pill(14, H - 52, 1252, 40);
  const hints = {
    title: 'ENTER or click to start',
    ready: 'Hold SPACE / mouse to charge a cast, release to throw   ·   B shop & sell   ·   P pause   ·   M mute',
    charging: 'Release to cast. Short = shallow fish, long = deep fish.',
    casting: '...',
    waiting: 'Wait for the bite. X reels the bait back in.',
    bite: 'SPACE NOW to hook it!',
    fight: 'Hold to reel. Ease off while it surges or the line snaps. Too slack and it escapes.',
    caught: 'SPACE to keep fishing   ·   B to sell',
    shop: 'S sell all   ·   1-4 buy upgrade   ·   B / ENTER back to the water',
    over: 'R to fish again',
  };
  text(hints[G.mode] || '', W / 2, H - 31, 20, '#e8f4ff', 'center', 700);
  if (G.messageT > 0 && G.message && G.mode !== 'fight' && G.mode !== 'charging') {
    ctx.font = '800 24px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(G.message).width + 44;
    pill((W - w) / 2, 86, w, 44);
    text(G.message, W / 2, 109, 24, '#fff7d6', 'center');
  }
}

function drawMeters() {
  if (G.mode === 'charging') {
    const x = 470, y = 118, w = 560, h = 34;
    pill(x - 14, y - 38, w + 28, h + 58);
    text('CAST POWER', x, y - 16, 19, '#a5c4de');
    text(G.power < 0.34 ? 'SHALLOW' : G.power < 0.68 ? 'MID WATER' : 'DEEP', x + w, y - 16, 19, '#fde68a', 'right');
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(x, y, w, h, 10); ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#38bdf8'); grad.addColorStop(0.55, '#4ade80'); grad.addColorStop(1, '#facc15');
    ctx.fillStyle = grad; rr(x, y, w * G.power, h, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
    for (const f of [0.34, 0.68]) { ctx.beginPath(); ctx.moveTo(x + w * f, y); ctx.lineTo(x + w * f, y + h); ctx.stroke(); }
  }
  if (G.mode === 'fight' && G.fight) {
    const f = G.fight;
    const x = 430, y = 104, w = 620;
    pill(x - 16, y - 40, w + 32, 118);
    text(`FIGHTING: ${f.fish.sp.name.toUpperCase()}  ${f.kg.toFixed(1)} kg`, x, y - 18, 21, '#fff');
    if (f.surging > 0) outlined('SURGE! EASE OFF!', x + w, y - 18, 24, '#f87171', 'right');
    // tension bar with the danger zone marked
    text('TENSION', x, y + 14, 16, '#a5c4de');
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(x + 104, y + 4, w - 104, 22, 8); ctx.fill();
    ctx.fillStyle = 'rgba(248,113,113,0.45)'; rr(x + 104 + (w - 104) * 0.82, y + 4, (w - 104) * 0.18, 22, 8); ctx.fill();
    ctx.fillStyle = f.tension > 82 ? '#ef4444' : f.tension > 58 ? '#fb923c' : '#4ade80';
    rr(x + 104, y + 4, (w - 104) * clamp(f.tension / 100, 0, 1), 22, 8); ctx.fill();
    text('SNAP', x + w - 4, y + 15, 14, '#fecaca', 'right');
    // distance bar
    text('TO BOAT', x, y + 48, 16, '#a5c4de');
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(x + 104, y + 38, w - 104, 22, 8); ctx.fill();
    ctx.fillStyle = '#38bdf8'; rr(x + 104, y + 38, (w - 104) * (1 - f.dist / 100), 22, 8); ctx.fill();
    if (f.slackT > 0.7) text('TOO SLACK!', x + w - 4, y + 49, 16, '#fde047', 'right');
  }
}

function drawTitle() {
  ctx.fillStyle = 'rgba(5,14,28,0.34)'; ctx.fillRect(0, 0, W, H);
  outlined('LANTERN TIDE', W / 2, 148, 96, '#ffd98c');
  outlined('Fish the price of the tide', W / 2, 212, 34, '#e0f2fe');
  pill(330, 448, 620, 150);
  const lines = [
    'Three evenings. Earn 600 coins before the last light.',
    'Fish prices ride the tide: sell at HIGH tide for nearly double.',
    'Hold SPACE to cast deep, hook on the !, fight the tension.',
    'A brighter lantern draws rare fish. And glass eels.',
  ];
  lines.forEach((line, i) => text(line, W / 2, 478 + i * 31, 21, '#e8f4ff', 'center', 700));
  const pulse = 1 + Math.sin(G.t * 4) * 0.04;
  ctx.save(); ctx.translate(W / 2, 646); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#f59e0b'; rr(-150, -27, 300, 54, 16); ctx.fill();
  text('START FISHING', 0, 1, 27, '#2a1503', 'center');
  ctx.restore();
}

function drawCaught() {
  const b = G.banner;
  if (!b) return;
  const pop = clamp(b.t * 5, 0, 1);
  ctx.save();
  ctx.translate(W / 2, 238); ctx.scale(0.8 + pop * 0.2, 0.8 + pop * 0.2);
  pill(-300, -86, 600, 172);
  drawFish({ sp: b.sp, dir: 1, phase: G.t * 8 }, -178, 6, 1.5);
  text('CAUGHT!', -70, -48, 30, '#4ade80');
  text(b.sp.name, -70, -8, 38, '#fff');
  text(`${b.kg.toFixed(1)} kg   ·   ${Math.round(b.baseValue * tide().mult)}c at ${tide().name} tide`, -70, 34, 22, '#fde68a');
  text(`creel ${G.creel.length}/${creelCap()}`, -70, 64, 19, '#a5c4de');
  ctx.restore();
}

function drawShop() {
  shopButtons = [];
  ctx.fillStyle = 'rgba(4,12,24,0.62)'; ctx.fillRect(0, 0, W, H);
  pill(150, 92, 980, 520);
  const td = tide();
  text(G.shopFinal ? `EVENING ${G.day} OVER: SELL & UPGRADE` : 'CREEL & SHOP', 190, 132, 34, '#ffd98c');
  ctx.fillStyle = td.color; rr(830, 110, 262, 44, 12); ctx.fill();
  text(`TIDE ${td.name} x${td.mult.toFixed(2)}`, 961, 133, 24, '#14202e', 'center');
  text(`Coins ${G.coins}   ·   target ${TARGET}   ·   caught today ${G.caughtToday.length}`, 190, 170, 21, '#e8f4ff');
  // left: today's log, grouped by species, priced at this tide
  text("TODAY'S CATCH LOG", 190, 208, 19, '#a5c4de');
  const groups = new Map();
  for (const f of G.creel) {
    const g = groups.get(f.sp.id) || { sp: f.sp, n: 0, kg: 0, value: 0 };
    g.n++; g.kg += f.kg; g.value += Math.round(f.baseValue * td.mult);
    groups.set(f.sp.id, g);
  }
  let y = 242;
  if (!groups.size) text('Creel is empty. Go catch something.', 190, y, 21, '#94a3b8');
  for (const g of groups.values()) {
    drawFish({ sp: g.sp, dir: 1, phase: 1 }, 228, y, 0.72);
    text(`${g.sp.name} x${g.n}`, 282, y - 8, 22, '#fff');
    text(`${g.kg.toFixed(1)} kg`, 282, y + 16, 17, '#a5c4de');
    text(`${g.value}c`, 590, y, 25, '#fde68a', 'right');
    y += 52;
  }
  // sell button
  const sellY = 512;
  ctx.fillStyle = G.creel.length ? '#22c55e' : '#475569'; rr(190, sellY, 400, 58, 14); ctx.fill();
  text(G.creel.length ? `SELL ALL  ${creelValue()}c  (S)` : 'NOTHING TO SELL', 390, sellY + 30, 26, '#0b2413', 'center');
  shopButtons.push({ x: 190, y: sellY, w: 400, h: 58, fn: sellAll });
  text(td.name === 'HIGH' ? 'Peak prices right now. Sell!' : td.name === 'RISING' ? 'Prices still climbing...' : 'Prices are low. Holding may pay.', 190, sellY + 84, 18, td.color);
  // right: upgrades
  text('UPGRADES', 660, 208, 19, '#a5c4de');
  UPGRADES.forEach((up, i) => {
    const uy = 232 + i * 86;
    const level = G.upgrades[up.id];
    const maxed = level >= up.costs.length;
    const cost = maxed ? null : up.costs[level];
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; rr(660, uy, 432, 74, 12); ctx.fill();
    text(`${i + 1}. ${up.name}`, 682, uy + 24, 22, '#fff');
    text(up.desc, 682, uy + 52, 16, '#a5c4de', 'left', 600);
    for (let d = 0; d < 3; d++) {
      ctx.fillStyle = d < level ? '#facc15' : 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.arc(950 + d * 24, uy + 24, 8, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = maxed ? '#475569' : G.coins >= cost ? '#f59e0b' : '#7c5a2e';
    rr(972, uy + 38, 100, 30, 9); ctx.fill();
    text(maxed ? 'MAX' : `${cost}c`, 1022, uy + 54, 19, '#2a1503', 'center');
    shopButtons.push({ x: 660, y: uy, w: 432, h: 74, fn: () => buyUpgrade(up.id) });
  });
  ctx.fillStyle = '#38bdf8'; rr(660, 584, 432, 0, 1); ctx.fill();
  text(G.shopFinal && G.day >= DAYS ? 'ENTER: final count' : G.shopFinal ? `ENTER: start evening ${G.day + 1}` : 'B / ENTER: back to the water', 876, 588, 20, '#bae6fd', 'center');
  shopButtons.push({ x: 660, y: 562, w: 432, h: 44, fn: closeShop });
}

function drawOver() {
  ctx.fillStyle = 'rgba(5,14,28,0.55)'; ctx.fillRect(0, 0, W, H);
  outlined(G.won ? 'THE LANTERN IS PAID FOR' : 'THE LIGHT GOES OUT', W / 2, 190, 58, G.won ? '#4ade80' : '#fca5a5');
  pill(390, 248, 500, 252);
  text(`${G.coins} coins`, W / 2, 306, 52, '#ffd98c', 'center');
  text(`target ${TARGET}   ·   ${G.totalCaught} fish caught   ·   ${G.earned}c earned selling`, W / 2, 356, 21, '#e8f4ff', 'center');
  outlined(`GRADE ${G.grade}`, W / 2, 428, 54, '#fff');
  text(G.won ? 'Sell high, cast deep, mind the eels. It worked.' : 'Tip: hold the creel for HIGH tide, it nearly doubles prices.', W / 2, 472, 19, '#a5c4de', 'center', 600);
  ctx.fillStyle = '#f59e0b'; rr(W / 2 - 140, 540, 280, 54, 16); ctx.fill();
  text('FISH AGAIN (R)', W / 2, 568, 25, '#2a1503', 'center');
}

function draw() {
  ctx.save();
  if (G.shake > 0) ctx.translate(rand(-6, 6) * G.shake * 3, rand(-4, 4) * G.shake * 3);
  drawScene();
  ctx.restore();
  if (G.mode !== 'title') drawHUD();
  drawMeters();
  if (G.mode === 'title') drawTitle();
  if (G.mode === 'caught') drawCaught();
  if (G.mode === 'shop') drawShop();
  if (G.mode === 'over') drawOver();
  if (G.paused) {
    ctx.fillStyle = 'rgba(4,12,24,0.6)'; ctx.fillRect(0, 0, W, H);
    outlined('PAUSED', W / 2, H / 2 - 20, 64, '#fff');
    text('P to resume', W / 2, H / 2 + 36, 24, '#e8f4ff', 'center');
  }
}

// ---------- shot states: composed, deterministic frames for screenshots ----------
function sampleCatch(id, kg) {
  const sp = SPECIES.find((s) => s.id === id);
  return { sp, kg, baseValue: Math.max(3, Math.round(sp.base * kg)) };
}
function setupShot(name) {
  G.t = 12.4;
  if (name === 'cover') {
    G.mode = 'title'; G.dayT = 78;
    G.creel = [sampleCatch('perch', 1.1), sampleCatch('trout', 1.6), sampleCatch('mackerel', 0.8)];
    const koi = { sp: SPECIES.find((s) => s.id === 'koi'), dir: -1, phase: 2.2, x: 1015, y: 258 };
    G.shotLeap = { fish: koi, x: 1015, y: 258 };
    splash(1015, WATER_Y, 22); splash(965, WATER_Y, 12);
  } else if (name === 'play') {
    G.mode = 'waiting'; G.coins = 128; G.day = 1; G.dayT = 72;
    G.tideT = TIDE_SECONDS * 1.45; // RISING
    G.creel = [sampleCatch('sardine', 0.5), sampleCatch('mackerel', 0.9), sampleCatch('perch', 1.2)];
    G.caughtToday = [...G.creel];
    G.castDepth = 1;
    G.bobber = { x: 862, y: WATER_Y + 4, dip: 6 };
    G.bait = { x: 862, y: 500 };
    G.nibbled = true;
    const trout = G.fish[0];
    trout.sp = SPECIES.find((s) => s.id === 'trout');
    trout.x = 772; trout.y = 492; trout.dir = 1; trout.state = 'approach';
    G.suitor = trout;
    const moon = G.fish[1];
    moon.sp = SPECIES.find((s) => s.id === 'moonfin');
    moon.x = 1010; moon.y = 452; moon.dir = -1;
    say('Something is nosing the bait...', 99);
  } else if (name === 'fight') {
    G.mode = 'fight'; G.coins = 236; G.day = 2; G.dayT = 58;
    G.tideT = TIDE_SECONDS * 2.4; // HIGH
    G.creel = [sampleCatch('trout', 1.8), sampleCatch('moonfin', 1.4), sampleCatch('perch', 1.0), sampleCatch('mackerel', 0.7)];
    G.caughtToday = [...G.creel];
    const koiFish = G.fish[0];
    koiFish.sp = SPECIES.find((s) => s.id === 'koi');
    koiFish.x = 782; koiFish.y = 330; koiFish.dir = -1; koiFish.state = 'hooked';
    G.fight = { fish: koiFish, kg: 2.4, dist: 38, tension: 64, slackT: 0, surgeT: 9, surging: 1.2, x: 782, y: 330, leap: 0 };
    splash(782, WATER_Y, 26); splash(730, WATER_Y, 14); splash(838, WATER_Y, 14);
    say('Hooked an Ember Koi! Hold to reel, ease off when it surges.', 99);
  } else if (name === 'shop') {
    G.coins = 214; G.day = 1; G.dayT = 0;
    G.tideT = TIDE_SECONDS * 2.35; // HIGH, peak prices
    G.creel = [sampleCatch('sardine', 0.5), sampleCatch('mackerel', 0.9), sampleCatch('perch', 1.2),
      sampleCatch('trout', 1.9), sampleCatch('moonfin', 1.5), sampleCatch('perch', 0.8)];
    G.caughtToday = [...G.creel];
    G.upgrades = { rod: 1, bait: 0, lantern: 1, creel: 0 };
    openShop(true);
    G.messageT = 0;
  }
}

// ---------- main loop ----------
function fit() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', fit);
fit();

if (shot) setupShot(shot);
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!shot) update(dt);
  else { G.t += dt * 0.35; for (const p of G.particles) { p.t += dt * 0.35; p.x += p.vx * dt * 0.35; p.y += p.vy * dt * 0.35; p.vy += 520 * dt * 0.35; } }
  const scale = Math.min(canvas.width / W, canvas.height / H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0a1626'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small handle for automated checks; not shown in the UI.
window.__game = {
  state: () => ({
    mode: G.mode, coins: G.coins, day: G.day, creel: G.creel.length,
    creelValue: creelValue(), tide: tide().name, tideMult: tide().mult,
    totalCaught: G.totalCaught, won: G.won, grade: G.grade,
    fight: G.fight ? { dist: Math.round(G.fight.dist), tension: Math.round(G.fight.tension), species: G.fight.fish.sp.name } : null,
  }),
  start: () => { if (G.mode === 'title') resetRun(); },
  cast: (power = 0.5) => { if (G.mode === 'ready') { G.power = power; releaseCast(); } },
  forceBite: () => { if (G.mode === 'waiting') { if (!G.suitor) chooseSuitor(); startBite(); } },
  hook: () => { if (G.mode === 'bite') hookFish(); },
  setHolding: (h) => { G.holding = !!h; },
  openShop: () => openShop(false),
  sellAll, buyUpgrade, closeShop,
  skipDay: () => { G.dayT = 0.01; },
};
