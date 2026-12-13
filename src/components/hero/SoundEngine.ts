export type KeySoundKind = 'alpha' | 'space' | 'shift' | 'bang' | 'enter';

/**
 * Pure Web Audio API procedural mechanical switch & surreal finale synthesizer.
 * Zero external audio assets; auto-unlocks cleanly on first pointer/key gesture.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public unlock = (): boolean => {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx.state === 'running';
  };

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isActive(): boolean {
    return !this.muted && this.ctx?.state === 'running';
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.015));
    }
    return buf;
  }

  /**
   * Plays a tactile PBT mechanical switch downstroke + subtle spring upstroke.
   */
  public playKeyStroke(kind: KeySoundKind, stepPitchBoost = 0): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Tactile stem click (filtered noise transient)
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = kind === 'space' ? 1400 : kind === 'enter' ? 1650 : 2400 + stepPitchBoost * 200;
      bp.Q.value = 1.6;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(kind === 'enter' ? 0.34 : 0.22, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

      noise.connect(bp).connect(nGain).connect(this.ctx.destination);
      noise.start(now);
    }

    // 2. Resonant PBT housing "thock"
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq =
      kind === 'space'
        ? 112
        : kind === 'enter'
          ? 128
          : kind === 'bang'
            ? 195 + stepPitchBoost * 24
            : 168;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.075);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(kind === 'enter' ? 0.42 : 0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);

    // 3. Subtle upstroke return click (~95ms later)
    if (this.noiseBuffer && kind !== 'enter') {
      const up = this.ctx.createBufferSource();
      up.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2800;
      const uGain = this.ctx.createGain();
      uGain.gain.setValueAtTime(0.07, now + 0.095);
      uGain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);
      up.connect(hp).connect(uGain).connect(this.ctx.destination);
      up.start(now + 0.095);
    }

    if (kind === 'enter') {
      this.playSurrealFinaleChord(now + 0.04);
    }
  }

  private playSurrealFinaleChord(startTime: number): void {
    if (!this.ctx) return;

    // Sub-bass cinematic bloom
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, startTime);
    sub.frequency.exponentialRampToValueAtTime(42, startTime + 1.4);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.001, startTime);
    subGain.gain.linearRampToValueAtTime(0.32, startTime + 0.08);
    subGain.gain.exponentialRampToValueAtTime(0.001, startTime + 1.6);
    sub.connect(subGain).connect(this.ctx.destination);
    sub.start(startTime);
    sub.stop(startTime + 1.65);

    // Shimmering dreamy major-9 chord swell (C5, G5, B5, D6, E6)
    const freqs = [523.25, 783.99, 987.77, 1174.66, 1318.51];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f * 0.995, startTime + idx * 0.045);
      osc.frequency.linearRampToValueAtTime(f, startTime + 0.8);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, startTime);
      lp.frequency.exponentialRampToValueAtTime(4200, startTime + 0.9);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, startTime + idx * 0.045);
      g.gain.linearRampToValueAtTime(0.055, startTime + idx * 0.045 + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0008, startTime + 2.4);

      osc.connect(lp).connect(g).connect(this.ctx.destination);
      osc.start(startTime + idx * 0.045);
      osc.stop(startTime + 2.45);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
