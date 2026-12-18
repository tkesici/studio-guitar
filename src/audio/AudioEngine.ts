import { TUNINGS, type TuningKey } from '../theory/tunings';
import type { AmpParams } from './AmpPresets';
import { EffectsRack } from './EffectsRack';

interface ActiveVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

export type StrumDirection = 'down' | 'up';

export interface AudioEngineCallbacks {
  onPowerChange?: (isPowered: boolean) => void;
  onVisualPluck?: (stringIdx: number, fret: number, midiNote: number) => void;
  onRecordEvent?: (
    stringIdx: number,
    fret: number,
    velocity: number,
    palmMute: boolean,
    extraOffsetMs?: number
  ) => void;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private effectsRack: EffectsRack | null = null;
  public isReady = false;
  public isPowered = false;

  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly activeVoices: Array<ActiveVoice | null> = [null, null, null, null, null, null];

  private tuning: TuningKey = 'standard';
  private palmMute = false;
  private ampParams: AmpParams = {
    gain: 12,
    tone: 74,
    reverb: 26,
    delayTime: 320,
    delayMix: 10,
    master: 80,
    isAcoustic: false,
    midScoop: 0,
  };

  private callbacks: AudioEngineCallbacks = {};

  public setCallbacks(callbacks: AudioEngineCallbacks): void {
    this.callbacks = callbacks;
  }

  public setTuning(tuning: TuningKey): void {
    this.tuning = tuning;
  }

  public setPalmMute(palmMute: boolean): void {
    this.palmMute = palmMute;
  }

  public updateAmpParams(params: AmpParams): void {
    this.ampParams = { ...params };
    if (this.isReady && this.effectsRack) {
      this.effectsRack.updateParams(this.ampParams);
    }
  }

