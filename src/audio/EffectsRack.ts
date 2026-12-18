import type { AmpParams } from './AmpPresets';

export class EffectsRack {
  private readonly ctx: AudioContext;
  public readonly inputBus: GainNode;
  private readonly preDrive: GainNode;
  private readonly shaper: WaveShaperNode;
  private readonly cabLowpass: BiquadFilterNode;
  private readonly midEQ: BiquadFilterNode;
  private readonly toneFilter: BiquadFilterNode;
  private readonly delayNode: DelayNode;
  private readonly delayFeedback: GainNode;
  private readonly delayMix: GainNode;
  private readonly convolver: ConvolverNode;
  private readonly reverbMix: GainNode;
  private readonly dryGain: GainNode;
  private readonly masterGain: GainNode;
  private readonly compressor: DynamicsCompressorNode;
  private readonly analyser: AnalyserNode;
  private readonly meterBuffer: Float32Array<ArrayBuffer>;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;

    // Master input bus from all strings
    this.inputBus = this.ctx.createGain();
    this.inputBus.gain.value = 1.0;

    // Pre-drive gain
    this.preDrive = this.ctx.createGain();

    // WaveShaper distortion
    this.shaper = this.ctx.createWaveShaper();
    this.shaper.oversample = '4x';

    // Cabinet simulation: lowpass + mid-scoop peaking filter
    this.cabLowpass = this.ctx.createBiquadFilter();
    this.cabLowpass.type = 'lowpass';
    this.cabLowpass.frequency.value = 4400;
    this.cabLowpass.Q.value = 0.7;

    this.midEQ = this.ctx.createBiquadFilter();
    this.midEQ.type = 'peaking';
    this.midEQ.frequency.value = 800;
    this.midEQ.Q.value = 1.1;
    this.midEQ.gain.value = 0;

    // Tone control filter
    this.toneFilter = this.ctx.createBiquadFilter();
    this.toneFilter.type = 'lowpass';
    this.toneFilter.frequency.value = 5000;

    // Delay chain
    this.delayNode = this.ctx.createDelay(1.5);
    this.delayFeedback = this.ctx.createGain();
    this.delayFeedback.gain.value = 0.35;
    this.delayMix = this.ctx.createGain();
    this.delayMix.gain.value = 0.1;

    // Reverb chain (Procedural Impulse Response)
    this.convolver = this.ctx.createConvolver();
    this.convolver.buffer = this.createReverbImpulse(2.1, 2.4);
    this.reverbMix = this.ctx.createGain();
    this.reverbMix.gain.value = 0.25;

    // Dry path
    this.dryGain = this.ctx.createGain();
    this.dryGain.gain.value = 0.9;

    // Master, Compressor & VU Analyser
    this.masterGain = this.ctx.createGain();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -10;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.15;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.6;
    this.meterBuffer = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));

    // Connect Amp Chain
    this.inputBus.connect(this.preDrive);
    this.preDrive.connect(this.shaper);
    this.shaper.connect(this.midEQ);
    this.midEQ.connect(this.cabLowpass);
    this.cabLowpass.connect(this.toneFilter);

    // Split to Dry, Delay, Reverb
    this.toneFilter.connect(this.dryGain);
    this.dryGain.connect(this.masterGain);

    this.toneFilter.connect(this.delayNode);
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayNode.connect(this.delayMix);
    this.delayMix.connect(this.masterGain);

    this.toneFilter.connect(this.convolver);
    this.convolver.connect(this.reverbMix);
    this.reverbMix.connect(this.masterGain);

    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
  }

  /**
   * Returns instantaneous RMS signal level (0..1+) for the analog VU meter
   */
  public getOutputLevel(): number {
    this.analyser.getFloatTimeDomainData(this.meterBuffer);
    let sumSquares = 0;
    let peak = 0;
    const len = this.meterBuffer.length;
    for (let i = 0; i < len; i++) {
      const sample = this.meterBuffer[i];
      sumSquares += sample * sample;
      const abs = Math.abs(sample);
      if (abs > peak) peak = abs;
    }
    const rms = Math.sqrt(sumSquares / len);
    return rms * 0.72 + peak * 0.28;
  }

  /**
   * Generate warm stereo reverb impulse response
   */
  private createReverbImpulse(duration: number, decay: number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const n = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
        lp = lp * 0.65 + n * 0.35;
        data[i] = lp;
      }
    }
    return impulse;
  }

  /**
   * Warm asymmetric overdrive/distortion curve
   */
  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    if (amount <= 1) {
      for (let i = 0; i < samples; i++) {
        curve[i] = (i * 2) / samples - 1;
      }
      return curve;
    }
    const k = amount * 2.2;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * (1 + k * 0.14));
    }
    return curve;
  }

  public updateParams(params: AmpParams): void {
    const now = this.ctx.currentTime;

    // Drive / Gain
    const driveAmount = params.isAcoustic ? 0 : params.gain;
    this.shaper.curve = this.makeDistortionCurve(driveAmount);
    const pre = params.isAcoustic ? 1.0 : 1.0 + (driveAmount / 100) * 3.2;
    this.preDrive.gain.setTargetAtTime(pre, now, 0.02);

    // Cabinet & Tone EQ
    const cabFreq = params.isAcoustic ? 9500 : (driveAmount > 40 ? 3600 : 5800);
    this.cabLowpass.frequency.setTargetAtTime(cabFreq, now, 0.02);
    this.midEQ.gain.setTargetAtTime(params.midScoop, now, 0.02);

    // Tone knob (1200 Hz to 10000 Hz)
    const toneFreq = 1200 + (params.tone / 100) * 8800;
    this.toneFilter.frequency.setTargetAtTime(toneFreq, now, 0.02);

    // Delay
    this.delayNode.delayTime.setTargetAtTime(params.delayTime / 1000, now, 0.03);
    this.delayMix.gain.setTargetAtTime((params.delayMix / 100) * 0.65, now, 0.02);

    // Reverb
    this.reverbMix.gain.setTargetAtTime((params.reverb / 100) * 0.75, now, 0.02);

    // Master
    const masterVol = (params.master / 100) * 0.85;
    this.masterGain.gain.setTargetAtTime(masterVol, now, 0.02);
  }
}
