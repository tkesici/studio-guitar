export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const NUM_FRETS = 15; // Frets 1..15 plus open string (0)
export const INLAY_FRETS: readonly number[] = [3, 5, 7, 9, 12, 15];

export type TuningKey = 'standard' | 'dropD' | 'ebStandard' | 'dStandard' | 'dropC';
export type SixStringsTuple = [number, number, number, number, number, number];

/**
 * Tunings ordered from String 1 (High E, top visual row) to String 6 (Low E, bottom visual row)
 * MIDI note numbers: E4=64, B3=59, G3=55, D3=50, A2=45, E2=40
 */
export const TUNINGS: Record<TuningKey, readonly [number, number, number, number, number, number]> = {
  standard:   [64, 59, 55, 50, 45, 40], // E A D G B E
  dropD:      [64, 59, 55, 50, 45, 38], // D A D G B E
  ebStandard: [63, 58, 54, 49, 44, 39], // Eb Ab Db Gb Bb Eb
  dStandard:  [62, 57, 53, 48, 43, 38], // D G C F A D
  dropC:      [62, 57, 53, 48, 43, 36], // C G C F A D
};

export function midiToNoteName(midi: number): string {
  const name = NOTE_NAMES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

export function midiToPitchClass(midi: number): string {
  return NOTE_NAMES[midi % 12];
}
