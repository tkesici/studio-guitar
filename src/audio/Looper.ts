import type { AudioEngine } from './AudioEngine';

export interface LooperEvent {
  time: number;
  stringIdx: number;
  fret: number;
  velocity: number;
  palmMute: boolean;
}

export interface LooperSnapshot {
  isRecording: boolean;
  isPlaying: boolean;
  duration: number;
  eventCount: number;
}

export class Looper {
  private readonly audioEngine: AudioEngine;
  public isRecording = false;
  public isPlaying = false;
  private startTime = 0;
  private duration = 0;
  private events: LooperEvent[] = [];
  private timers: Array<ReturnType<typeof setTimeout>> = [];
  private onUpdate?: (snapshot: LooperSnapshot) => void;

  constructor(audioEngine: AudioEngine, onUpdate?: (snapshot: LooperSnapshot) => void) {
    this.audioEngine = audioEngine;
    this.onUpdate = onUpdate;
  }

  public setOnUpdate(onUpdate: (snapshot: LooperSnapshot) => void): void {
    this.onUpdate = onUpdate;
  }

  public getSnapshot(): LooperSnapshot {
    return {
      isRecording: this.isRecording,
      isPlaying: this.isPlaying,
      duration: this.duration,
      eventCount: this.events.length,
    };
  }

  private emitUpdate(): void {
    this.onUpdate?.(this.getSnapshot());
  }

  public recordEvent(
    stringIdx: number,
    fret: number,
    velocity: number,
    palmMute: boolean,
    extraOffsetMs = 0
  ): void {
    if (!this.isRecording) return;
    const time = performance.now() - this.startTime + extraOffsetMs;
    this.events.push({ time, stringIdx, fret, velocity, palmMute });
    this.emitUpdate();
  }

  public toggleRecord(): void {
    this.audioEngine.init();
    if (this.isPlaying) {
      this.stopPlayback();
    }

    if (!this.isRecording) {
      this.events = [];
      this.startTime = performance.now();
      this.isRecording = true;
    } else {
      this.isRecording = false;
      this.duration = Math.max(400, performance.now() - this.startTime);
    }
    this.emitUpdate();
  }

  public togglePlay(): void {
    this.audioEngine.init();
    if (this.isRecording) {
      this.toggleRecord();
    }
    if (this.events.length === 0) return;

    if (this.isPlaying) {
      this.stopPlayback();
    } else {
      this.isPlaying = true;
      this.scheduleLoopCycle();
    }
    this.emitUpdate();
  }

  private scheduleLoopCycle(): void {
    if (!this.isPlaying) return;

    this.events.forEach((ev) => {
      const t = setTimeout(() => {
        if (!this.isPlaying) return;
        this.audioEngine.pluckString(ev.stringIdx, ev.fret, ev.velocity * 0.85, null, ev.palmMute);
      }, ev.time);
      this.timers.push(t);
    });

    const loopTimer = setTimeout(() => {
      this.timers = [];
      this.scheduleLoopCycle();
    }, this.duration);
    this.timers.push(loopTimer);
  }

  public stopPlayback(): void {
    this.isPlaying = false;
    this.timers.forEach((t) => clearTimeout(t));
    this.timers = [];
    this.emitUpdate();
  }

  public clear(): void {
    this.isRecording = false;
    this.stopPlayback();
    this.events = [];
    this.duration = 0;
    this.emitUpdate();
  }
}
