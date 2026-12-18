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
export type StudioTheme = 'plexi' | 'silverface' | 'archetype';

export interface StudioState {
  theme: StudioTheme;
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

/**
 * Logarithmic fret width ratios (Fret 1..15) so the neck tapers authentically like a real 24.75"/25.5" scale guitar
 */
const FRET_COLUMNS_TEMPLATE =
  '48px 30px 1.36fr 1.29fr 1.22fr 1.16fr 1.10fr 1.05fr 1.00fr 0.95fr 0.90fr 0.86fr 0.82fr 0.78fr 0.74fr 0.71fr 0.68fr';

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
    this.bindStaticStrumButtons();

    window.addEventListener('pointerup', () => {
      this.isPointerDownOnNeck = false;
      this.lastDraggedString = -1;
    });
  }

  public buildFretboard(): void {
    const fretboardWrapper = document.getElementById('fretboardWrapper');
    if (!fretboardWrapper) return;

    fretboardWrapper.innerHTML = '';

    const stage = document.createElement('div');
    stage.className = 'guitar-assembly';

    // Subtle side-dot fret numbers along top edge of neck (only up to neck end, stopping before body)
    const fretNumsBar = document.createElement('div');
    fretNumsBar.className = 'guitar-fret-numbers';
    fretNumsBar.style.gridTemplateColumns = FRET_COLUMNS_TEMPLATE;

    const emptyHead = document.createElement('div');
    emptyHead.textContent = '';
    fretNumsBar.appendChild(emptyHead);

    const nutNum = document.createElement('div');
    nutNum.className = 'text-center opacity-50';
    nutNum.textContent = '0';
    fretNumsBar.appendChild(nutNum);

    for (let f = 1; f <= NUM_FRETS; f++) {
      const numEl = document.createElement('div');
      const isInlay = INLAY_FRETS.includes(f);
      numEl.className = `text-center ${isInlay ? 'fret-num-inlay' : 'opacity-40'}`;
      numEl.textContent = String(f);
      fretNumsBar.appendChild(numEl);
    }
    stage.appendChild(fretNumsBar);

    // Main Horizontal Instrument Row: [Headstock Stub + 15-Fret Neck] ---> [Sculpted Guitar Body + Pickups + Bridge]
    const instrumentRow = document.createElement('div');
    instrumentRow.className = 'guitar-instrument-row';

    // 1. Sculpted Electric Guitar Body Cutaway (positioned on right side, neck sits directly in its neck pocket)
    const bodyCutaway = document.createElement('div');
    bodyCutaway.className = 'guitar-body-cutaway';
    bodyCutaway.innerHTML = this.renderGuitarBodySvg();
    instrumentRow.appendChild(bodyCutaway);

    // 2. Guitar Neck Wood + Binding + Inlays + Interactive Fret Grid
    const neckOuter = document.createElement('div');
    neckOuter.className = 'guitar-neck-outer';

    // Top & bottom binding strips (cream on Plexi, subtle wood bevel on Silverface/Archetype)
    const topBinding = document.createElement('div');
    topBinding.className = 'neck-binding neck-binding-top';
    neckOuter.appendChild(topBinding);

    const neckWood = document.createElement('div');
    neckWood.className = 'guitar-neck-wood';

    // Inlay Layer (Trapezoid pearl inlays for Plexi, Pearl/Abalone dots for Archetype & Silverface)
    const inlayGrid = document.createElement('div');
    inlayGrid.className = 'absolute inset-0 grid pointer-events-none z-[5]';
    inlayGrid.style.gridTemplateColumns = FRET_COLUMNS_TEMPLATE;
    inlayGrid.appendChild(document.createElement('div')); // Headstock slot
    inlayGrid.appendChild(document.createElement('div')); // Nut

    for (let f = 1; f <= NUM_FRETS; f++) {
      const cell = document.createElement('div');
      cell.className = 'relative flex items-center justify-center h-full';
      if (INLAY_FRETS.includes(f)) {
        const trapHeights: Record<number, string> = {
          3: '66%',
          5: '62%',
          7: '58%',
          9: '54%',
          12: '72%',
          15: '50%',
        };
        if (f === 12) {
          cell.innerHTML = `
            <div class="inlay-dots-only flex flex-col justify-between h-[58%]">
              <div class="pearl-dot-inlay"></div>
              <div class="pearl-dot-inlay"></div>
            </div>
            <div class="inlay-trapezoid-only pearl-trapezoid-inlay" style="height: ${trapHeights[f]};"></div>
          `;
        } else {
          cell.innerHTML = `
            <div class="inlay-dots-only flex items-center justify-center">
              <div class="pearl-dot-inlay"></div>
            </div>
            <div class="inlay-trapezoid-only pearl-trapezoid-inlay" style="height: ${trapHeights[f]};"></div>
          `;
        }
      }
      inlayGrid.appendChild(cell);
    }
    neckWood.appendChild(inlayGrid);

    // 3D Metallic Fret Wires spanning full neck height cleanly
    const fretWireGrid = document.createElement('div');
    fretWireGrid.className = 'absolute inset-0 grid pointer-events-none z-[8]';
    fretWireGrid.style.gridTemplateColumns = FRET_COLUMNS_TEMPLATE;

    const headStubBg = document.createElement('div');
    headStubBg.className = 'headstock-collar';
    headStubBg.innerHTML = `
      <div class="truss-rod-bell" aria-hidden="true"></div>
    `;
    fretWireGrid.appendChild(headStubBg);

    const nutBar = document.createElement('div');
    nutBar.className = 'guitar-bone-nut';
    fretWireGrid.appendChild(nutBar);

    for (let f = 1; f <= NUM_FRETS; f++) {
      const wireSlot = document.createElement('div');
      wireSlot.className = 'relative h-full';
      const wire = document.createElement('div');
      wire.className = 'fret-wire-3d';
      wireSlot.appendChild(wire);
      fretWireGrid.appendChild(wireSlot);
    }
    neckWood.appendChild(fretWireGrid);

    // 6 Interactive String Rows across Neck
    const stringRowsWrap = document.createElement('div');
    stringRowsWrap.className = 'relative z-20 flex flex-col';

    for (let s = 0; s < 6; s++) {
      const row = document.createElement('div');
      row.className = 'guitar-neck-row grid items-center';
      row.style.gridTemplateColumns = FRET_COLUMNS_TEMPLATE;
      row.dataset.string = String(s);

      // Column 0: Headstock String Nut Slot Label
      const labelCell = document.createElement('div');
      labelCell.id = `strLabel-${s}`;
      labelCell.className = 'string-nut-badge';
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
      row.appendChild(nutCell);

      // Columns 2..16: Frets 1..15
      for (let f = 1; f <= NUM_FRETS; f++) {
        const fretCell = this.createFretCell(s, f);
        row.appendChild(fretCell);
      }

      stringRowsWrap.appendChild(row);
    }
    neckWood.appendChild(stringRowsWrap);
    neckOuter.appendChild(neckWood);

    const bottomBinding = document.createElement('div');
    bottomBinding.className = 'neck-binding neck-binding-bottom';
    neckOuter.appendChild(bottomBinding);

    instrumentRow.appendChild(neckOuter);

    // 3. Continuous 6 Realistic Strings Layer (stretching unbroken from Nut -> 15 Frets -> Humbucker Pickups -> Tune-O-Matic Bridge!)
    const continuousStringsLayer = document.createElement('div');
    continuousStringsLayer.className = 'continuous-strings-layer pointer-events-none';
    const stringThicknesses = [1.25, 1.6, 2.05, 2.65, 3.3, 4.0];
    for (let s = 0; s < 6; s++) {
      const slot = document.createElement('div');
      slot.className = 'continuous-string-slot';
      const line = document.createElement('div');
      line.id = `stringLine-${s}`;
      line.className = `guitar-string ${s >= 3 ? 'string-wound' : 'string-plain'}`;
      line.style.height = `${stringThicknesses[s]}px`;
      slot.appendChild(line);
      continuousStringsLayer.appendChild(slot);
    }
    instrumentRow.appendChild(continuousStringsLayer);

    // 4. Interactive Pickup Strum Zone Overlay directly over the Humbucker Pickups & Bridge!
    const strumPad = document.createElement('div');
    strumPad.id = 'strumPad';
    strumPad.className = 'pickup-strum-zone';
    strumPad.title = 'Drag vertically or click across the pickups to strum strings';
    strumPad.innerHTML = `
      <div id="strumPickCursor" class="hidden pickup-pick-cursor"></div>
      <div class="pickup-strum-hint">STRUM PICKUPS ↕</div>
    `;
    instrumentRow.appendChild(strumPad);

    stage.appendChild(instrumentRow);
    fretboardWrapper.appendChild(stage);

    this.bindPickupStrumPad(strumPad);
    this.updateVisuals();
  }

  private renderGuitarBodySvg(): string {
    const saddleYs = [59, 89, 119, 149, 179, 209];
    return `
      <svg viewBox="0 0 372 268" preserveAspectRatio="none" class="w-full h-full select-none pointer-events-none">
        <defs>
          <!-- PLEXI: Cherry Sunburst Flamed Maple -->
          <radialGradient id="bodyPlexiBurst" cx="56%" cy="50%" r="64%">
            <stop offset="0%" stop-color="#d97706" />
            <stop offset="36%" stop-color="#b43b12" />
            <stop offset="72%" stop-color="#6b1111" />
            <stop offset="94%" stop-color="#2b0608" />
            <stop offset="100%" stop-color="#170304" />
          </radialGradient>

          <!-- SILVERFACE: Tobacco 3-Tone Sunburst -->
          <radialGradient id="bodySilverBurst" cx="58%" cy="50%" r="65%">
            <stop offset="0%" stop-color="#e59a28" />
            <stop offset="38%" stop-color="#9e4710" />
            <stop offset="74%" stop-color="#3c1708" />
            <stop offset="95%" stop-color="#140804" />
            <stop offset="100%" stop-color="#090402" />
          </radialGradient>

          <!-- ARCHETYPE: Satin Charcoal Carved Archtop -->
          <radialGradient id="bodyArchetypeSatin" cx="54%" cy="46%" r="68%">
            <stop offset="0%" stop-color="#3f434a" />
            <stop offset="48%" stop-color="#25282e" />
            <stop offset="85%" stop-color="#15171b" />
            <stop offset="100%" stop-color="#0c0d10" />
          </radialGradient>

          <!-- Subtle Flamed Maple Tiger Stripes Pattern -->
          <pattern id="flameMapleStripes" width="14" height="268" patternUnits="userSpaceOnUse">
            <rect x="0" y="0" width="7" height="268" fill="rgba(255,215,130,0.06)" />
            <rect x="7" y="0" width="7" height="268" fill="rgba(0,0,0,0.08)" />
          </pattern>

          <!-- Tortoiseshell Pickguard Pattern (for Silverface) -->
          <radialGradient id="tortoiseGrad" cx="45%" cy="45%" r="65%">
            <stop offset="0%" stop-color="#6e2314" />
            <stop offset="45%" stop-color="#42120a" />
            <stop offset="85%" stop-color="#240905" />
            <stop offset="100%" stop-color="#170503" />
          </radialGradient>

          <!-- Chrome Hardware Gradient -->
          <linearGradient id="chromeHardware" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#52525b" />
            <stop offset="22%" stop-color="#f4f4f5" />
            <stop offset="48%" stop-color="#a1a1aa" />
            <stop offset="76%" stop-color="#fafafa" />
            <stop offset="100%" stop-color="#3f3f46" />
          </linearGradient>

          <linearGradient id="chromeCoverV" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#e4e4e7" />
            <stop offset="18%" stop-color="#ffffff" />
            <stop offset="52%" stop-color="#a1a1aa" />
            <stop offset="86%" stop-color="#d4d4d8" />
            <stop offset="100%" stop-color="#52525b" />
          </linearGradient>

          <!-- Top Archtop Specular Gloss -->
          <linearGradient id="archtopGloss" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.22)" />
            <stop offset="22%" stop-color="rgba(255,255,255,0.04)" />
            <stop offset="78%" stop-color="rgba(0,0,0,0.05)" />
            <stop offset="100%" stop-color="rgba(0,0,0,0.48)" />
          </linearGradient>

          <filter id="bodyDropShadow" x="-15%" y="-10%" width="130%" height="125%">
            <feDropShadow dx="-8" dy="8" stdDeviation="10" flood-color="#000000" flood-opacity="0.82" />
          </filter>

          <filter id="pickupShadow" x="-20%" y="-15%" width="145%" height="135%">
            <feDropShadow dx="0" dy="4" stdDeviation="3.5" flood-color="#000000" flood-opacity="0.72" />
          </filter>
        </defs>

        <!-- Carved Electric Guitar Cutaway Body Silhouette -->
        <g filter="url(#bodyDropShadow)">
          <path
            d="M 48,38
               C 38,8 86,-6 150,2
               C 220,10 292,0 372,0
               L 372,268
               C 300,268 222,262 145,266
               C 72,269 26,252 34,220
               C 40,196 72,190 72,176
               L 72,88
               C 72,72 56,62 48,38 Z"
            class="guitar-body-fill"
          />
          <!-- Flamed Maple Overlay (visible on Plexi) -->
          <path
            d="M 48,38
               C 38,8 86,-6 150,2
               C 220,10 292,0 372,0
               L 372,268
               C 300,268 222,262 145,266
               C 72,269 26,252 34,220
               C 40,196 72,190 72,176
               L 72,88
               C 72,72 56,62 48,38 Z"
            fill="url(#flameMapleStripes)"
            class="body-flame-overlay"
          />
          <!-- Archtop 3D Contour Lighting -->
          <path
            d="M 48,38
               C 38,8 86,-6 150,2
               C 220,10 292,0 372,0
               L 372,268
               C 300,268 222,262 145,266
               C 72,269 26,252 34,220
               C 40,196 72,190 72,176
               L 72,88
               C 72,72 56,62 48,38 Z"
            fill="url(#archtopGloss)"
          />
          <!-- Body Binding Outline -->
          <path
            d="M 48,38
               C 38,8 86,-6 150,2
               C 220,10 292,0 372,0
               M 372,268
               C 300,268 222,262 145,266
               C 72,269 26,252 34,220
               C 40,196 72,190 72,176
               L 72,88
               C 72,72 56,62 48,38"
            fill="none"
            class="guitar-body-binding"
            stroke-width="3.2"
          />
        </g>

        <!-- Tortoiseshell Pickguard (shown on Silverface boutique theme) -->
        <g class="body-pickguard-layer">
          <path
            d="M 64,42 C 92,16 190,16 266,36 L 278,226 C 208,248 115,252 60,224 C 68,200 78,188 78,174 L 78,88 Z"
            fill="url(#tortoiseGrad)"
            stroke="#e7e0d2"
            stroke-width="1.6"
          />
          <circle cx="84" cy="40" r="2.2" fill="#d4d4d8" />
          <circle cx="250" cy="42" r="2.2" fill="#d4d4d8" />
          <circle cx="80" cy="220" r="2.2" fill="#d4d4d8" />
          <circle cx="258" cy="218" r="2.2" fill="#d4d4d8" />
        </g>

        <!-- Subtle Volume Knob & Toggle Switch Peeking on Body Edges -->
        <g opacity="0.92">
          <circle cx="56" cy="236" r="7" fill="#27272a" stroke="#a1a1aa" stroke-width="1.4" />
          <circle cx="56" cy="236" r="3" fill="#d4d4d8" />
          <circle cx="218" cy="254" r="13.5" class="body-pot-skirt" stroke="rgba(0,0,0,0.7)" stroke-width="1.2" />
          <circle cx="218" cy="254" r="9" class="body-pot-cap" />
        </g>

        <!-- NECK HUMBUCKER PICKUP (x=94..156, y=42..226) -->
        ${this.renderHumbuckerSvg(94, 42)}

        <!-- BRIDGE HUMBUCKER PICKUP (x=194..256, y=42..226) -->
        ${this.renderHumbuckerSvg(194, 42)}

        <!-- CHROME TUNE-O-MATIC BRIDGE (x=294, y=44..224) -->
        <g filter="url(#pickupShadow)">
          <circle cx="302" cy="44" r="7.5" fill="url(#chromeHardware)" stroke="#27272a" stroke-width="1" />
          <circle cx="302" cy="44" r="3.2" fill="#52525b" />
          <circle cx="302" cy="224" r="7.5" fill="url(#chromeHardware)" stroke="#27272a" stroke-width="1" />
          <circle cx="302" cy="224" r="3.2" fill="#52525b" />

          <rect x="294" y="48" width="16" height="172" rx="3" fill="url(#chromeHardware)" stroke="#27272a" stroke-width="1.1" />

          ${saddleYs
            .map(
              (sy, idx) => `
            <rect x="${295 + (idx % 2) * 1.5}" y="${sy - 4.5}" width="12.5" height="9" rx="1.2" fill="#e4e4e7" stroke="#3f3f46" stroke-width="0.9" />
            <line x1="294" y1="${sy}" x2="310" y2="${sy}" stroke="#27272a" stroke-width="0.9" />
          `
            )
            .join('')}
        </g>

        <!-- CHROME STOPBAR TAILPIECE (x=336, y=48..220) -->
        <g filter="url(#pickupShadow)">
          <circle cx="344" cy="48" r="8.5" fill="url(#chromeHardware)" stroke="#27272a" stroke-width="1.1" />
          <line x1="339" y1="48" x2="349" y2="48" stroke="#3f3f46" stroke-width="1.6" />
          <circle cx="344" cy="220" r="8.5" fill="url(#chromeHardware)" stroke="#27272a" stroke-width="1.1" />
          <line x1="339" y1="220" x2="349" y2="220" stroke="#3f3f46" stroke-width="1.6" />
          <rect x="336" y="52" width="16" height="164" rx="7" fill="url(#chromeHardware)" stroke="#27272a" stroke-width="1.1" />
        </g>
      </svg>
    `;
  }

  private renderHumbuckerSvg(x: number, y: number): string {
    const poleYs = [59, 89, 119, 149, 179, 209];
    const leftX = x + 17;
    const rightX = x + 45;

    const polesLeft = poleYs
      .map(
        (py) => `
        <circle cx="${leftX}" cy="${py}" r="3.6" fill="#d4d4d8" stroke="#27272a" stroke-width="0.9" />
        <line x1="${leftX - 2.3}" y1="${py}" x2="${leftX + 2.3}" y2="${py}" stroke="#3f3f46" stroke-width="0.9" />
      `
      )
      .join('');

    const polesRight = poleYs
      .map(
        (py) => `
        <circle cx="${rightX}" cy="${py}" r="3.4" fill="#a1a1aa" stroke="#18181b" stroke-width="0.9" />
      `
      )
      .join('');

    return `
      <g filter="url(#pickupShadow)">
        <!-- Pickup Mounting Ring -->
        <rect x="${x}" y="${y}" width="62" height="184" rx="6" class="pickup-ring" stroke-width="1.2" />
        <!-- Ring Corner & Height Screws -->
        <circle cx="${x + 5}" cy="${y + 5}" r="1.8" fill="#71717a" />
        <circle cx="${x + 57}" cy="${y + 5}" r="1.8" fill="#71717a" />
        <circle cx="${x + 5}" cy="${y + 179}" r="1.8" fill="#71717a" />
        <circle cx="${x + 57}" cy="${y + 179}" r="1.8" fill="#71717a" />
        <circle cx="${x + 31}" cy="${y + 4.5}" r="2.1" fill="#a1a1aa" />
        <circle cx="${x + 31}" cy="${y + 179.5}" r="2.1" fill="#a1a1aa" />

        <!-- Inner Pickup Cavity -->
        <rect x="${x + 5}" y="${y + 9}" width="52" height="166" rx="5" fill="#09090b" />

        <!-- Open-Coil Bobbins (Zebra on Plexi, Dual Black on Archetype) -->
        <g class="pickup-open-coils">
          <rect x="${x + 6.5}" y="${y + 11}" width="23.5" height="162" rx="7" class="pickup-bobbin-left" />
          <rect x="${x + 32}" y="${y + 11}" width="23.5" height="162" rx="7" class="pickup-bobbin-right" />
          ${polesLeft}
          ${polesRight}
        </g>

        <!-- Chrome Humbucker Cover (Visible on Silverface Boutique theme) -->
        <g class="pickup-chrome-cover">
          <rect x="${x + 6}" y="${y + 10.5}" width="50" height="163" rx="6" fill="url(#chromeCoverV)" stroke="#52525b" stroke-width="1.1" />
          <rect x="${x + 9}" y="${y + 14}" width="44" height="156" rx="4" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="0.8" />
          ${polesLeft}
        </g>
      </g>
    `;
  }

  private createFretCell(stringIdx: number, fretNum: number): HTMLDivElement {
    const cell = document.createElement('div');
    cell.id = `fret-${stringIdx}-${fretNum}`;
    cell.dataset.string = String(stringIdx);
    cell.dataset.fret = String(fretNum);
    cell.className = 'relative h-full flex items-center justify-center cursor-pointer z-20 group';

    const marker = document.createElement('div');
    marker.className = 'fret-marker pointer-events-none';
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

  private bindPickupStrumPad(strumPad: HTMLElement): void {
    const strumCursor = strumPad.querySelector<HTMLElement>('#strumPickCursor');

    const handleStrumPointer = (e: PointerEvent): void => {
      const rect = strumPad.getBoundingClientRect();
      const relX = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
      const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      if (strumCursor) {
        strumCursor.style.left = `${relX * 100}%`;
        strumCursor.style.top = `${relY * 100}%`;
      }

      const sIdx = Math.min(5, Math.max(0, Math.floor(relY * 6)));
      if (sIdx !== this.lastStrumStringIdx) {
        this.lastStrumStringIdx = sIdx;
        const fret = this.state.fretted[sIdx];
        if (fret >= 0) {
          this.audioEngine.pluckString(sIdx, fret, 0.86);
        }
      }
    };

    strumPad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      strumPad.setPointerCapture(e.pointerId);
      this.isStrumDragging = true;
      this.lastStrumStringIdx = -1;
      strumCursor?.classList.remove('hidden');
      handleStrumPointer(e);
    });

    strumPad.addEventListener('pointermove', (e) => {
      if (!this.isStrumDragging) return;
      handleStrumPointer(e);
    });

    const endStrumDrag = (): void => {
      this.isStrumDragging = false;
      this.lastStrumStringIdx = -1;
      strumCursor?.classList.add('hidden');
    };

    strumPad.addEventListener('pointerup', endStrumDrag);
    strumPad.addEventListener('pointercancel', endStrumDrag);
  }

  private bindStaticStrumButtons(): void {
    document.getElementById('btnDownStrum')?.addEventListener('click', () => {
      this.audioEngine.strum(this.state.fretted, 'down');
    });

    document.getElementById('btnUpStrum')?.addEventListener('click', () => {
      this.audioEngine.strum(this.state.fretted, 'up');
    });
  }

  /**
   * Minimal, authentic hardware fret indicators — preserves wood grain & pearl inlays
   */
  public updateVisuals(): void {
    const tuningMidi = TUNINGS[this.state.tuning];
    const scaleIntervals = SCALES[this.state.scale] || [];

    for (let s = 0; s < 6; s++) {
      const lbl = document.getElementById(`strLabel-${s}`);
      if (lbl) {
        const openName = midiToPitchClass(tuningMidi[s]);
        const isMuted = this.state.fretted[s] === -1;
        lbl.innerHTML = isMuted
          ? `<span class="nut-badge-mute">×</span><span class="nut-badge-idx">${s + 1}</span>`
          : `<span class="nut-badge-note">${openName}</span><span class="nut-badge-idx">${s + 1}</span>`;
        lbl.classList.toggle('is-muted', isMuted);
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

        marker.className = 'fret-marker pointer-events-none';
        marker.textContent = '';

        if (isFretted) {
          marker.classList.add('marker-fretted');
          marker.textContent = this.state.showNotes ? noteName : '';
          marker.dataset.pitch = noteName;
        } else if (isOpenActive && this.state.activeChordName) {
          marker.classList.add('marker-open-ring');
        } else if (isRoot) {
          marker.classList.add('marker-scale-root');
          if (this.state.showNotes) marker.textContent = noteName;
        } else if (inScale) {
          marker.classList.add('marker-scale-tone');
          if (this.state.showNotes) marker.textContent = noteName;
        } else if (this.state.showNotes) {
          marker.classList.add('marker-etched-note');
          marker.textContent = noteName;
        }
      }
    }

    // Highlight active chord footswitch & LED
    document.querySelectorAll<HTMLButtonElement>('.chord-btn').forEach((btn) => {
      const isMatch = btn.dataset.chord === this.state.activeChordName;
      btn.classList.toggle('is-active', isMatch);
    });
  }

  /**
   * Trigger realistic physical string vibration animation across neck & pickups
   */
  public triggerStringVisual(stringIdx: number, fret: number, midiNote: number): void {
    const line = document.getElementById(`stringLine-${stringIdx}`);
    if (line) {
      line.classList.remove('vibrating');
      void line.offsetWidth;
      line.classList.add('vibrating');
    }

    const cell = document.getElementById(`fret-${stringIdx}-${fret}`);
    if (cell) {
      const marker = cell.querySelector<HTMLDivElement>('.fret-marker');
      if (marker) {
        marker.classList.add('is-struck');
        setTimeout(() => {
          marker.classList.remove('is-struck');
        }, 160);
      }
    }

    const readout = document.getElementById('activeReadout');
    if (readout) {
      const noteStr = midiToNoteName(midiNote);
      readout.textContent = this.state.activeChordName
        ? `${this.state.activeChordName} · ${noteStr}`
        : `${noteStr}  S${stringIdx + 1}:F${fret}`;
    }
  }
}
