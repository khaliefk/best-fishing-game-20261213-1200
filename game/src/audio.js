// Tiny WebAudio synth: no audio files, everything is oscillators and filtered noise.
let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
export function unlockAudio() { ensure(); }

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.14, freq = 900, delay = 0) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}

export const sfx = {
  cast()   { noise(0.35, 0.10, 2400); tone(520, 0.3, 'sine', 0.05, 980); },
  splash() { noise(0.28, 0.18, 1100); tone(300, 0.18, 'sine', 0.08, 140); },
  nibble() { tone(880, 0.09, 'triangle', 0.10); },
  bite()   { tone(1240, 0.12, 'square', 0.10); tone(1560, 0.16, 'square', 0.10, null, 0.1); },
  hook()   { tone(700, 0.15, 'triangle', 0.14, 1150); noise(0.15, 0.1, 1600); },
  reel()   { tone(1900 + Math.random() * 500, 0.03, 'square', 0.025); },
  surge()  { tone(220, 0.3, 'sawtooth', 0.07, 160); noise(0.3, 0.12, 800); },
  snap()   { tone(1500, 0.1, 'square', 0.14, 300); noise(0.2, 0.14, 3000); },
  escape() { tone(600, 0.35, 'sine', 0.12, 240); },
  steal()  { tone(980, 0.2, 'triangle', 0.12, 420); tone(420, 0.25, 'triangle', 0.1, 260, 0.16); },
  caught() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.14, null, i * 0.09)); },
  coin()   { tone(1320, 0.1, 'square', 0.08); tone(1760, 0.22, 'square', 0.08, null, 0.08); },
  buy()    { [784, 988, 1318].forEach((f, i) => tone(f, 0.16, 'triangle', 0.12, null, i * 0.07)); },
  denied() { tone(200, 0.22, 'square', 0.09, 150); },
  day()    { [392, 523, 659].forEach((f, i) => tone(f, 0.3, 'sine', 0.12, null, i * 0.14)); },
  win()    { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, null, i * 0.13)); },
};
