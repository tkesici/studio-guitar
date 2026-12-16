import type { AudioEngine } from './AudioEngine';

export interface MetronomeSnapshot {
  isRunning: boolean;
  bpm: number;
  activeBeat: number | null;
}

export class Metronome {
  private readonly audioEngine: AudioEngine;
  private isRunning = false;
  private bpm = 110;
  private beat = 0;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private tapTimes: number[] = [];
  private onUpdate?: (snapshot: MetronomeSnapshot) => void;

  constructor(audioEngine: AudioEngine, onUpdate?: (snapshot: MetronomeSnapshot) => void) {
    this.audioEngine = audioEngine;
    this.onUpdate = onUpdate;
  }

  public setOnUpdate(onUpdate: (snapshot: MetronomeSnapshot) => void): void {
    this.onUpdate = onUpdate;
  }

  public getBpm(): number {
    return this.bpm;
  }

  private step(): void {
    const currentBeat = this.beat;
    const isAccent = currentBeat === 0;
    this.audioEngine.playClick(isAccent);

    this.onUpdate?.({
      isRunning: this.isRunning,
      bpm: this.bpm,
      activeBeat: currentBeat,
    });

    this.beat = (this.beat + 1) % 4;
  }

  public toggle(): void {
    this.audioEngine.init();
    this.isRunning = !this.isRunning;

    if (this.isRunning) {
      this.beat = 0;
      this.step();
      this.timerId = setInterval(() => this.step(), (60 / this.bpm) * 1000);
    } else {
      if (this.timerId !== null) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      this.onUpdate?.({
        isRunning: false,
        bpm: this.bpm,
        activeBeat: null,
      });
    }
  }

  public setBpm(bpm: number): void {
    this.bpm = Math.max(40, Math.min(240, bpm));
    if (this.isRunning) {
      if (this.timerId !== null) {
        clearInterval(this.timerId);
      }
      this.timerId = setInterval(() => this.step(), (60 / this.bpm) * 1000);
    }
    this.onUpdate?.({
      isRunning: this.isRunning,
      bpm: this.bpm,
      activeBeat: null,
    });
  }

  public tapTempo(): number | null {
    const now = performance.now();
    this.tapTimes.push(now);
    if (this.tapTimes.length > 4) {
      this.tapTimes.shift();
    }
    if (this.tapTimes.length >= 2) {
      let sum = 0;
      for (let i = 1; i < this.tapTimes.length; i++) {
        sum += this.tapTimes[i] - this.tapTimes[i - 1];
      }
      const avgMs = sum / (this.tapTimes.length - 1);
      const computedBpm = Math.max(40, Math.min(240, Math.round(60000 / avgMs)));
      this.setBpm(computedBpm);
      return computedBpm;
    }
    return null;
  }
}