  public getOutputLevel(): number {
    if (!this.isReady || !this.isPowered || !this.effectsRack) return 0;
    return this.effectsRack.getOutputLevel();
  }

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.isPowered) {
        this.isPowered = true;
        this.callbacks.onPowerChange?.(true);
      }
      return;
    }

    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioContextClass();
      this.effectsRack = new EffectsRack(this.ctx);

      this.isReady = true;
      this.isPowered = true;
      this.effectsRack.updateParams(this.ampParams);
      this.callbacks.onPowerChange?.(true);
    } catch (err) {
      console.error('Web Audio initialization error:', err);
    }
  }

  /**
   * Toggle physical amp power switch (initializes or suspends/resumes AudioContext with subtle mechanical switch click)
   */
  public togglePower(): boolean {
    if (!this.ctx) {
      this.init();
      this.playSwitchThump(true);
      return this.isPowered;
    }

    if (this.isPowered) {
      this.isPowered = false;
      this.stopAllVoices();
      void this.ctx.suspend();
      this.callbacks.onPowerChange?.(false);
    } else {
      this.isPowered = true;
      void this.ctx.resume().then(() => {
        this.playSwitchThump(true);
      });
      this.callbacks.onPowerChange?.(true);
    }
    return this.isPowered;
  }

  private stopAllVoices(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < this.activeVoices.length; i++) {
      const v = this.activeVoices[i];
      if (v) {
        try {
          v.gain.gain.setValueAtTime(0.0001, now);
          v.src.stop(now + 0.01);
        } catch {
          // Ignore stopped source
        }
        this.activeVoices[i] = null;
      }
    }
  }

  private playSwitchThump(poweringOn: boolean): void {
    if (!this.ctx || !this.isReady) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(poweringOn ? 95 : 65, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.045);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Karplus-Strong Plucked String Synthesis into AudioBuffer
   * Cached by (midiNote, palmMute, isAcoustic) for zero-glitch polyphony
   */
  private getPluckedBuffer(midiNote: number, palmMute: boolean, isAcoustic: boolean): AudioBuffer {
    if (!this.ctx) {
      throw new Error('AudioContext not initialized');
    }

    const cacheKey = `${midiNote}_${palmMute ? 1 : 0}_${isAcoustic ? 1 : 0}`;
    const cached = this.bufferCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const sampleRate = this.ctx.sampleRate;
    const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
    const duration = palmMute ? 0.42 : (isAcoustic ? 3.2 : 3.6);
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);

    const N = Math.max(2, Math.round(sampleRate / freq));
    const ring = new Float32Array(N);

    // Initial excitation burst (filtered noise simulating pick pluck)
    let prevNoise = 0;
    const brightness = palmMute ? 0.25 : (isAcoustic ? 0.55 : 0.72);
    for (let i = 0; i < N; i++) {
      const white = Math.random() * 2 - 1;
      prevNoise = prevNoise * (1 - brightness) + white * brightness;
      ring[i] = prevNoise;
    }

    // Decay factor tuned by pitch so high notes don't die too fast and low notes ring naturally
    const baseDecay = palmMute ? 0.968 : (isAcoustic ? 0.9945 : 0.9968);
    const pitchComp = Math.min(0.0025, (freq / 1200) * 0.002);
    const decay = Math.min(0.9985, baseDecay + pitchComp);

    let ptr = 0;
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const current = ring[ptr];
      const next = ring[(ptr + 1) % N];
      let avg = (current + next) * 0.5 * decay;
      if (palmMute) {
        avg = avg * 0.72 + lastOut * 0.28;
      }
      ring[ptr] = avg;
      lastOut = avg;
      output[i] = current;
      ptr = (ptr + 1) % N;
    }

    // Smooth fade-out on last 40ms to prevent clicks
    const fadeSamples = Math.min(length, Math.floor(sampleRate * 0.04));
    for (let i = 0; i < fadeSamples; i++) {
      output[length - 1 - i] *= i / fadeSamples;
    }

    if (this.bufferCache.size > 260) {
      const firstKey = this.bufferCache.keys().next().value;
      if (firstKey !== undefined) {
        this.bufferCache.delete(firstKey);
      }
    }
    this.bufferCache.set(cacheKey, buffer);
    return buffer;
  }

  /**
   * Pluck a specific string (0 = High E ... 5 = Low E) at a given fret
   */
  public pluckString(
    stringIdx: number,
    fret: number,
    velocity = 0.85,
    scheduleTime: number | null = null,
    customPalmMute: boolean | null = null
  ): void {
    this.init();
    if (!this.isReady || !this.ctx || !this.effectsRack || fret < 0) return;

    const now = scheduleTime !== null ? scheduleTime : this.ctx.currentTime;
    const midiNote = TUNINGS[this.tuning][stringIdx] + fret;
    const pm = customPalmMute !== null ? customPalmMute : this.palmMute;
    const buffer = this.getPluckedBuffer(midiNote, pm, this.ampParams.isAcoustic);

    // Gently choke previous voice on the same string
    const prevVoice = this.activeVoices[stringIdx];
    if (prevVoice) {
      try {
        prevVoice.gain.gain.cancelScheduledValues(now);
        prevVoice.gain.gain.setValueAtTime(prevVoice.gain.gain.value, now);
        prevVoice.gain.gain.linearRampToValueAtTime(0.0001, now + 0.015);
        prevVoice.src.stop(now + 0.02);
      } catch {
        // Ignore already-stopped AudioBufferSourceNode errors
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const vGain = this.ctx.createGain();
    vGain.gain.setValueAtTime(velocity * (pm ? 1.1 : 0.95), now);

    src.connect(vGain);
    vGain.connect(this.effectsRack.inputBus);
    src.start(now);

    this.activeVoices[stringIdx] = { src, gain: vGain };

    // Visual feedback
    const delayMs = Math.max(0, (now - this.ctx.currentTime) * 1000);
    if (delayMs < 5) {
      this.callbacks.onVisualPluck?.(stringIdx, fret, midiNote);
    } else {
      setTimeout(() => {
        this.callbacks.onVisualPluck?.(stringIdx, fret, midiNote);
      }, delayMs);
    }

    if (scheduleTime === null) {
      this.callbacks.onRecordEvent?.(stringIdx, fret, velocity, pm, 0);
    }
  }

  /**
   * Strum all unmuted fretted strings with realistic stagger
   */
  public strum(fretted: readonly number[], direction: StrumDirection = 'down'): void {
    this.init();
    if (!this.isReady || !this.ctx) return;

    const now = this.ctx.currentTime;
    const order = direction === 'down' ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5];
    const staggerSec = direction === 'down' ? 0.019 : 0.015;
    let offset = 0;

    for (const sIdx of order) {
      const fret = fretted[sIdx];
      if (fret >= 0) {
        const vel = Math.max(0.6, direction === 'down' ? 0.88 - offset * 0.03 : 0.82 - offset * 0.02);
        this.pluckString(sIdx, fret, vel, now + offset * staggerSec);
        this.callbacks.onRecordEvent?.(sIdx, fret, vel, this.palmMute, offset * staggerSec * 1000);
        offset++;
      }
    }
  }

  /**
   * Metronome click sound
   */
  public playClick(isAccent: boolean): void {
    this.init();
    if (!this.isReady || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 1200 : 800, now);
    gain.gain.setValueAtTime(isAccent ? 0.35 : 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}
