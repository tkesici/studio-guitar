export type PresetKey = 'clean' | 'acoustic' | 'crunch' | 'metal' | 'lead';

export interface AmpPreset {
  gain: number;
  tone: number;
  reverb: number;
  delayTime: number;
  delayMix: number;
  acoustic: boolean;
  midScoop: number;
}

export interface AmpParams {
  gain: number;
  tone: number;
  reverb: number;
  delayTime: number;
  delayMix: number;
  master: number;
  isAcoustic: boolean;
  midScoop: number;
}

export const AMP_PRESETS: Record<PresetKey, AmpPreset> = {
  clean:    { gain: 12, tone: 74, reverb: 26, delayTime: 320, delayMix: 10, acoustic: false, midScoop: 0 },
  acoustic: { gain: 0,  tone: 82, reverb: 32, delayTime: 260, delayMix: 0,  acoustic: true,  midScoop: 2 },
  crunch:   { gain: 52, tone: 64, reverb: 20, delayTime: 280, delayMix: 12, acoustic: false, midScoop: -2 },
  metal:    { gain: 92, tone: 58, reverb: 14, delayTime: 240, delayMix: 6,  acoustic: false, midScoop: -8 },
  lead:     { gain: 84, tone: 68, reverb: 38, delayTime: 380, delayMix: 28, acoustic: false, midScoop: 4 },
};
