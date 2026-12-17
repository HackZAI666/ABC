export class Sound {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfx!: GainNode;
  music!: GainNode;
  noise!: AudioBuffer;
  eng?: { o1: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode };
  siren?: { o: OscillatorNode; g: GainNode; l: OscillatorNode };
  musicOn = true;
  seq = 0;
  timer: number | undefined;
  muted = false;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    } catch {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(c.destination);
    this.sfx = c.createGain();
    this.sfx.connect(this.master);
    this.music = c.createGain();
    this.music.gain.value = 0.11;
    this.music.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // engine
    const o1 = c.createOscillator(),
      o2 = c.createOscillator(),
      g = c.createGain(),
      f = c.createBiquadFilter();
    o1.type = 'sawtooth';
    o2.type = 'square';
    f.type = 'lowpass';
    f.frequency.value = 500;
    g.gain.value = 0;
    o1.connect(f);
    o2.connect(f);
    f.connect(g);
    g.connect(this.sfx);
    o1.start();
    o2.start();
    this.eng = { o1, o2, g, f };
    // siren
    const so = c.createOscillator(),
      sg = c.createGain(),
      sl = c.createOscillator(),
      slg = c.createGain();
    so.type = 'triangle';
    so.frequency.value = 900;
    sl.frequency.value = 1.6;
    slg.gain.value = 250;
    sl.connect(slg);
    slg.connect(so.frequency);
    sg.gain.value = 0;
    so.connect(sg);
    sg.connect(this.sfx);
    so.start();
    sl.start();
    this.siren = { o: so, g: sg, l: sl };
    this.timer = window.setInterval(() => this.tick(), 220);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.value = m ? 0 : 0.8;
  }

  private burst(dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'lowpass', sweepTo?: number) {
    const c = this.ctx;
    if (!c || vol <= 0.001) return;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, c.currentTime);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, c.currentTime + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.sfx);
    s.start(0, Math.random());
    s.stop(c.currentTime + dur + 0.05);
  }
  private tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: number) {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + dur);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g);
    g.connect(this.sfx);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  }

  shot(kind: string, vol = 1) {
    switch (kind) {
      case 'pistol':
        this.burst(0.12, 3000, 1, 0.5 * vol, 'lowpass', 400);
        this.tone(220, 0.08, 0.2 * vol, 'square', 60);
        break;
      case 'smg':
        this.burst(0.08, 3500, 1, 0.4 * vol, 'lowpass', 600);
        break;
      case 'shotgun':
        this.burst(0.3, 2500, 1, 0.9 * vol, 'lowpass', 200);
        this.tone(120, 0.2, 0.3 * vol, 'sawtooth', 40);
        break;
      case 'rifle':
        this.burst(0.11, 2800, 1, 0.5 * vol, 'lowpass', 300);
        this.tone(160, 0.07, 0.2 * vol, 'square', 70);
        break;
      case 'sniper':
        this.burst(0.5, 3000, 1, 1 * vol, 'lowpass', 150);
        this.tone(90, 0.35, 0.4 * vol, 'sawtooth', 30);
        break;
      case 'rpg':
        this.burst(0.6, 1200, 1, 0.7 * vol, 'bandpass', 300);
        break;
      default:
        this.burst(0.06, 1500, 1, 0.3 * vol);
    }
  }
  boom(vol = 1) {
    this.burst(1.6, 900, 1, 1.4 * vol, 'lowpass', 40);
    this.tone(70, 0.9, 0.6 * vol, 'sine', 25);
  }
  hit(vol = 1) {
    this.burst(0.05, 1800, 4, 0.3 * vol, 'bandpass');
  }
  crash(v: number) {
    const k = Math.min(1, v / 25);
    this.burst(0.25 + k * 0.3, 1400, 1, 0.3 + k * 0.7, 'lowpass', 120);
    if (k > 0.3) this.tone(300, 0.15, 0.2 * k, 'square', 80);
  }
  horn() {
    this.tone(392, 0.35, 0.18, 'sawtooth');
    this.tone(494, 0.35, 0.14, 'sawtooth');
  }
  pickup() {
    this.tone(660, 0.08, 0.2, 'square');
    setTimeout(() => this.tone(990, 0.12, 0.2, 'square'), 70);
  }
  ui() {
    this.tone(520, 0.06, 0.15, 'triangle');
  }
  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 0.22, 'triangle'), i * 120));
  }
  fail() {
    [330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, 0.25, 'sawtooth'), i * 160));
  }
  reload() {
    this.burst(0.05, 2000, 3, 0.25, 'highpass');
    setTimeout(() => this.burst(0.07, 1500, 3, 0.3, 'highpass'), 350);
  }
  step() {
    this.burst(0.04, 400, 1, 0.05);
  }

  engine(on: boolean, rpm: number, load: number, air = false) {
    if (!this.ctx || !this.eng) return;
    const t = this.ctx.currentTime;
    const e = this.eng;
    const f = air ? 60 + rpm * 90 : 38 + rpm * 110;
    e.o1.frequency.setTargetAtTime(f, t, 0.05);
    e.o2.frequency.setTargetAtTime(f * (air ? 1.01 : 0.5), t, 0.05);
    e.f.frequency.setTargetAtTime(250 + rpm * 900 + load * 500, t, 0.05);
    e.g.gain.setTargetAtTime(on ? 0.05 + load * 0.05 : 0, t, 0.1);
  }
  sirenVol(v: number) {
    if (!this.ctx || !this.siren) return;
    this.siren.g.gain.setTargetAtTime(v * 0.05, this.ctx.currentTime, 0.2);
  }

  // tiny synthwave loop
  private tick() {
    const c = this.ctx;
    if (!c || !this.musicOn || this.muted) return;
    const bass = [55, 55, 82.4, 55, 65.4, 65.4, 98, 73.4];
    const arp = [220, 262, 330, 392, 330, 262];
    const s = this.seq++;
    const b = bass[(s >> 1) % 8];
    const t0 = c.currentTime;
    const play = (f: number, d: number, v: number, type: OscillatorType) => {
      const o = c.createOscillator(),
        g = c.createGain(),
        fl = c.createBiquadFilter();
      fl.type = 'lowpass';
      fl.frequency.value = 1400;
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(v, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
      o.connect(fl);
      fl.connect(g);
      g.connect(this.music);
      o.start(t0);
      o.stop(t0 + d + 0.02);
    };
    if (s % 2 === 0) play(b, 0.4, 0.6, 'sawtooth');
    play(arp[s % 6] * (((s >> 3) % 2) + 1), 0.22, 0.25, 'square');
    if (s % 8 === 0) play(b * 4, 1.6, 0.22, 'triangle');
  }
}
export const sound = new Sound();
