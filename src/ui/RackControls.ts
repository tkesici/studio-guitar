import { AMP_PRESETS, type AmpParams, type PresetKey } from '../audio/AmpPresets';
import type { AudioEngine } from '../audio/AudioEngine';
import type { Looper, LooperSnapshot } from '../audio/Looper';
import type { Metronome, MetronomeSnapshot } from '../audio/Metronome';
import { CHORD_BANKS, type ChordDefinition } from '../theory/chords';
import type { ScaleKey } from '../theory/scales';
import type { TuningKey } from '../theory/tunings';
import type { Fretboard, StudioState } from './Fretboard';

type SliderParamKey = 'gain' | 'tone' | 'reverb' | 'delayTime' | 'delayMix' | 'master';

export class RackControls {
  private readonly state: StudioState;
  private readonly audioEngine: AudioEngine;
  private readonly metronome: Metronome;
  private readonly looper: Looper;
  private readonly fretboard: Fretboard;

  constructor(
    state: StudioState,
    audioEngine: AudioEngine,
    metronome: Metronome,
    looper: Looper,
    fretboard: Fretboard
  ) {
    this.state = state;
    this.audioEngine = audioEngine;
    this.metronome = metronome;
    this.looper = looper;
    this.fretboard = fretboard;
  }

  public init(): void {
    this.bindAmpRack();
    this.bindNeckSettings();
    this.bindChordBankControls();
    this.bindMetronomeControls();
    this.bindLooperControls();
    this.bindUtilityModals();
    this.renderChordBank();
    this.applyPreset('clean');
  }

  public markAudioReady(): void {
    const led = document.getElementById('audioLed');
    const txt = document.getElementById('audioStatusText');
    if (led) led.className = 'led on-emerald';
    if (txt) txt.textContent = 'AUDIO ACTIVE';
  }

