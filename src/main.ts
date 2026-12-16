import './style.css';
import { AudioEngine } from './audio/AudioEngine';
import { Looper } from './audio/Looper';
import { Metronome } from './audio/Metronome';
import { Fretboard, type StudioState } from './ui/Fretboard';
import { KeyBindings } from './ui/KeyBindings';
import { RackControls } from './ui/RackControls';

const state: StudioState = {
  tuning: 'standard',
  scale: 'none',
  rootNote: 4, // E
  showNotes: false,
  palmMute: false,
  preset: 'clean',
  chordTab: 'open',
  activeChordName: null,
  kbMode: 'chords',
  showKeyHints: true,
  fretted: [0, 0, 0, 0, 0, 0],
  amp: {
    gain: 12,
    tone: 74,
    reverb: 26,
    delayTime: 320,
    delayMix: 10,
    master: 80,
    isAcoustic: false,
    midScoop: 0,
  },
};

const audioEngine = new AudioEngine();
const metronome = new Metronome(audioEngine);
const looper = new Looper(audioEngine);
const fretboard = new Fretboard(state, audioEngine);
const rackControls = new RackControls(state, audioEngine, metronome, looper, fretboard);
const keyBindings = new KeyBindings(state, audioEngine, fretboard, rackControls);

audioEngine.setCallbacks({
  onReady: () => {
    rackControls.markAudioReady();
  },
  onVisualPluck: (stringIdx, fret, midiNote) => {
    fretboard.triggerStringVisual(stringIdx, fret, midiNote);
  },
  onRecordEvent: (stringIdx, fret, velocity, palmMute, extraOffsetMs = 0) => {
    looper.recordEvent(stringIdx, fret, velocity, palmMute, extraOffsetMs);
  },
});

function bootstrap(): void {
  fretboard.init();
  rackControls.init();
  keyBindings.init();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
