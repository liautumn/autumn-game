export type SoundKind =
  | 'paint'
  | 'erase'
  | 'gun'
  | 'sniper'
  | 'bow'
  | 'shuriken'
  | 'explosion'
  | 'flame'
  | 'magic'
  | 'frog'
  | 'slip'
  | 'slash'
  | 'bite'
  | 'roar'
  | 'start'
  | 'victory';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayed = new Map<SoundKind, number>();
  private activeVoices = 0;
  private readonly maxVoices = 16;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  play(kind: SoundKind): void {
    if (this.muted) return;
    const nowMs = performance.now();
    const cooldown = this.getCooldownMs(kind);
    const prev = this.lastPlayed.get(kind) ?? 0;
    if (nowMs - prev < cooldown) return;
    if (this.activeVoices >= this.maxVoices) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.lastPlayed.set(kind, nowMs);
    const t = ctx.currentTime;

    switch (kind) {
      case 'paint':
        this.tone(ctx, t, 'sine', 420 + Math.random() * 140, 620 + Math.random() * 120, 0.055, 0.05);
        break;
      case 'erase':
        this.tone(ctx, t, 'triangle', 260, 140, 0.06, 0.05);
        break;
      case 'gun':
        this.noiseBurst(ctx, t, 0.055, 1600, 0.05);
        this.tone(ctx, t, 'square', 280, 90, 0.05, 0.035);
        break;
      case 'sniper':
        this.noiseBurst(ctx, t, 0.14, 2400, 0.09);
        this.tone(ctx, t, 'sawtooth', 520, 75, 0.13, 0.07);
        break;
      case 'bow':
        this.tone(ctx, t, 'triangle', 320, 680, 0.07, 0.045);
        break;
      case 'shuriken':
        this.tone(ctx, t, 'sine', 950, 1450, 0.05, 0.035);
        break;
      case 'explosion':
        this.noiseBurst(ctx, t, 0.34, 480, 0.14);
        this.tone(ctx, t, 'sine', 140, 32, 0.32, 0.13);
        break;
      case 'flame':
        this.noiseBurst(ctx, t, 0.12, 720, 0.035);
        break;
      case 'magic':
        this.tone(ctx, t, 'sine', 520, 1080, 0.16, 0.06);
        this.tone(ctx, t + 0.04, 'triangle', 760, 1340, 0.14, 0.04);
        break;
      case 'frog':
        this.tone(ctx, t, 'sawtooth', 165, 290, 0.09, 0.055);
        this.tone(ctx, t + 0.1, 'sawtooth', 195, 340, 0.09, 0.05);
        break;
      case 'slip':
        this.tone(ctx, t, 'sine', 300, 950, 0.18, 0.07);
        break;
      case 'slash':
        this.noiseBurst(ctx, t, 0.06, 2800, 0.045);
        break;
      case 'bite':
        this.tone(ctx, t, 'square', 180, 90, 0.05, 0.04);
        break;
      case 'roar':
        this.tone(ctx, t, 'sawtooth', 130, 68, 0.28, 0.08);
        this.noiseBurst(ctx, t, 0.26, 650, 0.06);
        break;
      case 'start':
        this.tone(ctx, t, 'triangle', 392, 392, 0.1, 0.08);
        this.tone(ctx, t + 0.1, 'triangle', 523.25, 523.25, 0.16, 0.09);
        break;
      case 'victory':
        this.tone(ctx, t, 'triangle', 523.25, 523.25, 0.11, 0.08);
        this.tone(ctx, t + 0.11, 'triangle', 659.25, 659.25, 0.11, 0.08);
        this.tone(ctx, t + 0.22, 'triangle', 783.99, 783.99, 0.22, 0.1);
        break;
    }
  }

  private getCooldownMs(kind: SoundKind): number {
    switch (kind) {
      case 'paint':
      case 'erase':
        return 42;
      case 'gun':
      case 'bow':
      case 'shuriken':
      case 'slash':
      case 'bite':
        return 55;
      case 'flame':
        return 110;
      case 'explosion':
        return 90;
      case 'sniper':
      case 'magic':
      case 'frog':
      case 'slip':
      case 'roar':
        return 120;
      default:
        return 50;
    }
  }

  private tone(
    ctx: AudioContext,
    startTime: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number
  ): void {
    this.activeVoices++;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }

  private noiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    cutoffHz: number,
    gainPeak: number
  ): void {
    this.activeVoices++;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
  }
}
