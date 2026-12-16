import type { AmpParams, PresetKey } from '../audio/AmpPresets';
import type { AudioEngine } from '../audio/AudioEngine';
import type { ChordBankKey } from '../theory/chords';
import { SCALES, type ScaleKey } from '../theory/scales';
import {
  INLAY_FRETS,
  NOTE_NAMES,
  NUM_FRETS,
  TUNINGS,
  midiToNoteName,
  midiToPitchClass,
  type SixStringsTuple,
  type TuningKey,
} from '../theory/tunings';

export type KeyboardMode = 'chords' | 'frets';

export interface StudioState {
  tuning: TuningKey;
  scale: ScaleKey;
  rootNote: number;
  showNotes: boolean;
  palmMute: boolean;
  preset: PresetKey;
  chordTab: ChordBankKey;
  activeChordName: string | null;
  kbMode: KeyboardMode;
  showKeyHints: boolean;
  /** Current fretted position per string (index 0 = string 1 high E, index 5 = string 6 low E) */
  fretted: SixStringsTuple;
  amp: AmpParams;
}

export class Fretboard {
  private readonly state: StudioState;
  private readonly audioEngine: AudioEngine;
  private isPointerDownOnNeck = false;
  private lastDraggedString = -1;
  private isStrumDragging = false;
  private lastStrumStringIdx = -1;

  constructor(state: StudioState, audioEngine: AudioEngine) {
    this.state = state;
    this.audioEngine = audioEngine;
  }

  public init(): void {
    this.buildFretboard();
    this.bindStrumZone();

    window.addEventListener('pointerup', () => {
      this.isPointerDownOnNeck = false;
      this.lastDraggedString = -1;
    });
  }

  public buildFretboard(): void {
    const fretboardWrapper = document.getElementById('fretboardWrapper');
    if (!fretboardWrapper) return;

    fretboardWrapper.innerHTML = '';

    // Fret numbers header row
    const headerRow = document.createElement('div');
    headerRow.className =
      'grid items-center bg-slate-950 border-b border-slate-800 py-1 text-[10px] font-mono-tech text-slate-500';
    headerRow.style.gridTemplateColumns = '44px 36px repeat(15, minmax(0, 1fr))';

    const strLabel = document.createElement('div');
    strLabel.className = 'text-center text-[9px] text-slate-600';
    strLabel.textContent = 'STR';
    headerRow.appendChild(strLabel);

    const openLabel = document.createElement('div');
    openLabel.className = 'text-center text-amber-500/80 font-bold';
    openLabel.textContent = '0';
    headerRow.appendChild(openLabel);

    for (let f = 1; f <= NUM_FRETS; f++) {
      const fNum = document.createElement('div');
      fNum.className = `text-center ${INLAY_FRETS.includes(f) ? 'text-amber-400 font-bold' : ''}`;
      fNum.textContent = String(f);
      headerRow.appendChild(fNum);
    }
    fretboardWrapper.appendChild(headerRow);

    // Main Rosewood Fretboard Area
    const neckBody = document.createElement('div');
    neckBody.className = 'relative fretboard-wood';

    // Pearl Inlays Layer
    const inlayGrid = document.createElement('div');
    inlayGrid.className = 'absolute inset-0 grid pointer-events-none';
    inlayGrid.style.gridTemplateColumns = '44px 36px repeat(15, minmax(0, 1fr))';

    // Empty cells for string label + nut
    inlayGrid.appendChild(document.createElement('div'));
    inlayGrid.appendChild(document.createElement('div'));

    for (let f = 1; f <= NUM_FRETS; f++) {
      const cell = document.createElement('div');
      cell.className = 'relative flex items-center justify-center';
      if (INLAY_FRETS.includes(f)) {
        if (f === 12) {
          cell.innerHTML = `
            <div class="flex flex-col justify-between h-[56%]">
              <div class="w-3 h-3 rounded-full pearl-inlay opacity-85"></div>
              <div class="w-3 h-3 rounded-full pearl-inlay opacity-85"></div>
            </div>
          `;
        } else {
          cell.innerHTML = `<div class="w-3 h-3 rounded-full pearl-inlay opacity-85"></div>`;
        }
      }
      inlayGrid.appendChild(cell);
    }
    neckBody.appendChild(inlayGrid);

    // 6 String Rows (0 = High E at top, 5 = Low E at bottom)
    const stringThicknesses = [1.4, 1.8, 2.3, 2.9, 3.6, 4.3];
    for (let s = 0; s < 6; s++) {
      const row = document.createElement('div');
      row.className = 'relative grid items-center h-9 sm:h-10 border-b border-black/15 last:border-b-0';
      row.style.gridTemplateColumns = '44px 36px repeat(15, minmax(0, 1fr))';
      row.dataset.string = String(s);

      // Visual String Line spanning across nut + 15 frets
      const stringLineContainer = document.createElement('div');
      stringLineContainer.className =
        'absolute left-[44px] right-0 top-1/2 -translate-y-1/2 pointer-events-none z-10';
      const stringLine = document.createElement('div');
      stringLine.id = `stringLine-${s}`;
      stringLine.className = `guitar-string ${s >= 3 ? 'string-wound' : 'string-plain'}`;
      stringLine.style.height = `${stringThicknesses[s]}px`;
      stringLineContainer.appendChild(stringLine);
      row.appendChild(stringLineContainer);

      // Column 0: Tuning Label & Open Pluck
      const labelCell = document.createElement('div');
      labelCell.id = `strLabel-${s}`;
      labelCell.className =
        'h-full bg-slate-950/95 border-r border-slate-800 flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-900 z-20';
      labelCell.title = 'Click to pluck open string';
      labelCell.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.state.fretted[s] = 0;
        this.state.activeChordName = null;
        this.updateVisuals();
        this.audioEngine.pluckString(s, 0);
      });
      row.appendChild(labelCell);

