import type { AudioEngine } from '../audio/AudioEngine';
import { CHORD_BANKS } from '../theory/chords';
import type { Fretboard, StudioState } from './Fretboard';
import type { RackControls } from './RackControls';

const FRET_ROW_6 = ['z', 'x', 'c', 'v', 'b', 'n'] as const; // String 6 frets 0..5
const FRET_ROW_5 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'] as const; // String 5 frets 0..8
const FRET_ROW_4 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'] as const; // String 4 frets 0..9

export class KeyBindings {
  private readonly state: StudioState;
  private readonly audioEngine: AudioEngine;
  private readonly fretboard: Fretboard;
  private readonly rackControls: RackControls;

  constructor(
    state: StudioState,
    audioEngine: AudioEngine,
    fretboard: Fretboard,
    rackControls: RackControls
  ) {
    this.state = state;
    this.audioEngine = audioEngine;
    this.fretboard = fretboard;
    this.rackControls = rackControls;
  }

  public init(): void {
    this.bindAutoUnlock();
    this.bindKeyboardShortcuts();
  }

  private bindAutoUnlock(): void {
    const unlockAudio = (e: Event): void => {
      const target = e.target as HTMLElement | null;
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      // Let #btnPower handle its own click toggle without double-triggering
      if (target?.closest('#btnPower')) {
        return;
      }
      this.audioEngine.init();
    };
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
  }

  private bindKeyboardShortcuts(): void {
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.repeat ||
        target?.tagName === 'INPUT' ||
        target?.tagName === 'SELECT' ||
        target?.getAttribute('role') === 'slider'
      ) {
        return;
      }

      const key = e.key.toLowerCase();

      // Spacebar strum
      if (e.code === 'Space') {
        e.preventDefault();
        this.audioEngine.strum(this.state.fretted, e.shiftKey ? 'up' : 'down');
        return;
      }

      // M = Palm Mute
      if (key === 'm') {
        this.rackControls.togglePalmMute();
        return;
      }

      // Keys 1-6 pluck strings 6 through 1 individually
      if (key >= '1' && key <= '6') {
        const strIndex = 6 - Number(key);
        const fret = Math.max(0, this.state.fretted[strIndex]);
        this.audioEngine.pluckString(strIndex, fret);
        return;
      }

      // Letter rows
      if (this.state.kbMode === 'chords') {
        const chords = CHORD_BANKS[this.state.chordTab];
        const match = chords.find((c) => c.key.toLowerCase() === key);
        if (match) {
          this.rackControls.selectChord(match);
        }
      } else {
        const idx6 = (FRET_ROW_6 as readonly string[]).indexOf(key);
        if (idx6 !== -1) {
          this.state.fretted[5] = idx6;
          this.fretboard.updateVisuals();
          this.audioEngine.pluckString(5, idx6);
          return;
        }
        const idx5 = (FRET_ROW_5 as readonly string[]).indexOf(key);
        if (idx5 !== -1) {
          this.state.fretted[4] = idx5;
          this.fretboard.updateVisuals();
          this.audioEngine.pluckString(4, idx5);
          return;
        }
        const idx4 = (FRET_ROW_4 as readonly string[]).indexOf(key);
        if (idx4 !== -1) {
          this.state.fretted[3] = idx4;
          this.fretboard.updateVisuals();
          this.audioEngine.pluckString(3, idx4);
        }
      }
    });
  }
}
