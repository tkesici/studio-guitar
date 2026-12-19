import { AMP_PRESETS, type AmpParams, type PresetKey } from '../audio/AmpPresets';
import type { AudioEngine } from '../audio/AudioEngine';
import type { Looper, LooperSnapshot } from '../audio/Looper';
import type { Metronome, MetronomeSnapshot } from '../audio/Metronome';
import { CHORD_BANKS, type ChordDefinition } from '../theory/chords';
import type { ScaleKey } from '../theory/scales';
import type { TuningKey } from '../theory/tunings';
import type { Fretboard, StudioState, StudioTheme } from './Fretboard';
import { RotaryKnob } from './RotaryKnob';
import { VuMeter } from './VuMeter';

type KnobParamKey = 'gain' | 'tone' | 'reverb' | 'delayTime' | 'delayMix' | 'master';

const THEME_BADGES: Record<StudioTheme, string> = {
  silverface: 'BOUTIQUE AUDIO LABS',
  plexi: 'CUSTOM PLEXI 100',
  archetype: 'ARCHETYPE STUDIO',
};

export class RackControls {
  private readonly state: StudioState;
  private readonly audioEngine: AudioEngine;
  private readonly metronome: Metronome;
  private readonly looper: Looper;
  private readonly fretboard: Fretboard;

  private readonly knobs = new Map<KnobParamKey, RotaryKnob>();
  private bpmKnob: RotaryKnob | null = null;
  private vuMeter: VuMeter | null = null;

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
    this.bindThemeSwitcher();
    this.buildVuMeter();
    this.buildAmpKnobs();
    this.bindAmpRack();
    this.bindNeckSettings();
    this.bindChordBankControls();
    this.bindMetronomeControls();
    this.bindLooperControls();
    this.bindUtilityModals();

