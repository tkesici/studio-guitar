export type ChordBankKey = 'open' | 'power';

export interface ChordDefinition {
  name: string;
  key: string;
  /**
   * Array of 6 fret numbers ordered [String 1 (high), String 2, String 3, String 4, String 5, String 6 (low)]
   * -1 means muted string (X)
   */
  frets: [number, number, number, number, number, number];
}

export const CHORD_BANKS: Record<ChordBankKey, readonly ChordDefinition[]> = {
  open: [
    { name: 'E',  key: 'Q', frets: [0, 0, 1, 2, 2, 0] },
    { name: 'Em', key: 'W', frets: [0, 0, 0, 2, 2, 0] },
    { name: 'A',  key: 'E', frets: [0, 2, 2, 2, 0, -1] },
    { name: 'Am', key: 'R', frets: [0, 1, 2, 2, 0, -1] },
    { name: 'D',  key: 'T', frets: [2, 3, 2, 0, -1, -1] },
    { name: 'Dm', key: 'A', frets: [1, 3, 2, 0, -1, -1] },
    { name: 'G',  key: 'S', frets: [3, 0, 0, 0, 2, 3] },
    { name: 'C',  key: 'D', frets: [0, 1, 0, 2, 3, -1] },
    { name: 'F',  key: 'F', frets: [1, 1, 2, 3, 3, 1] },
    { name: 'B7', key: 'G', frets: [2, 0, 2, 1, 2, -1] },
  ],
  power: [
    { name: 'E5',  key: 'Q', frets: [-1, -1, -1, 2, 2, 0] },
    { name: 'F5',  key: 'W', frets: [-1, -1, -1, 3, 3, 1] },
    { name: 'F#5', key: 'E', frets: [-1, -1, -1, 4, 4, 2] },
    { name: 'G5',  key: 'R', frets: [-1, -1, -1, 5, 5, 3] },
    { name: 'A5',  key: 'T', frets: [-1, -1, 2, 2, 0, -1] },
    { name: 'B5',  key: 'A', frets: [-1, -1, 4, 4, 2, -1] },
    { name: 'C5',  key: 'S', frets: [-1, -1, 5, 5, 3, -1] },
    { name: 'D5',  key: 'D', frets: [-1, -1, 7, 7, 5, -1] },
  ],
};