  private bindAmpRack(): void {
    document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset as PresetKey | undefined;
        if (!preset) return;
        this.audioEngine.init();
        this.applyPreset(preset);
      });
    });

    this.bindSlider('ctrlGain', 'valGain', 'gain', '%');
    this.bindSlider('ctrlTone', 'valTone', 'tone', '%');
    this.bindSlider('ctrlReverb', 'valReverb', 'reverb', '%');
    this.bindSlider('ctrlDelayTime', 'valDelayTime', 'delayTime', 'ms');
    this.bindSlider('ctrlDelayMix', 'valDelayMix', 'delayMix', '%');
    this.bindSlider('ctrlMaster', 'valMaster', 'master', '%');

    document.getElementById('btnPalmMute')?.addEventListener('click', () => {
      this.togglePalmMute();
    });
  }

  private bindSlider(id: string, valId: string, paramKey: SliderParamKey, suffix: string): void {
    const el = document.getElementById(id) as HTMLInputElement | null;
    const valEl = document.getElementById(valId);
    if (!el || !valEl) return;

    el.addEventListener('input', () => {
      const v = Number(el.value);
      this.state.amp[paramKey] = v;
      valEl.textContent = `${v}${suffix}`;
      this.audioEngine.updateAmpParams(this.state.amp);
    });
  }

  public applyPreset(presetKey: PresetKey): void {
    const p = AMP_PRESETS[presetKey];
    if (!p) return;

    this.state.preset = presetKey;
    const updatedAmp: AmpParams = {
      gain: p.gain,
      tone: p.tone,
      reverb: p.reverb,
      delayTime: p.delayTime,
      delayMix: p.delayMix,
      master: this.state.amp.master,
      isAcoustic: p.acoustic,
      midScoop: p.midScoop,
    };
    this.state.amp = updatedAmp;

    // Sync UI sliders
    this.setSliderUI('ctrlGain', 'valGain', p.gain, '%');
    this.setSliderUI('ctrlTone', 'valTone', p.tone, '%');
    this.setSliderUI('ctrlReverb', 'valReverb', p.reverb, '%');
    this.setSliderUI('ctrlDelayTime', 'valDelayTime', p.delayTime, 'ms');
    this.setSliderUI('ctrlDelayMix', 'valDelayMix', p.delayMix, '%');

    // Highlight active preset button
    document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
      const isActive = btn.dataset.preset === presetKey;
      const led = btn.querySelector('.led');
      btn.classList.toggle('border-amber-500', isActive);
      btn.classList.toggle('bg-amber-500/10', isActive);
      btn.classList.toggle('text-white', isActive);
      if (led) led.className = isActive ? 'led on-amber' : 'led';
    });

    this.audioEngine.updateAmpParams(this.state.amp);
  }

  private setSliderUI(id: string, valId: string, value: number, suffix: string): void {
    const el = document.getElementById(id) as HTMLInputElement | null;
    const valEl = document.getElementById(valId);
    if (el) el.value = String(value);
    if (valEl) valEl.textContent = `${value}${suffix}`;
  }

  public togglePalmMute(): void {
    this.state.palmMute = !this.state.palmMute;
    this.audioEngine.setPalmMute(this.state.palmMute);

    const btn = document.getElementById('btnPalmMute');
    const led = document.getElementById('ledPalmMute');
    if (led) led.className = this.state.palmMute ? 'led on-red' : 'led';
    if (btn) {
      btn.classList.toggle('border-red-500', this.state.palmMute);
      btn.classList.toggle('text-red-300', this.state.palmMute);
    }
  }

  private bindNeckSettings(): void {
    const selTuning = document.getElementById('selTuning') as HTMLSelectElement | null;
    selTuning?.addEventListener('change', () => {
      const tuning = selTuning.value as TuningKey;
      this.state.tuning = tuning;
      this.audioEngine.setTuning(tuning);
      this.fretboard.updateVisuals();
    });

    const selScale = document.getElementById('selScale') as HTMLSelectElement | null;
    selScale?.addEventListener('change', () => {
      this.state.scale = selScale.value as ScaleKey;
      this.fretboard.updateVisuals();
    });

    const selRoot = document.getElementById('selRoot') as HTMLSelectElement | null;
    selRoot?.addEventListener('change', () => {
      this.state.rootNote = Number(selRoot.value);
      this.fretboard.updateVisuals();
    });

    document.getElementById('btnShowNotes')?.addEventListener('click', () => {
      this.state.showNotes = !this.state.showNotes;
      const led = document.getElementById('ledShowNotes');
      if (led) led.className = this.state.showNotes ? 'led on-amber' : 'led';
      this.fretboard.updateVisuals();
    });

    document.getElementById('btnClearFrets')?.addEventListener('click', () => {
      this.state.fretted = [0, 0, 0, 0, 0, 0];
      this.state.activeChordName = null;
      this.fretboard.updateVisuals();
    });
  }

  private bindChordBankControls(): void {
    const tabOpen = document.getElementById('tabOpenChords');
    const tabPower = document.getElementById('tabPowerChords');

    tabOpen?.addEventListener('click', () => {
      this.state.chordTab = 'open';
      tabOpen.className =
        'chord-tab px-3 py-1 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 transition';
      if (tabPower) {
        tabPower.className =
          'chord-tab px-3 py-1 rounded-lg text-xs font-bold bg-slate-900 text-slate-400 border border-slate-700 hover:text-slate-200 transition';
      }
      this.renderChordBank();
    });

    tabPower?.addEventListener('click', () => {
      this.state.chordTab = 'power';
      tabPower.className =
        'chord-tab px-3 py-1 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 transition';
      if (tabOpen) {
        tabOpen.className =
          'chord-tab px-3 py-1 rounded-lg text-xs font-bold bg-slate-900 text-slate-400 border border-slate-700 hover:text-slate-200 transition';
      }
      this.renderChordBank();
    });

    const btnKbMode = document.getElementById('btnKbMode');
    btnKbMode?.addEventListener('click', () => {
      this.state.kbMode = this.state.kbMode === 'chords' ? 'frets' : 'chords';
      btnKbMode.textContent = this.state.kbMode === 'chords' ? 'CHORDS' : 'FRETS';

      const kbLetterHint = document.getElementById('kbLetterHint');
      if (kbLetterHint) {
        kbLetterHint.innerHTML =
          this.state.kbMode === 'chords'
            ? `<kbd class="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono-tech">Q–P / A–L</kbd> Trigger Active Bank Chords`
            : `<kbd class="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono-tech">Z–N / A–L / Q–P</kbd> Play Frets on Strings 6, 5, 4`;
      }
      this.renderChordBank();
    });
  }

  public renderChordBank(): void {
    const chordGrid = document.getElementById('chordGrid');
    if (!chordGrid) return;

    const chords = CHORD_BANKS[this.state.chordTab];
    chordGrid.innerHTML = '';

    chords.forEach((chord) => {
      const btn = document.createElement('button');
      btn.dataset.chord = chord.name;
      btn.className =
        'chord-btn relative py-2 px-2 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs sm:text-sm transition flex flex-col items-center justify-center active:scale-95';
      btn.innerHTML = `
        <span>${chord.name}</span>
        <span class="kb-hint-badge text-[9px] font-mono-tech text-slate-500 mt-0.5 ${
          this.state.showKeyHints && this.state.kbMode === 'chords' ? '' : 'hidden'
        }">[${chord.key}]</span>
      `;
      btn.addEventListener('click', () => this.selectChord(chord));
      chordGrid.appendChild(btn);
    });

    this.fretboard.updateVisuals();
  }

  public selectChord(chord: ChordDefinition): void {
    this.state.fretted = [...chord.frets];
    this.state.activeChordName = chord.name;
    this.fretboard.updateVisuals();
    this.audioEngine.strum(this.state.fretted, 'down');
  }

  private bindMetronomeControls(): void {
    const ctrlBpm = document.getElementById('ctrlBpm') as HTMLInputElement | null;
    const bpmDisplay = document.getElementById('bpmDisplay');

    this.metronome.setOnUpdate((snapshot: MetronomeSnapshot) => {
      const led = document.getElementById('ledMetronome');
      const txt = document.getElementById('txtMetronome');

      if (ctrlBpm) ctrlBpm.value = String(snapshot.bpm);
      if (bpmDisplay) bpmDisplay.textContent = `${snapshot.bpm} BPM`;

      if (snapshot.isRunning) {
        if (led) led.className = 'led on-emerald';
        if (txt) txt.textContent = 'Stop';
        if (snapshot.activeBeat !== null) {
          for (let i = 0; i < 4; i++) {
            const beatLed = document.getElementById(`beatLed${i}`);
            if (beatLed) {
              beatLed.className =
                i === snapshot.activeBeat ? (i === 0 ? 'led on-amber' : 'led on-cyan') : 'led';
            }
          }
        }
      } else {
        if (led) led.className = 'led';
        if (txt) txt.textContent = 'Start';
        for (let i = 0; i < 4; i++) {
          const beatLed = document.getElementById(`beatLed${i}`);
          if (beatLed) beatLed.className = 'led';
        }
      }
    });

    document.getElementById('btnMetronome')?.addEventListener('click', () => {
      this.metronome.toggle();
    });

    ctrlBpm?.addEventListener('input', () => {
      this.metronome.setBpm(Number(ctrlBpm.value));
    });

    document.getElementById('btnTapTempo')?.addEventListener('click', () => {
      this.metronome.tapTempo();
    });
  }

  private bindLooperControls(): void {
    this.looper.setOnUpdate((snapshot: LooperSnapshot) => {
      const led = document.getElementById('ledLooper');
      const status = document.getElementById('looperStatus');
      const btnRec = document.getElementById('btnLoopRec');
      const btnPlay = document.getElementById('btnLoopPlay');

      if (snapshot.isRecording) {
        if (led) led.className = 'led on-red';
        if (status) status.textContent = `REC • ${snapshot.eventCount} NOTES`;
        if (btnRec) btnRec.textContent = '■ Stop';
        if (btnPlay) btnPlay.textContent = '▶ Loop';
      } else if (snapshot.isPlaying) {
        if (led) led.className = 'led on-emerald';
        if (status) status.textContent = `LOOPING • ${(snapshot.duration / 1000).toFixed(1)}s`;
        if (btnRec) btnRec.textContent = '● Rec';
        if (btnPlay) btnPlay.textContent = '■ Stop';
      } else {
        if (led) led.className = 'led';
        if (status) status.textContent = `IDLE • ${snapshot.eventCount} NOTES`;
        if (btnRec) btnRec.textContent = '● Rec';
        if (btnPlay) btnPlay.textContent = '▶ Loop';
      }
    });

    document.getElementById('btnLoopRec')?.addEventListener('click', () => {
      this.looper.toggleRecord();
    });
    document.getElementById('btnLoopPlay')?.addEventListener('click', () => {
      this.looper.togglePlay();
    });
    document.getElementById('btnLoopClear')?.addEventListener('click', () => {
      this.looper.clear();
    });
  }

  private bindUtilityModals(): void {
    document.getElementById('btnKeyHints')?.addEventListener('click', () => {
      this.state.showKeyHints = !this.state.showKeyHints;
      const led = document.getElementById('ledKeyHints');
      const bar = document.getElementById('keyHintsBar');
      if (led) led.className = this.state.showKeyHints ? 'led on-cyan' : 'led';
      if (bar) bar.classList.toggle('hidden', !this.state.showKeyHints);
      this.renderChordBank();
    });

    const helpModal = document.getElementById('helpModal');
    document.getElementById('btnHelp')?.addEventListener('click', () => {
      helpModal?.classList.remove('hidden');
    });
    document.getElementById('btnCloseHelp')?.addEventListener('click', () => {
      helpModal?.classList.add('hidden');
    });
    document.getElementById('btnGotIt')?.addEventListener('click', () => {
      this.audioEngine.init();
      helpModal?.classList.add('hidden');
    });
  }
}
