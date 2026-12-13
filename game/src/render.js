// render.js — all canvas drawing: terraced lake, fish, angler, HUD and screens.
// Every screen is composed to read at a glance: huge type, bold colour, one hero.

import { SPOTS, BAITS, SHOP_ITEMS, SPECIES, timeBonus } from './species.js';
import { clockLabel, dayFraction, shopPrice } from './state.js';

export const W = 1280;
export const H = 720;
const FONT = '"Arial Black", Arial, sans-serif';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function bigText(ctx, text, x, y, size, color, align = 'center', outline = '#073b4c') {
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineWidth = Math.max(4, size / 7);
    ctx.strokeStyle = outline;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function panel(ctx, x, y, w, h, fill = 'rgba(4,47,66,0.88)', border = '#ffd166') {
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = border;
  ctx.stroke();
}

function pill(ctx, x, y, w, h, fill) {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#073b4c';
  ctx.stroke();
}

function lerp(a, b, t) { return a + (b - a) * t; }
function mixColor(c1, c2, t) {
  return [0, 1, 2].map((i) => Math.round(lerp(c1[i], c2[i], t)));
}
function rgb(c) { return `rgb(${c[0]},${c[1]},${c[2]})`; }

// Sky follows the day clock: fresh morning blue -> bright noon -> orange dusk.
export function drawSky(ctx, state, sunsetBoost = 0) {
  const t = Math.min(1, dayFraction(state) + sunsetBoost);
  const top = t < 0.7
    ? mixColor([38, 150, 235], [30, 130, 230], t / 0.7)
    : mixColor([30, 130, 230], [70, 60, 160], (t - 0.7) / 0.3);
  const low = t < 0.7
    ? mixColor([168, 230, 255], [190, 240, 255], t / 0.7)
    : mixColor([190, 240, 255], [255, 140, 66], (t - 0.7) / 0.3);
  const grad = ctx.createLinearGradient(0, 0, 0, 520);
  grad.addColorStop(0, rgb(top));
  grad.addColorStop(1, rgb(low));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const sunX = lerp(180, 1120, t);
  const sunY = 300 - Math.sin(Math.min(1, t) * Math.PI) * 190;
  ctx.fillStyle = 'rgba(255,214,64,0.35)';
  ctx.beginPath(); ctx.arc(sunX, sunY, 74, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath(); ctx.arc(sunX, sunY, 46, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = '#f59e0b'; ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  const drift = (state.animT * 9) % 1400;
  for (const [cx, cy, s] of [[220, 110, 1], [640, 76, 0.8], [1010, 130, 1.15], [420, 168, 0.65]]) {
    const x = ((cx + drift) % 1400) - 60;
    for (const [ox, oy, r] of [[0, 0, 42], [44, 8, 32], [-46, 10, 30], [8, -18, 30]]) {
      ctx.beginPath(); ctx.arc(x + ox * s, cy + oy * s, r * s, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Birds: two-stroke wings drifting across.
  ctx.strokeStyle = '#073b4c';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const bx = ((i * 330 + state.animT * 26) % 1400) - 60;
    const by = 120 + i * 34 + Math.sin(state.animT * 2 + i) * 8;
    const flap = Math.sin(state.animT * 9 + i * 2) * 9;
    ctx.beginPath();
    ctx.moveTo(bx - 18, by + flap);
    ctx.quadraticCurveTo(bx - 6, by - 8, bx, by);
    ctx.quadraticCurveTo(bx + 6, by - 8, bx + 18, by + flap);
    ctx.stroke();
  }
}

function hill(ctx, baseY, amp, color, seed) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, baseY + Math.sin(x / 190 + seed) * amp + Math.sin(x / 67 + seed * 2) * amp * 0.35);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function pineTree(ctx, x, y, s, color = '#1b7a43') {
  ctx.fillStyle = '#7f4f24';
  ctx.fillRect(x - 5 * s, y - 26 * s, 10 * s, 26 * s);
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const w = (64 - i * 16) * s;
    const ty = y - 20 * s - i * 34 * s;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, ty);
    ctx.lineTo(x + w / 2, ty);
    ctx.lineTo(x, ty - 52 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function waterfall(ctx, x, yTop, yBot, w, t) {
  const grad = ctx.createLinearGradient(x, yTop, x, yBot);
  grad.addColorStop(0, 'rgba(190,242,255,0.95)');
  grad.addColorStop(1, 'rgba(72,202,228,0.9)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, yTop, w, yBot - yTop);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const lx = x + 10 + i * (w - 20) / 3;
    const off = (t * 260 + i * 47) % 90;
    ctx.beginPath();
    ctx.moveTo(lx, yTop + off - 60);
    ctx.lineTo(lx, Math.min(yBot, yTop + off + 30));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(x + w / 2 + (i - 2) * w * 0.22, yBot + 4, w * 0.24, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawWater(ctx, state, surfaceY, deep = '#0a7ea4', shallow = '#35c4dd') {
  const grad = ctx.createLinearGradient(0, surfaceY, 0, H);
  grad.addColorStop(0, shallow);
  grad.addColorStop(0.25, deep);
  grad.addColorStop(1, '#045a7a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, surfaceY, W, H - surfaceY);
  // Sun sparkle dashes riding the surface.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = (i * 173 + Math.sin(state.animT * 1.6 + i) * 22) % W;
    const y = surfaceY + 12 + (i % 5) * 26;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 34 + (i % 3) * 16, y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(0, surfaceY - 3, W, 6);
}

// The signature backdrop: three lakes stair-stepping down green cliffs,
// each spilling into the next. The twist you can see from the cover.
export function drawTerraces(ctx, state) {
  drawSky(ctx, state);
  hill(ctx, 292, 26, '#57b25e', 1.7);
  for (const [x, y, s] of [[70, 306, 0.9], [150, 314, 0.7], [1180, 300, 1.0], [1085, 312, 0.75]]) {
    pineTree(ctx, x, y, s);
  }
  // TIER 1 (top-left pool) -> TIER 2 (middle pool) -> TIER 3 (main lake).
  // Each pool is a thick cyan slab on a dark cliff face, spilling a wide
  // waterfall into the next, so the staircase reads at a glance and the
  // main lake owns the whole bottom third of the frame.
  // Tier 1 cliff + pool.
  ctx.fillStyle = '#1e7a4c';
  ctx.beginPath();
  ctx.moveTo(0, 322); ctx.lineTo(470, 322); ctx.lineTo(540, 404); ctx.lineTo(0, 404);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(228, 318, 242, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#35c4dd';
  ctx.beginPath(); ctx.ellipse(228, 314, 234, 26, 0, 0, Math.PI * 2); ctx.fill();
  // Tier 2 cliff + pool.
  ctx.fillStyle = '#27875a';
  ctx.beginPath();
  ctx.moveTo(430, 408); ctx.lineTo(1280, 408); ctx.lineTo(1280, 482); ctx.lineTo(500, 482);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(868, 404, 438, 31, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2fb9d8';
  ctx.beginPath(); ctx.ellipse(868, 400, 430, 27, 0, 0, Math.PI * 2); ctx.fill();
  // Waterfalls: tier1 -> tier2, tier2 -> main lake.
  waterfall(ctx, 452, 322, 404, 62, state.animT);
  waterfall(ctx, 560, 408, 486, 62, state.animT + 1.3);
  // Tier badges on the cliff faces.
  for (const [label, bx, by] of [['LAKE 1', 64, 366], ['LAKE 2', 1210, 452]]) {
    pill(ctx, bx - 52, by - 20, 104, 40, 'rgba(4,47,66,0.85)');
    bigText(ctx, label, bx, by + 1, 23, '#a8e6ff', 'center', null);
  }
  // Tier 3: the main lake, surface at 478, filling the bottom of frame.
  drawWater(ctx, state, 478, '#0a8fb5', '#3fd0e8');
  pill(ctx, 12, 492, 104, 40, 'rgba(4,47,66,0.85)');
  bigText(ctx, 'LAKE 3', 64, 513, 23, '#a8e6ff', 'center', null);
}

export function drawSpotBackdrop(ctx, state, spotId) {
  drawSky(ctx, state);
  if (spotId === 'shallows') {
    hill(ctx, 360, 30, '#6abe30', 2.4);
    for (const [x, y, s] of [[120, 392, 1], [240, 404, 0.8], [1140, 388, 1.05]]) pineTree(ctx, x, y, s);
    ctx.fillStyle = '#ffe3a3';
    ctx.beginPath();
    ctx.moveTo(0, 452); ctx.quadraticCurveTo(420, 408, 1280, 452);
    ctx.lineTo(1280, 500); ctx.lineTo(0, 500); ctx.closePath(); ctx.fill();
    drawWater(ctx, state, 452, '#12a5c4', '#6fe3f0');
    ctx.fillStyle = '#2fbf71';
    for (const [x, y] of [[300, 560], [980, 610], [640, 650]]) {
      ctx.beginPath(); ctx.ellipse(x, y, 52, 15, 0, 0.3, Math.PI * 1.85); ctx.fill();
    }
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath(); ctx.arc(980, 598, 13, 0, Math.PI * 2); ctx.fill();
    return 452;
  }
  if (spotId === 'deep') {
    hill(ctx, 320, 40, '#2d6a4f', 5.1);
    ctx.fillStyle = '#40916c';
    ctx.beginPath();
    ctx.moveTo(0, 240); ctx.lineTo(300, 240); ctx.lineTo(210, 720); ctx.lineTo(0, 720);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1280, 220); ctx.lineTo(980, 220); ctx.lineTo(1070, 720); ctx.lineTo(1280, 720);
    ctx.closePath(); ctx.fill();
    for (const [x, y, s] of [[110, 252, 1], [220, 246, 0.8], [1090, 232, 1], [1190, 240, 0.85]]) pineTree(ctx, x, y, s, '#14532d');
    waterfall(ctx, 946, 250, 492, 44, state.animT);
    drawWater(ctx, state, 492, '#046a8a', '#1593b8');
    return 492;
  }
  // falls: upper lake top-right spilling down a cliff into the fishing pool.
  hill(ctx, 340, 30, '#57b25e', 3.3);
  for (const [x, y, s] of [[110, 378, 1.05], [225, 392, 0.85], [1180, 300, 0.9]]) pineTree(ctx, x, y, s);
  ctx.fillStyle = '#2f9e63';
  ctx.beginPath();
  ctx.moveTo(760, 300); ctx.lineTo(1280, 300); ctx.lineTo(1280, 486); ctx.lineTo(880, 486);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#35c4dd';
  ctx.beginPath(); ctx.ellipse(1030, 296, 270, 30, 0, 0, Math.PI * 2); ctx.fill();
  waterfall(ctx, 852, 306, 486, 92, state.animT);
  drawWater(ctx, state, 482, '#0a8fb5', '#45d3ec');
  return 482;
}

export function drawDockBackdrop(ctx, state) {
  drawSky(ctx, state);
  hill(ctx, 350, 32, '#57b25e', 6.0);
  hill(ctx, 430, 24, '#3d9950', 1.2);
  for (const [x, y, s] of [[90, 420, 1.1], [200, 438, 0.85], [1160, 414, 1.1], [1050, 436, 0.8]]) pineTree(ctx, x, y, s);
  drawWater(ctx, state, 500, '#0a8fb5', '#3fd0e8');
  // Wooden dock across the foreground.
  ctx.fillStyle = '#a9743f';
  ctx.fillRect(0, 612, W, 108);
  ctx.strokeStyle = '#7f4f24';
  ctx.lineWidth = 5;
  for (let x = 0; x <= W; x += 128) {
    ctx.beginPath(); ctx.moveTo(x, 612); ctx.lineTo(x - 30, 720); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, 664); ctx.lineTo(W, 664); ctx.stroke();
  ctx.fillStyle = '#8a5a2b';
  for (const x of [70, 1180]) ctx.fillRect(x, 540, 30, 180);
  // Crates with fish tails poking out.
  for (const [x, y] of [[96, 548], [1090, 548]]) {
    ctx.fillStyle = '#c68b4e';
    roundRect(ctx, x, y, 110, 66, 8); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#7f4f24'; ctx.stroke();
    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath();
    ctx.moveTo(x + 30, y + 4); ctx.lineTo(x + 12, y - 26); ctx.lineTo(x + 52, y - 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(x + 76, y + 4); ctx.lineTo(x + 62, y - 28); ctx.lineTo(x + 98, y - 20);
    ctx.closePath(); ctx.fill();
  }
}

export function drawMarketBackdrop(ctx, state) {
  drawSky(ctx, state, 0.34);
  hill(ctx, 400, 26, '#7a5c3e', 2.9);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(0, 600, W, 120);
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 5;
  for (let x = 0; x <= W; x += 160) {
    ctx.beginPath(); ctx.moveTo(x, 600); ctx.lineTo(x - 40, 720); ctx.stroke();
  }
  // Two stalls with striped awnings behind the shop cards.
  for (const [x, c1, c2] of [[40, '#ef476f', '#ffffff'], [980, '#06d6a0', '#ffffff']]) {
    ctx.fillStyle = '#7f4f24';
    ctx.fillRect(x + 10, 330, 16, 280);
    ctx.fillRect(x + 234, 330, 16, 280);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? c2 : c1;
      ctx.beginPath();
      ctx.moveTo(x + i * 44, 330);
      ctx.lineTo(x + i * 44 + 44, 330);
      ctx.lineTo(x + i * 44 + 34, 262);
      ctx.lineTo(x + i * 44 + 10, 262);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#c68b4e';
    roundRect(ctx, x + 16, 520, 228, 84, 10); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#7f4f24'; ctx.stroke();
  }
  // String lights across the top.
  ctx.strokeStyle = 'rgba(60,30,10,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 108);
  ctx.quadraticCurveTo(640, 190, 1280, 108);
  ctx.stroke();
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const x = t * 1280;
    const y = 108 + Math.sin(t * Math.PI) * 46;
    ctx.fillStyle = ['#ffd60a', '#ff8fab', '#4cc9f0'][i % 3];
    ctx.beginPath(); ctx.arc(x, y + 12, 10, 0, Math.PI * 2); ctx.fill();
  }
}

// A fish of any species: body, tail fan, fins, eye, and its pattern.
// flip = 1 faces right, -1 faces left. bend rotates the whole fish.
export function drawFish(ctx, x, y, len, flip, species, bend = 0, t = 0, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(bend);
  ctx.scale(flip, 1);
  const L = len;
  const wag = Math.sin(t * 7) * 0.1 * L;
  // Tail fan.
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.3, 0);
  ctx.quadraticCurveTo(-L * 0.46, -L * 0.2 + wag, -L * 0.5, -L * 0.27 + wag);
  ctx.quadraticCurveTo(-L * 0.42, 0, -L * 0.5, L * 0.27 + wag);
  ctx.quadraticCurveTo(-L * 0.46, L * 0.2 + wag, -L * 0.3, 0);
  ctx.closePath(); ctx.fill();
  // Body path (also the pattern clip).
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(L * 0.5, 0);
    ctx.quadraticCurveTo(L * 0.28, -L * 0.3, -L * 0.05, -L * 0.27);
    ctx.quadraticCurveTo(-L * 0.3, -L * 0.2, -L * 0.34, 0);
    ctx.quadraticCurveTo(-L * 0.3, L * 0.2, -L * 0.05, L * 0.27);
    ctx.quadraticCurveTo(L * 0.28, L * 0.3, L * 0.5, 0);
    ctx.closePath();
  };
  bodyPath();
  ctx.fillStyle = species.body;
  ctx.fill();
  ctx.save();
  bodyPath();
  ctx.clip();
  ctx.fillStyle = species.belly;
  ctx.beginPath();
  ctx.ellipse(L * 0.05, L * 0.3, L * 0.42, L * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  drawFishPattern(ctx, species, L);
  ctx.restore();
  bodyPath();
  ctx.lineWidth = Math.max(3, L * 0.012);
  ctx.strokeStyle = 'rgba(4,47,66,0.55)';
  ctx.stroke();
  // Dorsal + pectoral fins.
  ctx.fillStyle = species.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.18, -L * 0.24);
  ctx.quadraticCurveTo(L * 0.02, -L * 0.4, L * 0.2, -L * 0.26);
  ctx.quadraticCurveTo(0, -L * 0.18, -L * 0.18, -L * 0.24);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(L * 0.16, L * 0.1);
  ctx.quadraticCurveTo(L * 0.02, L * 0.34, -L * 0.1, L * 0.3);
  ctx.quadraticCurveTo(L * 0.04, L * 0.14, L * 0.16, L * 0.1);
  ctx.closePath(); ctx.fill();
  // Gill curve, eye, mouth.
  ctx.strokeStyle = 'rgba(4,47,66,0.5)';
  ctx.lineWidth = Math.max(3, L * 0.014);
  ctx.beginPath();
  ctx.arc(L * 0.24, 0, L * 0.17, -1.1, 1.1);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(L * 0.34, -L * 0.09, L * 0.042, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#073b4c';
  ctx.beginPath(); ctx.arc(L * 0.355, -L * 0.09, L * 0.023, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#073b4c';
  ctx.lineWidth = Math.max(3, L * 0.016);
  ctx.beginPath();
  ctx.arc(L * 0.44, L * 0.05, L * 0.07, 0.4, 2.2);
  ctx.stroke();
  if (species.pattern === 'crown') drawCrown(ctx, L);
  ctx.restore();
}

function drawFishPattern(ctx, species, L) {
  if (species.pattern === 'stripes') {
    ctx.fillStyle = species.fin;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(L * (0.14 - i * 0.15), 0);
      ctx.rotate(0.25);
      ctx.fillRect(-L * 0.035, -L * 0.3, L * 0.07, L * 0.6);
      ctx.restore();
    }
  } else if (species.pattern === 'spots') {
    ctx.fillStyle = species.fin;
    const spots = [[0.2, -0.12], [0.02, 0.05], [-0.14, -0.14], [-0.24, 0.08], [0.1, 0.16], [-0.05, -0.2]];
    for (const [sx, sy] of spots) {
      ctx.beginPath(); ctx.arc(L * sx, L * sy, L * 0.05, 0, Math.PI * 2); ctx.fill();
    }
  } else if (species.pattern === 'rainbow') {
    const bands = ['#ef476f', '#ff9f1c', '#ffd60a', '#06d6a0', '#4361ee'];
    bands.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(-L * 0.36, -L * 0.3 + i * L * 0.12, L * 0.88, L * 0.1);
    });
  } else if (species.pattern === 'mask') {
    ctx.fillStyle = '#073b4c';
    ctx.save();
    ctx.translate(L * 0.33, 0);
    ctx.rotate(0.35);
    ctx.fillRect(-L * 0.06, -L * 0.32, L * 0.12, L * 0.64);
    ctx.restore();
  } else if (species.pattern === 'plates') {
    ctx.strokeStyle = species.fin;
    ctx.lineWidth = L * 0.02;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(L * (0.22 - i * 0.14), 0, L * 0.16, -1.2, 1.2);
      ctx.stroke();
    }
  } else if (species.pattern === 'whiskers') {
    ctx.strokeStyle = species.belly;
    ctx.lineWidth = Math.max(3, L * 0.016);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.46, L * 0.06 * s);
      ctx.quadraticCurveTo(L * 0.66, L * 0.16 * s, L * 0.6, L * 0.3 * s);
      ctx.stroke();
    }
  } else if (species.pattern === 'crown') {
    ctx.strokeStyle = 'rgba(251,133,0,0.8)';
    ctx.lineWidth = L * 0.018;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(L * (0.3 - i * 0.13), -L * 0.14 + row * L * 0.14, L * 0.075, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
    }
  }
}

function drawCrown(ctx, L) {
  ctx.fillStyle = '#ffd60a';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = Math.max(3, L * 0.012);
  const x = L * 0.3;
  const y = -L * 0.255;
  const w = L * 0.2;
  const h = L * 0.14;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - w / 2, y - h * 0.7);
  ctx.lineTo(x - w / 4, y - h * 0.3);
  ctx.lineTo(x, y - h);
  ctx.lineTo(x + w / 4, y - h * 0.3);
  ctx.lineTo(x + w / 2, y - h * 0.7);
  ctx.lineTo(x + w / 2, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ef476f';
  ctx.beginPath(); ctx.arc(x, y - h * 0.42, L * 0.03, 0, Math.PI * 2); ctx.fill();
}

// Boat + angler with a bent rod; returns the rod tip for the line.
export function drawAnglerBoat(ctx, x, waterY, rodBend = 0.4, t = 0) {
  const bob = Math.sin(t * 1.8) * 4;
  const y = waterY + bob;
  ctx.fillStyle = 'rgba(4,47,66,0.25)';
  ctx.beginPath(); ctx.ellipse(x, waterY + 26, 150, 16, 0, 0, Math.PI * 2); ctx.fill();
  // Hull.
  ctx.fillStyle = '#e36414';
  ctx.beginPath();
  ctx.moveTo(x - 140, y - 26);
  ctx.lineTo(x + 150, y - 26);
  ctx.lineTo(x + 104, y + 30);
  ctx.lineTo(x - 92, y + 30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(x - 140, y - 40, 290, 16);
  ctx.lineWidth = 4; ctx.strokeStyle = '#7f4f24';
  ctx.strokeRect(x - 140, y - 40, 290, 16);
  // Angler: legs, vest, head, hat, arm to the rod grip.
  const ax = x - 6;
  const ay = y - 40;
  ctx.strokeStyle = '#1d3557';
  ctx.lineWidth = 17;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay - 52); ctx.lineTo(ax + 34, ay - 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax, ay - 52); ctx.lineTo(ax - 30, ay - 4); ctx.stroke();
  ctx.fillStyle = '#06d6a0';
  roundRect(ctx, ax - 27, ay - 128, 56, 84, 18); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(ax - 27, ay - 92, 56, 14);
  ctx.fillStyle = '#f4a261';
  ctx.beginPath(); ctx.arc(ax + 4, ay - 152, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ef476f';
  ctx.beginPath(); ctx.ellipse(ax + 4, ay - 172, 44, 13, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(ax - 40, ay - 176, 88, 10);
  ctx.fillStyle = '#073b4c';
  ctx.beginPath(); ctx.arc(ax + 18, ay - 152, 4.5, 0, Math.PI * 2); ctx.fill();
  // Rod: quadratic bend grows with rodBend (0 slack .. 1 doubled over).
  const grip = { x: ax + 44, y: ay - 104 };
  const tip = { x: grip.x + 250 - rodBend * 120, y: grip.y - 190 + rodBend * 130 };
  ctx.strokeStyle = '#f4a261';
  ctx.lineWidth = 15;
  ctx.beginPath(); ctx.moveTo(ax + 18, ay - 112); ctx.lineTo(grip.x, grip.y); ctx.stroke();
  ctx.strokeStyle = '#5a3a1a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(grip.x - 34, grip.y + 26);
  ctx.quadraticCurveTo(grip.x + 150, grip.y - 150 + rodBend * 60, tip.x, tip.y);
  ctx.stroke();
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath(); ctx.arc(grip.x + 6, grip.y + 16, 14, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#073b4c'; ctx.stroke();
  return tip;
}

// Fishing line from rod tip to a point; sag vanishes and colour heats with tension.
export function drawLine(ctx, tip, to, tension = 0) {
  const sag = (1 - Math.min(1, tension)) * 90;
  ctx.strokeStyle = tension > 0.78 ? '#ef233c' : tension > 0.5 ? '#ff8500' : '#ffffff';
  ctx.lineWidth = tension > 0.5 ? 5 : 4;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + to.x) / 2, Math.max(tip.y, to.y) + sag, to.x, to.y);
  ctx.stroke();
}

export function drawBobber(ctx, x, y, dunked = false) {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ef233c';
  ctx.beginPath(); ctx.arc(x, y, 17, Math.PI, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#073b4c';
  ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#073b4c';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x, y - (dunked ? 26 : 38)); ctx.stroke();
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath(); ctx.arc(x, y - (dunked ? 30 : 44), 8, 0, Math.PI * 2); ctx.fill();
}

export function drawRipples(ctx, x, y, t, big = false) {
  for (let i = 0; i < 3; i++) {
    const phase = (t * (big ? 1.5 : 0.8) + i / 3) % 1;
    const r = 24 + phase * (big ? 150 : 84);
    ctx.strokeStyle = `rgba(255,255,255,${0.9 - phase * 0.75})`;
    ctx.lineWidth = big ? 7 : 5;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, r, r * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// Coloured fish cruising under clear water — the lake feels alive and stocked.
export function drawUnderwaterFish(ctx, state, surfaceY) {
  const crew = [SPECIES[3], SPECIES[0], SPECIES[4], SPECIES[1], SPECIES[2]];
  crew.forEach((sp, i) => {
    const speed = 26 + i * 7;
    const span = 1500;
    const raw = (state.animT * speed + i * 340) % span;
    const flip = i % 2 ? -1 : 1;
    const x = flip > 0 ? raw - 110 : W + 110 - raw;
    const y = surfaceY + 66 + i * 34 + Math.sin(state.animT * 1.4 + i * 2) * 12;
    if (y < H - 26) drawFish(ctx, x, y, sp.len * 0.68, flip, sp, 0, state.animT + i, 0.88);
  });
  // Light rays slanting through the water.
  ctx.fillStyle = 'rgba(255,255,220,0.13)';
  for (let i = 0; i < 4; i++) {
    const x = 180 + i * 300 + Math.sin(state.animT * 0.7 + i) * 30;
    ctx.beginPath();
    ctx.moveTo(x, surfaceY);
    ctx.lineTo(x + 90, surfaceY);
    ctx.lineTo(x + 190, H);
    ctx.lineTo(x + 40, H);
    ctx.closePath(); ctx.fill();
  }
}

export function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- HUD + bars

export function drawHud(ctx, state) {
  panel(ctx, 24, 16, 1232, 74, 'rgba(4,47,66,0.92)');
  const items = [
    [`DAY ${state.day}`, clockLabel(state), '#ffffff'],
    ['TARGET', `$${state.target}`, '#ffd166'],
    ['CAUGHT', `${state.caughtToday}`, '#7bf1a8'],
    ['GOLD', `$${state.gold}`, '#ffd60a'],
  ];
  items.forEach(([label, value, color], i) => {
    const x = 212 + i * 300;
    bigText(ctx, label, x - 86, 53, 27, '#a8e6ff', 'right', null);
    bigText(ctx, value, x - 68, 53, 46, color, 'left', null);
  });
  // Day-goal progress strip inside the HUD bottom edge.
  const frac = Math.min(1, state.dayGold / state.target);
  roundRect(ctx, 44, 80, 1192, 8, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fill();
  if (frac > 0) {
    roundRect(ctx, 44, 80, 1192 * frac, 8, 4);
    ctx.fillStyle = '#06d6a0';
    ctx.fill();
  }
}

export function drawTensionBar(ctx, x, y, w, tension) {
  bigText(ctx, 'LINE TENSION', x, y - 26, 28, '#ffffff', 'left');
  roundRect(ctx, x, y, w, 34, 17);
  ctx.fillStyle = 'rgba(4,47,66,0.9)';
  ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  const zones = [[0, 0.55, '#06d6a0'], [0.55, 0.8, '#ffd60a'], [0.8, 1, '#ef233c']];
  for (const [a, b, c] of zones) {
    ctx.fillStyle = c;
    ctx.globalAlpha = 0.4;
    ctx.fillRect(x + 6 + (w - 12) * a, y + 6, (w - 12) * (b - a), 22);
    ctx.globalAlpha = 1;
  }
  const fillW = Math.max(0, Math.min(1, tension)) * (w - 12);
  if (fillW > 4) {
    roundRect(ctx, x + 6, y + 6, fillW, 22, 11);
    ctx.fillStyle = tension > 0.8 ? '#ef233c' : tension > 0.55 ? '#ff8500' : '#06d6a0';
    ctx.fill();
  }
  bigText(ctx, 'SNAP!', x + w - 4, y - 26, 28, '#ff8fa3', 'right');
}

function drawMeter(ctx, x, y, w, h, frac, label, color) {
  bigText(ctx, label, x + w / 2, y - 24, 27, '#ffffff');
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(4,47,66,0.9)';
  ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  const fh = Math.max(0, Math.min(1, frac)) * (h - 12);
  if (fh > 4) {
    roundRect(ctx, x + 6, y + h - 6 - fh, w - 12, fh, 10);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

export function drawInstruction(ctx, text, urgent = false) {
  const w = Math.min(1180, 60 + text.length * 21);
  pill(ctx, (W - w) / 2, 648, w, 56, urgent ? '#ef233c' : 'rgba(4,47,66,0.92)');
  bigText(ctx, text, W / 2, 677, 31, '#ffffff', 'center', urgent ? '#7f1d2d' : null);
}

function registerButton(state, id, x, y, w, h) {
  state.buttons.push({ id, x, y, w, h });
}

function drawLogPanel(ctx, state, x, y, w, rows = 5) {
  const h = 92 + rows * 44;
  panel(ctx, x, y, w, h);
  bigText(ctx, 'DAY LOG', x + 26, y + 38, 32, '#ffd166', 'left', null);
  bigText(ctx, `$${state.dayGold}`, x + w - 26, y + 38, 44, '#7bf1a8', 'right', null);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + 24, y + 70); ctx.lineTo(x + w - 24, y + 70); ctx.stroke();
  if (state.log.length === 0) {
    bigText(ctx, 'No fish yet today', x + w / 2, y + 118, 26, '#a8e6ff', 'center', null);
  }
  // Narrow panels (shop) use short names; the name font also shrinks to
  // fit the measured space left of the right-aligned price, so a name
  // can never collide with its price at any panel width.
  const SHORT = {
    'SUNNY PERCH': 'PERCH', 'BLUEGILL BANDIT': 'BLUEGILL', 'CORAL KOI': 'KOI',
    'RAINBOW TROUT': 'TROUT', 'EMERALD PIKE': 'PIKE', 'CRIMSON SALMON': 'SALMON',
    'VIOLET CATFISH': 'CATFISH', 'SILVER STURGEON': 'STURGEON',
    'GOLDEN GOLIATH': 'GOLIATH',
  };
  state.log.slice(0, rows).forEach((entry, i) => {
    const ly = y + 102 + i * 44;
    ctx.fillStyle = entry.color;
    ctx.beginPath(); ctx.arc(x + 38, ly, 12, 0, Math.PI * 2); ctx.fill();
    const priceText = w < 360 ? `$${entry.price}` : `${entry.kg}kg  $${entry.price}`;
    const name = w < 360 ? (SHORT[entry.name] || entry.name) : entry.name;
    ctx.font = 'bold 21px Arial, sans-serif';
    const priceW = ctx.measureText(priceText).width;
    const nameMax = w - 60 - 22 - priceW - 16;
    let size = 21;
    while (size > 14 && ctx.measureText(name).width > nameMax) {
      size -= 1;
      ctx.font = `bold ${size}px Arial, sans-serif`;
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, x + 60, ly);
    ctx.font = 'bold 21px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(priceText, x + w - 22, ly);
  });
  return h;
}

// ------------------------------------------------------------------- screens

// Title = the cover tableau: the King mid-leap on a taut line over the terraces.
export function drawTitleScreen(ctx, state) {
  drawTerraces(ctx, state);
  const king = SPECIES[SPECIES.length - 1];
  const leap = Math.sin(state.animT * 1.5) * 10;
  // Boat sits IN the main lake: hull straddles the 478 surface, ripples
  // hug the hull. The King leaps lower-right, crown clear of the pill.
  drawRipples(ctx, 252, 486, state.animT, false);
  const tip = drawAnglerBoat(ctx, 252, 478, 0.92, state.animT);
  drawRipples(ctx, 884, 492, state.animT, true);
  drawFish(ctx, 884, 492 + leap, 510, -1, king, 0.38, state.animT);
  drawLine(ctx, tip, { x: 671, y: 435 + leap }, 0.86);
  drawParticles(ctx, state);
  drawHud(ctx, state);
  bigText(ctx, 'GOLDEN GOLIATH', W / 2, 158, 96, '#ffd60a');
  // Subtitle pill parked left, clear of the crown (crown peaks ~x817).
  pill(ctx, 84, 198, 520, 52, '#ef476f');
  bigText(ctx, 'HOOK THE SUNFISH KING!', 344, 225, 33, '#ffffff', 'center', '#7f1d2d');
  drawTensionBar(ctx, 44, 662, 400, 0.86);
  pill(ctx, 486, 632, 308, 62, '#06d6a0');
  bigText(ctx, 'PRESS SPACE', 640, 664, 34, '#ffffff', 'center', '#065f46');
  registerButton(state, 'start', 486, 632, 308, 62);
  panel(ctx, 862, 600, 374, 100);
  bigText(ctx, `DAY LOG  $${state.dayGold} / $${state.target}`, 1049, 634, 31, '#7bf1a8', 'center', null);
  bigText(ctx, 'Three lakes. One king.', 1049, 672, 25, '#a8e6ff', 'center', null);
}

export function drawChooseScreen(ctx, state) {
  const surfaceY = drawSpotBackdrop(ctx, state, SPOTS[state.spot].backdrop);
  drawUnderwaterFish(ctx, state, surfaceY);
  drawAnglerBoat(ctx, 780, surfaceY + 66, 0.25, state.animT);
  drawHud(ctx, state);
  panel(ctx, 30, 112, 452, 452);
  bigText(ctx, '1 · CHOOSE SPOT', 62, 146, 32, '#ffd166', 'left', null);
  SPOTS.forEach((spot, i) => {
    const y = 176 + i * 78;
    const active = state.spot === i;
    roundRect(ctx, 54, y, 404, 66, 14);
    ctx.fillStyle = active ? '#ffd60a' : 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = active ? '#ffffff' : 'rgba(255,255,255,0.4)';
    ctx.stroke();
    bigText(ctx, `${i + 1} ${spot.name}`, 76, y + 24, 28, active ? '#073b4c' : '#ffffff', 'left', null);
    bigText(ctx, `${spot.blurb} · ${spot.depth}`, 76, y + 50, 21, active ? '#5a3a1a' : '#a8e6ff', 'left', null);
    registerButton(state, `spot${i}`, 54, y, 404, 66);
  });
  bigText(ctx, '2 · CHOOSE BAIT', 62, 428, 32, '#ffd166', 'left', null);
  BAITS.forEach((bait, i) => {
    const x = 54 + i * 140;
    const active = state.bait === i;
    roundRect(ctx, x, 458, 128, 84, 14);
    ctx.fillStyle = active ? '#06d6a0' : 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = active ? '#ffffff' : 'rgba(255,255,255,0.4)';
    ctx.stroke();
    bigText(ctx, bait.name.split(' ')[0], x + 64, 486, 25, active ? '#073b4c' : '#ffffff', 'center', null);
    bigText(ctx, bait.cost ? `$${bait.cost}` : 'FREE', x + 64, 518, 25, active ? '#065f46' : '#ffd166', 'center', null);
    registerButton(state, `bait${i}`, x, 458, 128, 84);
  });
  pill(ctx, 980, 112, 270, 60, '#ef476f');
  bigText(ctx, 'S · SHOP', 1115, 143, 32, '#ffffff', 'center', '#7f1d2d');
  registerButton(state, 'shop', 980, 112, 270, 60);
  const tod = timeBonus(state.clockMin);
  pill(ctx, 920, 186, 330, 50, tod.golden ? '#ffd60a' : 'rgba(4,47,66,0.88)');
  bigText(ctx, tod.golden ? `${tod.label} · RARE FISH UP!` : 'MIDDAY · COMMON FISH',
    1085, 212, 21, tod.golden ? '#073b4c' : '#a8e6ff', 'center', null);
  drawInstruction(ctx, 'SPACE: CAST!   1/2/3 SPOT   S SHOP   H HELP');
}

export function drawCastScreen(ctx, state) {
  const surfaceY = drawSpotBackdrop(ctx, state, SPOTS[state.spot].backdrop);
  drawUnderwaterFish(ctx, state, surfaceY);
  const aiming = state.phase === 'aim';
  const tip = drawAnglerBoat(ctx, 486, surfaceY + 66, aiming ? 0.15 + state.castPower * 0.5 : 0.55, state.animT);
  if (aiming) {
    // Dotted arc preview of where the cast will land.
    const landX = 560 + state.castPower * 560;
    ctx.fillStyle = '#ffffff';
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const x = lerp(tip.x, landX, t);
      const y = lerp(tip.y, surfaceY + 30, t) - Math.sin(t * Math.PI) * (120 + state.castPower * 130);
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    }
    drawRipples(ctx, landX, surfaceY + 24, state.animT, false);
  } else {
    drawLine(ctx, tip, state.bobber, state.phase === 'bite' ? 0.65 : 0.12);
    drawRipples(ctx, state.bobber.x, surfaceY + 22, state.animT, state.phase === 'bite');
    drawBobber(ctx, state.bobber.x, state.bobber.y, state.phase === 'bite');
    if (state.phase === 'bite') {
      const pulse = 1 + Math.sin(state.animT * 16) * 0.16;
      ctx.fillStyle = '#ef233c';
      ctx.beginPath(); ctx.arc(state.bobber.x + 64, state.bobber.y - 96, 40 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      bigText(ctx, '!', state.bobber.x + 64, state.bobber.y - 94, 58, '#ffffff', 'center', null);
    }
  }
  drawParticles(ctx, state);
  drawHud(ctx, state);
  // Big readable spot / bait / depth / time-of-day panel.
  panel(ctx, 30, 112, 400, 292);
  const spot = SPOTS[state.spot];
  const bait = BAITS[state.bait];
  const tod = timeBonus(state.clockMin);
  bigText(ctx, 'SPOT', 58, 148, 27, '#a8e6ff', 'left', null);
  bigText(ctx, spot.name, 58, 190, 40, '#ffd60a', 'left', null);
  bigText(ctx, 'BAIT', 58, 238, 27, '#a8e6ff', 'left', null);
  bigText(ctx, bait.name, 58, 278, 38, '#7bf1a8', 'left', null);
  bigText(ctx, `DEPTH ${spot.depth}`, 58, 322, 30, '#ffffff', 'left', null);
  // Golden-hour hint: dawn/dusk raise rare & golden species odds.
  pill(ctx, 54, 344, 352, 46, tod.golden ? '#ffd60a' : 'rgba(255,255,255,0.16)');
  bigText(ctx, tod.golden ? `${tod.label} · RARE FISH UP!` : 'MIDDAY · COMMON FISH',
    230, 368, 21, tod.golden ? '#073b4c' : '#a8e6ff', 'center', null);
  drawMeter(ctx, 1172, 170, 72, 330, state.castPower, 'POWER',
    state.castPower > 0.82 ? '#ef233c' : state.castPower > 0.5 ? '#ffd60a' : '#06d6a0');
  if (aiming) drawInstruction(ctx, 'SPACE WHEN THE POWER PEAKS!');
  else if (state.phase === 'bite') drawInstruction(ctx, 'SPACE! HOOK IT NOW!', true);
  else drawInstruction(ctx, 'WAIT FOR THE BIG DIP… THEN SPACE!');
}

export function drawFightScreen(ctx, state) {
  const hooked = state.hooked;
  const surfaceY = drawSpotBackdrop(ctx, state, SPOTS[state.spot].backdrop);
  drawUnderwaterFish(ctx, state, surfaceY);
  const dist = hooked ? hooked.distance : 0.6;
  const fishX = lerp(520, 1020, dist);
  const jumping = hooked && hooked.jumpT > 0;
  const fishY = jumping
    ? surfaceY - 130 - Math.sin((0.9 - hooked.jumpT) / 0.9 * Math.PI) * 120
    : surfaceY + 92 + Math.sin(state.animT * 2.2) * 16;
  const tip = drawAnglerBoat(ctx, 268, surfaceY + 66, 0.35 + (hooked ? hooked.tension * 0.6 : 0.3), state.animT);
  if (hooked) {
    const len = hooked.species.len * (hooked.species.id === 'goliath' ? 1.25 : 1);
    drawFish(ctx, fishX, fishY, len, -1, hooked.species,
      jumping ? 0.55 - (0.9 - hooked.jumpT) * 0.95 : Math.sin(state.animT * 3) * 0.12, state.animT);
    drawLine(ctx, tip, { x: fishX - len * 0.42, y: fishY - 6 }, hooked.tension);
    if (jumping) drawRipples(ctx, fishX, surfaceY + 20, state.animT, true);
    bigText(ctx, hooked.species.name, fishX, Math.max(140, fishY - len * 0.42), 36,
      hooked.species.id === 'goliath' ? '#ffd60a' : '#ffffff');
  }
  drawParticles(ctx, state);
  drawHud(ctx, state);
  if (hooked) {
    drawMeter(ctx, 44, 170, 64, 300, hooked.stamina, 'FISH', '#ef476f');
    drawMeter(ctx, 1172, 170, 64, 300, 1 - dist, 'CLOSE', '#06d6a0');
    drawTensionBar(ctx, 330, 600, 620, hooked.tension);
  }
  drawInstruction(ctx, 'HOLD SPACE TO REEL — EASE OFF IN THE RED!');
}

export function drawCatchScreen(ctx, state) {
  drawDockBackdrop(ctx, state);
  drawHud(ctx, state);
  const c = state.lastCatch;
  panel(ctx, 70, 120, 700, 470, 'rgba(255,251,235,0.97)', '#f59e0b');
  if (!c || !c.record) bigText(ctx, 'YOU CAUGHT!', 420, 168, 38, '#b45309', 'center', null);
  if (c) {
    const len = Math.min(470, c.species.len * 1.45);
    drawFish(ctx, 420, 326, len, 1, c.species, Math.sin(state.animT * 2.4) * 0.05, state.animT);
    bigText(ctx, c.species.name, 420, 452, 52, '#073b4c', 'center', null);
    bigText(ctx, `${c.kg} kg`, 268, 524, 56, '#0a7ea4', 'center', null);
    bigText(ctx, `$${c.price}`, 572, 524, 62, '#1b9e4b', 'center', null);
    if (c.record) {
      pill(ctx, 92, 138, 300, 58, '#ef233c');
      bigText(ctx, 'NEW RECORD!', 242, 168, 32, '#ffffff', 'center', '#7f1d2d');
    }
  }
  drawLogPanel(ctx, state, 824, 120, 402, 5);
  drawParticles(ctx, state);
  drawInstruction(ctx, 'SPACE: KEEP FISHING');
  registerButton(state, 'continue', 70, 120, 700, 470);
}

const GEAR_ICONS = { rod: 'ROD', line: 'LINE', boat: 'BOAT', net: 'NET' };

export function drawShopScreen(ctx, state) {
  drawMarketBackdrop(ctx, state);
  drawHud(ctx, state);
  bigText(ctx, 'DOCK MARKET', 470, 140, 58, '#ffffff');
  SHOP_ITEMS.forEach((item, i) => {
    const x = 44 + (i % 2) * 440;
    const y = 186 + Math.floor(i / 2) * 196;
    const level = state.gear[item.id];
    const price = shopPrice(state, item);
    panel(ctx, x, y, 420, 178, 'rgba(255,251,235,0.97)', '#f59e0b');
    pill(ctx, x + 24, y + 22, 96, 44, '#0a7ea4');
    bigText(ctx, GEAR_ICONS[item.icon], x + 72, y + 45, 24, '#ffffff', 'center', null);
    bigText(ctx, item.name, x + 138, y + 45, 36, '#073b4c', 'left', null);
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p < level ? '#ffd60a' : 'rgba(7,59,76,0.18)';
      ctx.beginPath(); ctx.arc(x + 52 + p * 44, y + 102, 16, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#b45309'; ctx.stroke();
    }
    bigText(ctx, item.effect, x + 24, y + 142, 24, '#5a3a1a', 'left', null);
    if (price === null) {
      bigText(ctx, 'MAX', x + 392, y + 102, 40, '#1b9e4b', 'right', null);
    } else {
      const afford = state.gold >= price;
      pill(ctx, x + 262, y + 76, 134, 54, afford ? '#06d6a0' : '#adb5bd');
      bigText(ctx, `$${price}`, x + 329, y + 104, 34, '#ffffff', 'center', afford ? '#065f46' : '#495057');
      registerButton(state, `buy:${item.id}`, x, y, 420, 178);
    }
  });
  drawLogPanel(ctx, state, 920, 120, 328, 6);
  const dayOver = state.phase === 'dayend' || state.clockMin >= 19 * 60;
  pill(ctx, 920, 560, 328, 72, '#06d6a0');
  bigText(ctx, dayOver ? 'NEXT DAY ▶' : 'BACK TO LAKE', 1084, 597, 33, '#ffffff', 'center', '#065f46');
  registerButton(state, dayOver ? 'nextday' : 'back', 920, 560, 328, 72);
  bigText(ctx, 'Click a card to buy · S or ESC to leave', 470, 618, 26, '#ffffff');
}

export function drawDayEndScreen(ctx, state) {
  drawMarketBackdrop(ctx, state);
  drawHud(ctx, state);
  const win = state.dayGold >= state.target;
  panel(ctx, 290, 130, 700, 420);
  bigText(ctx, win ? 'TARGET SMASHED!' : 'THE KING GOT AWAY…', 640, 196, 52,
    win ? '#7bf1a8' : '#ff8fa3', 'center', null);
  bigText(ctx, `DAY ${state.day} LOG`, 640, 262, 32, '#a8e6ff', 'center', null);
  bigText(ctx, `$${state.dayGold}`, 640, 336, 96, '#ffd60a', 'center', null);
  bigText(ctx, `of $${state.target} target · ${state.caughtToday} fish caught`, 640, 410, 32, '#ffffff', 'center', null);
  pill(ctx, 360, 452, 260, 66, '#ef476f');
  bigText(ctx, 'S · SHOP', 490, 486, 32, '#ffffff', 'center', '#7f1d2d');
  registerButton(state, 'shop', 360, 452, 260, 66);
  pill(ctx, 660, 452, 260, 66, '#06d6a0');
  bigText(ctx, 'NEXT DAY ▶', 790, 486, 32, '#ffffff', 'center', '#065f46');
  registerButton(state, 'nextday', 660, 452, 260, 66);
  drawInstruction(ctx, win ? 'The dock cheers your name!' : 'Tomorrow the terraces refill…');
}

export function drawOverlays(ctx, state) {
  if (state.messageT > 0 && state.message) {
    const w = Math.min(1100, 70 + state.message.length * 19);
    pill(ctx, (W - w) / 2, 108, w, 54, '#ffd60a');
    bigText(ctx, state.message, W / 2, 136, 29, '#073b4c', 'center', null);
  }
  if (state.help) {
    ctx.fillStyle = 'rgba(4,47,66,0.72)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, 240, 96, 800, 520);
    bigText(ctx, 'HOW TO FISH', 640, 152, 48, '#ffd60a', 'center', null);
    const lines = [
      '1/2/3 — pick a lake tier (deeper = bigger fish)',
      'SPACE — start the cast, SPACE again at peak power',
      'Watch the bobber: nibbles lie, the BIG DIP is real',
      'SPACE on the dip to hook — too soon or late, it is gone',
      'HOLD SPACE to reel. Red tension snaps the line!',
      'Ease off when the fish runs and jumps',
      'S — dock market: rod, line, boat, net upgrades',
      'DAWN (6-9) & DUSK (16-19): rare fish bite far more!',
      'Beat the DAY TARGET before dark. The Golden',
      'Goliath, king of the Deep Gold, pays a fortune.',
      'H help · P pause · R restart · mouse works too',
    ];
    lines.forEach((line, i) => {
      bigText(ctx, line, 640, 210 + i * 38, 27, '#ffffff', 'center', null);
    });
  } else if (state.paused) {
    ctx.fillStyle = 'rgba(4,47,66,0.6)';
    ctx.fillRect(0, 0, W, H);
    bigText(ctx, 'PAUSED', 640, 340, 84, '#ffffff');
    bigText(ctx, 'P to resume', 640, 416, 32, '#a8e6ff');
  }
}

export function drawScene(ctx, state) {
  state.buttons = [];
  switch (state.phase) {
    case 'title': drawTitleScreen(ctx, state); break;
    case 'choose': drawChooseScreen(ctx, state); break;
    case 'aim': case 'cast': case 'wait': case 'bite':
      drawCastScreen(ctx, state); break;
    case 'fight': drawFightScreen(ctx, state); break;
    case 'catch': drawCatchScreen(ctx, state); break;
    case 'shop': drawShopScreen(ctx, state); break;
    case 'dayend': drawDayEndScreen(ctx, state); break;
    default: drawTitleScreen(ctx, state);
  }
  drawOverlays(ctx, state);
}
