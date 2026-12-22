/** Procedural Web Audio sound effects and music: no audio files to download. */

export type Sfx = 'click' | 'switch' | 'deliver' | 'combo' | 'wrong' | 'break' | 'spawn' | 'scan' | 'win' | 'lose' | 'tick' | 'star' | 'rewind';

const NOTE = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private wantMusic = false;
  /** reasons audio is currently held silent (ad, pause, hidden tab) */
  private holds = new Set<string>();

  soundOn = true;
  musicOn = true;
  /** CrazyGames `muteAudio` setting: overrides the in-game toggles */
  platformMuted = false;

  /** Must be called from a user gesture (browsers block audio until then). */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || (window as any).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.sfxBus = this.ctx.createGain();
        this.musicBus = this.ctx.createGain();
        this.sfxBus.connect(this.master);
        this.musicBus.connect(this.master);
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 0.4;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.apply();
      }
      if (this.ctx.state === 'suspended' && this.holds.size === 0) void this.ctx.resume();
      if (this.wantMusic) this.startMusic();
    } catch {
      this.ctx = null;
    }
  }

  apply(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.platformMuted ? 0 : 0.8, t, 0.02);
    this.sfxBus.gain.setTargetAtTime(this.soundOn ? 1 : 0, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.musicOn ? 0.32 : 0, t, 0.05);
  }

  /** Silence everything for a reason (ad, pause...). Released with `release`. */
  hold(reason: string): void {
    this.holds.add(reason);
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  release(reason: string): void {
    this.holds.delete(reason);
    if (this.ctx && this.holds.size === 0 && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private env(start: number, attack: number, decay: number, peak: number): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
    return g;
  }

  private tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, bus: GainNode, slideTo?: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    const g = this.env(start, 0.008, dur, vol);
    o.connect(g).connect(bus);
    o.start(start);
    o.stop(start + dur + 0.05);
  }

  private noiseHit(start: number, dur: number, vol: number, freq: number): void {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = this.env(start, 0.005, dur, vol);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(start);
    s.stop(start + dur + 0.05);
  }

  play(name: Sfx, pitch = 0): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.soundOn || this.platformMuted) return;
    const t = this.ctx.currentTime + 0.005;
    const b = this.sfxBus;
    const p = Math.pow(2, pitch / 12);
    switch (name) {
      case 'click':
        this.tone(660, t, 0.06, 'triangle', 0.25, b, 880);
        break;
      case 'switch':
        this.noiseHit(t, 0.04, 0.25, 2500);
        this.tone(520, t, 0.05, 'square', 0.08, b, 700);
        break;
      case 'deliver':
        [72, 76, 79].forEach((n, i) => this.tone(NOTE(n) * p, t + i * 0.06, 0.12, 'triangle', 0.22, b));
        break;
      case 'combo':
        [79, 84, 88, 91].forEach((n, i) => this.tone(NOTE(n), t + i * 0.05, 0.1, 'square', 0.08, b));
        break;
      case 'wrong':
        this.tone(200, t, 0.28, 'sawtooth', 0.18, b, 100);
        this.tone(150, t + 0.03, 0.25, 'square', 0.08, b, 90);
        break;
      case 'break':
        this.noiseHit(t, 0.25, 0.5, 3000);
        this.noiseHit(t + 0.05, 0.2, 0.3, 6000);
        break;
      case 'spawn':
        this.tone(300, t, 0.07, 'sine', 0.08, b, 420);
        break;
      case 'scan':
        this.tone(900, t, 0.18, 'sine', 0.12, b, 1600);
        break;
      case 'tick':
        this.tone(1200, t, 0.03, 'square', 0.05, b);
        break;
      case 'star':
        this.tone(NOTE(84 + pitch), t, 0.25, 'triangle', 0.25, b);
        break;
      case 'rewind':
        this.tone(900, t, 0.35, 'sawtooth', 0.08, b, 200);
        break;
      case 'win':
        [72, 76, 79, 84, 79, 84].forEach((n, i) => this.tone(NOTE(n), t + i * 0.1, 0.18, 'triangle', 0.22, b));
        break;
      case 'lose':
        [67, 63, 60, 55].forEach((n, i) => this.tone(NOTE(n), t + i * 0.16, 0.25, 'triangle', 0.2, b));
        break;
    }
  }

  // ------- music: a small looping tune scheduled ahead of time -------
  startMusic(): void {
    this.wantMusic = true;
    if (!this.ctx || this.musicTimer !== null) return;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.schedule(), 100);
  }

  stopMusic(): void {
    this.wantMusic = false;
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextNoteTime < ctx.currentTime) this.nextNoteTime = ctx.currentTime + 0.05;
    const beat = 60 / 112 / 2; // eighth notes at 112 bpm
    const bass = [48, 48, 55, 55, 45, 45, 52, 52, 41, 41, 48, 48, 43, 43, 50, 47];
    const lead = [72, 0, 76, 79, 0, 76, 74, 0, 72, 0, 69, 72, 0, 74, 76, 0, 77, 0, 76, 74, 0, 72, 69, 0, 67, 0, 69, 72, 0, 74, 72, 0];
    while (this.nextNoteTime < ctx.currentTime + 0.35) {
      const t = this.nextNoteTime;
      const s = this.step;
      if (s % 2 === 0) this.tone(NOTE(bass[(s / 2) % bass.length]), t, beat * 1.6, 'triangle', 0.35, this.musicBus);
      const n = lead[s % lead.length];
      if (n && (s >> 5) % 2 === 1) this.tone(NOTE(n), t, beat * 0.9, 'square', 0.06, this.musicBus);
      if (s % 4 === 2) {
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 7000;
        const g = this.env(t, 0.002, 0.05, 0.12);
        src.connect(f).connect(g).connect(this.musicBus);
        src.start(t);
        src.stop(t + 0.08);
      }
      this.nextNoteTime += beat;
      this.step++;
    }
  }
}
