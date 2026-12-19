// All sound is synthesized with WebAudio: engine, wind, rain, warnings,
// radio blips and chimes. No audio files, nothing fetched.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws + sub sine through a throttle-tracking filter.
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 420;
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
    this.engFilter.connect(this.engGain).connect(this.master);
    this.oscA = ctx.createOscillator(); this.oscA.type = 'sawtooth';
    this.oscB = ctx.createOscillator(); this.oscB.type = 'square';
    this.oscSub = ctx.createOscillator(); this.oscSub.type = 'sine';
    for (const o of [this.oscA, this.oscB, this.oscSub]) {
      o.connect(this.engFilter); o.start();
    }

    // Wind / rain: looped noise buffer through bandpass + lowpass.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;      // pinkish
      data[i] = last * 1.6;
    }
    this.noiseBuf = buf;
    const mkNoise = (type, freq) => {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = type; filt.frequency.value = freq;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(filt).connect(gain).connect(this.master);
      src.start();
      return { filt, gain };
    };
    this.wind = mkNoise('bandpass', 700);
    this.rain = mkNoise('highpass', 2600);
    this.started = true;
  }
  update(f, weather, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = active && !this.muted;
    const rpm = f ? f.rpm : 0;
    const base = 42 + rpm * 118;
    this.oscA.frequency.setTargetAtTime(base, t, 0.06);
    this.oscB.frequency.setTargetAtTime(base * 1.5 + 3, t, 0.06);
    this.oscSub.frequency.setTargetAtTime(base * 0.5, t, 0.06);
    this.engFilter.frequency.setTargetAtTime(320 + rpm * 1500, t, 0.08);
    this.engGain.gain.setTargetAtTime(on ? 0.05 + rpm * 0.13 : 0, t, 0.09);
    const windAmt = f ? Math.min(0.34, Math.max(0, (f.speed - 18)) * 0.006) : 0;
    this.wind.gain.gain.setTargetAtTime(on ? windAmt : 0, t, 0.15);
    this.wind.filt.frequency.setTargetAtTime(480 + (f ? f.speed * 14 : 0), t, 0.2);
    this.rain.gain.gain.setTargetAtTime(
      on && weather === 'storm' ? 0.085 : 0, t, 0.4);
  }
  blip(freq = 880, dur = 0.09, type = 'sine', vol = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  radio() { this.blip(1320, 0.07, 'sine', 0.1); this.blip(990, 0.09, 'sine', 0.1, 0.09); }
  ringChime(n) {
    const scale = [659, 740, 831, 988, 1109, 1245, 1397, 1568];
    this.blip(scale[Math.min(n, 7)], 0.34, 'triangle', 0.22);
    this.blip(scale[Math.min(n, 7)] * 2, 0.22, 'sine', 0.07, 0.02);
  }
  stallHorn() { this.blip(740, 0.16, 'square', 0.055); }
  gearClunk() { this.blip(120, 0.18, 'sine', 0.3); this.blip(70, 0.24, 'sine', 0.3, 0.05); }
  thud(hard) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = hard ? 300 : 520;
    const g = ctx.createGain();
    g.gain.setValueAtTime(hard ? 0.6 : 0.32, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.4);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0); src.stop(t0 + 0.45);
  }
  thunder() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.4;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 160;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 2.2);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0); src.stop(t0 + 2.4);
  }
  fanfare() {
    [523, 659, 784, 1047].forEach((n, i) =>
      this.blip(n, 0.42, 'triangle', 0.2, i * 0.13));
  }
}