      // Column 1: Nut (Fret 0)
      const nutCell = this.createFretCell(s, 0);
      nutCell.classList.add('guitar-nut', 'border-r-2', 'border-slate-900');
      row.appendChild(nutCell);

      // Columns 2..16: Frets 1..15
      for (let f = 1; f <= NUM_FRETS; f++) {
        const fretCell = this.createFretCell(s, f);
        // Add metallic fret wire on right edge
        const wire = document.createElement('div');
        wire.className = 'absolute right-0 top-0 bottom-0 w-[2.5px] fret-wire pointer-events-none';
        fretCell.appendChild(wire);
        row.appendChild(fretCell);
      }

      neckBody.appendChild(row);
    }

    fretboardWrapper.appendChild(neckBody);
    this.updateVisuals();
  }

  private createFretCell(stringIdx: number, fretNum: number): HTMLDivElement {
    const cell = document.createElement('div');
    cell.id = `fret-${stringIdx}-${fretNum}`;
    cell.dataset.string = String(stringIdx);
    cell.dataset.fret = String(fretNum);
    cell.className = 'relative h-full flex items-center justify-center cursor-pointer z-20 group';

    // Marker container (for scale dots, note names, active finger dots)
    const marker = document.createElement('div');
    marker.className =
      'fret-marker w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-mono-tech font-bold transition-transform duration-100 pointer-events-none';
    cell.appendChild(marker);

    cell.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.isPointerDownOnNeck = true;
      this.lastDraggedString = stringIdx;
      this.state.fretted[stringIdx] = fretNum;
      this.state.activeChordName = null;
      this.updateVisuals();
      this.audioEngine.pluckString(stringIdx, fretNum);
    });

    cell.addEventListener('pointerenter', () => {
      if (this.isPointerDownOnNeck && this.lastDraggedString !== stringIdx) {
        this.lastDraggedString = stringIdx;
        this.state.fretted[stringIdx] = fretNum;
        this.updateVisuals();
        this.audioEngine.pluckString(stringIdx, fretNum, 0.78);
      }
    });

    return cell;
  }

  private bindStrumZone(): void {
    const strumPad = document.getElementById('strumPad');
    const strumCursor = document.getElementById('strumPickCursor');

    if (strumPad && strumCursor) {
      const handleStrumPointer = (e: PointerEvent): void => {
        const rect = strumPad.getBoundingClientRect();
        const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        strumCursor.style.top = `${relY * 100}%`;

        // Map Y (0..1) to string index 0..5 (High E at top, Low E at bottom)
        const sIdx = Math.min(5, Math.floor(relY * 6));
        if (sIdx !== this.lastStrumStringIdx) {
          this.lastStrumStringIdx = sIdx;
          const fret = this.state.fretted[sIdx];
          if (fret >= 0) {
            this.audioEngine.pluckString(sIdx, fret, 0.85);
          }
        }
      };

      strumPad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        strumPad.setPointerCapture(e.pointerId);
        this.isStrumDragging = true;
        this.lastStrumStringIdx = -1;
        strumCursor.classList.remove('hidden');
        handleStrumPointer(e);
      });

      strumPad.addEventListener('pointermove', (e) => {
        if (!this.isStrumDragging) return;
        handleStrumPointer(e);
      });

      const endStrumDrag = (): void => {
        this.isStrumDragging = false;
        this.lastStrumStringIdx = -1;
        strumCursor.classList.add('hidden');
      };

      strumPad.addEventListener('pointerup', endStrumDrag);
      strumPad.addEventListener('pointercancel', endStrumDrag);
    }

    document.getElementById('btnDownStrum')?.addEventListener('click', () => {
      this.audioEngine.strum(this.state.fretted, 'down');
    });

    document.getElementById('btnUpStrum')?.addEventListener('click', () => {
      this.audioEngine.strum(this.state.fretted, 'up');
    });
  }

  /**
   * Update tuning labels, scale overlays, note names, and active fretted dots
   */
  public updateVisuals(): void {
    const tuningMidi = TUNINGS[this.state.tuning];
    const scaleIntervals = SCALES[this.state.scale] || [];

    for (let s = 0; s < 6; s++) {
      // Update string tuning label on left
      const lbl = document.getElementById(`strLabel-${s}`);
      if (lbl) {
        const openName = midiToPitchClass(tuningMidi[s]);
        const isMuted = this.state.fretted[s] === -1;
        lbl.innerHTML = isMuted
          ? `<span class="text-red-400 font-mono-tech font-bold text-xs">X</span><span class="text-[9px] text-slate-500">${s + 1}</span>`
          : `<span class="text-amber-400 font-mono-tech font-bold text-xs">${openName}</span><span class="text-[9px] text-slate-500">${s + 1}</span>`;
      }

      for (let f = 0; f <= NUM_FRETS; f++) {
        const cell = document.getElementById(`fret-${s}-${f}`);
        if (!cell) continue;
        const marker = cell.querySelector<HTMLDivElement>('.fret-marker');
        if (!marker) continue;

        const midi = tuningMidi[s] + f;
        const pitchClass = midi % 12;
        const noteName = NOTE_NAMES[pitchClass];

        const isFretted = this.state.fretted[s] === f && f > 0;
        const isOpenActive = this.state.fretted[s] === 0 && f === 0;
        const interval = (pitchClass - this.state.rootNote + 12) % 12;
        const inScale = scaleIntervals.includes(interval);
        const isRoot = inScale && interval === 0;

        // Reset classes
        marker.className =
          'fret-marker w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-mono-tech font-bold transition-transform duration-100 pointer-events-none';
        marker.textContent = '';

        if (isFretted) {
          marker.classList.add(
            'bg-amber-500',
            'text-slate-950',
            'shadow-md',
            'shadow-amber-500/50',
            'ring-2',
            'ring-amber-200',
            'scale-105'
          );
          marker.textContent = noteName;
        } else if (isOpenActive && this.state.activeChordName) {
          marker.classList.add('bg-emerald-500/90', 'text-slate-950', 'ring-1', 'ring-emerald-200');
          marker.textContent = 'O';
        } else if (isRoot) {
          marker.classList.add('bg-cyan-500/85', 'text-slate-950', 'ring-1', 'ring-cyan-200');
          marker.textContent = noteName;
        } else if (inScale) {
          marker.classList.add('bg-slate-900/85', 'text-cyan-300', 'border', 'border-cyan-500/60');
          marker.textContent = this.state.showNotes ? noteName : '•';
        } else if (this.state.showNotes) {
          marker.classList.add('bg-slate-950/75', 'text-slate-300', 'text-[9px]');
          marker.textContent = noteName;
        }
      }
    }

    // Highlight active chord button
    document.querySelectorAll<HTMLButtonElement>('.chord-btn').forEach((btn) => {
      const isMatch = btn.dataset.chord === this.state.activeChordName;
      btn.classList.toggle('border-amber-400', isMatch);
      btn.classList.toggle('bg-amber-500/20', isMatch);
      btn.classList.toggle('text-amber-300', isMatch);
    });
  }

  /**
   * Trigger string vibration animation and update active note readout
   */
  public triggerStringVisual(stringIdx: number, fret: number, midiNote: number): void {
    const line = document.getElementById(`stringLine-${stringIdx}`);
    if (line) {
      line.classList.remove('vibrating');
      void line.offsetWidth; // Force reflow
      line.classList.add('vibrating');
    }

    // Flash fret marker
    const cell = document.getElementById(`fret-${stringIdx}-${fret}`);
    if (cell) {
      const marker = cell.querySelector<HTMLDivElement>('.fret-marker');
      if (marker) {
        marker.style.transform = 'scale(1.28)';
        setTimeout(() => {
          marker.style.transform = '';
        }, 140);
      }
    }

    const readout = document.getElementById('activeReadout');
    if (readout) {
      const noteStr = midiToNoteName(midiNote);
      readout.textContent = this.state.activeChordName
        ? `${this.state.activeChordName} (${noteStr})`
        : `${noteStr} • S${stringIdx + 1}:F${fret}`;
    }
  }
}
