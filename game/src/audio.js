// audio.js — every sound is synthesized with WebAudio; no audio files.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.lastClick = 0;
  }

  // Browsers only allow audio after a user gesture; call on first input.
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain = 0.2, cutoff = 1200, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    src.connect(filter).connect(amp).connect(this.ctx.destination);
    src.start(t0);
  }

  castWhoosh() { this.noise(0.35, 0.1, 2400); }
  splash(big = false) { this.noise(big ? 0.7 : 0.4, big ? 0.32 : 0.2, big ? 700 : 1100); }
  plip() { this.tone(620, 0.12, 'sine', 0.18, 240); }
  nibble() { this.tone(880, 0.07, 'triangle', 0.1, 660); }
  biteAlarm() { this.tone(1180, 0.14, 'square', 0.12); this.tone(1180, 0.14, 'square', 0.12, null, 0.16); }
  hookSet() { this.tone(300, 0.18, 'triangle', 0.2, 720); this.splash(false); }

  reelClick() {
    const now = performance.now();
    if (now - this.lastClick < 70) return;
    this.lastClick = now;
    this.tone(1500 + Math.random() * 500, 0.03, 'square', 0.05);
  }

  lineSnap() {
    this.noise(0.25, 0.3, 4000);
    this.tone(1400, 0.4, 'sawtooth', 0.14, 180);
  }

  coin() {
    this.tone(1320, 0.1, 'square', 0.1);
    this.tone(1760, 0.22, 'square', 0.1, null, 0.09);
  }

  catchFanfare(royal = false) {
    const notes = royal ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.18, null, i * 0.11));
    this.splash(true);
  }

  dayEnd(win) {
    const notes = win ? [392, 523, 659, 784] : [392, 370, 330, 262];
    notes.forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.16, null, i * 0.16));
  }
}
