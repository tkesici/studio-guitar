import './style.css';
import { AudioEngine } from './audio/AudioEngine';
import { Looper } from './audio/Looper';
import { Metronome } from './audio/Metronome';
import { Fretboard, type StudioState, type StudioTheme } from './ui/Fretboard';
import { KeyBindings } from './ui/KeyBindings';
import { RackControls } from './ui/RackControls';

function loadInitialTheme(): StudioTheme {
  try {
    const saved = localStorage.getItem('studio-guitar-skin-v2');
    if (saved === 'silverface' || saved === 'plexi' || saved === 'archetype') {
      return saved;
    }
  } catch {
    // Ignore storage restrictions
  }
  return 'silverface'; // Default to Boutique Audio Labs Silverface & Sunburst reference
}

const state: StudioState = {
  theme: loadInitialTheme(),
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
  onPowerChange: (isPowered) => {
    rackControls.setPowerUI(isPowered);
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