    this.applyTheme(this.state.theme);
    this.renderChordBank();
    this.applyPreset('clean');
    this.setPowerUI(this.audioEngine.isPowered);
  }

  public setPowerUI(isPowered: boolean): void {
    const btnPower = document.getElementById('btnPower');
    const powerJewel = document.getElementById('powerJewel');
    const audioLed = document.getElementById('audioLed');

    if (btnPower) {
      btnPower.classList.toggle('is-on', isPowered);
      btnPower.setAttribute('aria-pressed', String(isPowered));
    }
    if (powerJewel) {
      powerJewel.classList.toggle('is-lit', isPowered);
    }
    if (audioLed) {
      audioLed.className = isPowered ? 'hw-pin-led on-emerald' : 'hw-pin-led';
    }
    this.vuMeter?.setPowered(isPowered);
  }

  private bindThemeSwitcher(): void {
    document.querySelectorAll<HTMLButtonElement>('.skin-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const skin = btn.dataset.skin as StudioTheme | undefined;
        if (!skin) return;
        this.applyTheme(skin);
      });
    });
  }

  public applyTheme(theme: StudioTheme): void {
    this.state.theme = theme;
    document.documentElement.dataset.theme = theme;

    const badge = document.getElementById('ampModelBadge');
    if (badge) {
      badge.textContent = THEME_BADGES[theme];
    }

    document.querySelectorAll<HTMLButtonElement>('.skin-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.skin === theme);
    });

    try {
      localStorage.setItem('studio-guitar-skin-v2', theme);
    } catch {
      // Ignore storage restrictions
    }
  }

  private buildVuMeter(): void {
    const slot = document.getElementById('vuMeterSlot');
    if (!slot) return;
    slot.innerHTML = '';
    this.vuMeter = new VuMeter(slot, this.audioEngine);
  }

  private buildAmpKnobs(): void {
    const row = document.getElementById('ampKnobsRow');
    if (!row) return;
    row.innerHTML = '';

    const specs: Array<{
      key: KnobParamKey;
      label: string;
      min: number;
      max: number;
      format: (v: number) => string;
    }> = [
      {
        key: 'gain',
        label: 'GAIN',
        min: 0,
        max: 100,
        format: (v) => `${(v / 10).toFixed(1)} · ${v}%`,
      },
      {
        key: 'tone',
        label: 'TONE',
        min: 0,
        max: 100,
        format: (v) => `${(v / 10).toFixed(1)} · ${v}%`,
      },
      {
        key: 'reverb',
        label: 'REVERB',
        min: 0,
        max: 100,
        format: (v) => `${(v / 10).toFixed(1)} · ${v}%`,
      },
      {
        key: 'delayTime',
        label: 'DELAY TIME',
        min: 60,
        max: 750,
        format: (v) => `${v} ms`,
      },
      {
        key: 'delayMix',
        label: 'DELAY MIX',
        min: 0,
        max: 80,
        format: (v) => `${v}%`,
      },
      {
        key: 'master',
        label: 'MASTER',
        min: 0,
        max: 100,
        format: (v) => `${(v / 10).toFixed(1)} · ${v}%`,
      },
    ];

    for (const spec of specs) {
      const knob = new RotaryKnob({
        container: row,
        id: spec.key,
        label: spec.label,
        min: spec.min,
        max: spec.max,
        value: this.state.amp[spec.key],
        defaultValue: this.state.amp[spec.key],
        formatValue: spec.format,
        onChange: (val) => {
          this.state.amp[spec.key] = val;
          this.audioEngine.updateAmpParams(this.state.amp);
        },
      });
      this.knobs.set(spec.key, knob);
    }
  }

  private bindAmpRack(): void {
    document.getElementById('btnPower')?.addEventListener('click', () => {
      this.audioEngine.togglePower();
    });

    document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset as PresetKey | undefined;
        if (!preset) return;
        this.audioEngine.init();
        this.applyPreset(preset);
      });
    });

    document.getElementById('btnPalmMute')?.addEventListener('click', () => {
      this.togglePalmMute();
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

    // Sync 3D Rotary Knobs
    this.knobs.get('gain')?.setValue(p.gain, true);
    this.knobs.get('tone')?.setValue(p.tone, true);
    this.knobs.get('reverb')?.setValue(p.reverb, true);
    this.knobs.get('delayTime')?.setValue(p.delayTime, true);
    this.knobs.get('delayMix')?.setValue(p.delayMix, true);

    // Highlight active channel push-button & jewel LED
    document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
      const isActive = btn.dataset.preset === presetKey;
      btn.classList.toggle('is-active', isActive);
      const led = btn.parentElement?.querySelector('.channel-led');
      if (led) {
        led.classList.toggle('is-lit', isActive);
      }
    });

    this.audioEngine.updateAmpParams(this.state.amp);
  }

  public togglePalmMute(): void {
    this.state.palmMute = !this.state.palmMute;
    this.audioEngine.setPalmMute(this.state.palmMute);

    const btn = document.getElementById('btnPalmMute');
    const led = document.getElementById('ledPalmMute');
    if (led) {
      led.classList.toggle('is-lit', this.state.palmMute);
    }
    if (btn) {
      btn.classList.toggle('is-active', this.state.palmMute);
      btn.setAttribute('aria-pressed', String(this.state.palmMute));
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
      if (led) led.className = this.state.showNotes ? 'hw-pin-led on-amber' : 'hw-pin-led';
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
      tabOpen.classList.add('is-active');
      tabPower?.classList.remove('is-active');
      this.renderChordBank();
    });

    tabPower?.addEventListener('click', () => {
      this.state.chordTab = 'power';
      tabPower.classList.add('is-active');
      tabOpen?.classList.remove('is-active');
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
            ? `<kbd class="hw-kbd">Q–T / A–G</kbd> Trigger Active Chords`
            : `<kbd class="hw-kbd">Z–N / A–L / Q–P</kbd> Play Frets on Strings 6, 5, 4`;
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
      btn.type = 'button';
      btn.dataset.chord = chord.name;
      btn.className = 'chord-btn';
      btn.innerHTML = `
        <span class="chord-led"></span>
        <span class="chord-title">${chord.name}</span>
        <span class="kb-hint-badge ${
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
    const bpmDisplay = document.getElementById('bpmDisplay');
    const knobSlot = document.getElementById('metronomeKnobSlot');

    if (knobSlot) {
      knobSlot.innerHTML = '';
      this.bpmKnob = new RotaryKnob({
        container: knobSlot,
        id: 'bpm',
        label: 'SPEED',
        min: 40,
        max: 240,
        value: this.metronome.getBpm(),
        defaultValue: 110,
        formatValue: (v) => `${v} BPM`,
        onChange: (val) => {
          this.metronome.setBpm(val);
        },
      });
    }

    this.metronome.setOnUpdate((snapshot: MetronomeSnapshot) => {
      const led = document.getElementById('ledMetronome');
      const txt = document.getElementById('txtMetronome');

      if (bpmDisplay) bpmDisplay.textContent = String(snapshot.bpm);
      if (this.bpmKnob && this.bpmKnob.getValue() !== snapshot.bpm) {
        this.bpmKnob.setValue(snapshot.bpm);
      }

      if (snapshot.isRunning) {
        if (led) led.className = 'hw-pin-led on-emerald';
        if (txt) txt.textContent = 'STOP';
        if (snapshot.activeBeat !== null) {
          for (let i = 0; i < 4; i++) {
            const beatLed = document.getElementById(`beatLed${i}`);
            if (beatLed) {
              beatLed.className =
                i === snapshot.activeBeat
                  ? i === 0
                    ? 'hw-pin-led on-red'
                    : 'hw-pin-led on-amber'
                  : 'hw-pin-led';
            }
          }
        }
      } else {
        if (led) led.className = 'hw-pin-led';
        if (txt) txt.textContent = 'START';
        for (let i = 0; i < 4; i++) {
          const beatLed = document.getElementById(`beatLed${i}`);
          if (beatLed) beatLed.className = 'hw-pin-led';
        }
      }
    });

    document.getElementById('btnMetronome')?.addEventListener('click', () => {
      this.metronome.toggle();
    });

    document.getElementById('btnTapTempo')?.addEventListener('click', () => {
      this.metronome.tapTempo();
    });
  }

  private bindLooperControls(): void {
    this.looper.setOnUpdate((snapshot: LooperSnapshot) => {
      const ledRec = document.getElementById('ledLooper');
      const ledPlay = document.getElementById('ledLoopPlay');
      const status = document.getElementById('looperStatus');
      const lblRec = document.getElementById('lblLoopRec');
      const lblPlay = document.getElementById('lblLoopPlay');

      if (snapshot.isRecording) {
        if (ledRec) ledRec.className = 'hw-pin-led on-red';
        if (ledPlay) ledPlay.className = 'hw-pin-led';
        if (status) status.textContent = `REC · ${snapshot.eventCount} NOTES`;
        if (lblRec) lblRec.textContent = 'Stop';
        if (lblPlay) lblPlay.textContent = 'Loop';
      } else if (snapshot.isPlaying) {
        if (ledRec) ledRec.className = 'hw-pin-led';
        if (ledPlay) ledPlay.className = 'hw-pin-led on-emerald';
        if (status) status.textContent = `LOOP · ${(snapshot.duration / 1000).toFixed(1)}s`;
        if (lblRec) lblRec.textContent = 'Rec';
        if (lblPlay) lblPlay.textContent = 'Stop';
      } else {
        if (ledRec) ledRec.className = 'hw-pin-led';
        if (ledPlay) ledPlay.className = 'hw-pin-led';
        if (status) status.textContent = `IDLE · ${snapshot.eventCount} NOTES`;
        if (lblRec) lblRec.textContent = 'Rec';
        if (lblPlay) lblPlay.textContent = 'Loop';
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
      if (led) led.className = this.state.showKeyHints ? 'hw-pin-led on-warm' : 'hw-pin-led';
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
