export type ScaleKey =
  | 'none'
  | 'minorPentatonic'
  | 'naturalMinor'
  | 'major'
  | 'blues'
  | 'harmonicMinor';

/**
 * Scale intervals in semitones from root
 */
export const SCALES: Record<ScaleKey, readonly number[]> = {
  none: [],
  minorPentatonic: [0, 3, 5, 7, 10],
  naturalMinor:    [0, 2, 3, 5, 7, 8, 10],
  major:           [0, 2, 4, 5, 7, 9, 11],
  blues:           [0, 3, 5, 6, 7, 10],
  harmonicMinor:   [0, 2, 3, 5, 7, 8, 11],
};
